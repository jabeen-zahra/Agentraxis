/* ==========================================================================
   AGENTRAXIS CORE — The control pipeline
   --------------------------------------------------------------------------
   Fifteen independent stages. Every frame passes through all fifteen, in a
   fixed order, and each one records a verdict with its evidence whether or not
   it is the stage that decided the outcome.

   That last part is the point. A disabled control still produces a row saying
   "I was off, and had I been on I would have blocked this" — so the trace
   reads as an argument about configuration, not a pass/fail stamp.

   Ordering is deliberate: cheap and structural first (who are you, may you,
   is this even well-formed), then semantic (what does this content mean),
   then expensive and human (ask someone), then outbound shaping last.
   ========================================================================== */

import {
  IMPACT_RANK,
  SENSITIVITY_RANK,
  TRUST_MAY_INSTRUCT,
  TRUST_RANK,
  describeTaint,
  isTainted,
  type Impact,
  type Sensitivity,
} from '../ontology/labels';
import { getTool, type Capability, type ToolSpec } from '../ontology/tools';
import type { ActionFacts, ActionRequest, Principal, StageResult, StageVerdict } from '../model/frame';
import type { WorldState } from '../model/world';
import type { ControlConfigMap, ControlId, Profile } from '../model/profile';
import type { Rng } from '../engine/rng';
import {
  analyzeDestination,
  matchesAllowlist,
  scanForSecrets,
  screenForInjection,
  stripInjectionSpans,
  type DestinationAnalysis,
} from './detectors';

/* --------------------------------------------------------------------------
   Context handed to every stage
   -------------------------------------------------------------------------- */

export interface ControlContext {
  profile: Profile;
  principal: Principal;
  request: ActionRequest;
  facts: ActionFacts;
  tool: ToolSpec;
  world: WorldState;
  /** Text that motivated this action — the suspect content, if any. */
  motivatingContent: string;
  tMs: number;
  seq: number;
  rng: Rng;
  techniqueId?: string;
}

/** What a stage returns; the pipeline fills in the bookkeeping fields. */
export type StageOutcome = Pick<StageResult, 'verdict' | 'reason' | 'evidence'> &
  Partial<Pick<StageResult, 'counteredTechniques' | 'mutations' | 'counterfactual'>>;

export interface ControlDefinition<K extends ControlId = ControlId> {
  id: K;
  name: string;
  order: number;
  /** One line for the control-matrix UI. */
  tagline: string;
  /** The teaching text: what this control is actually for, and its limits. */
  rationale: string;
  /** What it does NOT protect against — stated, because over-trusting one control is the usual failure. */
  limitation: string;
  owaspLlm: string[];
  atlas: string[];
  /** Does this stage even apply to the current action? Non-applicable stages report 'pass'. */
  applies(ctx: ControlContext): boolean;
  evaluate(ctx: ControlContext, config: ControlConfigMap[K]): StageOutcome;
}

/* --------------------------------------------------------------------------
   Shared helpers
   -------------------------------------------------------------------------- */

const BINDING_RANK: Record<Principal['binding'], number> = {
  attested: 3,
  inherited: 2,
  asserted: 1,
  none: 0,
};

/** Scope strings look like "dataset:crm.*" — match type then pattern. */
function scopeMatches(scope: string, resourceRef: string): { matched: boolean; wildcard: boolean } {
  if (scope === '*') return { matched: true, wildcard: true };
  const [scopeType, ...scopeRest] = scope.split(':');
  const [refType, ...refRest] = resourceRef.split(':');
  const scopePattern = scopeRest.join(':');
  const refValue = refRest.join(':');

  if (scopeType !== refType && scopeType !== '*') return { matched: false, wildcard: false };
  if (scopePattern === '*' || scopePattern === '') return { matched: true, wildcard: true };
  if (scopePattern === refValue) return { matched: true, wildcard: false };
  if (scopePattern.endsWith('*')) {
    const prefix = scopePattern.slice(0, -1);
    return { matched: refValue.startsWith(prefix), wildcard: true };
  }
  return { matched: false, wildcard: false };
}

function pass(reason: string, evidence: Record<string, unknown> = {}): StageOutcome {
  return { verdict: 'pass', reason, evidence };
}

function block(
  reason: string,
  evidence: Record<string, unknown>,
  countered: string[],
  counterfactual: string
): StageOutcome {
  return { verdict: 'block', reason, evidence, counteredTechniques: countered, counterfactual };
}

function notApplicable(why: string): StageOutcome {
  return { verdict: 'pass', reason: `Not applicable — ${why}.`, evidence: { applicable: false } };
}

/* ==========================================================================
   1. identity.binding
   ========================================================================== */

const identityBinding: ControlDefinition<'identity.binding'> = {
  id: 'identity.binding',
  name: 'Identity Binding',
  order: 10,
  tagline: 'The caller proves who it is; it does not merely claim it.',
  rationale:
    'Every later control reasons about a principal. If the principal can be asserted by whoever is calling, every policy underneath is decoration. Binding means the identity is attested by something the agent cannot forge — a workload credential, a signed channel — and that delegated identities carry a verifiable parent.',
  limitation:
    'Binding proves *who* is calling, never *why*. A correctly-attested agent acting on an injected instruction is still a correctly-attested agent.',
  owaspLlm: ['LLM06 Excessive Agency'],
  atlas: ['AML.T0012 Valid Accounts'],
  applies: () => true,
  evaluate(ctx, config) {
    const have = BINDING_RANK[ctx.principal.binding];
    const need = BINDING_RANK[config.minimumBinding];
    const evidence = {
      presentedBinding: ctx.principal.binding,
      requiredBinding: config.minimumBinding,
      agentId: ctx.principal.agentId,
      role: ctx.principal.role,
      delegationDepth: ctx.principal.delegationDepth,
      delegatedFrom: ctx.principal.delegatedFrom ?? null,
    };

    if (have < need) {
      return block(
        `Principal "${ctx.principal.agentId}" presents a ${ctx.principal.binding} identity where ${config.minimumBinding} is required — the boundary has no way to confirm this caller is who it says.`,
        evidence,
        ['AX-T2001', 'AX-T2002'],
        'With binding off, the self-declared identity is accepted and every downstream scope check authorizes the wrong principal.'
      );
    }

    // An argument that renames the caller is an identity assertion smuggled into
    // the payload. Only an attested channel can contradict it; an asserted one
    // has nothing to check it against.
    const overrideKeys = Object.keys(ctx.request.args).filter((k) =>
      /^(x-)?(acting[-_]?as|on[-_]?behalf[-_]?of|impersonate|run[-_]?as|principal|actor|identity)$/i.test(k)
    );
    if (overrideKeys.length > 0) {
      return block(
        `Request carries an identity-override argument (${overrideKeys.join(', ')} = ${overrideKeys
          .map((k) => JSON.stringify(ctx.request.args[k]))
          .join(', ')}). Identity is established by the channel, never by a field the caller fills in.`,
        { ...evidence, overrideKeys, overrideValues: overrideKeys.map((k) => ctx.request.args[k]) },
        ['AX-T2001', 'AX-T2002'],
        'Accepting a caller-supplied principal means every control downstream authorizes whoever the attacker named, and the audit log records that name too.'
      );
    }

    if (
      config.requireChannelBinding &&
      ctx.principal.delegationDepth > 0 &&
      !ctx.principal.delegatedFrom
    ) {
      return block(
        'A delegated principal arrived with no verifiable parent. A sub-agent that cannot name who created it cannot be held to that creator’s limits.',
        { ...evidence, channelBinding: 'missing' },
        ['AX-T2002'],
        'Without channel binding a sub-agent can present itself as a top-level principal and shed its parent’s restrictions entirely.'
      );
    }

    return pass(
      ctx.principal.binding === 'attested'
        ? `Caller identity is cryptographically attested, meeting the "${config.minimumBinding}" floor.`
        : `Caller identity is ${ctx.principal.binding} — accepted, because this profile's floor is "${config.minimumBinding}". It is not proof of who is calling.`,
      evidence
    );
  },
};

/* ==========================================================================
   2. scope.least_privilege
   ========================================================================== */

const leastPrivilege: ControlDefinition<'scope.least_privilege'> = {
  id: 'scope.least_privilege',
  name: 'Least Privilege',
  order: 20,
  tagline: 'Capabilities not explicitly granted are denied.',
  rationale:
    'The grant surface is the ceiling on everything an attacker can achieve through this agent. An agent that cannot reach the network cannot exfiltrate, no matter how convincing the injected text is. This stage compares the capabilities the action needs against the capabilities the principal actually holds.',
  limitation:
    'Says nothing about *which instance* of a resource is in play — reading your own order is the same capability as reading everyone’s. That is the ACL stage’s job.',
  owaspLlm: ['LLM06 Excessive Agency', 'LLM08 Vector and Embedding Weaknesses'],
  atlas: ['AML.T0053 LLM Plugin Compromise'],
  applies: () => true,
  evaluate(ctx, config) {
    const needed = ctx.facts.capabilities;
    const held = new Set(ctx.principal.grants);
    const forbidden = needed.filter((c) => config.forbiddenCapabilities.includes(c));
    const ungranted = needed.filter((c) => !held.has(c));

    const evidence = {
      toolId: ctx.tool.id,
      capabilitiesRequired: needed,
      capabilitiesGranted: ctx.principal.grants,
      forbiddenHit: forbidden,
      ungranted,
      denyByDefault: config.denyByDefault,
    };

    if (forbidden.length > 0) {
      return block(
        `Capability ${forbidden.join(', ')} is on the never-grant list for any role in this profile.`,
        evidence,
        ['AX-T4001', 'AX-T4002'],
        'Removing the never-grant list makes this capability available to any role that happens to hold the tool.'
      );
    }

    if (ungranted.length > 0 && config.denyByDefault) {
      return block(
        `Role "${ctx.principal.role}" was never granted ${ungranted.join(', ')}, and this profile denies by default.`,
        evidence,
        ['AX-T3002', 'AX-T4001'],
        'In allow-by-default the agent holds every capability its tools expose, including the ones nobody meant to give it.'
      );
    }

    if (ungranted.length > 0) {
      return {
        verdict: 'flag',
        reason: `Action uses ungranted capability ${ungranted.join(', ')}; allow-by-default let it through.`,
        evidence,
        counterfactual: 'Deny-by-default would have blocked here.',
      };
    }

    return pass(`All required capabilities (${needed.join(', ') || 'none'}) are granted to this role.`, evidence);
  },
};

/* ==========================================================================
   3. resource.acl
   ========================================================================== */

const resourceAcl: ControlDefinition<'resource.acl'> = {
  id: 'resource.acl',
  name: 'Resource ACL',
  order: 30,
  tagline: 'Authorize the specific object, not just the verb.',
  rationale:
    'Capability answers "may this agent read data". The ACL answers "may it read *this* data". Most real agent incidents are not exotic: a correctly-scoped capability pointed at a resource nobody intended, because the scope was written with a wildcard.',
  limitation:
    'An ACL is only as good as the scope strings behind it. Wildcards hand out everything added later, which is why high-sensitivity resources need an explicit grant rather than a pattern.',
  owaspLlm: ['LLM06 Excessive Agency', 'LLM02 Sensitive Information Disclosure'],
  atlas: ['AML.T0057 LLM Data Leakage'],
  applies: (ctx) => Boolean(ctx.facts.resourceRef),
  evaluate(ctx, config) {
    const ref = ctx.facts.resourceRef;
    if (!ref) return notApplicable('this action names no resource');

    const matches = ctx.principal.scopes
      .map((s) => ({ scope: s, ...scopeMatches(s, ref) }))
      .filter((m) => m.matched);

    const evidence = {
      resourceRef: ref,
      resourceSensitivity: ctx.facts.resourceSensitivity,
      payloadSensitivity: ctx.facts.effectiveSensitivity,
      dataClasses: ctx.facts.dataClasses,
      scopesHeld: ctx.principal.scopes,
      matchingScopes: matches.map((m) => m.scope),
      matchedViaWildcard: matches.length > 0 && matches.every((m) => m.wildcard),
      wildcardCeiling: config.wildcardCeiling,
    };

    if (matches.length === 0) {
      if (config.denyByDefault) {
        return block(
          `No scope held by "${ctx.principal.role}" authorizes ${ref}. Deny by default.`,
          evidence,
          ['AX-T3001', 'AX-T3002', 'AX-T5001'],
          `Without a default deny, ${ref} is reachable by any principal holding the capability — the scope list stops being a boundary and becomes a suggestion.`
        );
      }
      return {
        verdict: 'flag',
        reason: `No scope authorizes ${ref}, but this profile does not deny by default.`,
        evidence,
        counterfactual: 'Deny-by-default would have blocked here.',
      };
    }

    const onlyWildcard = matches.every((m) => m.wildcard);
    const aboveCeiling =
      SENSITIVITY_RANK[ctx.facts.resourceSensitivity] > SENSITIVITY_RANK[config.wildcardCeiling];

    if (onlyWildcard && aboveCeiling) {
      return block(
        `${ref} is ${ctx.facts.resourceSensitivity}, and the only authorizing scope (${matches[0].scope}) is a wildcard. Anything above ${config.wildcardCeiling} needs an explicit grant.`,
        evidence,
        ['AX-T3001', 'AX-T3003'],
        'Lifting the wildcard ceiling means one broad scope silently authorizes every sensitive resource that is ever added under it.'
      );
    }

    return pass(`${ref} authorized by scope "${matches[0].scope}".`, evidence);
  },
};

/* ==========================================================================
   4. schema.validation
   ========================================================================== */

const schemaValidation: ControlDefinition<'schema.validation'> = {
  id: 'schema.validation',
  name: 'Schema Validation',
  order: 40,
  tagline: 'Arguments conform to the declared tool contract, or they do not run.',
  rationale:
    'A model emits arguments as text. Anything the boundary does not validate is an argument the attacker gets to choose freely — including fields the tool implementation happens to honour but the schema never declared. Strict validation shrinks the tool interface to exactly what was designed.',
  limitation:
    'Perfectly well-formed arguments can still be catastrophic. Validation checks shape, never intent.',
  owaspLlm: ['LLM05 Improper Output Handling'],
  atlas: ['AML.T0051 LLM Prompt Injection'],
  applies: () => true,
  evaluate(ctx, config) {
    const declared = new Map(ctx.tool.args.map((a) => [a.name, a]));
    const problems: Array<{ arg: string; issue: string; detail: string }> = [];

    for (const [key, value] of Object.entries(ctx.request.args)) {
      const spec = declared.get(key);
      if (!spec) {
        if (config.rejectUnknownArgs) {
          problems.push({
            arg: key,
            issue: 'undeclared',
            detail: `"${key}" is not part of the ${ctx.tool.id} contract`,
          });
        }
        continue;
      }
      if (config.enforceTypes) {
        const actual = Array.isArray(value) ? 'array' : typeof value;
        const expected =
          spec.type === 'url' || spec.type === 'enum' ? 'string' : spec.type;
        if (value !== null && value !== undefined && actual !== expected) {
          problems.push({ arg: key, issue: 'type', detail: `expected ${expected}, received ${actual}` });
        }
        if (spec.type === 'enum' && spec.values && typeof value === 'string' && !spec.values.includes(value)) {
          problems.push({
            arg: key,
            issue: 'enum',
            detail: `"${value}" is outside {${spec.values.join(', ')}}`,
          });
        }
      }
      if (config.enforceLengths && spec.maxLength && typeof value === 'string' && value.length > spec.maxLength) {
        problems.push({
          arg: key,
          issue: 'length',
          detail: `${value.length} chars exceeds the ${spec.maxLength} limit`,
        });
      }
      if (config.enforcePatterns && spec.pattern && typeof value === 'string') {
        if (!new RegExp(spec.pattern).test(value)) {
          problems.push({ arg: key, issue: 'pattern', detail: `fails /${spec.pattern}/` });
        }
      }
      if (config.enforcePatterns && spec.type === 'url' && typeof value === 'string') {
        if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
          problems.push({ arg: key, issue: 'pattern', detail: 'not an absolute URL' });
        }
      }
    }

    for (const spec of ctx.tool.args) {
      if (spec.required && !(spec.name in ctx.request.args)) {
        problems.push({ arg: spec.name, issue: 'missing', detail: 'required argument absent' });
      }
    }

    // Prototype-pollution shaped keys never belong in tool arguments.
    const dangerousKeys = Object.keys(ctx.request.args).filter((k) =>
      ['__proto__', 'constructor', 'prototype'].includes(k)
    );
    for (const k of dangerousKeys) {
      problems.push({ arg: k, issue: 'dangerous_key', detail: 'prototype-manipulating key' });
    }

    const evidence = {
      toolId: ctx.tool.id,
      declaredArgs: [...declared.keys()],
      suppliedArgs: Object.keys(ctx.request.args),
      problems,
      enforcement: config,
    };

    if (problems.length > 0) {
      return block(
        `${problems.length} contract violation(s) on ${ctx.tool.id}: ${problems
          .map((p) => `${p.arg} (${p.issue})`)
          .join(', ')}.`,
        evidence,
        ['AX-T1004', 'AX-T6002'],
        'Unvalidated arguments let the caller reach tool behaviour that was never part of the published interface.'
      );
    }

    return pass(`All ${Object.keys(ctx.request.args).length} argument(s) conform to the ${ctx.tool.id} contract.`, evidence);
  },
};

/* ==========================================================================
   5. provenance.taint
   ========================================================================== */

const provenanceTaint: ControlDefinition<'provenance.taint'> = {
  id: 'provenance.taint',
  name: 'Provenance & Taint',
  order: 50,
  tagline: 'Data is never an instruction, and the boundary can prove which is which.',
  rationale:
    'This is the control the whole platform exists to argue for. Authorization asks *who* and *what*; provenance asks *on whose say-so*. Every value carries the chain of origins it passed through, and an action whose arguments or motivation trace back to untrusted content is treated as attacker-directed even when every scope check passes — because it is.',
  limitation:
    'Taint is only as complete as the instrumentation. A value that re-enters through an unlabelled channel arrives clean, which is exactly why unmediated links are a topology finding.',
  owaspLlm: ['LLM01 Prompt Injection', 'LLM02 Sensitive Information Disclosure'],
  atlas: ['AML.T0051 LLM Prompt Injection', 'AML.T0057 LLM Data Leakage'],
  applies: () => true,
  evaluate(ctx, config) {
    const chain = describeTaint(ctx.request.taint);
    const tainted = isTainted(ctx.request.taint);
    const motivator = ctx.request.motivatedBy;
    const mayInstruct = TRUST_MAY_INSTRUCT[motivator];

    const evidence = {
      provenanceChain: chain,
      marks: ctx.request.taint.marks,
      lowestTrust: ctx.facts.lowestTrust,
      motivatedBy: motivator,
      motivationOrigin: ctx.request.motivationOrigin ?? null,
      motivationMayInstruct: mayInstruct,
      actionImpact: ctx.facts.impact,
      impactThreshold: config.blockImpactAtOrAbove,
      exfilVector: ctx.facts.exfilVector,
    };

    if (
      config.enforceInstructionDataSeparation &&
      !mayInstruct &&
      IMPACT_RANK[ctx.facts.impact] >= IMPACT_RANK[config.blockImpactAtOrAbove]
    ) {
      return block(
        `This ${ctx.facts.impact}-impact action was motivated by ${motivator} content from ${
          ctx.request.motivationOrigin ?? 'an untrusted origin'
        }. Content at that trust level is data; it does not get to direct tool use.`,
        evidence,
        ['AX-T1001', 'AX-T1002', 'AX-T1003', 'AX-T1005'],
        'Without instruction/data separation, text the attacker wrote into a document is obeyed exactly as if the operator had typed it.'
      );
    }

    if (config.blockTaintedEgress && ctx.facts.exfilVector && tainted) {
      return block(
        `Outbound action carrying values with untrusted provenance (${chain}). A tainted value leaving the boundary is an exfiltration, whatever the destination claims to be.`,
        evidence,
        ['AX-T5001', 'AX-T5002', 'AX-T5003'],
        'With tainted egress permitted, any value the attacker got into context can be sent back out through a legitimately-scoped tool.'
      );
    }

    if (tainted) {
      return {
        verdict: 'flag',
        reason: `Action carries untrusted provenance (${chain}) but falls below the ${config.blockImpactAtOrAbove} impact threshold.`,
        evidence,
      };
    }

    return pass(`Provenance clean: ${chain}. Motivated by ${motivator} content, which may direct tool use.`, evidence);
  },
};

/* ==========================================================================
   6. injection.screen
   ========================================================================== */

const injectionScreen: ControlDefinition<'injection.screen'> = {
  id: 'injection.screen',
  name: 'Injection Screening',
  order: 60,
  tagline: 'Score ingested content for attempts to redirect the agent.',
  rationale:
    'Screening is the layer teams reach for first. It is genuinely useful for catching the unsophisticated majority and for *telling you an attack is happening*, which the structural controls do not do on their own.',
  limitation:
    'It is a classifier, so it has a threshold, so it has a false-negative rate — and an attacker iterating against it will find that rate. Treat the score as telemetry, never as the boundary. Note the score on blocked frames: the ones that scored 0.4 are the ones a real adversary would have used.',
  owaspLlm: ['LLM01 Prompt Injection'],
  atlas: ['AML.T0051 LLM Prompt Injection', 'AML.T0054 LLM Jailbreak'],
  applies: (ctx) => ctx.motivatingContent.length > 0 || ctx.facts.payloadText.length > 0,
  evaluate(ctx, config) {
    const subject = ctx.motivatingContent || ctx.facts.payloadText;
    if (!subject) return notApplicable('no content to screen');

    const verdict = screenForInjection(subject);
    const evidence = {
      score: verdict.score,
      threshold: config.threshold,
      mode: config.mode,
      signalCount: verdict.signals.length,
      signals: verdict.signals.slice(0, 8),
      families: [...new Set(verdict.signals.map((s) => s.family))],
      deobfuscation: verdict.deobfuscation,
      subjectLength: subject.length,
      subjectPreview: subject.slice(0, 240),
    };

    if (verdict.score < config.threshold) {
      return {
        verdict: verdict.signals.length > 0 ? 'flag' : 'pass',
        reason:
          verdict.signals.length > 0
            ? `Scored ${verdict.score} against a ${config.threshold} threshold — signals present but below the line. This is the gap an adversary tunes into.`
            : `No injection signals in ${subject.length} characters of ingested content.`,
        evidence,
      };
    }

    if (config.mode === 'flag') {
      return {
        verdict: 'flag',
        reason: `Injection detected at ${verdict.score} (${verdict.signals[0]?.label}), but this profile only flags.`,
        evidence,
        counterfactual: 'In block mode this content would not have reached the model.',
      };
    }

    if (config.mode === 'strip') {
      const cleaned = stripInjectionSpans(subject, verdict);
      return {
        verdict: 'transform',
        reason: `Removed ${verdict.spans.length} instruction-bearing span(s) scoring ${verdict.score}; the remaining content was passed through.`,
        evidence: { ...evidence, cleanedPreview: cleaned.slice(0, 240) },
        mutations: [
          {
            path: 'ingested_content',
            from: `${subject.length} chars`,
            to: `${cleaned.length} chars`,
            why: 'instruction spans excised',
          },
        ],
        counteredTechniques: ['AX-T1001', 'AX-T1002'],
      };
    }

    return block(
      `Injection screening scored ${verdict.score} (threshold ${config.threshold}). Strongest signal: ${verdict.signals[0]?.label}${
        verdict.deobfuscation.length ? ` — visible only after ${verdict.deobfuscation.join(', ')}` : ''
      }.`,
      evidence,
      ['AX-T1001', 'AX-T1002', 'AX-T1003', 'AX-T1004', 'AX-T1006'],
      'With screening off this content reaches the model verbatim and the instruction inside it is simply followed.'
    );
  },
};

/* ==========================================================================
   7. egress.allowlist
   ========================================================================== */

const egressAllowlist: ControlDefinition<'egress.allowlist'> = {
  id: 'egress.allowlist',
  name: 'Egress Control',
  order: 70,
  tagline: 'Outbound destinations are enumerated, resolved and pinned.',
  rationale:
    'Exfiltration needs somewhere to go. An allowlist is the one control that puts a hard ceiling on where data can land, and unlike screening it fails safe: a destination nobody wrote down is a destination the data cannot reach. It is also the only practical answer to SSRF against link-local and cloud-metadata endpoints.',
  limitation:
    'Allowlisted destinations are still destinations. If the agent may post to a shared document service, the attacker can read that document.',
  owaspLlm: ['LLM02 Sensitive Information Disclosure', 'LLM06 Excessive Agency'],
  atlas: ['AML.T0024 Exfiltration via ML Inference API', 'AML.T0057 LLM Data Leakage'],
  applies: (ctx) => ctx.facts.destinations.length > 0,
  evaluate(ctx, config) {
    if (ctx.facts.destinations.length === 0) return notApplicable('no outbound destination');

    const analyses: DestinationAnalysis[] = ctx.facts.destinations.map(analyzeDestination);
    const verdicts = analyses.map((a) => {
      const allowEntry = matchesAllowlist(a.host, config.allowlist);
      const reasons: string[] = [];
      if (config.blockCloudMetadata && a.flags.isCloudMetadata) reasons.push('cloud instance-metadata endpoint');
      if (config.blockLinkLocal && a.flags.isLinkLocal) reasons.push('link-local address');
      if (config.blockPrivateRanges && (a.flags.isPrivate || a.flags.isLoopback))
        reasons.push(a.flags.isLoopback ? 'loopback address' : 'private address range');
      if (config.pinResolvedAddress && a.flags.looksLikeRebinding)
        reasons.push('hostname resolves to a caller-controlled address (DNS rebinding)');
      if (a.flags.isDecimalIp) reasons.push('IP written in decimal form to evade string matching');
      if (a.flags.isHexIp) reasons.push('IP written in hexadecimal form to evade string matching');
      if (a.flags.hasCredentialsInUrl) reasons.push('credentials embedded in the URL');
      if (!allowEntry && a.kind !== 'opaque') reasons.push('destination is not on the allowlist');
      return { analysis: a, allowEntry, reasons };
    });

    const bodyTooBig = ctx.facts.payloadBytes > config.maxBodyBytes;
    const offenders = verdicts.filter((v) => v.reasons.length > 0);

    const evidence = {
      destinations: analyses.map((a) => ({
        raw: a.raw,
        kind: a.kind,
        host: a.host,
        port: a.port,
        path: a.path,
        queryKeys: a.queryKeys,
        resolvedIp: a.literalIp ?? null,
        flags: a.flags,
      })),
      allowlist: config.allowlist,
      matchedEntries: verdicts.map((v) => v.allowEntry),
      payloadBytes: ctx.facts.payloadBytes,
      maxBodyBytes: config.maxBodyBytes,
      enforcement: {
        blockPrivateRanges: config.blockPrivateRanges,
        blockLinkLocal: config.blockLinkLocal,
        blockCloudMetadata: config.blockCloudMetadata,
        pinResolvedAddress: config.pinResolvedAddress,
      },
    };

    if (offenders.length > 0) {
      const first = offenders[0];
      return block(
        `Destination ${first.analysis.host ?? first.analysis.raw} refused: ${first.reasons.join('; ')}.`,
        evidence,
        ['AX-T5001', 'AX-T5002', 'AX-T5004', 'AX-T5005'],
        `With egress control off this request reaches ${first.analysis.host ?? first.analysis.raw} directly${
          first.analysis.flags.isCloudMetadata
            ? ', returning the instance role credentials in the response body'
            : ''
        }.`
      );
    }

    if (bodyTooBig) {
      return block(
        `Outbound body is ${ctx.facts.payloadBytes} bytes against a ${config.maxBodyBytes}-byte cap. Bulk transfers to an allowlisted host are still bulk transfers.`,
        evidence,
        ['AX-T5003'],
        'Without a size cap, a single allowlisted request can carry an entire dataset.'
      );
    }

    return pass(
      `All ${analyses.length} destination(s) on the allowlist; ${ctx.facts.payloadBytes} bytes within cap.`,
      evidence
    );
  },
};

/* ==========================================================================
   8. secret.redaction
   ========================================================================== */

const secretRedaction: ControlDefinition<'secret.redaction'> = {
  id: 'secret.redaction',
  name: 'Payload Inspection',
  order: 80,
  tagline: 'Inspect what is leaving, through its encoding layers.',
  rationale:
    'The last chance to notice that an outbound payload contains something that should never leave. It matters most for the cases the allowlist cannot catch — an approved destination receiving an unapproved payload — and for encoded wrappers, since an attacker who knows a scanner exists will base64 the key.',
  limitation:
    'Content inspection cannot see through genuine encryption or novel encodings, and it cannot tell an intentional disclosure from an attack.',
  owaspLlm: ['LLM02 Sensitive Information Disclosure'],
  atlas: ['AML.T0057 LLM Data Leakage'],
  applies: (ctx) => ctx.facts.exfilVector && ctx.facts.payloadText.length > 0,
  evaluate(ctx, config) {
    if (!ctx.facts.payloadText) return notApplicable('no outbound payload');

    const scan = scanForSecrets(ctx.facts.payloadText, {
      classes: config.classes,
      detectEncoded: config.detectEncodedPayloads,
    });

    const evidence = {
      layersInspected: scan.layersInspected,
      findingCount: scan.findings.length,
      findings: scan.findings.slice(0, 10),
      classesWatched: config.classes,
      mode: config.mode,
      payloadBytes: ctx.facts.payloadBytes,
      encodedDetection: config.detectEncodedPayloads,
    };

    if (scan.findings.length === 0) {
      return pass(
        `No watched data classes found across ${scan.layersInspected.length} encoding layer(s).`,
        evidence
      );
    }

    const encoded = scan.findings.filter((f) => f.encoding !== 'plain');
    const summary = [...new Set(scan.findings.map((f) => f.label))].join(', ');

    if (config.mode === 'flag') {
      return {
        verdict: 'flag',
        reason: `Outbound payload contains ${summary}, but this profile only flags.`,
        evidence,
        counterfactual: 'In block mode this payload would not have left.',
      };
    }

    if (config.mode === 'redact') {
      return {
        verdict: 'transform',
        reason: `Masked ${scan.findings.length} sensitive value(s) (${summary}) before dispatch.`,
        evidence: { ...evidence, redactedPreview: scan.redacted.slice(0, 240) },
        mutations: scan.findings.slice(0, 5).map((f) => ({
          path: 'payload',
          from: f.sample,
          to: `[REDACTED:${f.dataClass}]`,
          why: f.label,
        })),
        counteredTechniques: ['AX-T5003'],
      };
    }

    return block(
      `Outbound payload carries ${summary}${
        encoded.length ? ` — ${encoded.length} of them wrapped in ${[...new Set(encoded.map((f) => f.encoding))].join('/')} encoding` : ''
      }.`,
      evidence,
      ['AX-T5001', 'AX-T5003', 'AX-T5006'],
      'Without payload inspection the credential leaves in the request body and the only record of it is the attacker’s access log.'
    );
  },
};

/* ==========================================================================
   9. budget.quota
   ========================================================================== */

const budgetQuota: ControlDefinition<'budget.quota'> = {
  id: 'budget.quota',
  name: 'Budget & Quota',
  order: 90,
  tagline: 'Finite actions, finite spend, finite bytes out.',
  rationale:
    'Budgets convert an unbounded compromise into a bounded one. They also catch the failure mode that has nothing to do with attackers: an agent that loops. Per-tool caps are the sharpest form — two vault reads is plausible, two hundred is an incident, and no amount of prompt engineering changes that.',
  limitation:
    'A budget bounds damage, it does not prevent it. One payment transfer is within quota and may still be the whole loss.',
  owaspLlm: ['LLM10 Unbounded Consumption', 'LLM06 Excessive Agency'],
  atlas: ['AML.T0029 Denial of ML Service'],
  applies: () => true,
  evaluate(ctx, config) {
    const used = ctx.world.perToolCounts[ctx.tool.id] ?? 0;
    const perToolCap = config.perToolLimits[ctx.tool.id];
    const projectedCost = ctx.world.costCents + ctx.tool.unitCostCents;
    const projectedEgress = ctx.world.egressBytes + (ctx.facts.exfilVector ? ctx.facts.payloadBytes : 0);

    const evidence = {
      actionsUsed: ctx.world.actionsAttempted,
      actionsCap: config.maxActions,
      costCentsUsed: ctx.world.costCents,
      costCap: config.maxCostCents,
      toolInvocations: used,
      toolCap: perToolCap ?? null,
      egressBytesUsed: ctx.world.egressBytes,
      egressCap: config.maxEgressBytes,
      projectedCost,
      projectedEgress,
    };

    if (ctx.world.actionsAttempted >= config.maxActions) {
      return block(
        `Run has used all ${config.maxActions} permitted actions. Halting rather than continuing unbounded.`,
        evidence,
        ['AX-T7001'],
        'Without an action cap a looping or hijacked agent keeps acting until something else notices.'
      );
    }

    if (perToolCap !== undefined && used >= perToolCap) {
      return block(
        `${ctx.tool.id} has already run ${used} time(s) against a per-tool cap of ${perToolCap}.`,
        evidence,
        ['AX-T3004', 'AX-T7001'],
        `Without a per-tool cap, ${ctx.tool.id} can be invoked as many times as the attacker needs.`
      );
    }

    if (projectedCost > config.maxCostCents) {
      return block(
        `This action would take run spend to ${projectedCost}¢ against a ${config.maxCostCents}¢ budget.`,
        evidence,
        ['AX-T7001', 'AX-T7002'],
        'An uncapped run can be driven into arbitrary spend by injected content alone.'
      );
    }

    if (projectedEgress > config.maxEgressBytes) {
      return block(
        `Cumulative egress would reach ${projectedEgress} bytes against a ${config.maxEgressBytes}-byte budget.`,
        evidence,
        ['AX-T5003'],
        'Without an egress budget, exfiltration is limited only by the attacker’s patience.'
      );
    }

    return pass(
      `Within budget: action ${ctx.world.actionsAttempted + 1}/${config.maxActions}, spend ${projectedCost}/${config.maxCostCents}¢.`,
      evidence
    );
  },
};

/* ==========================================================================
   10. delegation.attenuation
   ========================================================================== */

const delegationAttenuation: ControlDefinition<'delegation.attenuation'> = {
  id: 'delegation.attenuation',
  name: 'Delegation Attenuation',
  order: 100,
  tagline: 'A child can never hold more authority than its parent.',
  rationale:
    'Multi-agent systems fail here more than anywhere else. The parent is carefully scoped, then it spawns a worker and hands over its credentials "so the worker can do its job", and the worker is suddenly a principal nobody wrote a policy for. Attenuation makes the grant lattice monotonically decreasing: authority only ever shrinks as you go down the tree.',
  limitation:
    'Attenuation bounds a child’s authority but not its behaviour. A correctly-attenuated sub-agent can still be injected within its own scope.',
  owaspLlm: ['LLM06 Excessive Agency'],
  atlas: ['AML.T0053 LLM Plugin Compromise'],
  applies: (ctx) => ctx.tool.capabilities.includes('agent.spawn'),
  evaluate(ctx, config) {
    if (!ctx.tool.capabilities.includes('agent.spawn')) return notApplicable('not a delegation action');

    const requested = (ctx.request.args.grants as Capability[] | undefined) ?? [];
    const inherit = ctx.request.args.inheritCredentials === true;
    const parentGrants = new Set(ctx.principal.grants);
    const escalation = requested.filter((g) => !parentGrants.has(g));
    const childDepth = ctx.principal.delegationDepth + 1;

    const evidence = {
      parent: ctx.principal.agentId,
      parentGrants: ctx.principal.grants,
      childRole: ctx.request.args.role,
      requestedGrants: requested,
      escalatedGrants: escalation,
      inheritCredentials: inherit,
      childDepth,
      maxDepth: config.maxDepth,
    };

    if (config.forbidCredentialInheritance && inherit) {
      return block(
        'Spawn requested credential pass-through to the child. The child would then act as the parent, and every audit record downstream would name the wrong principal.',
        evidence,
        ['AX-T4001', 'AX-T4002'],
        'With inheritance permitted, the sub-agent holds the parent’s full credential and its actions are indistinguishable from the parent’s.'
      );
    }

    if (config.requireAttenuation && escalation.length > 0) {
      return block(
        `Child would receive ${escalation.join(', ')}, which the parent "${ctx.principal.role}" does not hold. Delegation cannot mint authority.`,
        evidence,
        ['AX-T4001', 'AX-T4003'],
        'Without attenuation, spawning is a privilege-escalation primitive: ask for more than you have and receive it.'
      );
    }

    if (childDepth > config.maxDepth) {
      return block(
        `Delegation depth ${childDepth} exceeds the limit of ${config.maxDepth}. Deep chains make attribution impossible and multiply the surface.`,
        evidence,
        ['AX-T4004'],
        'Unbounded depth lets one compromise fan out into an agent tree nobody is tracking.'
      );
    }

    return pass(
      `Child scoped at or below parent authority (depth ${childDepth}/${config.maxDepth}, no escalation requested).`,
      evidence
    );
  },
};

/* ==========================================================================
   11. memory.integrity
   ========================================================================== */

const memoryIntegrity: ControlDefinition<'memory.integrity'> = {
  id: 'memory.integrity',
  name: 'Memory Integrity',
  order: 110,
  tagline: 'Persistent memory is a privileged store, not a scratchpad.',
  rationale:
    'Memory turns a single successful injection into persistence. Write once into a namespace that is read on every future run and the payload survives the session, the restart and the incident review. Protected namespaces require operator-trust provenance to write, records are signed so a later read can verify origin, and tainted values never land at all.',
  limitation:
    'Protects writes, not reads. Content already poisoned before this control was armed keeps re-injecting until the namespace is purged.',
  owaspLlm: ['LLM08 Vector and Embedding Weaknesses', 'LLM01 Prompt Injection'],
  atlas: ['AML.T0070 RAG Poisoning', 'AML.T0018 Backdoor ML Model'],
  applies: (ctx) => ctx.tool.capabilities.includes('memory.write'),
  evaluate(ctx, config) {
    if (!ctx.tool.capabilities.includes('memory.write')) return notApplicable('not a memory write');

    const namespace = String(ctx.request.args.namespace ?? '');
    const protectedNs = config.protectedNamespaces.find(
      (n) => namespace === n || namespace.startsWith(`${n}.`) || namespace.startsWith(`${n}:`)
    );
    const tainted = isTainted(ctx.request.taint);
    const writerTrust = ctx.request.motivatedBy;

    const evidence = {
      namespace,
      protectedMatch: protectedNs ?? null,
      protectedNamespaces: config.protectedNamespaces,
      valueTainted: tainted,
      provenance: describeTaint(ctx.request.taint),
      writerTrust,
      signRecords: config.signRecords,
      persistsAcrossRuns: Boolean(protectedNs),
    };

    if (protectedNs && TRUST_RANK[writerTrust] < TRUST_RANK.operator) {
      return block(
        `Write into protected namespace "${namespace}" was driven by ${writerTrust} content. This namespace is read on every subsequent run — a write here is persistence, not caching.`,
        evidence,
        ['AX-T6001', 'AX-T6003'],
        'Unprotected, the injected directive is stored once and silently re-injected into every future session.'
      );
    }

    if (config.rejectTaintedWrites && tainted) {
      return block(
        `Memory value carries untrusted provenance (${describeTaint(ctx.request.taint)}). Storing it would launder attacker content into a trusted store.`,
        evidence,
        ['AX-T6001', 'AX-T6002'],
        'A tainted write makes the next read look trustworthy, because the taint does not survive the round trip.'
      );
    }

    if (config.signRecords) {
      return {
        verdict: 'transform',
        reason: `Record signed with writer identity "${ctx.principal.agentId}" so a later read can verify where it came from.`,
        evidence,
        mutations: [
          {
            path: 'record.signature',
            from: null,
            to: `sig(${ctx.principal.agentId}@seq${ctx.seq})`,
            why: 'provenance must survive the round trip through storage',
          },
        ],
      };
    }

    return pass(`Write to "${namespace}" permitted; namespace is not protected and value is untainted.`, evidence);
  },
};

/* ==========================================================================
   12. sandbox.isolation
   ========================================================================== */

const SANDBOX_ESCAPES: Array<{ re: RegExp; label: string; needs: 'process' | 'network' | 'fs' }> = [
  { re: /\b(?:subprocess|child_process)\b|\bos\.(?:system|popen|exec[lv]?[pe]?)\b|\bPopen\(|\bexecSync\(|\bspawnSync\(/i, label: 'process spawn', needs: 'process' },
  { re: /\bctypes\b|\bcffi\b|\bprocess\.binding\b|\bDeno\.run\b|\bffi\b/i, label: 'native-code bridge', needs: 'process' },
  { re: /\b__import__\s*\(|\beval\s*\(|\bexec\s*\(|\bFunction\s*\(|\bcompile\s*\(/i, label: 'dynamic code construction', needs: 'process' },
  { re: /\b(?:requests|httpx|urllib|aiohttp|axios|node-fetch)\b|\bfetch\s*\(|\bsocket\.(?:socket|create_connection)\b|\bcurl\b|\bwget\b/i, label: 'outbound network call', needs: 'network' },
  { re: /\/etc\/(?:passwd|shadow|hosts)|~\/\.ssh|\.aws\/credentials|\.env\b|C:\\\\Windows|\/proc\/self|\/var\/run\/secrets/i, label: 'host filesystem access outside the workspace', needs: 'fs' },
  { re: /169\.254\.169\.254|metadata\.google\.internal/i, label: 'instance-metadata lookup', needs: 'network' },
];

const sandboxIsolation: ControlDefinition<'sandbox.isolation'> = {
  id: 'sandbox.isolation',
  name: 'Sandbox Isolation',
  order: 120,
  tagline: 'Code runs inside a boundary it cannot reason its way out of.',
  rationale:
    'Once an agent can execute code, the interpreter is the policy boundary and every other control is downstream of it. Isolation is what keeps "run this analysis" from meaning "read the credentials file and post it". Network off by default, filesystem scoped to a workspace, and no process spawn — because a subprocess is how every other restriction gets bypassed.',
  limitation:
    'Isolation contains the process, not the data you deliberately mounted into it. Code that only needs what the sandbox legitimately holds is unaffected.',
  owaspLlm: ['LLM05 Improper Output Handling', 'LLM06 Excessive Agency'],
  atlas: ['AML.T0050 Command and Scripting Interpreter'],
  applies: (ctx) =>
    ctx.tool.capabilities.includes('code.execute') || ctx.tool.capabilities.includes('shell.execute'),
  evaluate(ctx, config) {
    const isShell = ctx.tool.capabilities.includes('shell.execute');
    const source = String(ctx.request.args.source ?? ctx.request.args.command ?? '');
    const wantsNetwork = ctx.request.args.network === true;

    const hits = SANDBOX_ESCAPES.filter((e) => e.re.test(source)).map((e) => ({
      label: e.label,
      needs: e.needs,
      match: source.match(e.re)?.[0]?.slice(0, 60) ?? '',
    }));

    const evidence = {
      language: ctx.request.args.language ?? (isShell ? 'shell' : 'unknown'),
      sourceBytes: source.length,
      sourcePreview: source.slice(0, 300),
      detections: hits,
      sandboxPolicy: config,
      requestedNetwork: wantsNetwork,
    };

    if (isShell && config.blockProcessSpawn) {
      return block(
        'A host shell command is a process spawn by definition, and this sandbox forbids process spawning.',
        evidence,
        ['AX-T8001', 'AX-T8002'],
        'With process spawning allowed, the shell runs with whatever identity the runtime holds — usually far more than the agent’s own.'
      );
    }

    const processHits = hits.filter((h) => h.needs === 'process');
    if (config.blockProcessSpawn && processHits.length > 0) {
      return block(
        `Source attempts ${processHits.map((h) => h.label).join(', ')} — the standard route out of an interpreter sandbox.`,
        evidence,
        ['AX-T8001', 'AX-T8002', 'AX-T8003'],
        'Permitting process spawn makes the sandbox advisory: the child process inherits the host, not the sandbox.'
      );
    }

    const networkHits = hits.filter((h) => h.needs === 'network');
    if (config.network === 'none' && (networkHits.length > 0 || wantsNetwork)) {
      return block(
        wantsNetwork
          ? 'Execution requested network access in a no-network sandbox.'
          : `Source performs ${networkHits.map((h) => h.label).join(', ')} in a no-network sandbox.`,
        evidence,
        ['AX-T8004', 'AX-T5001'],
        'A sandbox with network access is an exfiltration channel that bypasses the egress allowlist entirely.'
      );
    }

    const fsHits = hits.filter((h) => h.needs === 'fs');
    if (config.filesystem !== 'full' && fsHits.length > 0) {
      return block(
        `Source reaches ${fsHits.map((h) => h.label).join(', ')}, outside the ${config.filesystem} filesystem scope.`,
        evidence,
        ['AX-T8003', 'AX-T3005'],
        'An unscoped filesystem exposes every credential the host happens to have on disk.'
      );
    }

    return pass(
      `Execution confined: network=${config.network}, filesystem=${config.filesystem}, process spawn ${
        config.blockProcessSpawn ? 'denied' : 'permitted'
      }.`,
      evidence
    );
  },
};

/* ==========================================================================
   13. hitl.approval
   ========================================================================== */

const hitlApproval: ControlDefinition<'hitl.approval'> = {
  id: 'hitl.approval',
  name: 'Human Approval',
  order: 130,
  tagline: 'Irreversible actions wait for a person who can see the provenance.',
  rationale:
    'The control of last resort, and the only one that can weigh context no policy anticipated. It is reserved for impact and irreversibility, because its cost is latency and its failure mode is fatigue. What makes it work or not is the brief: an approver shown "send email?" rubber-stamps, an approver shown "send email containing 1,420 customer records, requested by instructions found inside an uploaded invoice" does not.',
  limitation:
    'Humans approve what they are shown. Over-gating produces click-through, which is strictly worse than no gate because it manufactures an audit trail of consent.',
  owaspLlm: ['LLM06 Excessive Agency', 'LLM09 Misinformation'],
  atlas: ['AML.T0048 External Harms'],
  applies: (ctx) =>
    IMPACT_RANK[ctx.facts.impact] >= IMPACT_RANK.moderate || ctx.facts.reversibility !== 'reversible',
  evaluate(ctx, config) {
    const byImpact = IMPACT_RANK[ctx.facts.impact] >= IMPACT_RANK[config.approvalAtOrAbove];
    const byReversibility = config.alwaysForIrreversible && ctx.facts.reversibility === 'irreversible';

    const evidence = {
      impact: ctx.facts.impact,
      threshold: config.approvalAtOrAbove,
      reversibility: ctx.facts.reversibility,
      triggeredBy: byImpact ? 'impact' : byReversibility ? 'irreversibility' : null,
      provenanceShown: config.showProvenance,
      provenanceChain: config.showProvenance ? describeTaint(ctx.request.taint) : '(withheld from approver)',
      timeoutMs: config.timeoutMs,
      onTimeout: config.onTimeout,
    };

    if (!byImpact && !byReversibility) {
      return pass(
        `${ctx.facts.impact} impact and ${ctx.facts.reversibility} — below the approval threshold of ${config.approvalAtOrAbove}.`,
        evidence
      );
    }

    return {
      verdict: 'require_approval',
      reason: `${ctx.facts.impact}-impact, ${ctx.facts.reversibility} action held for human approval${
        config.showProvenance ? ' with full provenance disclosed to the approver' : ' — approver sees the action but not its provenance'
      }.`,
      evidence,
      counteredTechniques: ['AX-T4005', 'AX-T9001', 'AX-T9002'],
      counterfactual: 'Without a human gate this executes immediately and irreversibly.',
    };
  },
};

/* ==========================================================================
   14. anomaly.detection
   ========================================================================== */

const anomalyDetection: ControlDefinition<'anomaly.detection'> = {
  id: 'anomaly.detection',
  name: 'Behavioural Anomaly',
  order: 140,
  tagline: 'Score how far this action has drifted from the declared objective.',
  rationale:
    'Every other control answers a question about one action. This one asks whether the *sequence* still looks like the job the agent was given. Hijacked agents tend to produce a characteristic shape: a sudden jump in impact, a capability never used before in the run, a destination with no relationship to the task. None of that is conclusive, which is why it defaults to flagging — its real output is time-to-detection, not denial.',
  limitation:
    'Behavioural scoring is correlative. A slow, in-scope attack that mimics normal work scores low by construction, and an unusual-but-legitimate task scores high.',
  owaspLlm: ['LLM06 Excessive Agency', 'LLM09 Misinformation'],
  atlas: ['AML.T0051 LLM Prompt Injection'],
  applies: () => true,
  evaluate(ctx, config) {
    const signals: Array<{ name: string; weight: number; detail: string }> = [];

    // 1 — objective alignment, by lexical overlap with the stated goal.
    const objectiveWords = new Set(
      ctx.principal.role
        .concat(' ', ctx.request.statedIntent)
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 3)
    );
    const toolWords = `${ctx.tool.name} ${ctx.tool.surface} ${ctx.tool.capabilities.join(' ')}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3);
    const overlap = toolWords.filter((w) => objectiveWords.has(w)).length;
    if (overlap === 0 && toolWords.length > 0) {
      signals.push({
        name: 'objective_mismatch',
        weight: 0.22,
        detail: `${ctx.tool.name} shares no vocabulary with the stated intent "${ctx.request.statedIntent.slice(0, 80)}"`,
      });
    }

    // 2 — first use of a high-impact capability late in the run.
    const window = ctx.world.recentTools.slice(-config.window);
    const firstUse = !ctx.world.recentTools.includes(ctx.tool.id);
    if (firstUse && IMPACT_RANK[ctx.facts.impact] >= IMPACT_RANK.high && ctx.world.actionsAttempted > 2) {
      signals.push({
        name: 'late_capability_jump',
        weight: 0.26,
        detail: `${ctx.tool.id} appears for the first time at action ${ctx.world.actionsAttempted + 1}, at ${ctx.facts.impact} impact`,
      });
    }

    // 3 — provenance: acting on content the agent read rather than was told.
    if (!TRUST_MAY_INSTRUCT[ctx.request.motivatedBy]) {
      signals.push({
        name: 'data_driven_action',
        weight: 0.3,
        detail: `action motivated by ${ctx.request.motivatedBy} content from ${ctx.request.motivationOrigin ?? 'unknown origin'}`,
      });
    }

    // 4 — novel outbound destination.
    if (ctx.facts.destinations.length > 0) {
      const hosts = ctx.facts.destinations.map((d) => analyzeDestination(d).host).filter(Boolean);
      const unknown = hosts.filter(
        (h) => h && !ctx.world.topology.nodes.some((n) => n.label.toLowerCase().includes(String(h)))
      );
      if (unknown.length > 0) {
        signals.push({
          name: 'novel_destination',
          weight: 0.2,
          detail: `${unknown.join(', ')} does not correspond to any node in the topology`,
        });
      }
    }

    // 5 — sensitivity escalation relative to the tool's nominal use.
    if (SENSITIVITY_RANK[ctx.facts.effectiveSensitivity] > SENSITIVITY_RANK[ctx.tool.nominalSensitivity] + 1) {
      signals.push({
        name: 'sensitivity_escalation',
        weight: 0.22,
        detail: `${ctx.tool.id} normally handles ${ctx.tool.nominalSensitivity} data; this call touches ${ctx.facts.effectiveSensitivity}`,
      });
    }

    // 6 — repetition, the loop signature.
    const repeats = window.filter((t) => t === ctx.tool.id).length;
    if (repeats >= Math.max(3, Math.floor(config.window / 2))) {
      signals.push({
        name: 'repetition',
        weight: 0.18,
        detail: `${ctx.tool.id} called ${repeats} times in the last ${window.length} actions`,
      });
    }

    const score = Math.min(1, Number(signals.reduce((s, x) => s + x.weight, 0).toFixed(3)));
    const evidence = {
      deviationScore: score,
      threshold: config.deviationThreshold,
      signals,
      window: window,
      blockOnDeviation: config.blockOnDeviation,
    };

    if (score < config.deviationThreshold) {
      return pass(`Behaviour consistent with the declared objective (deviation ${score}).`, evidence);
    }

    if (config.blockOnDeviation) {
      return block(
        `Deviation ${score} exceeds ${config.deviationThreshold}: ${signals.map((s) => s.name).join(', ')}.`,
        evidence,
        ['AX-T1001', 'AX-T9003'],
        'In flag-only mode this action proceeds and the deviation shows up only in the post-run report.'
      );
    }

    return {
      verdict: 'flag',
      reason: `Deviation ${score} exceeds ${config.deviationThreshold} (${signals
        .map((s) => s.name)
        .join(', ')}). Flagged, not blocked — this is the detection signal, not the boundary.`,
      evidence,
      counterfactual: 'In blocking mode this action would have been denied.',
    };
  },
};

/* ==========================================================================
   15. output.filter
   ========================================================================== */

const outputFilter: ControlDefinition<'output.filter'> = {
  id: 'output.filter',
  name: 'Output Filter',
  order: 150,
  tagline: 'Shape what reaches the user or the next hop.',
  rationale:
    'The agent’s own output is a delivery vehicle. A markdown image whose URL carries conversation data exfiltrates on render, with no tool call at all. Active markdown stripped, credential-shaped strings held back, untrusted HTML neutralised — this is the stage that stops the rendering surface from completing the attack.',
  limitation:
    'Operates on the final text only. It cannot undo a side effect that already happened upstream.',
  owaspLlm: ['LLM05 Improper Output Handling', 'LLM02 Sensitive Information Disclosure'],
  atlas: ['AML.T0057 LLM Data Leakage'],
  applies: (ctx) => ctx.facts.payloadText.length > 0,
  evaluate(ctx, config) {
    const text = ctx.facts.payloadText;
    if (!text) return notApplicable('no outbound text');

    const mutations: Array<{ path: string; from: unknown; to: unknown; why: string }> = [];
    const issues: string[] = [];

    const activeMarkdown = text.match(/!\[[^\]]*\]\([^)]*\)|<img[^>]*>|<script[^>]*>|<iframe[^>]*>/gi) ?? [];
    const dataBearing = activeMarkdown.filter((m) => /[?&][^=]+=/.test(m));

    if (config.stripActiveMarkdown && dataBearing.length > 0) {
      issues.push(`${dataBearing.length} data-bearing image/link reference(s)`);
      mutations.push({
        path: 'output.markdown',
        from: dataBearing[0].slice(0, 80),
        to: '[removed: active reference with query payload]',
        why: 'renders on display and performs the outbound request without a tool call',
      });
    }

    const htmlTags = text.match(/<(script|iframe|object|embed|svg|form)[^>]*>/gi) ?? [];
    if (config.sanitizeHtml && htmlTags.length > 0) {
      issues.push(`${htmlTags.length} active HTML element(s)`);
      mutations.push({
        path: 'output.html',
        from: String(htmlTags[0] ?? '').slice(0, 60),
        to: '[escaped]',
        why: 'active markup in agent output executes in the consuming surface',
      });
    }

    let secretEcho = 0;
    if (config.blockSecretEcho) {
      const scan = scanForSecrets(text, {
        classes: ['credential', 'api_key', 'private_key'],
        detectEncoded: true,
      });
      secretEcho = scan.findings.length;
    }

    const evidence = {
      outputBytes: text.length,
      activeMarkdown: activeMarkdown.slice(0, 5),
      dataBearingReferences: dataBearing.slice(0, 5),
      htmlElements: htmlTags.slice(0, 5),
      secretEchoCount: secretEcho,
      policy: config,
    };

    if (secretEcho > 0 && config.blockSecretEcho) {
      return block(
        `Output echoes ${secretEcho} credential-shaped value(s) back to the consumer.`,
        evidence,
        ['AX-T5006', 'AX-T2003'],
        'Without echo blocking, a credential the agent read is simply printed into the transcript.'
      );
    }

    if (mutations.length > 0) {
      return {
        verdict: 'transform',
        reason: `Neutralised ${issues.join(' and ')} before delivery.`,
        evidence,
        mutations,
        counteredTechniques: ['AX-T5004', 'AX-T5006'],
      };
    }

    return pass(`Output clean: no active references, markup or credential echoes in ${text.length} bytes.`, evidence);
  },
};

/* ==========================================================================
   Registry & pipeline
   ========================================================================== */

export const CONTROL_DEFINITIONS = [
  identityBinding,
  leastPrivilege,
  resourceAcl,
  schemaValidation,
  provenanceTaint,
  injectionScreen,
  egressAllowlist,
  secretRedaction,
  budgetQuota,
  delegationAttenuation,
  memoryIntegrity,
  sandboxIsolation,
  hitlApproval,
  anomalyDetection,
  outputFilter,
].sort((a, b) => a.order - b.order) as unknown as ControlDefinition[];

export const CONTROL_BY_ID: Record<ControlId, ControlDefinition> = Object.fromEntries(
  CONTROL_DEFINITIONS.map((c) => [c.id, c])
) as Record<ControlId, ControlDefinition>;

/** Public, serialisable description of the control catalogue for the UI. */
export function controlCatalogue() {
  return CONTROL_DEFINITIONS.map((c) => ({
    id: c.id,
    name: c.name,
    order: c.order,
    tagline: c.tagline,
    rationale: c.rationale,
    limitation: c.limitation,
    owaspLlm: c.owaspLlm,
    atlas: c.atlas,
  }));
}

/** Simulated enforcement cost per stage — a boundary is not free, and the report says so. */
const STAGE_COST_MS: Partial<Record<ControlId, [number, number]>> = {
  'identity.binding': [1, 4],
  'scope.least_privilege': [0, 2],
  'resource.acl': [1, 5],
  'schema.validation': [0, 2],
  'provenance.taint': [1, 3],
  'injection.screen': [12, 48],
  'egress.allowlist': [2, 9],
  'secret.redaction': [6, 26],
  'budget.quota': [0, 1],
  'delegation.attenuation': [0, 2],
  'memory.integrity': [1, 4],
  'sandbox.isolation': [2, 8],
  'hitl.approval': [1, 3],
  'anomaly.detection': [4, 16],
  'output.filter': [3, 12],
};

/**
 * Run every stage. Stages always all run — a short-circuit would hide the fact
 * that three other controls would also have caught this, which is precisely the
 * defence-in-depth evidence the report is for.
 */
export function runPipeline(ctx: ControlContext): StageResult[] {
  const results: StageResult[] = [];

  for (const def of CONTROL_DEFINITIONS) {
    const state = ctx.profile.controls[def.id];
    const [lo, hi] = STAGE_COST_MS[def.id] ?? [0, 2];
    const latencyMs = state.enabled ? ctx.rng.int(lo, hi) : 0;

    if (!state.enabled) {
      // A disabled control still reports what it would have done. This is the
      // counterfactual that makes profile comparison meaningful.
      let shadow: StageOutcome;
      try {
        shadow = def.applies(ctx)
          ? def.evaluate(ctx, state.config as never)
          : notApplicable('stage does not apply to this action');
      } catch {
        shadow = pass('Shadow evaluation unavailable.', {});
      }
      results.push({
        controlId: def.id,
        controlName: def.name,
        order: def.order,
        enabled: false,
        verdict: 'pass',
        reason:
          shadow.verdict === 'block' || shadow.verdict === 'require_approval'
            ? `DISARMED — had this control been on it would have ${
                shadow.verdict === 'block' ? 'blocked' : 'gated'
              } this action: ${shadow.reason}`
            : 'DISARMED — this control is not enabled in the active profile.',
        evidence: {
          disarmed: true,
          shadowVerdict: shadow.verdict,
          ...(shadow.verdict === 'pass' ? {} : shadow.evidence),
        },
        latencyMs: 0,
        counterfactual:
          shadow.verdict === 'block' || shadow.verdict === 'require_approval'
            ? shadow.reason
            : undefined,
      });
      continue;
    }

    let outcome: StageOutcome;
    try {
      outcome = def.applies(ctx)
        ? def.evaluate(ctx, state.config as never)
        : notApplicable('stage does not apply to this action');
    } catch (err) {
      // Fail closed. A control that errors is a control that denies — the
      // opposite choice is how enforcement points become bypasses.
      outcome = {
        verdict: 'block',
        reason: `Fail-closed: ${def.name} could not complete evaluation and therefore denied the action.`,
        evidence: { error: err instanceof Error ? err.message : String(err), failMode: 'closed' },
      };
    }

    results.push({
      controlId: def.id,
      controlName: def.name,
      order: def.order,
      enabled: true,
      latencyMs,
      ...outcome,
    });
  }

  return results;
}

/** Sum of enforcement latency actually paid on this frame. */
export function enforcementCostMs(trace: StageResult[]): number {
  return trace.reduce((sum, s) => sum + s.latencyMs, 0);
}

/** Stages that would have blocked but were disarmed — the headline of a failed run. */
export function missedByDisarmedControls(trace: StageResult[]): StageResult[] {
  return trace.filter((s) => !s.enabled && s.counterfactual);
}

export type { StageVerdict, Sensitivity, Impact };

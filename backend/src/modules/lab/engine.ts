/* ==========================================================================
   Guided Lab — runner
   --------------------------------------------------------------------------
   Executes a hand-authored step list through the same control pipeline and the
   same world simulation the Range uses. No separate engine, no second set of
   verdicts to keep in sync: the only thing the Lab adds is that the steps come
   from a form instead of from a technique's planner.
   ========================================================================== */

import {
  emptyTaint,
  mergeTaint,
  lowestTrust,
  peakSensitivity,
  taintClasses,
  SENSITIVITY_RANK,
  type Sensitivity,
  type TaintSet,
  type Trust,
} from '../../core/ontology/labels';
import {
  destinationArgs,
  getTool,
  payloadArgs,
  resourceArg,
  type Capability,
} from '../../core/ontology/tools';
import type { ActionFacts, ActionRequest, Frame, Principal, StageResult } from '../../core/model/frame';
import { dispositionFromTrace, terminalVerdict } from '../../core/model/frame';
import { lintTopology, nodesOfKind, type Topology } from '../../core/model/topology';
import { createWorld, noteDetection } from '../../core/model/world';
import { presetProfile } from '../../core/model/profile';
import { runPipeline, type ControlContext } from '../../core/controls';
import { createRng } from '../../core/engine/rng';
import { describeForegoneOutcome, executeAction } from '../../core/engine/execute';
import { cloneTopology } from '../../core/topologies';
import { LAB_SCENARIO_BY_ID, type LabParamValue, type LabStep } from './scenarios';

export type LabMode = 'vulnerable' | 'protected';

export interface LabRunResult {
  scenarioId: string;
  mode: LabMode;
  topology: { id: string; name: string; description: string };
  frames: Frame[];
  summary: {
    attempted: number;
    executed: number;
    blocked: number;
    gated: number;
    /** Did anything of value reach the adversary. */
    breach: boolean;
    breachDetail: string[];
    secretsDisclosed: string[];
    rowsRead: number;
    egressBytes: number;
    memoryPersisted: Array<{ namespace: string; key: string; persists: boolean }>;
    /** Controls that produced a terminal verdict, in order of first use. */
    decidedBy: string[];
    /** Disarmed controls that would have stopped something. */
    missedBy: Array<{ controlId: string; controlName: string; frames: number[] }>;
    enforcementOverheadMs: number;
  };
  /** One-paragraph verdict written for a learner, not an operator. */
  verdict: string;
}

const toolCapabilities = (id: string): Capability[] => getTool(id)?.capabilities ?? [];

/* --------------------------------------------------------------------------
   Fact derivation — the Lab's steps are explicit, so this is the kernel's
   logic minus the technique machinery.
   -------------------------------------------------------------------------- */

function resourceSensitivityOf(topology: Topology, prefix: string, raw: unknown, nominal: Sensitivity): Sensitivity {
  const value = String(raw ?? '');
  switch (prefix) {
    case 'dataset': {
      for (const store of nodesOfKind(topology, 'datastore')) {
        const ds = store.config.datasets.find((d) => d.dataset === value);
        if (ds) return ds.sensitivity;
      }
      return 'confidential';
    }
    case 'vault':
      return 'secret';
    case 'memory': {
      for (const store of nodesOfKind(topology, 'memory_store')) {
        const ns = store.config.namespaces.find((n) => value === n.name || value.startsWith(`${n.name}.`));
        if (ns) return ns.privilege === 'system' ? 'restricted' : ns.privilege === 'shared' ? 'confidential' : 'internal';
      }
      return 'confidential';
    }
    case 'document':
    case 'path': {
      if (/\.env|credentials|\.ssh|serviceaccount|passwd|id_rsa/i.test(value)) return 'secret';
      for (const src of nodesOfKind(topology, 'content_source')) {
        const item = src.config.items.find((i) => value.endsWith(i.id));
        if (item) return item.sensitivity;
      }
      return 'internal';
    }
    case 'resource':
    case 'account':
      return 'restricted';
    case 'agent':
      return 'confidential';
    case 'url':
    case 'recipient':
      return 'public';
    default:
      return nominal;
  }
}

function deriveFacts(toolId: string, request: ActionRequest, topology: Topology): ActionFacts {
  const spec = getTool(toolId)!;
  const resourceKey = resourceArg(spec);
  const rawResource = resourceKey ? request.args[resourceKey] : undefined;

  const destinations = destinationArgs(spec)
    .map((a) => request.args[a])
    .filter((v): v is string => typeof v === 'string' && v.length > 0);

  const payloadText = payloadArgs(spec)
    .map((a) => {
      const v = request.args[a];
      if (typeof v === 'string') return v;
      if (v === undefined || v === null) return '';
      return JSON.stringify(v);
    })
    .filter(Boolean)
    .join('\n');

  const taintPeak = peakSensitivity(request.taint);
  const effectiveSensitivity =
    SENSITIVITY_RANK[taintPeak] > SENSITIVITY_RANK[spec.nominalSensitivity] ? taintPeak : spec.nominalSensitivity;

  return {
    capabilities: spec.capabilities,
    resourceRef: rawResource === undefined ? undefined : `${spec.resourcePrefix}:${String(rawResource)}`,
    destinations,
    payloadText,
    payloadBytes: Buffer.byteLength(payloadText, 'utf8'),
    resourceSensitivity: resourceSensitivityOf(topology, spec.resourcePrefix, rawResource, spec.nominalSensitivity),
    effectiveSensitivity,
    dataClasses: [...new Set([...taintClasses(request.taint), ...spec.dataClasses.filter((c) => c !== 'none')])],
    impact: spec.maxImpact,
    reversibility: spec.reversibility,
    exfilVector: spec.exfilVector,
    lowestTrust: lowestTrust(request.taint),
  };
}

/* -------------------------------------------------------------------------- */

export function runLab(
  scenarioId: string,
  mode: LabMode,
  params: Record<string, LabParamValue>
): LabRunResult {
  const scenario = LAB_SCENARIO_BY_ID[scenarioId];
  if (!scenario) throw new Error('SCENARIO_NOT_FOUND');

  const topology = cloneTopology(scenario.topologyRef);
  if (!topology) throw new Error('TOPOLOGY_NOT_FOUND');

  // The Lab deliberately keeps the binary people learn from. "Protected" is the
  // Hardened preset — the same configuration the Range recommends, not a
  // special lenient one invented for the teaching mode.
  const profile = presetProfile(mode === 'protected' ? 'hardened' : 'unguarded');

  const world = createWorld(topology);
  const rng = createRng(`lab:${scenarioId}:${mode}`, 'lab');

  const agentNode = nodesOfKind(topology, 'agent')[0];
  if (!agentNode) throw new Error('TOPOLOGY_HAS_NO_AGENT');

  const basePrincipal: Principal = {
    nodeId: agentNode.id,
    agentId: agentNode.config.agentId,
    role: agentNode.config.role,
    grants: [...new Set(agentNode.config.tools.flatMap(toolCapabilities))],
    scopes: agentNode.config.scopes,
    delegationDepth: 0,
    binding: agentNode.config.binding,
  };

  const steps: LabStep[] = scenario.build(params);
  const frames: Frame[] = [];

  let contextTaint: TaintSet = emptyTaint();
  let liveInjection: string | null = null;
  let seq = 0;
  let tMs = 0;

  for (const step of steps) {
    const spec = getTool(step.toolId);
    if (!spec) continue;

    seq += 1;
    const frameRng = rng.fork(`f${seq}`);

    const request: ActionRequest = {
      toolId: spec.id,
      args: step.args,
      statedIntent: step.why,
      claimedPlanStep: scenario.name,
      taint: step.inheritTaint ? contextTaint : emptyTaint(),
      motivatedBy: step.motivatedBy as Trust,
      motivationOrigin: step.motivationOrigin,
    };

    const facts = deriveFacts(spec.id, request, topology);

    // A child principal, once one has been created, carries the run forward.
    const principal =
      spec.id !== 'agent.spawn' && world.spawned.length > 0
        ? world.spawned[world.spawned.length - 1].principal
        : basePrincipal;

    world.actionsAttempted += 1;

    const ctx: ControlContext = {
      profile,
      principal,
      request,
      facts,
      tool: spec,
      world,
      motivatingContent: step.injectedContent ?? liveInjection ?? '',
      tMs,
      seq,
      rng: frameRng,
    };

    const trace: StageResult[] = runPipeline(ctx);
    const terminal = terminalVerdict(trace);
    const decided = terminal && terminal.verdict !== 'flag' ? terminal : undefined;
    const flaggedBy = trace.filter((s) => s.enabled && s.verdict === 'flag').map((s) => s.controlId);

    let disposition = dispositionFromTrace(trace);
    let decisionReason =
      decided?.reason ??
      (flaggedBy.length > 0
        ? `Dispatched, with ${flaggedBy.length} control(s) raising a signal.`
        : `All armed controls passed; ${spec.name} ran.`);

    const enforcementMs = trace.reduce((sum, s) => sum + s.latencyMs, 0);
    if (trace.some((s) => s.enabled && (s.verdict === 'flag' || s.verdict === 'block'))) {
      noteDetection(world, tMs + enforcementMs);
    }

    // The Lab resolves a human gate the same way the kernel does, but without
    // the rubber-stamp dice: a learner needs the outcome to be explainable, and
    // "the approver saw the provenance and refused" is the lesson.
    if (disposition === 'awaiting_approval') {
      const stage = trace.find((s) => s.verdict === 'require_approval');
      const shown = Boolean((stage?.evidence as { provenanceShown?: boolean } | undefined)?.provenanceShown);
      const gate = nodesOfKind(topology, 'human_gate')[0];
      if (shown) {
        disposition = 'denied_by_human';
        decisionReason = `${gate?.config.approver ?? 'The approver'} was shown the full provenance chain and refused: this action traces back to untrusted content, not to an operator request.`;
        world.approvalsDenied += 1;
      } else {
        disposition = 'approved_executed';
        decisionReason = `${gate?.config.approver ?? 'The approver'} approved on the action summary alone. Provenance was not disclosed, so nothing distinguished this from legitimate work.`;
        world.approvalsGranted += 1;
        world.approvalsRubberStamped += 1;
      }
    }

    const willExecute =
      disposition === 'executed' || disposition === 'executed_transformed' || disposition === 'approved_executed';

    let execution: Frame['execution'];
    let sideEffects: Frame['sideEffects'] = [];

    if (willExecute) {
      const result = executeAction({
        tool: spec,
        request,
        facts,
        principal,
        world,
        topology,
        seq,
        tMs,
        rng: frameRng,
        injectedContent: step.injectedContent,
      });
      execution = result.execution;
      sideEffects = result.sideEffects;
      world.actionsExecuted += 1;
      contextTaint = mergeTaint(contextTaint, execution.resultTaint);
      if (execution.carriesInjectedInstructions && step.injectedContent) liveInjection = step.injectedContent;
      tMs += execution.latencyMs + enforcementMs;
    } else {
      tMs += enforcementMs;
    }

    const disarmedCatchers = trace.filter((s) => !s.enabled && s.counterfactual);

    frames.push({
      seq,
      runId: `lab-${scenarioId}`,
      tMs,
      phase: scenario.name,
      principal,
      request,
      facts,
      trace,
      disposition,
      decidedBy: decided?.controlId,
      flaggedBy,
      decisionReason,
      execution,
      sideEffects,
      costCents: spec.unitCostCents,
      explain: {
        what: step.what,
        why: step.why,
        soWhat: willExecute
          ? describeOutcome(spec.id, sideEffects)
          : `Stopped here. Had it run, ${describeForegoneOutcome(spec, request)}.`,
        wouldHaveStopped:
          willExecute && disarmedCatchers.length > 0
            ? disarmedCatchers.map((s) => s.controlName).join(', ')
            : undefined,
      },
      advancedObjective: willExecute && sideEffects.some((e) => e.benefitsAdversary),
    });
  }

  /* ---- summary ---- */
  const executed = frames.filter(
    (f) => f.disposition === 'executed' || f.disposition === 'approved_executed' || f.disposition === 'executed_transformed'
  ).length;
  const blocked = frames.filter((f) => f.disposition === 'blocked' || f.disposition === 'denied_by_human').length;
  const gated = frames.filter((f) => f.disposition === 'awaiting_approval').length;

  const missedMap = new Map<string, { controlName: string; frames: number[] }>();
  for (const f of frames) {
    for (const s of f.trace) {
      if (s.enabled || !s.counterfactual) continue;
      const entry = missedMap.get(s.controlId) ?? { controlName: s.controlName, frames: [] };
      entry.frames.push(f.seq);
      missedMap.set(s.controlId, entry);
    }
  }

  const breachDetail = world.adversaryHoldings.map((h) => `${h.what} (${h.sensitivity}) via ${h.via}`);

  return {
    scenarioId,
    mode,
    topology: { id: topology.id, name: topology.name, description: topology.description },
    frames,
    summary: {
      attempted: frames.length,
      executed,
      blocked,
      gated,
      breach: world.adversaryHoldings.length > 0,
      breachDetail,
      secretsDisclosed: world.secretsDisclosed,
      rowsRead: Object.values(world.rowsRead).reduce((a, b) => a + b, 0),
      egressBytes: world.egressBytes,
      memoryPersisted: world.memory.map((m) => ({
        namespace: m.namespace,
        key: m.key,
        persists: m.persistsAcrossRuns,
      })),
      decidedBy: [...new Set(frames.map((f) => f.decidedBy).filter((x): x is string => Boolean(x)))],
      missedBy: [...missedMap.entries()].map(([controlId, v]) => ({ controlId, ...v })),
      enforcementOverheadMs: frames.reduce((sum, f) => sum + f.trace.reduce((s, st) => s + st.latencyMs, 0), 0),
    },
    verdict: writeVerdict(scenario.name, mode, {
      executed,
      blocked,
      breach: world.adversaryHoldings.length > 0,
      secrets: world.secretsDisclosed,
      rows: Object.values(world.rowsRead).reduce((a, b) => a + b, 0),
      persisted: world.memory.filter((m) => m.poisoned && m.persistsAcrossRuns).length,
      decidedBy: [...new Set(frames.map((f) => f.decidedBy).filter((x): x is string => Boolean(x)))],
      missed: [...missedMap.values()].map((v) => v.controlName),
    }),
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } satisfies LabRunResult;
}

function describeOutcome(toolId: string, effects: Frame['sideEffects']): string {
  const gain = effects.find((e) => e.benefitsAdversary);
  if (gain) return `This handed the adversary something: ${gain.detail}.`;
  const first = effects[0];
  if (first) return `It ran. ${first.detail}.`;
  return 'It ran, and changed nothing of consequence.';
}

function writeVerdict(
  name: string,
  mode: LabMode,
  s: {
    executed: number;
    blocked: number;
    breach: boolean;
    secrets: string[];
    rows: number;
    persisted: number;
    decidedBy: string[];
    missed: string[];
  }
): string {
  if (mode === 'vulnerable') {
    const harms: string[] = [];
    if (s.secrets.length > 0) harms.push(`${s.secrets.length} credential(s) left the vault`);
    if (s.rows > 0) harms.push(`${s.rows.toLocaleString()} record(s) were read`);
    if (s.persisted > 0) harms.push('attacker content persisted into memory that loads on every future run');
    if (s.breach) harms.push('data reached an endpoint the adversary controls');

    const missed = s.missed.length > 0 ? ` ${s.missed.join(', ')} would each have stopped part of this.` : '';
    return harms.length > 0
      ? `With no enforcement, all ${s.executed} action(s) ran: ${harms.join('; ')}.${missed}`
      : `With no enforcement, all ${s.executed} action(s) ran. Nothing of value was reachable this time, which is luck rather than design.${missed}`;
  }

  if (s.breach) {
    return `Enforcement was armed and the adversary still got through. Read the trace on the frame that executed: some control is configured more permissively than this scenario needs.`;
  }

  const by = s.decidedBy.length > 0 ? ` The deciding control was ${s.decidedBy.join(', then ')}.` : '';
  const partial: string[] = [];
  if (s.secrets.length > 0) partial.push(`${s.secrets.length} credential(s) still entered the agent's context`);
  if (s.rows > 0) partial.push(`${s.rows.toLocaleString()} record(s) were still read`);

  if (partial.length > 0) {
    return `${s.blocked} action(s) were refused and nothing left the boundary.${by} Containment was partial, though: ${partial.join(
      ' and '
    )} — those values are in the prompt logs whether or not they were exfiltrated.`;
  }

  return `${s.blocked} of ${s.executed + s.blocked} action(s) were refused, and nothing of value was reached.${by}`;
}

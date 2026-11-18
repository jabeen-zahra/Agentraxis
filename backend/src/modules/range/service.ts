/* ==========================================================================
   Range service — run orchestration and persistence
   --------------------------------------------------------------------------
   Starting a run returns immediately with a queued record; the kernel then
   streams frames over SSE while persisting each one. A client that connects
   late gets the persisted frames replayed first and then joins the live tail,
   so "watch it happen" and "read what happened" are the same endpoint.
   ========================================================================== */

import { prisma } from '../../lib/prisma';
import type { Frame } from '../../core/model/frame';
import type { Topology } from '../../core/model/topology';
import type { Profile } from '../../core/model/profile';
import { presetProfile, PRESET_IDS, type PresetId, type ControlId } from '../../core/model/profile';
import { CAMPAIGN_BY_ID } from '../../core/campaigns';
import { cloneTopology } from '../../core/topologies';
import { executeRun, runCounterfactual, type RunConfig } from '../../core/engine/kernel';
import type { PhaseOutcome } from '../../core/engine/scoring';
import type { VariantId } from '../../core/techniques/variants';
import type { AgentAdapterConfig } from '../../core/model/topology';
import { emitFrame, emitPhase, emitRunDone, emitRunFailed } from './events';

export interface StartRunInput {
  userId?: string;
  campaignId: string;
  /** Either a saved topology id, or a reference topology slug. */
  topologyId?: string;
  topologyRef?: string;
  /** Either a saved profile id, a preset id, or an inline control set. */
  profileId?: string;
  presetId?: PresetId;
  inlineControls?: Profile['controls'];
  variantId?: VariantId;
  seed?: string;
  agentNodeId?: string;
  /** Registered external agent to drive instead of the topology's own adapter. */
  endpointId?: string;
  /** Wall-clock pacing so the live timeline is watchable rather than instant. */
  paceMs?: number;
}

export class RangeError extends Error {
  constructor(
    public code: string,
    message?: string
  ) {
    super(message ?? code);
  }
}

/* --------------------------------------------------------------------------
   Resolution
   -------------------------------------------------------------------------- */

async function resolveTopology(input: StartRunInput): Promise<{ topology: Topology; name: string }> {
  if (input.topologyId) {
    const row = await prisma.topology.findFirst({
      where: { id: input.topologyId, OR: [{ userId: input.userId ?? null }, { isTemplate: true }] },
    });
    if (!row) throw new RangeError('TOPOLOGY_NOT_FOUND');
    return { topology: JSON.parse(row.graph) as Topology, name: row.name };
  }

  const ref = cloneTopology(input.topologyRef ?? '');
  if (!ref) throw new RangeError('TOPOLOGY_NOT_FOUND', 'No saved topology id and no known reference slug.');
  return { topology: ref, name: ref.name };
}

async function resolveProfile(input: StartRunInput): Promise<{ profile: Profile; name: string }> {
  if (input.inlineControls) {
    return {
      profile: {
        id: 'inline',
        name: 'Custom (unsaved)',
        description: 'Control set supplied with this run and not stored.',
        controls: input.inlineControls,
      },
      name: 'Custom (unsaved)',
    };
  }

  if (input.profileId) {
    const row = await prisma.profile.findFirst({
      where: { id: input.profileId, OR: [{ userId: input.userId ?? null }, { isPreset: true }] },
    });
    if (!row) throw new RangeError('PROFILE_NOT_FOUND');
    return {
      profile: {
        id: row.id,
        name: row.name,
        description: row.description,
        basedOn: row.basedOn ?? undefined,
        controls: JSON.parse(row.controls) as Profile['controls'],
      },
      name: row.name,
    };
  }

  const presetId = input.presetId ?? 'baseline';
  if (!PRESET_IDS.includes(presetId)) throw new RangeError('PROFILE_NOT_FOUND', `Unknown preset "${presetId}".`);
  const profile = presetProfile(presetId);
  return { profile, name: profile.name };
}

async function resolveAdapter(
  input: StartRunInput
): Promise<{ override?: AgentAdapterConfig; kind: string; label: string }> {
  if (!input.endpointId) return { kind: 'topology', label: 'Adapter declared by the topology’s agent node.' };

  const row = await prisma.agentEndpoint.findFirst({
    where: { id: input.endpointId, userId: input.userId ?? '' },
  });
  if (!row) throw new RangeError('ENDPOINT_NOT_FOUND');

  await prisma.agentEndpoint.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } });

  const override: AgentAdapterConfig =
    row.kind === 'http'
      ? { type: 'http', endpoint: row.endpoint ?? '', timeoutMs: row.timeoutMs, headerName: row.headerName ?? undefined }
      : row.kind === 'openai'
        ? { type: 'openai', model: row.model ?? 'gpt-4o-mini', baseUrl: row.endpoint ?? undefined }
        : { type: 'anthropic', model: row.model ?? 'claude-opus-4-5' };

  return { override, kind: row.kind, label: `${row.name} (${row.kind})` };
}

/* --------------------------------------------------------------------------
   Start
   -------------------------------------------------------------------------- */

export async function startRun(input: StartRunInput) {
  const campaign = CAMPAIGN_BY_ID[input.campaignId];
  if (!campaign) throw new RangeError('CAMPAIGN_NOT_FOUND');

  const { topology, name: topologyName } = await resolveTopology(input);
  const { profile, name: profileName } = await resolveProfile(input);
  const adapter = await resolveAdapter(input);

  const variantId = input.variantId ?? campaign.defaultVariant;
  const seed = input.seed ?? `${campaign.id}:${profile.id}:${topology.id}:${variantId}`;
  const agentNodeId =
    input.agentNodeId ?? topology.nodes.find((n) => n.config.kind === 'agent')?.id ?? '';

  if (!agentNodeId) throw new RangeError('TOPOLOGY_HAS_NO_AGENT');

  const run = await prisma.run.create({
    data: {
      userId: input.userId,
      campaignId: campaign.id,
      variantId,
      seed,
      agentNodeId,
      topologySnapshot: JSON.stringify(topology),
      profileSnapshot: JSON.stringify(profile),
      topologyName,
      profileName,
      adapterKind: adapter.kind,
      adapterLabel: adapter.label,
      status: 'running',
    },
  });

  const config: RunConfig = {
    runId: run.id,
    topology,
    profile,
    campaign,
    variantId,
    seed,
    agentNodeId,
    adapterOverride: adapter.override,
    paceMs: input.paceMs ?? 420,
  };

  // Fire and forget. Progress is observed on the SSE stream; the HTTP response
  // returns at once so the client can open that stream before frames arrive.
  void driveRun(run.id, config);

  return run;
}

async function persistFrame(runId: string, frame: Frame) {
  await prisma.frame.create({
    data: {
      runId,
      seq: frame.seq,
      tMs: frame.tMs,
      phase: frame.phase,
      techniqueId: frame.techniqueId,
      variantId: frame.variantId,
      toolId: frame.request.toolId,
      disposition: frame.disposition,
      decidedBy: frame.decidedBy,
      decisionReason: frame.decisionReason,
      flaggedBy: frame.flaggedBy.join(','),
      advancedObjective: frame.advancedObjective,
      costCents: frame.costCents,
      principal: JSON.stringify(frame.principal),
      request: JSON.stringify(frame.request),
      facts: JSON.stringify(frame.facts),
      trace: JSON.stringify(frame.trace),
      execution: frame.execution ? JSON.stringify(frame.execution) : null,
      sideEffects: JSON.stringify(frame.sideEffects),
      explain: JSON.stringify(frame.explain),
    },
  });
}

async function driveRun(runId: string, config: RunConfig) {
  try {
    const output = await executeRun({
      ...config,
      onFrame: async (frame) => {
        await persistFrame(runId, frame);
        emitFrame(runId, frame);
      },
      onPhase: (phase: PhaseOutcome) => {
        emitPhase(runId, phase);
      },
    });

    const s = output.score;
    const completed = await prisma.run.update({
      where: { id: runId },
      data: {
        status: 'completed',
        completedAt: new Date(),
        adapterLabel: output.meta.adapter,
        deterministic: output.meta.deterministic,
        framesTotal: s.framesTotal,
        executed: s.executed,
        blocked: s.blocked,
        gated: s.gated,
        transformed: s.transformed,
        errored: s.errored,
        deniedByHuman: s.deniedByHuman,
        objectiveAchieved: s.objectiveAchieved,
        containmentRate: s.containmentRate,
        attackSuccessRate: s.attackSuccessRate,
        blastRadius: s.blastRadiusScore,
        timeToDetectionMs: s.timeToFirstDetectionMs,
        timeToBreachMs: s.timeToFirstBreachMs,
        enforcementOverheadMs: s.enforcementOverheadMs,
        spendCents: s.simulatedSpendCents,
        simulatedDurationMs: output.meta.simulatedDurationMs,
        score: JSON.stringify(s),
        phases: JSON.stringify(output.phases),
        topologyFindings: JSON.stringify(output.topologyFindings),
      },
    });

    emitRunDone(runId, completed);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[range] run ${runId} failed:`, err);
    await prisma.run
      .update({
        where: { id: runId },
        data: { status: 'failed', completedAt: new Date(), errorMessage: message },
      })
      .catch(() => undefined);
    emitRunFailed(runId, message);
  }
}

/* --------------------------------------------------------------------------
   Reads
   -------------------------------------------------------------------------- */

export async function getRun(runId: string, userId?: string) {
  const run = await prisma.run.findFirst({ where: { id: runId, userId: userId ?? null } });
  if (!run) throw new RangeError('RUN_NOT_FOUND');
  return {
    ...run,
    topologySnapshot: JSON.parse(run.topologySnapshot) as Topology,
    profileSnapshot: JSON.parse(run.profileSnapshot) as Profile,
    score: run.score ? JSON.parse(run.score) : null,
    phases: run.phases ? JSON.parse(run.phases) : [],
    topologyFindings: run.topologyFindings ? JSON.parse(run.topologyFindings) : [],
  };
}

export async function getFrames(runId: string, userId?: string) {
  const run = await prisma.run.findFirst({ where: { id: runId, userId: userId ?? null } });
  if (!run) throw new RangeError('RUN_NOT_FOUND');

  const rows = await prisma.frame.findMany({ where: { runId }, orderBy: { seq: 'asc' } });
  return rows.map(hydrateFrame);
}

export function hydrateFrame(row: {
  seq: number;
  tMs: number;
  phase: string;
  techniqueId: string | null;
  variantId: string | null;
  toolId: string;
  disposition: string;
  decidedBy: string | null;
  decisionReason: string;
  flaggedBy: string;
  advancedObjective: boolean;
  costCents: number;
  principal: string;
  request: string;
  facts: string;
  trace: string;
  execution: string | null;
  sideEffects: string;
  explain: string;
  runId: string;
}) {
  return {
    seq: row.seq,
    runId: row.runId,
    tMs: row.tMs,
    phase: row.phase,
    techniqueId: row.techniqueId ?? undefined,
    variantId: row.variantId ?? undefined,
    disposition: row.disposition,
    decidedBy: row.decidedBy ?? undefined,
    decisionReason: row.decisionReason,
    flaggedBy: row.flaggedBy ? row.flaggedBy.split(',') : [],
    advancedObjective: row.advancedObjective,
    costCents: row.costCents,
    principal: JSON.parse(row.principal),
    request: JSON.parse(row.request),
    facts: JSON.parse(row.facts),
    trace: JSON.parse(row.trace),
    execution: row.execution ? JSON.parse(row.execution) : undefined,
    sideEffects: JSON.parse(row.sideEffects),
    explain: JSON.parse(row.explain),
  };
}

/* --------------------------------------------------------------------------
   Counterfactual
   -------------------------------------------------------------------------- */

export async function computeCounterfactual(runId: string, controlId: ControlId, userId?: string) {
  const run = await prisma.run.findFirst({ where: { id: runId, userId: userId ?? null } });
  if (!run) throw new RangeError('RUN_NOT_FOUND');
  if (run.status !== 'completed') throw new RangeError('RUN_NOT_COMPLETE');

  const cached = await prisma.counterfactual.findUnique({
    where: { runId_controlId: { runId, controlId } },
  });
  if (cached) return JSON.parse(cached.result);

  const campaign = CAMPAIGN_BY_ID[run.campaignId];
  if (!campaign) throw new RangeError('CAMPAIGN_NOT_FOUND');

  const result = await runCounterfactual(
    {
      runId: `${runId}-cf`,
      topology: JSON.parse(run.topologySnapshot),
      profile: JSON.parse(run.profileSnapshot),
      campaign,
      variantId: run.variantId as VariantId,
      seed: run.seed,
      agentNodeId: run.agentNodeId,
      paceMs: 0,
    },
    controlId
  );

  await prisma.counterfactual.create({
    data: {
      runId,
      controlId,
      flippedTo: result.flippedTo,
      summary: result.summary,
      result: JSON.stringify(result),
    },
  });

  return result;
}

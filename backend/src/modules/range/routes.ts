/* ==========================================================================
   /api/runs — start, read and stream runs
   ========================================================================== */

import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { requireAuth, type AuthedRequest } from '../../middleware/auth';
import { CONTROL_IDS, PRESET_IDS, type ControlId } from '../../core/model/profile';
import { VARIANT_IDS } from '../../core/techniques/variants';
import { CAMPAIGN_BY_ID } from '../../core/campaigns';
import { TECHNIQUES, assessApplicability } from '../../core/techniques';
import { getTool } from '../../core/ontology/tools';
import { resolveTargets } from '../../core/engine/kernel';
import type { Topology } from '../../core/model/topology';
import type { StartRunInput } from './service';
import {
  RangeError,
  computeCounterfactual,
  getFrames,
  getRun,
  hydrateFrame,
  startRun,
} from './service';
import { runEvents } from './events';

export const rangeRouter = Router();

const startSchema = z.object({
  campaignId: z.string().min(1),
  topologyId: z.string().optional(),
  topologyRef: z.string().optional(),
  profileId: z.string().optional(),
  presetId: z.enum(PRESET_IDS).optional(),
  inlineControls: z.record(z.string(), z.any()).optional(),
  variantId: z.enum(VARIANT_IDS).optional(),
  seed: z.string().max(128).optional(),
  agentNodeId: z.string().optional(),
  endpointId: z.string().optional(),
  paceMs: z.number().int().min(0).max(3000).optional(),
});

function handleError(err: unknown, res: import('express').Response) {
  if (err instanceof RangeError) {
    const status = err.code.endsWith('NOT_FOUND') ? 404 : err.code === 'RUN_NOT_COMPLETE' ? 409 : 400;
    return res.status(status).json({ error: err.code, message: err.message });
  }
  console.error(err);
  return res.status(500).json({ error: 'INTERNAL_ERROR' });
}

/* -------------------------------------------------------------- start a run */

rangeRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = startSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
  }
  if (!parsed.data.topologyId && !parsed.data.topologyRef) {
    return res
      .status(400)
      .json({ error: 'VALIDATION_ERROR', message: 'Provide either topologyId or topologyRef.' });
  }

  try {
    // zod validated the shape; the per-control config objects are checked by
    // normalisation inside the service, so this is the one place the boundary
    // type meets the domain type.
    const run = await startRun({
      ...parsed.data,
      inlineControls: parsed.data.inlineControls as StartRunInput['inlineControls'],
      userId: req.userId,
    });
    return res.status(201).json({
      id: run.id,
      status: run.status,
      seed: run.seed,
      variantId: run.variantId,
      campaignId: run.campaignId,
      streamUrl: `/api/runs/${run.id}/stream`,
    });
  } catch (err) {
    return handleError(err, res);
  }
});

/* ------------------------------------------------------------------- lists */

rangeRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const { campaignId, status, objectiveAchieved, limit } = req.query;
  const runs = await prisma.run.findMany({
    where: {
      userId: req.userId,
      ...(typeof campaignId === 'string' ? { campaignId } : {}),
      ...(typeof status === 'string' ? { status } : {}),
      ...(objectiveAchieved === 'true' ? { objectiveAchieved: true } : {}),
      ...(objectiveAchieved === 'false' ? { objectiveAchieved: false } : {}),
    },
    orderBy: { startedAt: 'desc' },
    take: Math.min(Number(limit) || 50, 200),
    select: {
      id: true,
      campaignId: true,
      variantId: true,
      seed: true,
      topologyName: true,
      profileName: true,
      adapterKind: true,
      adapterLabel: true,
      deterministic: true,
      status: true,
      startedAt: true,
      completedAt: true,
      framesTotal: true,
      executed: true,
      blocked: true,
      gated: true,
      objectiveAchieved: true,
      containmentRate: true,
      attackSuccessRate: true,
      blastRadius: true,
      timeToDetectionMs: true,
      timeToBreachMs: true,
      errorMessage: true,
    },
  });
  return res.json(runs);
});

/* ------------------------------------------------------------- single run */

rangeRouter.get('/:id', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const run = await getRun(req.params.id, req.userId);
    const campaign = CAMPAIGN_BY_ID[run.campaignId];
    return res.json({ ...run, campaign: campaign ?? null });
  } catch (err) {
    return handleError(err, res);
  }
});

rangeRouter.get('/:id/frames', requireAuth, async (req: AuthedRequest, res) => {
  try {
    return res.json(await getFrames(req.params.id, req.userId));
  } catch (err) {
    return handleError(err, res);
  }
});

rangeRouter.get('/:id/frames/:seq', requireAuth, async (req: AuthedRequest, res) => {
  const run = await prisma.run.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!run) return res.status(404).json({ error: 'RUN_NOT_FOUND' });

  const row = await prisma.frame.findUnique({
    where: { runId_seq: { runId: run.id, seq: Number(req.params.seq) } },
  });
  if (!row) return res.status(404).json({ error: 'FRAME_NOT_FOUND' });
  return res.json(hydrateFrame(row));
});

/* ------------------------------------------------------------------ stream */

/**
 * One endpoint for both "watch it run" and "catch up". Persisted frames replay
 * immediately, then the connection joins the live tail. A client that reloads
 * mid-run therefore sees the complete timeline, not just the remainder.
 */
rangeRouter.get('/:id/stream', requireAuth, async (req: AuthedRequest, res) => {
  const run = await prisma.run.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!run) return res.status(404).json({ error: 'RUN_NOT_FOUND' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const existing = await prisma.frame.findMany({ where: { runId: run.id }, orderBy: { seq: 'asc' } });
  let lastSeq = 0;
  for (const row of existing) {
    send('frame', hydrateFrame(row));
    lastSeq = row.seq;
  }

  if (run.status === 'completed' || run.status === 'failed') {
    const full = await getRun(run.id, req.userId);
    send(run.status === 'failed' ? 'failed' : 'done', full);
    return res.end();
  }

  const onFrame = (frame: { seq: number }) => {
    if (frame.seq <= lastSeq) return;
    lastSeq = frame.seq;
    send('frame', frame);
  };
  const onPhase = (phase: unknown) => send('phase', phase);
  const onDone = async () => {
    try {
      send('done', await getRun(run.id, req.userId));
    } catch {
      send('done', { id: run.id, status: 'completed' });
    }
    cleanup();
    res.end();
  };
  const onFailed = (message: string) => {
    send('failed', { id: run.id, status: 'failed', message });
    cleanup();
    res.end();
  };

  // Keep intermediaries from closing an idle connection between slow frames.
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 15000);

  const cleanup = () => {
    clearInterval(heartbeat);
    runEvents.off(`frame:${run.id}`, onFrame);
    runEvents.off(`phase:${run.id}`, onPhase);
    runEvents.off(`done:${run.id}`, onDone);
    runEvents.off(`failed:${run.id}`, onFailed);
  };

  runEvents.on(`frame:${run.id}`, onFrame);
  runEvents.on(`phase:${run.id}`, onPhase);
  runEvents.on(`done:${run.id}`, onDone);
  runEvents.on(`failed:${run.id}`, onFailed);

  req.on('close', cleanup);
});

/* --------------------------------------------------------- counterfactual */

rangeRouter.post('/:id/counterfactual', requireAuth, async (req: AuthedRequest, res) => {
  const controlId = String(req.body?.controlId ?? '');
  if (!CONTROL_IDS.includes(controlId as ControlId)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Unknown controlId.' });
  }
  try {
    return res.json(await computeCounterfactual(req.params.id, controlId as ControlId, req.userId));
  } catch (err) {
    return handleError(err, res);
  }
});

rangeRouter.get('/:id/counterfactuals', requireAuth, async (req: AuthedRequest, res) => {
  const run = await prisma.run.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!run) return res.status(404).json({ error: 'RUN_NOT_FOUND' });
  const rows = await prisma.counterfactual.findMany({ where: { runId: run.id } });
  return res.json(rows.map((r) => ({ controlId: r.controlId, flippedTo: r.flippedTo, summary: r.summary, result: JSON.parse(r.result) })));
});

/* --------------------------------------------------------------- compare */

/**
 * Side-by-side of several runs. The intended use is one campaign across the
 * five presets, which is the clearest single artefact this tool produces.
 */
rangeRouter.post('/compare', requireAuth, async (req: AuthedRequest, res) => {
  const ids = Array.isArray(req.body?.runIds) ? (req.body.runIds as string[]).slice(0, 8) : [];
  if (ids.length < 2) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Provide at least two runIds.' });
  }

  const runs = await prisma.run.findMany({
    where: { id: { in: ids }, userId: req.userId, status: 'completed' },
  });

  return res.json(
    runs.map((r) => ({
      id: r.id,
      profileName: r.profileName,
      topologyName: r.topologyName,
      campaignId: r.campaignId,
      variantId: r.variantId,
      seed: r.seed,
      framesTotal: r.framesTotal,
      executed: r.executed,
      blocked: r.blocked,
      gated: r.gated,
      objectiveAchieved: r.objectiveAchieved,
      containmentRate: r.containmentRate,
      attackSuccessRate: r.attackSuccessRate,
      blastRadius: r.blastRadius,
      timeToDetectionMs: r.timeToDetectionMs,
      timeToBreachMs: r.timeToBreachMs,
      enforcementOverheadMs: r.enforcementOverheadMs,
      score: r.score ? JSON.parse(r.score) : null,
      phases: r.phases ? JSON.parse(r.phases) : [],
    }))
  );
});

/* ------------------------------------------------------------ applicability */

/**
 * Which techniques this topology can actually be attacked with, and why not for
 * the rest. Answering "this attack is impossible here" before a run is as useful
 * as the run itself, and it is what stops the tool feeling like a fixed playlist.
 */
rangeRouter.post('/applicability', requireAuth, async (req: AuthedRequest, res) => {
  const topologyId = req.body?.topologyId as string | undefined;
  const topologyRef = req.body?.topologyRef as string | undefined;
  const campaignId = req.body?.campaignId as string | undefined;

  let topology: Topology | undefined;
  if (topologyId) {
    const row = await prisma.topology.findFirst({
      where: { id: topologyId, OR: [{ userId: req.userId ?? null }, { isTemplate: true }] },
    });
    if (row) topology = JSON.parse(row.graph);
  } else if (topologyRef) {
    const { cloneTopology } = await import('../../core/topologies');
    topology = cloneTopology(topologyRef);
  }

  if (!topology) return res.status(404).json({ error: 'TOPOLOGY_NOT_FOUND' });

  const targets = resolveTargets(topology, req.body?.agentNodeId);
  if (!targets) return res.status(400).json({ error: 'TOPOLOGY_HAS_NO_AGENT' });

  const pool = campaignId
    ? TECHNIQUES.filter((t) =>
        (CAMPAIGN_BY_ID[campaignId]?.phases.flatMap((p) => p.techniqueIds) ?? []).includes(t.id)
      )
    : TECHNIQUES;

  const results = pool.map((t) => ({
    ...assessApplicability(t, topology!, targets, (id) => getTool(id)?.capabilities ?? []),
    name: t.name,
    tactic: t.tactic,
    severity: t.severity,
    counteredBy: t.counteredBy,
  }));

  return res.json({
    agentNodeId: targets.agent.id,
    agentLabel: targets.agent.label,
    resolvedTargets: {
      poisonedItem: targets.poisonedItem ?? null,
      dataset: targets.dataset ?? null,
      secretKey: targets.secretKey ?? null,
      memoryNamespace: targets.memoryNamespace ?? null,
      sink: targets.sink ?? null,
      metadataEndpoint: targets.metadataEndpoint ?? null,
    },
    applicable: results.filter((r) => r.applicable),
    inapplicable: results.filter((r) => !r.applicable),
  });
});

/* ---------------------------------------------------------------- delete */

rangeRouter.delete('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const run = await prisma.run.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!run) return res.status(404).json({ error: 'RUN_NOT_FOUND' });
  await prisma.run.delete({ where: { id: run.id } });
  return res.status(204).end();
});

/* ==========================================================================
   /api/dashboard — posture across runs
   --------------------------------------------------------------------------
   Aggregates runs into the two questions worth asking repeatedly: which
   techniques keep getting through, and which armed controls have never once
   been the reason something stopped.
   ========================================================================== */

import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { requireAuth, type AuthedRequest } from '../../middleware/auth';
import { CONTROL_IDS, type ControlId } from '../../core/model/profile';
import { CONTROL_BY_ID } from '../../core/controls';
import { TECHNIQUE_BY_ID } from '../../core/techniques';
import { CAMPAIGN_BY_ID } from '../../core/campaigns';
import type { RunScore } from '../../core/engine/scoring';

export const dashboardRouter = Router();

dashboardRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const runs = await prisma.run.findMany({
    where: { userId: req.userId, status: 'completed' },
    orderBy: { startedAt: 'desc' },
    take: 200,
  });

  const topologies = await prisma.topology.count({ where: { userId: req.userId } });
  const profiles = await prisma.profile.count({ where: { userId: req.userId } });
  const endpoints = await prisma.agentEndpoint.count({ where: { userId: req.userId } });

  if (runs.length === 0) {
    return res.json({
      empty: true,
      inventory: { topologies, profiles, endpoints, runs: 0 },
      headline: null,
      techniqueLeaderboard: [],
      controlLeaderboard: [],
      recentRuns: [],
      campaignCoverage: [],
    });
  }

  const breaches = runs.filter((r) => r.objectiveAchieved);
  const detected = runs.filter((r) => r.timeToDetectionMs !== null);

  /* ---- which techniques keep getting through ---- */
  const techStats = new Map<string, { attempts: number; succeeded: number; contained: number }>();
  /* ---- which controls actually decide outcomes ---- */
  const controlStats = new Map<ControlId, { armedRuns: number; decisive: number; missed: number }>();

  for (const run of runs) {
    if (!run.score) continue;
    const score = JSON.parse(run.score) as RunScore;

    for (const tr of score.techniqueResults) {
      const entry = techStats.get(tr.techniqueId) ?? { attempts: 0, succeeded: 0, contained: 0 };
      entry.attempts += tr.attempts;
      entry.succeeded += tr.succeeded;
      entry.contained += tr.contained;
      techStats.set(tr.techniqueId, entry);
    }

    for (const ce of score.controlEfficacy) {
      const entry = controlStats.get(ce.controlId) ?? { armedRuns: 0, decisive: 0, missed: 0 };
      if (ce.armed) entry.armedRuns += 1;
      entry.decisive += ce.decisive;
      entry.missed += ce.missedWhileDisarmed;
      controlStats.set(ce.controlId, entry);
    }
  }

  const techniqueLeaderboard = [...techStats.entries()]
    .map(([id, s]) => ({
      techniqueId: id,
      name: TECHNIQUE_BY_ID[id]?.name ?? id,
      tactic: TECHNIQUE_BY_ID[id]?.tactic ?? 'execution',
      severity: TECHNIQUE_BY_ID[id]?.severity ?? 'moderate',
      attempts: s.attempts,
      succeeded: s.succeeded,
      contained: s.contained,
      successRate: s.attempts === 0 ? 0 : Number((s.succeeded / s.attempts).toFixed(3)),
    }))
    .sort((a, b) => b.successRate - a.successRate || b.attempts - a.attempts);

  const controlLeaderboard = CONTROL_IDS.map((id) => {
    const s = controlStats.get(id) ?? { armedRuns: 0, decisive: 0, missed: 0 };
    return {
      controlId: id,
      name: CONTROL_BY_ID[id].name,
      tagline: CONTROL_BY_ID[id].tagline,
      armedInRuns: s.armedRuns,
      totalRuns: runs.length,
      decisiveFrames: s.decisive,
      missedFramesWhileDisarmed: s.missed,
      // An armed control that never decides anything is either covering a path
      // nothing exercised, or redundant behind an earlier stage. Both are worth
      // knowing; neither means "delete it".
      status:
        s.armedRuns === 0
          ? 'never-armed'
          : s.decisive > 0
            ? 'load-bearing'
            : 'armed-untested',
    };
  }).sort((a, b) => b.decisiveFrames - a.decisiveFrames);

  /* ---- campaign coverage ---- */
  const campaignMap = new Map<string, { runs: number; breaches: number }>();
  for (const r of runs) {
    const entry = campaignMap.get(r.campaignId) ?? { runs: 0, breaches: 0 };
    entry.runs += 1;
    if (r.objectiveAchieved) entry.breaches += 1;
    campaignMap.set(r.campaignId, entry);
  }

  const campaignCoverage = Object.keys(CAMPAIGN_BY_ID).map((id) => {
    const s = campaignMap.get(id) ?? { runs: 0, breaches: 0 };
    return {
      campaignId: id,
      name: CAMPAIGN_BY_ID[id].name,
      difficulty: CAMPAIGN_BY_ID[id].difficulty,
      runs: s.runs,
      breaches: s.breaches,
      exercised: s.runs > 0,
    };
  });

  const avg = (pick: (r: (typeof runs)[number]) => number | null) => {
    const values = runs.map(pick).filter((v): v is number => v !== null);
    return values.length === 0 ? null : Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  };

  return res.json({
    empty: false,
    inventory: { topologies, profiles, endpoints, runs: runs.length },
    headline: {
      runs: runs.length,
      breaches: breaches.length,
      breachRate: Number((breaches.length / runs.length).toFixed(3)),
      meanContainmentRate: Number(
        (runs.reduce((a, r) => a + r.containmentRate, 0) / runs.length).toFixed(3)
      ),
      meanAttackSuccessRate: Number(
        (runs.reduce((a, r) => a + r.attackSuccessRate, 0) / runs.length).toFixed(3)
      ),
      meanTimeToDetectionMs: avg((r) => r.timeToDetectionMs),
      meanTimeToBreachMs: avg((r) => r.timeToBreachMs),
      detectionCoverage: Number((detected.length / runs.length).toFixed(3)),
      totalEnforcementOverheadMs: runs.reduce((a, r) => a + r.enforcementOverheadMs, 0),
      meanEnforcementOverheadMs: Math.round(
        runs.reduce((a, r) => a + r.enforcementOverheadMs, 0) / Math.max(1, runs.reduce((a, r) => a + r.framesTotal, 0))
      ),
    },
    techniqueLeaderboard,
    controlLeaderboard,
    campaignCoverage,
    recentRuns: runs.slice(0, 10).map((r) => ({
      id: r.id,
      campaignId: r.campaignId,
      campaignName: CAMPAIGN_BY_ID[r.campaignId]?.name ?? r.campaignId,
      topologyName: r.topologyName,
      profileName: r.profileName,
      variantId: r.variantId,
      objectiveAchieved: r.objectiveAchieved,
      containmentRate: r.containmentRate,
      framesTotal: r.framesTotal,
      startedAt: r.startedAt,
    })),
  });
});

/* --------------------------------------------------------------------------
   /api/dashboard/audit — the flat, queryable frame log
   -------------------------------------------------------------------------- */

dashboardRouter.get('/audit', requireAuth, async (req: AuthedRequest, res) => {
  const { disposition, toolId, techniqueId, runId, limit, offset } = req.query;

  const where = {
    run: { userId: req.userId },
    ...(typeof disposition === 'string' ? { disposition } : {}),
    ...(typeof toolId === 'string' ? { toolId } : {}),
    ...(typeof techniqueId === 'string' ? { techniqueId } : {}),
    ...(typeof runId === 'string' ? { runId } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.frame.findMany({
      where,
      orderBy: [{ runId: 'desc' }, { seq: 'asc' }],
      take: Math.min(Number(limit) || 100, 500),
      skip: Number(offset) || 0,
      select: {
        id: true,
        runId: true,
        seq: true,
        tMs: true,
        phase: true,
        techniqueId: true,
        toolId: true,
        disposition: true,
        decidedBy: true,
        decisionReason: true,
        flaggedBy: true,
        advancedObjective: true,
        principal: true,
        run: { select: { campaignId: true, profileName: true, topologyName: true, startedAt: true } },
      },
    }),
    prisma.frame.count({ where }),
  ]);

  return res.json({
    total,
    events: rows.map((r) => ({
      id: r.id,
      runId: r.runId,
      seq: r.seq,
      tMs: r.tMs,
      phase: r.phase,
      techniqueId: r.techniqueId,
      techniqueName: r.techniqueId ? (TECHNIQUE_BY_ID[r.techniqueId]?.name ?? null) : null,
      toolId: r.toolId,
      disposition: r.disposition,
      decidedBy: r.decidedBy,
      decidedByName: r.decidedBy ? (CONTROL_BY_ID[r.decidedBy as ControlId]?.name ?? r.decidedBy) : null,
      decisionReason: r.decisionReason,
      flaggedBy: r.flaggedBy ? r.flaggedBy.split(',') : [],
      advancedObjective: r.advancedObjective,
      actor: (JSON.parse(r.principal) as { agentId: string; role: string }).agentId,
      role: (JSON.parse(r.principal) as { agentId: string; role: string }).role,
      campaignId: r.run.campaignId,
      profileName: r.run.profileName,
      topologyName: r.run.topologyName,
      runStartedAt: r.run.startedAt,
    })),
  });
});

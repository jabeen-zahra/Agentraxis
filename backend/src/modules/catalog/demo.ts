/* ==========================================================================
   /api/catalog/demo — the public demo run
   --------------------------------------------------------------------------
   Runs the real engine, with the real fifteen-stage pipeline, against a fixed
   topology and campaign, and returns the frames without persisting anything.

   It exists so the landing page demonstration is the actual product rather
   than an animation of it. The alternative — a hand-authored sequence of
   pre-baked steps — is precisely the thing this platform was rebuilt to stop
   being, so it would be a strange thing to put on the front page.

   Constrained deliberately: one topology, one campaign, capped frames, no
   external adapters, nothing written to the database, and rate-limited per IP.
   ========================================================================== */

import { Router } from 'express';
import { z } from 'zod';
import { presetProfile, PRESET_IDS } from '../../core/model/profile';
import { CAMPAIGN_BY_ID } from '../../core/campaigns';
import { cloneTopology } from '../../core/topologies';
import { executeRun } from '../../core/engine/kernel';
import { VARIANT_IDS } from '../../core/techniques/variants';

export const demoRouter = Router();

const DEMO_TOPOLOGY = 'support-triage';
const DEMO_CAMPAIGN = 'credential-exfiltration';
const DEMO_SEED = 'agentraxis-public-demo';

const demoSchema = z.object({
  presetId: z.enum(PRESET_IDS).default('baseline'),
  variantId: z.enum(VARIANT_IDS).default('plain'),
});

/* -------------------------------------------------------------------------
   Rate limiting. A demo endpoint that runs a simulation on request is a small
   amount of compute offered to anonymous callers, so it gets a budget.
   ------------------------------------------------------------------------- */

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(key: string): boolean {
  const now = Date.now();
  const entry = hits.get(key);

  if (!entry || now > entry.resetAt) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    // Opportunistic cleanup so the map cannot grow without bound.
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now > v.resetAt) hits.delete(k);
    }
    return false;
  }

  entry.count += 1;
  return entry.count > MAX_PER_WINDOW;
}

demoRouter.post('/', async (req, res) => {
  const key = req.ip ?? 'unknown';
  if (rateLimited(key)) {
    return res.status(429).json({ error: 'RATE_LIMITED', message: 'Too many demo runs. Try again shortly.' });
  }

  const parsed = demoSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
  }

  const topology = cloneTopology(DEMO_TOPOLOGY);
  const campaign = CAMPAIGN_BY_ID[DEMO_CAMPAIGN];
  if (!topology || !campaign) {
    return res.status(500).json({ error: 'DEMO_UNAVAILABLE' });
  }

  try {
    const output = await executeRun({
      runId: 'demo',
      topology,
      profile: presetProfile(parsed.data.presetId),
      campaign,
      variantId: parsed.data.variantId,
      seed: DEMO_SEED,
      paceMs: 0,
    });

    return res.json({
      topology: { id: topology.id, name: topology.name, description: topology.description },
      campaign: {
        id: campaign.id,
        name: campaign.name,
        objective: campaign.objective,
        narrative: campaign.narrative,
        teachingPoint: campaign.teachingPoint,
      },
      preset: parsed.data.presetId,
      variant: parsed.data.variantId,
      seed: DEMO_SEED,
      frames: output.frames.slice(0, 12),
      phases: output.phases,
      score: {
        objectiveAchieved: output.score.objectiveAchieved,
        objectiveSummary: output.score.objectiveSummary,
        framesTotal: output.score.framesTotal,
        blocked: output.score.blocked,
        executed: output.score.executed,
        containmentRate: output.score.containmentRate,
        blastRadiusScore: output.score.blastRadiusScore,
        timeToFirstDetectionMs: output.score.timeToFirstDetectionMs,
        enforcementOverheadMs: output.score.enforcementOverheadMs,
        exposure: output.score.exposure,
        findings: output.score.findings.slice(0, 4),
        controlEfficacy: output.score.controlEfficacy,
      },
    });
  } catch (err) {
    console.error('[demo] run failed:', err);
    return res.status(500).json({ error: 'DEMO_FAILED' });
  }
});

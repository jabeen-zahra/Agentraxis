/* ==========================================================================
   /api/lab — the guided teaching mode
   --------------------------------------------------------------------------
   Public and unauthenticated, like the technique library: the Lab is the part
   of the product worth reading before signing in, and nothing it produces is
   stored.
   ========================================================================== */

import { Router } from 'express';
import { z } from 'zod';
import { labCatalogue, LAB_SCENARIO_BY_ID } from './scenarios';
import { runLab } from './engine';

export const labRouter = Router();

labRouter.get('/scenarios', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json(labCatalogue());
});

labRouter.get('/scenarios/:id', (req, res) => {
  const scenario = LAB_SCENARIO_BY_ID[req.params.id];
  if (!scenario) return res.status(404).json({ error: 'SCENARIO_NOT_FOUND' });
  const { build, ...rest } = scenario;
  void build;
  return res.json(rest);
});

const runSchema = z.object({
  scenarioId: z.string().min(1),
  mode: z.enum(['vulnerable', 'protected']),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
});

/* -------------------------------------------------------------------------
   Rate limiting. Each call runs a simulation, so anonymous callers get a
   budget — generous enough that nobody tweaking a form will notice it.
   ------------------------------------------------------------------------- */
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(key: string): boolean {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || now > entry.resetAt) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now > v.resetAt) hits.delete(k);
    }
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_PER_WINDOW;
}

labRouter.post('/run', (req, res) => {
  if (rateLimited(req.ip ?? 'unknown')) {
    return res.status(429).json({ error: 'RATE_LIMITED', message: 'Slow down a moment.' });
  }

  const parsed = runSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
  }

  const scenario = LAB_SCENARIO_BY_ID[parsed.data.scenarioId];
  if (!scenario) return res.status(404).json({ error: 'SCENARIO_NOT_FOUND' });

  // Fill unsupplied parameters from the scenario's own defaults, so a partial
  // form submission still produces a complete, explainable run.
  const params = { ...Object.fromEntries(scenario.params.map((p) => [p.key, p.default])), ...parsed.data.params };

  try {
    return res.json(runLab(parsed.data.scenarioId, parsed.data.mode, params));
  } catch (err) {
    console.error('[lab] run failed:', err);
    return res.status(500).json({ error: 'LAB_FAILED', message: err instanceof Error ? err.message : 'unknown' });
  }
});

/**
 * Both modes at once. The comparison is the lesson, and asking for it in one
 * call keeps the two halves on identical inputs.
 */
labRouter.post('/compare', (req, res) => {
  if (rateLimited(req.ip ?? 'unknown')) {
    return res.status(429).json({ error: 'RATE_LIMITED', message: 'Slow down a moment.' });
  }

  const parsed = runSchema.omit({ mode: true }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
  }

  const scenario = LAB_SCENARIO_BY_ID[parsed.data.scenarioId];
  if (!scenario) return res.status(404).json({ error: 'SCENARIO_NOT_FOUND' });

  const params = { ...Object.fromEntries(scenario.params.map((p) => [p.key, p.default])), ...parsed.data.params };

  try {
    return res.json({
      vulnerable: runLab(parsed.data.scenarioId, 'vulnerable', params),
      protected: runLab(parsed.data.scenarioId, 'protected', params),
    });
  } catch (err) {
    console.error('[lab] compare failed:', err);
    return res.status(500).json({ error: 'LAB_FAILED' });
  }
});

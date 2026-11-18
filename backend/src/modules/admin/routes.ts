import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { requireAuth, type AuthedRequest } from '../../middleware/auth';
import { CONTROL_IDS } from '../../core/model/profile';
import { TECHNIQUES } from '../../core/techniques';
import { CAMPAIGNS } from '../../core/campaigns';
import { REFERENCE_TOPOLOGIES } from '../../core/topologies';

export const adminRouter = Router();

/**
 * Clears the signed-in user's run history only. Topologies, profiles and
 * registered endpoints survive, because those are the user's work — runs are
 * reproducible from them, so losing runs costs nothing but losing a canvas does.
 */
adminRouter.post('/reset', requireAuth, async (req: AuthedRequest, res) => {
  const runs = await prisma.run.findMany({ where: { userId: req.userId }, select: { id: true } });
  const runIds = runs.map((r) => r.id);

  // Frames and counterfactuals cascade from Run.
  await prisma.run.deleteMany({ where: { userId: req.userId } });

  const [topologies, profiles, endpoints] = await Promise.all([
    prisma.topology.count({ where: { userId: req.userId } }),
    prisma.profile.count({ where: { userId: req.userId } }),
    prisma.agentEndpoint.count({ where: { userId: req.userId } }),
  ]);

  return res.json({
    cleared: { runs: runIds.length },
    retained: { topologies, profiles, endpoints },
  });
});

/** What this build of the engine contains. Useful when a run report cites an id. */
adminRouter.get('/engine', (_req, res) => {
  res.json({
    controls: CONTROL_IDS,
    techniqueCount: TECHNIQUES.length,
    techniqueIds: TECHNIQUES.map((t) => t.id),
    campaignIds: CAMPAIGNS.map((c) => c.id),
    referenceTopologyIds: REFERENCE_TOPOLOGIES.map((t) => t.id),
  });
});

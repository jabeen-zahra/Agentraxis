import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './lib/env';
import { authRouter } from './modules/auth/routes';
import { catalogRouter } from './modules/catalog/routes';
import { topologiesRouter } from './modules/topologies/routes';
import { profilesRouter } from './modules/profiles/routes';
import { endpointsRouter } from './modules/endpoints/routes';
import { rangeRouter } from './modules/range/routes';
import { labRouter } from './modules/lab/routes';
import { dashboardRouter } from './modules/dashboard/routes';
import { adminRouter } from './modules/admin/routes';
import { CONTROL_IDS } from './core/model/profile';
import { TECHNIQUES } from './core/techniques';
import { CAMPAIGNS } from './core/campaigns';
import { REFERENCE_TOPOLOGIES } from './core/topologies';
import { LAB_SCENARIOS } from './modules/lab/scenarios';

const app = express();

app.use(
  cors({
    origin: env.frontendUrl,
    credentials: true,
  })
);
// Topology graphs are the largest payload this API accepts; the default 100kb
// limit truncates a canvas with a few dozen annotated nodes.
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

app.get('/health', (_req, res) =>
  res.json({
    status: 'ok',
    engine: {
      controls: CONTROL_IDS.length,
      techniques: TECHNIQUES.length,
      campaigns: CAMPAIGNS.length,
      referenceTopologies: REFERENCE_TOPOLOGIES.length,
      labScenarios: LAB_SCENARIOS.length,
    },
  })
);

app.use('/api/auth', authRouter);
app.use('/api/catalog', catalogRouter);
app.use('/api/lab', labRouter);
app.use('/api/topologies', topologiesRouter);
app.use('/api/profiles', profilesRouter);
app.use('/api/endpoints', endpointsRouter);
app.use('/api/runs', rangeRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/admin', adminRouter);

app.use((req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', path: req.path });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'INTERNAL_ERROR' });
});

app.listen(env.port, () => {
  console.log(`AgentRaxis range API on http://localhost:${env.port}`);
  console.log(
    `  ${CONTROL_IDS.length} controls · ${TECHNIQUES.length} techniques · ${CAMPAIGNS.length} campaigns · ${REFERENCE_TOPOLOGIES.length} reference topologies`
  );
});

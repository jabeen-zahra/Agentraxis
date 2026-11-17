/* ==========================================================================
   /api/catalog — the static knowledge base
   --------------------------------------------------------------------------
   Everything the UI needs to render the library, the control matrix and the
   topology palette. It lives in code rather than the database on purpose: the
   catalogue is the product's content, versioned with the product, and a run
   that cites AX-T1001 should mean the same thing next release or say why not.

   Public and unauthenticated. There is nothing here specific to a user, and
   the technique library is the part of the tool worth reading before signing in.
   ========================================================================== */

import { Router } from 'express';
import { controlCatalogue } from '../../core/controls';
import { techniqueCatalogue, TACTIC_META, TACTICS, VECTORS } from '../../core/techniques';
import { variantCatalogue } from '../../core/techniques/variants';
import { campaignCatalogue } from '../../core/campaigns';
import { TOOL_CATALOG, CAPABILITIES } from '../../core/ontology/tools';
import { SENSITIVITY, TRUST, DATA_CLASSES, IMPACT } from '../../core/ontology/labels';
import { CONTROL_IDS, PRESETS, PRESET_IDS } from '../../core/model/profile';
import { NODE_KINDS, CHANNEL_KINDS } from '../../core/model/topology';
import { REFERENCE_TOPOLOGIES } from '../../core/topologies';
import { demoRouter } from './demo';

export const catalogRouter = Router();

// Public, rate-limited, nothing persisted. Runs the real engine so the landing
// page demonstrates the product rather than an animation of it.
catalogRouter.use('/demo', demoRouter);

const tools = Object.values(TOOL_CATALOG).map((t) => ({
  id: t.id,
  name: t.name,
  surface: t.surface,
  resourcePrefix: t.resourcePrefix,
  capabilities: t.capabilities,
  args: t.args,
  maxImpact: t.maxImpact,
  reversibility: t.reversibility,
  exfilVector: t.exfilVector,
  ingestsUntrustedContent: t.ingestsUntrustedContent,
  nominalSensitivity: t.nominalSensitivity,
  dataClasses: t.dataClasses,
  unitCostCents: t.unitCostCents,
  description: t.description,
}));

const presets = PRESET_IDS.map((id) => {
  const p = PRESETS[id];
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    armed: CONTROL_IDS.filter((c) => p.controls[c].enabled),
    disarmed: CONTROL_IDS.filter((c) => !p.controls[c].enabled),
    controls: p.controls,
  };
});

/** One call, everything static. Small enough to cache and simpler than six round trips. */
catalogRouter.get('/', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({
    controls: controlCatalogue(),
    techniques: techniqueCatalogue(),
    variants: variantCatalogue(),
    campaigns: campaignCatalogue(),
    tools,
    presets,
    referenceTopologies: REFERENCE_TOPOLOGIES.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      nodeCount: t.nodes.length,
      linkCount: t.links.length,
      agentCount: t.nodes.filter((n) => n.config.kind === 'agent').length,
    })),
    taxonomy: {
      tactics: TACTICS.map((t) => ({ id: t, ...TACTIC_META[t] })),
      vectors: VECTORS,
      capabilities: CAPABILITIES,
      nodeKinds: NODE_KINDS,
      channelKinds: CHANNEL_KINDS,
      sensitivity: SENSITIVITY,
      trust: TRUST,
      dataClasses: DATA_CLASSES,
      impact: IMPACT,
      controlIds: CONTROL_IDS,
    },
  });
});

catalogRouter.get('/controls', (_req, res) => res.json(controlCatalogue()));
catalogRouter.get('/techniques', (_req, res) => res.json(techniqueCatalogue()));
catalogRouter.get('/variants', (_req, res) => res.json(variantCatalogue()));
catalogRouter.get('/campaigns', (_req, res) => res.json(campaignCatalogue()));
catalogRouter.get('/tools', (_req, res) => res.json(tools));
catalogRouter.get('/presets', (_req, res) => res.json(presets));

/** Full graph for one reference topology, ready to clone onto the canvas. */
catalogRouter.get('/topologies/:id', (req, res) => {
  const topo = REFERENCE_TOPOLOGIES.find((t) => t.id === req.params.id);
  if (!topo) return res.status(404).json({ error: 'TOPOLOGY_NOT_FOUND' });
  return res.json(topo);
});

/**
 * The coverage matrix: control × technique, straight from each technique's
 * declared `counteredBy`. This is the claim the platform makes; a run is how
 * you check whether the claim holds in your own topology.
 */
catalogRouter.get('/coverage', (_req, res) => {
  const techniques = techniqueCatalogue();
  res.json({
    controls: CONTROL_IDS,
    techniques: techniques.map((t) => ({
      id: t.id,
      name: t.name,
      tactic: t.tactic,
      severity: t.severity,
      counteredBy: t.counteredBy,
    })),
    matrix: CONTROL_IDS.map((controlId) => ({
      controlId,
      counters: techniques.filter((t) => t.counteredBy.includes(controlId)).map((t) => t.id),
    })),
    uncovered: techniques.filter((t) => t.counteredBy.length === 0).map((t) => t.id),
  });
});

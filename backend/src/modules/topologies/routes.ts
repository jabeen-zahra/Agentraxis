/* ==========================================================================
   /api/topologies — the canvas, persisted
   ========================================================================== */

import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { requireAuth, type AuthedRequest } from '../../middleware/auth';
import { lintTopology, type Topology } from '../../core/model/topology';
import { getTool } from '../../core/ontology/tools';
import { cloneTopology, REFERENCE_TOPOLOGIES } from '../../core/topologies';
import { resolveTargets } from '../../core/engine/kernel';

export const topologiesRouter = Router();

const nodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  x: z.number(),
  y: z.number(),
  config: z.object({ kind: z.string() }).passthrough(),
  notes: z.string().optional(),
});

const linkSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  channel: z.string().min(1),
  mediated: z.boolean(),
  label: z.string().optional(),
});

const graphSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  description: z.string().max(2000),
  nodes: z.array(nodeSchema).max(120),
  links: z.array(linkSchema).max(400),
  version: z.number().int(),
});

const toolCaps = (id: string) => getTool(id)?.capabilities ?? [];

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'topology'
  );
}

/** Structural integrity, checked before anything is stored. */
function validateGraph(graph: Topology): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const n of graph.nodes) {
    if (ids.has(n.id)) problems.push(`duplicate node id "${n.id}"`);
    ids.add(n.id);
  }
  for (const l of graph.links) {
    if (!ids.has(l.from)) problems.push(`link ${l.id} references unknown node "${l.from}"`);
    if (!ids.has(l.to)) problems.push(`link ${l.id} references unknown node "${l.to}"`);
  }
  if (!graph.nodes.some((n) => n.config.kind === 'agent')) {
    problems.push('a topology needs at least one agent node — there is nothing to test otherwise');
  }
  for (const n of graph.nodes) {
    if (n.config.kind !== 'agent') continue;
    const cfg = n.config as { tools?: string[] };
    for (const t of cfg.tools ?? []) {
      if (!getTool(t)) problems.push(`node "${n.id}" holds unknown tool "${t}"`);
    }
  }
  return problems;
}

/* ------------------------------------------------------------------- list */

topologiesRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const rows = await prisma.topology.findMany({
    where: { userId: req.userId },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      clonedFrom: true,
      version: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return res.json({
    saved: rows,
    templates: REFERENCE_TOPOLOGIES.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      nodeCount: t.nodes.length,
      linkCount: t.links.length,
      findingCount: lintTopology(t, toolCaps).length,
    })),
  });
});

/* -------------------------------------------------------------- read one */

topologiesRouter.get('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const row = await prisma.topology.findFirst({
    where: { id: req.params.id, OR: [{ userId: req.userId ?? null }, { isTemplate: true }] },
  });
  if (!row) return res.status(404).json({ error: 'TOPOLOGY_NOT_FOUND' });

  const graph = JSON.parse(row.graph) as Topology;
  const targets = resolveTargets(graph);

  return res.json({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    clonedFrom: row.clonedFrom,
    graph,
    findings: lintTopology(graph, toolCaps),
    agents: graph.nodes.filter((n) => n.config.kind === 'agent').map((n) => ({ id: n.id, label: n.label })),
    resolvedTargets: targets
      ? {
          agentNodeId: targets.agent.id,
          poisonedItem: targets.poisonedItem ?? null,
          dataset: targets.dataset ?? null,
          secretKey: targets.secretKey ?? null,
          sink: targets.sink ?? null,
        }
      : null,
    updatedAt: row.updatedAt,
  });
});

/* --------------------------------------------------------------- create */

const createSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(2000).optional(),
  /** Clone a shipped reference topology. */
  fromTemplate: z.string().optional(),
  graph: graphSchema.optional(),
});

topologiesRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });

  let graph: Topology;
  let clonedFrom: string | null = null;

  if (parsed.data.fromTemplate) {
    const template = cloneTopology(parsed.data.fromTemplate);
    if (!template) return res.status(404).json({ error: 'TEMPLATE_NOT_FOUND' });
    graph = template;
    clonedFrom = parsed.data.fromTemplate;
  } else if (parsed.data.graph) {
    graph = parsed.data.graph as unknown as Topology;
  } else {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Provide fromTemplate or graph.' });
  }

  const name = parsed.data.name ?? graph.name;
  graph.name = name;
  if (parsed.data.description) graph.description = parsed.data.description;

  const problems = validateGraph(graph);
  if (problems.length > 0) return res.status(400).json({ error: 'INVALID_TOPOLOGY', problems });

  // A slug collides when the same template is cloned twice; suffix rather than fail.
  const base = slugify(name);
  let slug = base;
  for (let i = 2; await prisma.topology.findFirst({ where: { userId: req.userId, slug } }); i++) {
    slug = `${base}-${i}`;
  }
  graph.id = slug;

  const row = await prisma.topology.create({
    data: {
      userId: req.userId,
      slug,
      name,
      description: graph.description,
      graph: JSON.stringify(graph),
      clonedFrom,
      version: graph.version ?? 2,
    },
  });

  return res.status(201).json({ id: row.id, slug: row.slug, name: row.name, findings: lintTopology(graph, toolCaps) });
});

/* --------------------------------------------------------------- update */

topologiesRouter.put('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const existing = await prisma.topology.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!existing) return res.status(404).json({ error: 'TOPOLOGY_NOT_FOUND' });

  const parsed = graphSchema.safeParse(req.body?.graph);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });

  const graph = parsed.data as unknown as Topology;
  const problems = validateGraph(graph);
  if (problems.length > 0) return res.status(400).json({ error: 'INVALID_TOPOLOGY', problems });

  const row = await prisma.topology.update({
    where: { id: existing.id },
    data: {
      name: graph.name,
      description: graph.description,
      graph: JSON.stringify(graph),
    },
  });

  return res.json({ id: row.id, name: row.name, updatedAt: row.updatedAt, findings: lintTopology(graph, toolCaps) });
});

/* ----------------------------------------------------------------- lint */

/** Lint a graph without storing it — the canvas calls this as you edit. */
topologiesRouter.post('/lint', requireAuth, (req: AuthedRequest, res) => {
  const parsed = graphSchema.safeParse(req.body?.graph);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });

  const graph = parsed.data as unknown as Topology;
  const problems = validateGraph(graph);
  return res.json({
    structural: problems,
    findings: problems.length === 0 ? lintTopology(graph, toolCaps) : [],
  });
});

/* --------------------------------------------------------------- delete */

topologiesRouter.delete('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const existing = await prisma.topology.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!existing) return res.status(404).json({ error: 'TOPOLOGY_NOT_FOUND' });
  await prisma.topology.delete({ where: { id: existing.id } });
  return res.status(204).end();
});

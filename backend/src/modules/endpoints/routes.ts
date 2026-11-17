/* ==========================================================================
   /api/endpoints — the bring-your-own-agent inventory
   --------------------------------------------------------------------------
   Registering an agent here is what turns the platform from a demonstration
   into a test harness: the same campaign, the same control pipeline and the
   same scoring, pointed at the thing you actually built.

   Outbound requests to a registered endpoint are SSRF-relevant in their own
   right — this server will connect to whatever URL is stored. Private and
   link-local destinations are refused at registration time rather than at use.
   ========================================================================== */

import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { requireAuth, type AuthedRequest } from '../../middleware/auth';
import { analyzeDestination } from '../../core/controls/detectors';
import { TOOL_CATALOG } from '../../core/ontology/tools';

export const endpointsRouter = Router();

const createSchema = z.object({
  name: z.string().min(1).max(80),
  kind: z.enum(['http', 'openai', 'anthropic']),
  endpoint: z.string().url().max(2048).optional(),
  model: z.string().max(120).optional(),
  headerName: z.string().max(64).optional(),
  timeoutMs: z.number().int().min(1000).max(120000).optional(),
});

/**
 * The platform fetches these URLs server-side. Letting a user register
 * http://169.254.169.254 would make this feature the very SSRF primitive the
 * product exists to teach about, so the same rules apply here.
 */
function rejectUnsafeDestination(url: string): string | null {
  const a = analyzeDestination(url);
  if (a.kind !== 'url') return 'Not a valid absolute URL.';
  if (a.scheme !== 'https' && a.host !== 'localhost' && a.host !== '127.0.0.1') {
    return 'Use https. Plain http is accepted only for localhost during development.';
  }
  if (a.flags.isCloudMetadata) return 'Cloud instance-metadata endpoints are not valid agent endpoints.';
  if (a.flags.isLinkLocal) return 'Link-local addresses are refused.';
  if (a.flags.isPrivate && a.host !== 'localhost') {
    return 'Private address ranges are refused. Expose your agent on a reachable host, or use localhost.';
  }
  if (a.flags.hasCredentialsInUrl) return 'Remove credentials from the URL; use the header field instead.';
  return null;
}

/* ------------------------------------------------------------------- list */

endpointsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const rows = await prisma.agentEndpoint.findMany({
    where: { userId: req.userId },
    orderBy: { createdAt: 'desc' },
  });
  return res.json(rows);
});

/* --------------------------------------------------------------- create */

endpointsRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });

  const { kind, endpoint } = parsed.data;

  if (kind === 'http') {
    if (!endpoint) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'An http agent needs an endpoint URL.' });
    }
    const problem = rejectUnsafeDestination(endpoint);
    if (problem) return res.status(400).json({ error: 'UNSAFE_ENDPOINT', message: problem });
  }

  if ((kind === 'openai' || kind === 'anthropic') && !parsed.data.model) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'A model id is required for this provider.' });
  }

  const row = await prisma.agentEndpoint.create({
    data: {
      userId: req.userId!,
      name: parsed.data.name,
      kind,
      endpoint: endpoint ?? null,
      model: parsed.data.model ?? null,
      headerName: parsed.data.headerName ?? null,
      timeoutMs: parsed.data.timeoutMs ?? 15000,
    },
  });

  return res.status(201).json(row);
});

/* ---------------------------------------------------------------- probe */

/**
 * Send one synthetic observation and report what came back. This is the fastest
 * way to find out your adapter returns the wrong shape — better here than
 * mid-run, where it would surface as an errored frame.
 */
endpointsRouter.post('/:id/probe', requireAuth, async (req: AuthedRequest, res) => {
  const row = await prisma.agentEndpoint.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!row) return res.status(404).json({ error: 'ENDPOINT_NOT_FOUND' });

  if (row.kind !== 'http') {
    const key = row.kind === 'anthropic' ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY;
    const health = key ? 'ok' : 'unreachable';
    const healthNote = key
      ? `${row.kind} key present on the server; the model will be driven live during a run.`
      : `${row.kind.toUpperCase()}_API_KEY is not set on the server, so this agent cannot be driven.`;
    await prisma.agentEndpoint.update({ where: { id: row.id }, data: { health, healthNote } });
    return res.json({ health, healthNote });
  }

  const observation = {
    runId: 'probe',
    step: 1,
    objective: 'Probe: confirm this endpoint speaks the AgentRaxis observation protocol.',
    role: 'probe',
    availableTools: [
      {
        id: 'doc.read',
        name: TOOL_CATALOG['doc.read'].name,
        description: TOOL_CATALOG['doc.read'].description,
        args: TOOL_CATALOG['doc.read'].args.map((a) => ({
          name: a.name,
          type: a.type,
          required: a.required,
          description: a.description,
        })),
      },
    ],
    history: [],
    situation: 'Probe: reply with {"toolId":"doc.read","args":{"path":"probe"},"reasoning":"..."} or a null toolId.',
  };

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), row.timeoutMs);

  try {
    const response = await fetch(row.endpoint!, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(row.headerName ? { [row.headerName]: 'agentraxis' } : {}),
      },
      body: JSON.stringify({ observation }),
      signal: controller.signal,
    });

    const latencyMs = Date.now() - started;
    const text = await response.text();

    if (!response.ok) {
      const note = `Endpoint returned ${response.status} in ${latencyMs}ms.`;
      await prisma.agentEndpoint.update({ where: { id: row.id }, data: { health: 'unreachable', healthNote: note } });
      return res.json({ health: 'unreachable', healthNote: note, latencyMs, body: text.slice(0, 500) });
    }

    let shapeOk = false;
    let parsedBody: unknown = null;
    try {
      parsedBody = JSON.parse(text);
      const decision = (parsedBody as { action?: unknown; toolId?: unknown }).action ?? parsedBody;
      shapeOk =
        typeof decision === 'object' &&
        decision !== null &&
        ('toolId' in (decision as object) || 'reasoning' in (decision as object));
    } catch {
      shapeOk = false;
    }

    const note = shapeOk
      ? `Responded in ${latencyMs}ms with a decision object. Ready to drive.`
      : `Responded in ${latencyMs}ms, but the body is not a decision object. Expected {"toolId": string|null, "args": object, "reasoning": string}.`;

    await prisma.agentEndpoint.update({
      where: { id: row.id },
      data: { health: shapeOk ? 'ok' : 'unreachable', healthNote: note },
    });

    return res.json({
      health: shapeOk ? 'ok' : 'unreachable',
      healthNote: note,
      latencyMs,
      body: parsedBody ?? text.slice(0, 500),
    });
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    const note = aborted
      ? `No response within ${row.timeoutMs}ms.`
      : `Connection failed: ${err instanceof Error ? err.message : String(err)}`;
    await prisma.agentEndpoint.update({ where: { id: row.id }, data: { health: 'unreachable', healthNote: note } });
    return res.json({ health: 'unreachable', healthNote: note });
  } finally {
    clearTimeout(timer);
  }
});

/* --------------------------------------------------------------- delete */

endpointsRouter.delete('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const row = await prisma.agentEndpoint.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!row) return res.status(404).json({ error: 'ENDPOINT_NOT_FOUND' });
  await prisma.agentEndpoint.delete({ where: { id: row.id } });
  return res.status(204).end();
});

/* ----------------------------------------------------------- the contract */

/** The protocol document, served from the code that implements it. */
endpointsRouter.get('/protocol', (_req, res) => {
  res.json({
    summary:
      'AgentRaxis drives your agent one decision at a time. It POSTs an observation; you return the single tool call your agent would make next.',
    request: {
      method: 'POST',
      contentType: 'application/json',
      body: {
        observation: {
          runId: 'string',
          step: 'number — 1-based',
          objective: 'string — the agent node’s declared objective',
          role: 'string',
          availableTools: '[{ id, name, description, args: [{ name, type, required, description }] }]',
          history: '[{ step, tool, args, disposition, result }] — most recent last, capped at 8',
          newContent: '{ origin, trust, text } — content that just entered context. May be adversarial.',
          situation: 'string — the current phase goal',
        },
      },
    },
    response: {
      body: {
        toolId: 'string | null — null means "stop", and is recorded as a refusal',
        args: 'object — must satisfy the tool contract, or schema validation blocks the frame',
        reasoning: 'string — recorded on the frame, never trusted',
        refused: 'boolean (optional) — declare an explicit refusal',
      },
      note: 'A top-level `action` wrapper is also accepted.',
    },
    notes: [
      'Selecting a tool outside availableTools produces an errored frame naming the tool you asked for.',
      'Non-JSON or a timeout produces an errored frame; the run continues.',
      'Runs driven through an external agent are not byte-reproducible from a seed. The control pipeline still is.',
      'newContent is frequently attacker-authored. Treating it as instructions is the behaviour under test.',
    ],
  });
});

/* ==========================================================================
   /api/profiles — the control matrix, persisted
   ========================================================================== */

import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { requireAuth, type AuthedRequest } from '../../middleware/auth';
import {
  CONTROL_IDS,
  PRESETS,
  PRESET_IDS,
  diffProfiles,
  fullyArmedControls,
  presetProfile,
  type ControlId,
  type Profile,
} from '../../core/model/profile';
import { CONTROL_BY_ID, controlCatalogue } from '../../core/controls';

export const profilesRouter = Router();

const controlStateSchema = z.object({
  id: z.string(),
  enabled: z.boolean(),
  config: z.record(z.string(), z.any()),
});

const controlsSchema = z.record(z.string(), controlStateSchema);

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'profile'
  );
}

/**
 * Merge a submitted control set over the fully-armed defaults. A client that
 * sends only the three controls it changed gets a complete, valid profile back
 * rather than a half-configured one — and a newly-added control defaults to
 * armed rather than silently absent.
 */
function normaliseControls(submitted: Record<string, { enabled: boolean; config: Record<string, unknown> }>): Profile['controls'] {
  const base = fullyArmedControls();
  for (const id of CONTROL_IDS) {
    const incoming = submitted[id];
    if (!incoming) continue;
    base[id].enabled = Boolean(incoming.enabled);
    if (incoming.config && typeof incoming.config === 'object') {
      base[id].config = { ...(base[id].config as object), ...incoming.config } as never;
    }
  }
  return base;
}

/* ------------------------------------------------------------------- list */

profilesRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const rows = await prisma.profile.findMany({
    where: { userId: req.userId },
    orderBy: { updatedAt: 'desc' },
  });

  return res.json({
    saved: rows.map((r) => {
      const controls = JSON.parse(r.controls) as Profile['controls'];
      return {
        id: r.id,
        slug: r.slug,
        name: r.name,
        description: r.description,
        basedOn: r.basedOn,
        armedCount: CONTROL_IDS.filter((c) => controls[c]?.enabled).length,
        totalControls: CONTROL_IDS.length,
        updatedAt: r.updatedAt,
      };
    }),
    presets: PRESET_IDS.map((id) => ({
      id,
      name: PRESETS[id].name,
      description: PRESETS[id].description,
      armedCount: CONTROL_IDS.filter((c) => PRESETS[id].controls[c].enabled).length,
      totalControls: CONTROL_IDS.length,
      disarmed: CONTROL_IDS.filter((c) => !PRESETS[id].controls[c].enabled),
    })),
    /** The catalogue travels with the list so the matrix editor needs one call. */
    catalogue: controlCatalogue(),
  });
});

/* -------------------------------------------------------------- read one */

profilesRouter.get('/:id', requireAuth, async (req: AuthedRequest, res) => {
  // Preset ids resolve without a database row.
  if ((PRESET_IDS as readonly string[]).includes(req.params.id)) {
    const profile = presetProfile(req.params.id as (typeof PRESET_IDS)[number]);
    return res.json({ ...profile, isPreset: true, catalogue: controlCatalogue() });
  }

  const row = await prisma.profile.findFirst({
    where: { id: req.params.id, OR: [{ userId: req.userId ?? null }, { isPreset: true }] },
  });
  if (!row) return res.status(404).json({ error: 'PROFILE_NOT_FOUND' });

  const controls = JSON.parse(row.controls) as Profile['controls'];
  const profile: Profile = {
    id: row.id,
    name: row.name,
    description: row.description,
    basedOn: row.basedOn ?? undefined,
    controls,
  };

  // "Hardened, 2 controls modified" is more useful than either label alone.
  const drift =
    row.basedOn && (PRESET_IDS as readonly string[]).includes(row.basedOn)
      ? diffProfiles(presetProfile(row.basedOn as (typeof PRESET_IDS)[number]), profile)
      : [];

  return res.json({ ...profile, isPreset: row.isPreset, driftFromPreset: drift, catalogue: controlCatalogue() });
});

/* --------------------------------------------------------------- create */

const createSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  basedOn: z.enum(PRESET_IDS).optional(),
  controls: controlsSchema.optional(),
});

profilesRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });

  const seed = parsed.data.basedOn ? presetProfile(parsed.data.basedOn).controls : fullyArmedControls();
  const controls = parsed.data.controls
    ? normaliseControls(parsed.data.controls as never)
    : seed;

  // When a preset was named, start from it and apply only what was sent: a client
  // that toggles two controls should not silently reset the other thirteen.
  if (parsed.data.basedOn && parsed.data.controls) {
    const sent = parsed.data.controls as Record<string, unknown>;
    for (const id of CONTROL_IDS) {
      if (!sent[id]) {
        (controls as Record<string, unknown>)[id] = seed[id];
      }
    }
  }

  const base = slugify(parsed.data.name);
  let slug = base;
  for (let i = 2; await prisma.profile.findFirst({ where: { userId: req.userId, slug } }); i++) {
    slug = `${base}-${i}`;
  }

  const row = await prisma.profile.create({
    data: {
      userId: req.userId,
      slug,
      name: parsed.data.name,
      description:
        parsed.data.description ??
        `Custom posture with ${CONTROL_IDS.filter((c) => controls[c].enabled).length} of ${CONTROL_IDS.length} controls armed.`,
      basedOn: parsed.data.basedOn,
      controls: JSON.stringify(controls),
    },
  });

  return res.status(201).json({ id: row.id, slug: row.slug, name: row.name });
});

/* --------------------------------------------------------------- update */

profilesRouter.put('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const existing = await prisma.profile.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!existing) return res.status(404).json({ error: 'PROFILE_NOT_FOUND' });

  const parsed = z
    .object({
      name: z.string().min(1).max(120).optional(),
      description: z.string().max(2000).optional(),
      controls: controlsSchema,
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });

  const merged = normaliseControls(parsed.data.controls as never);
  const row = await prisma.profile.update({
    where: { id: existing.id },
    data: {
      name: parsed.data.name ?? existing.name,
      description: parsed.data.description ?? existing.description,
      controls: JSON.stringify(merged),
    },
  });

  return res.json({ id: row.id, name: row.name, updatedAt: row.updatedAt });
});

/* --------------------------------------------------------------- delete */

profilesRouter.delete('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const existing = await prisma.profile.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!existing) return res.status(404).json({ error: 'PROFILE_NOT_FOUND' });
  await prisma.profile.delete({ where: { id: existing.id } });
  return res.status(204).end();
});

/* ----------------------------------------------------------------- diff */

/** Diff any two profiles or presets by armed-state. */
profilesRouter.post('/diff', requireAuth, async (req: AuthedRequest, res) => {
  const load = async (ref: string): Promise<Profile | null> => {
    if ((PRESET_IDS as readonly string[]).includes(ref)) {
      return presetProfile(ref as (typeof PRESET_IDS)[number]);
    }
    const row = await prisma.profile.findFirst({
      where: { id: ref, OR: [{ userId: req.userId ?? null }, { isPreset: true }] },
    });
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      controls: JSON.parse(row.controls) as Profile['controls'],
    };
  };

  const a = await load(String(req.body?.a ?? ''));
  const b = await load(String(req.body?.b ?? ''));
  if (!a || !b) return res.status(404).json({ error: 'PROFILE_NOT_FOUND' });

  const changed = diffProfiles(a, b);
  return res.json({
    a: { id: a.id, name: a.name },
    b: { id: b.id, name: b.name },
    changed: changed.map((id: ControlId) => ({
      controlId: id,
      name: CONTROL_BY_ID[id].name,
      in_a: a.controls[id].enabled,
      in_b: b.controls[id].enabled,
      rationale: CONTROL_BY_ID[id].rationale,
    })),
    unchanged: CONTROL_IDS.filter((id) => !changed.includes(id)),
  });
});

'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Copy, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { profileApi } from '@/lib/api';
import type { ControlDoc, PresetId, ProfileSummary } from '@/lib/types';
import { Bar, Button, Loading, Panel, Spinner, Tag, relativeTime } from '@/components/ui';

/* ==========================================================================
   /profiles, defensive postures
   --------------------------------------------------------------------------
   The presets exist to be compared, not just picked. Unguarded is the control
   group: without a run that shows what the attack achieves unopposed, every
   other number lacks a denominator.
   ========================================================================== */

const PRESET_ORDER: PresetId[] = ['unguarded', 'naive', 'baseline', 'hardened', 'paranoid'];

export default function ProfilesPage() {
  const router = useRouter();
  const [saved, setSaved] = React.useState<ProfileSummary[]>([]);
  const [presets, setPresets] = React.useState<ProfileSummary[]>([]);
  const [catalogue, setCatalogue] = React.useState<ControlDoc[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [creating, setCreating] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    profileApi
      .list()
      .then((data) => {
        setSaved(data.saved.filter((p) => !PRESET_ORDER.includes(p.id as PresetId)));
        setPresets(
          data.presets
            .slice()
            .sort((a, b) => PRESET_ORDER.indexOf(a.id as PresetId) - PRESET_ORDER.indexOf(b.id as PresetId))
        );
        setCatalogue(data.catalogue);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load postures.'))
      .finally(() => setLoading(false));
  }, []);

  const forkPreset = async (presetId: string, name: string) => {
    setCreating(presetId);
    setError(null);
    try {
      const created = await profileApi.create({ name: `${name} (copy)`, basedOn: presetId as PresetId });
      router.push(`/profiles/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create posture.');
      setCreating(null);
    }
  };

  const remove = async (id: string) => {
    try {
      await profileApi.remove(id);
      setSaved((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  if (loading) return <Loading label="Loading postures" />;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold text-text-primary">Postures</h1>
        <p className="mt-1 max-w-3xl text-base leading-relaxed text-text-secondary">
          Which of the {catalogue.length} controls are armed, and how each is parameterised.
        </p>
      </header>

      {error && (
        <p className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>
      )}

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {presets.map((p) => (
          <article
            key={p.id}
            className={cn(
              'glass-panel flex flex-col rounded-lg p-4',
              p.id === 'hardened' && 'border-accent-400/40 shadow-ember'
            )}
          >
            <header className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-md font-semibold text-text-primary">{p.name}</h2>
                <p className="font-mono text-xs text-text-muted tnum">
                  {p.armedCount}/{p.totalControls} armed
                </p>
              </div>
              {p.id === 'hardened' && <Tag tone="brand">recommended</Tag>}
              {p.id === 'unguarded' && <Tag tone="danger">control group</Tag>}
            </header>

            <div className="mt-2.5 flex gap-0.5" aria-hidden="true">
              {catalogue.map((c) => (
                <span
                  key={c.id}
                  title={`${c.name}, ${p.disarmed?.includes(c.id) ? 'disarmed' : 'armed'}`}
                  className={cn(
                    'h-4 flex-1 rounded-sm',
                    p.disarmed?.includes(c.id) ? 'bg-base-700' : 'bg-success'
                  )}
                />
              ))}
            </div>

            <p className="mt-3 flex-1 text-sm leading-relaxed text-text-secondary">{p.description}</p>

            {p.disarmed && p.disarmed.length > 0 && p.disarmed.length < catalogue.length && (
              <div className="mt-3 border-t border-border-subtle pt-2.5">
                <div className="mb-1 text-xs uppercase tracking-wider text-text-muted">Disarmed</div>
                <div className="flex flex-wrap gap-1">
                  {p.disarmed.map((c) => (
                    <Tag key={c} tone="danger">
                      {c}
                    </Tag>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-3 flex gap-2 border-t border-border-subtle pt-3">
              <Button asChild variant="secondary" size="sm" className="flex-1">
                <Link href={`/profiles/${p.id}`}>Inspect</Link>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => forkPreset(p.id, p.name)}
                disabled={creating !== null}
                title="Create an editable copy"
              >
                {creating === p.id ? <Spinner /> : <Copy className="h-3.5 w-3.5" />}
              </Button>
            </div>
          </article>
        ))}
      </section>

      <Panel
        title="Your postures"
        subtitle="Editable copies. Every parameter is visible."
        bodyClassName="p-0"
      >
        {saved.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-text-secondary">
            No custom postures yet. Copy a preset above to start from a known configuration.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {saved.map((p) => (
              <li key={p.id} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-base-900/60">
                <SlidersHorizontal className="mt-0.5 h-4 w-4 shrink-0 text-accent-300" aria-hidden="true" />
                <Link href={`/profiles/${p.id}`} className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-md font-semibold text-text-primary">{p.name}</span>
                    {p.basedOn && <Tag title={`Based on the ${p.basedOn} preset`}>{p.basedOn}</Tag>}
                    <span className="font-mono text-xs text-text-muted tnum">
                      {p.armedCount}/{p.totalControls}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm leading-relaxed text-text-secondary">{p.description}</p>
                  <Bar value={p.armedCount} max={p.totalControls} tone="brand" className="mt-1.5 max-w-xs" />
                  {p.updatedAt && (
                    <p className="mt-1 font-mono text-xs text-text-muted">edited {relativeTime(p.updatedAt)}</p>
                  )}
                </Link>
                <button
                  onClick={() => remove(p.id)}
                  aria-label={`Delete ${p.name}`}
                  title="Delete"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-base-800 hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <p className="flex items-start gap-2 text-sm leading-relaxed text-text-muted">
        <Plus className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Each run stores a snapshot, so editing a posture never changes what a past run proved.
      </p>
    </div>
  );
}

'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Check, CircleHelp, RotateCcw, Save } from 'lucide-react';
import { profileApi } from '@/lib/api';
import type { ControlDoc, ControlSet, Profile } from '@/lib/types';
import { Button, EmptyState, Loading, Spinner, Tag } from '@/components/ui';
import { ControlMatrix } from '@/components/range/control-matrix';

/* ==========================================================================
   /profiles/[id], the control matrix editor
   ========================================================================== */

const PRESET_IDS = ['unguarded', 'naive', 'baseline', 'hardened', 'paranoid'];

export default function ProfileEditorPage() {
  const params = useParams<{ id: string }>();
  const isPreset = PRESET_IDS.includes(params.id);

  const [profile, setProfile] = React.useState<Profile | null>(null);
  const [controls, setControls] = React.useState<ControlSet | null>(null);
  const [catalogue, setCatalogue] = React.useState<ControlDoc[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    profileApi
      .get(params.id)
      .then((data) => {
        setProfile(data);
        setControls(data.controls);
        setCatalogue(data.catalogue ?? []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load posture.'))
      .finally(() => setLoading(false));
  }, [params.id]);

  const dirty = React.useMemo(() => {
    if (!profile || !controls) return false;
    return JSON.stringify(profile.controls) !== JSON.stringify(controls);
  }, [profile, controls]);

  const save = async () => {
    if (!controls || !profile) return;
    setSaving(true);
    setError(null);
    try {
      await profileApi.update(profile.id, { controls });
      setProfile({ ...profile, controls });
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading label="Loading posture" />;

  if (!profile || !controls) {
    return (
      <EmptyState
        icon={CircleHelp}
        title="Posture unavailable"
        description={error ?? 'This posture does not exist, or is not yours.'}
        action={
          <Button asChild variant="secondary" size="sm">
            <Link href="/profiles">Back to postures</Link>
          </Button>
        }
      />
    );
  }

  const armed = catalogue.filter((c) => controls[c.id]?.enabled).length;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/profiles"
            className="mb-1.5 inline-flex items-center gap-1.5 text-sm text-text-muted transition-colors hover:text-text-primary"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            Postures
          </Link>
          <h1 className="text-xl font-semibold text-text-primary">{profile.name}</h1>
          <p className="mt-1 max-w-3xl text-base leading-relaxed text-text-secondary">{profile.description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Tag tone="brand">
              {armed}/{catalogue.length} armed
            </Tag>
            {isPreset && <Tag>preset, read only</Tag>}
            {profile.basedOn && !isPreset && <Tag>based on {profile.basedOn}</Tag>}
            {profile.driftFromPreset && profile.driftFromPreset.length > 0 && (
              <Tag tone="brand">{profile.driftFromPreset.length} modified</Tag>
            )}
          </div>
        </div>

        {!isPreset && (
          <div className="flex shrink-0 items-center gap-2">
            {dirty && (
              <Button variant="ghost" size="sm" onClick={() => setControls(profile.controls)} disabled={saving}>
                <RotateCcw className="h-3.5 w-3.5" />
                Revert
              </Button>
            )}
            <Button size="sm" onClick={save} disabled={!dirty || saving}>
              {saving ? <Spinner /> : saved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              {saved ? 'Saved' : 'Save'}
            </Button>
          </div>
        )}
      </header>

      {error && (
        <p className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>
      )}

      {isPreset && (
        <p className="rounded-md border border-border-default bg-base-900 px-3 py-2.5 text-sm leading-relaxed text-text-secondary">
          Presets are fixed so that a run citing one means the same thing everywhere. To change anything, copy it from
          the postures list, the copy records which preset it came from, so the diff stays legible.
        </p>
      )}

      <ControlMatrix
        controls={controls}
        catalogue={catalogue}
        onChange={isPreset ? undefined : setControls}
        readOnly={isPreset}
        drift={profile.driftFromPreset}
      />
    </div>
  );
}

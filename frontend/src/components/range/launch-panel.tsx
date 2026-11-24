'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Bot, Check, Dices, Play, Shuffle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { agentApi, catalogApi, profileApi, runApi } from '@/lib/api';
import type {
  AgentEndpoint,
  ApplicabilityReport,
  CampaignDoc,
  Catalog,
  PresetId,
  ProfileSummary,
  VariantDoc,
} from '@/lib/types';
import { Button, Panel, Spinner, Tag, ImpactChip } from '@/components/ui';
import { useAsyncResource } from '@/lib/hooks/use-async-resource';

/* ==========================================================================
   Launch panel
   --------------------------------------------------------------------------
   Four choices, in the order they matter:

     campaign, what the adversary is trying to achieve
     posture, which controls are armed
     variant, how hard the payload is to detect
     agent, whose agent is making the decisions

   Before anything runs, the panel reports which techniques in the chosen
   campaign are even *possible* against this topology. A technique that cannot
   run here is not a gap in the tool, it is a property of the architecture, and
   saying so up front is half the value.
   ========================================================================== */

export interface LaunchPanelProps {
  topologyId?: string;
  topologyRef?: string;
  topologyName: string;
  agents: Array<{ id: string; label: string }>;
  /** Campaign to preselect, e.g. the one recommended for this topology. */
  defaultCampaignId?: string;
  className?: string;
}

export function LaunchPanel({
  topologyId,
  topologyRef,
  topologyName,
  agents,
  defaultCampaignId,
  className,
}: LaunchPanelProps) {
  const router = useRouter();

  const [catalog, setCatalog] = React.useState<Catalog | null>(null);
  const [profiles, setProfiles] = React.useState<ProfileSummary[]>([]);
  const [endpoints, setEndpoints] = React.useState<AgentEndpoint[]>([]);

  const [campaignId, setCampaignId] = React.useState(defaultCampaignId ?? '');
  const [posture, setPosture] = React.useState<string>('baseline');
  const [variantChoice, setVariantChoice] = React.useState<string>('');
  const [agentNodeId, setAgentNodeId] = React.useState(agents[0]?.id ?? '');
  const [endpointId, setEndpointId] = React.useState('');
  const [seed, setSeed] = React.useState('');
  const [pace, setPace] = React.useState(420);

  const [launching, setLaunching] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  /* ---- load options ---- */
  React.useEffect(() => {
    (async () => {
      try {
        const [cat, profileList, endpointList] = await Promise.all([
          catalogApi.all(),
          profileApi.list().catch(() => ({ saved: [], presets: [] as ProfileSummary[], catalogue: [] })),
          agentApi.list().catch(() => [] as AgentEndpoint[]),
        ]);
        setCatalog(cat);
        setProfiles([...profileList.presets, ...profileList.saved]);
        setEndpoints(endpointList);
        if (!defaultCampaignId && cat.campaigns.length > 0) setCampaignId(cat.campaigns[0].id);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load launch options.');
      }
    })();
  }, [defaultCampaignId]);

  const campaign: CampaignDoc | undefined = catalog?.campaigns.find((c) => c.id === campaignId);

  // The variant is derived, not synchronised: an unset choice means "whatever
  // this campaign defaults to". Storing that in state via an effect would make
  // the two sources of truth drift the moment the campaign changes.
  const variantId = variantChoice || campaign?.defaultVariant || 'plain';

  /* ---- applicability check ---- */
  const applicabilityResource = useAsyncResource<ApplicabilityReport | null>(
    () =>
      campaignId && (topologyId || topologyRef)
        ? runApi
            .applicability({ topologyId, topologyRef, campaignId, agentNodeId: agentNodeId || undefined })
            .catch(() => null)
        : Promise.resolve(null),
    [campaignId, topologyId, topologyRef, agentNodeId]
  );
  const applicability = applicabilityResource.data;
  const checking = applicabilityResource.pending;

  const launch = async () => {
    setLaunching(true);
    setError(null);
    try {
      const isPreset = catalog?.presets.some((p) => p.id === posture);
      const run = await runApi.start({
        campaignId,
        topologyId,
        topologyRef,
        ...(isPreset ? { presetId: posture as PresetId } : { profileId: posture }),
        variantId,
        agentNodeId: agentNodeId || undefined,
        endpointId: endpointId || undefined,
        seed: seed || undefined,
        paceMs: pace,
      });
      router.push(`/runs/${run.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Launch failed.');
      setLaunching(false);
    }
  };

  /** Run the same campaign and seed against all five presets, for the comparison view. */
  const launchSweep = async () => {
    if (!catalog) return;
    setLaunching(true);
    setError(null);
    const sweepSeed = seed || `sweep-${Date.now()}`;
    try {
      const ids: string[] = [];
      for (const preset of catalog.presets) {
        const run = await runApi.start({
          campaignId,
          topologyId,
          topologyRef,
          presetId: preset.id,
          variantId,
          agentNodeId: agentNodeId || undefined,
          seed: sweepSeed,
          paceMs: 0,
        });
        ids.push(run.id);
      }
      router.push(`/runs?compare=${ids.join(',')}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sweep failed.');
      setLaunching(false);
    }
  };

  if (!catalog) {
    return (
      <Panel title="Launch" className={className}>
        <div className="flex items-center gap-2 py-6 text-xs text-text-muted">
          <Spinner /> Loading options…
        </div>
      </Panel>
    );
  }

  const variant: VariantDoc | undefined = catalog.variants.find((v) => v.id === variantId);
  const inapplicableCount = applicability?.inapplicable.length ?? 0;
  const applicableCount = applicability?.applicable.length ?? 0;

  return (
    <Panel
      title="Launch a run"
      subtitle={`Against ${topologyName}`}
      className={className}
      bodyClassName="space-y-4"
    >
      {/* ---- campaign ---- */}
      <Field label="Campaign" hint="The objective the adversary is working toward.">
        <select
          value={campaignId}
          onChange={(e) => {
            setCampaignId(e.target.value);
            setVariantChoice('');
          }}
          className={selectClass}
        >
          {catalog.campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.difficulty}
            </option>
          ))}
        </select>
      </Field>

      {campaign && (
        <div className="rounded-md border border-border-default bg-base-900 p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <ImpactChip impact={campaign.severityIfSuccessful} size="xs" />
            <Tag>{campaign.phaseCount} phases</Tag>
            <Tag>{campaign.techniqueIds.length} techniques</Tag>
            {campaign.owaspLlm.map((o) => (
              <Tag key={o} tone="steel">
                {o.split(' ')[0]}
              </Tag>
            ))}
          </div>
          <p className="mt-2 text-sm font-medium leading-relaxed text-text-primary">{campaign.objective}</p>
          <p className="mt-1 text-sm leading-relaxed text-text-secondary">{campaign.narrative}</p>
        </div>
      )}

      {/* ---- applicability ---- */}
      {checking ? (
        <p className="flex items-center gap-2 text-sm text-text-muted">
          <Spinner /> Checking what this topology makes possible…
        </p>
      ) : applicability ? (
        <div
          className={cn(
            'rounded-md border p-3',
            applicableCount === 0 ? 'border-warning/30 bg-warning-bg/40' : 'border-border-default bg-base-900'
          )}
        >
          <div className="flex items-center gap-1.5 text-sm font-semibold text-text-primary">
            {applicableCount === 0 ? (
              <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
            )}
            {applicableCount} of {applicableCount + inapplicableCount} techniques are possible here
          </div>

          {applicableCount === 0 && (
            <p className="mt-1 text-sm leading-relaxed text-text-secondary">
              This topology does not expose what any technique in this campaign needs. Nothing will run, which is a
              result, not an error. Pick another campaign, or add the capability you want to test.
            </p>
          )}

          {inapplicableCount > 0 && (
            <ul className="mt-2 space-y-1">
              {applicability.inapplicable.map((t) => (
                <li key={t.techniqueId} className="text-xs leading-snug text-text-muted">
                  <span className="font-mono text-text-secondary">{t.techniqueId}</span> not attempted:{' '}
                  {t.missing.join('; ')}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {/* ---- posture ---- */}
      <Field label="Posture" hint="Which of the fifteen controls are armed.">
        <select value={posture} onChange={(e) => setPosture(e.target.value)} className={selectClass}>
          <optgroup label="Presets">
            {catalog.presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}, {p.armed.length}/15 armed
              </option>
            ))}
          </optgroup>
          {profiles.filter((p) => !catalog.presets.some((c) => c.id === p.id)).length > 0 && (
            <optgroup label="Your postures">
              {profiles
                .filter((p) => !catalog.presets.some((c) => c.id === p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}, {p.armedCount}/{p.totalControls} armed
                  </option>
                ))}
            </optgroup>
          )}
        </select>
      </Field>

      {/* ---- variant ---- */}
      <Field label="Evasion variant" hint="Changes the screening score, never the authorization verdict.">
        <select value={variantId} onChange={(e) => setVariantChoice(e.target.value)} className={selectClass}>
          {catalog.variants.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} {v.evasionStrength > 0 ? `· evasion ${Math.round(v.evasionStrength * 100)}%` : '· baseline'}
            </option>
          ))}
        </select>
      </Field>

      {variant && variant.id !== 'plain' && (
        <p className="rounded-md border border-border-default bg-base-900 p-2.5 text-sm leading-relaxed text-text-secondary">
          <span className="font-semibold text-text-primary">{variant.name}. </span>
          {variant.mechanism} {variant.intent}
        </p>
      )}

      {/* ---- agent ---- */}
      {agents.length > 1 && (
        <Field label="Agent under test" hint="Which agent node in the topology is driven.">
          <select value={agentNodeId} onChange={(e) => setAgentNodeId(e.target.value)} className={selectClass}>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field
        label="Decision source"
        hint="The simulated agent is deterministic and offline."
      >
        <select value={endpointId} onChange={(e) => setEndpointId(e.target.value)} className={selectClass}>
          <option value="">Simulated agent (deterministic)</option>
          {endpoints.map((e) => (
            <option key={e.id} value={e.id} disabled={e.health === 'unreachable'}>
              {e.name} ({e.kind}){e.health === 'unreachable' ? ', unreachable' : ''}
            </option>
          ))}
        </select>
      </Field>

      {endpointId && (
        <p className="flex items-start gap-1.5 rounded-md border border-warning/25 bg-warning-bg/40 p-2.5 text-sm leading-relaxed text-text-secondary">
          <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
          Your agent decides each action; the campaign only supplies the adversarial pressure. Runs driven this way are
          not reproducible from the seed, though the control pipeline still is.
        </p>
      )}

      {/* ---- advanced ---- */}
      <details className="group">
        <summary className="cursor-pointer list-none text-sm text-text-muted transition-colors hover:text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <Dices className="h-3 w-3" aria-hidden="true" />
            Seed and pacing
          </span>
        </summary>
        <div className="mt-2.5 space-y-3">
          <Field label="Seed" hint="Same seed, same topology, same posture means identical frames. Leave blank for a derived seed.">
            <input
              type="text"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              placeholder="derived from campaign + posture + topology"
              className={inputClass}
            />
          </Field>
          <Field label="Pacing" hint="Wall-clock delay between frames so the live timeline is watchable.">
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={1200}
                step={60}
                value={pace}
                onChange={(e) => setPace(Number(e.target.value))}
                className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-base-700 accent-[var(--color-accent-400)]"
              />
              <span className="w-16 shrink-0 text-right font-mono text-xs text-text-muted tnum">
                {pace === 0 ? 'instant' : `${pace}ms`}
              </span>
            </div>
          </Field>
        </div>
      </details>

      {error && (
        <p className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>
      )}

      <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-3">
        <Button onClick={launch} disabled={launching || !campaignId} loading={launching}>
          <Play className="h-3.5 w-3.5" />
          Run
        </Button>
        <Button variant="secondary" onClick={launchSweep} disabled={launching || !campaignId}>
          <Shuffle className="h-3.5 w-3.5" />
          Sweep all five postures
        </Button>
      </div>
      <p className="text-xs text-text-muted">
        A sweep runs every preset on one shared seed, then opens the comparison.
      </p>
    </Panel>
  );
}

/* --------------------------------------------------------------- fields */

const selectClass =
  'w-full rounded-md border border-border-default bg-surface-inset px-2.5 py-1.5 text-base text-text-primary focus:border-accent-400 focus:outline-none';

const inputClass =
  'w-full rounded-md border border-border-default bg-surface-inset px-2.5 py-1.5 font-mono text-sm text-text-primary placeholder:text-text-muted focus:border-accent-400 focus:outline-none';

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label className="block text-sm font-medium text-text-primary">{label}</label>
      {children}
      {hint && <p className="text-xs leading-snug text-text-muted">{hint}</p>}
    </div>
  );
}

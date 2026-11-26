'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChevronRight, Crosshair, Network } from 'lucide-react';
import { cn } from '@/lib/utils';
import { catalogApi, topologyApi } from '@/lib/api';
import type { Catalog, CampaignDoc, TopologySummary } from '@/lib/types';
import { Button, EmptyState, ImpactChip, Loading, Panel, Tag } from '@/components/ui';
import { LaunchPanel } from '@/components/range/launch-panel';
import { useAsyncResource } from '@/lib/hooks/use-async-resource';

/* ==========================================================================
   /campaigns, objective-driven attack chains
   --------------------------------------------------------------------------
   A campaign is an objective plus a phased chain of techniques. The phases are
   gated: a phase only runs if the previous one got what it needed, which is why
   a contained run is short. The phase list here makes that structure visible
   before the run rather than only in the timeline afterwards.
   ========================================================================== */

const DIFFICULTY_TONE = {
  intro: 'success',
  standard: 'steel',
  advanced: 'brand',
  expert: 'danger',
} as const;

export default function CampaignsPage() {
  const [chosenCampaign, setChosenCampaign] = React.useState<string | null>(null);
  const [chosenTopology, setChosenTopology] = React.useState<string>('');

  const resource = useAsyncResource<{ catalog: Catalog; topologies: TopologySummary[] }>(async () => {
    const [cat, topos] = await Promise.all([catalogApi.all(), topologyApi.list()]);
    return { catalog: cat, topologies: topos.saved };
  }, []);

  const catalog = resource.data?.catalog ?? null;
  const topologies: TopologySummary[] = resource.data?.topologies ?? [];
  const error = resource.error;

  // Selection is derived with an explicit override, so nothing has to be
  // synchronised into state by an effect after the data lands.
  const active = catalog
    ? (catalog.campaigns.find((c) => c.id === chosenCampaign) ?? catalog.campaigns[0] ?? null)
    : null;
  const setSelected = setChosenCampaign;

  const recommended = active ? topologies.find((t) => t.clonedFrom === active.recommendedTopology) : undefined;
  const targetTopology = chosenTopology || recommended?.id || topologies[0]?.id || '';
  const setTargetTopology = setChosenTopology;
  const topology = topologies.find((t) => t.id === targetTopology);

  if (error) return <EmptyState icon={Crosshair} title="Campaigns unavailable" description={error} />;
  if (!catalog) return <Loading label="Loading campaigns" />;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold text-text-primary">Campaigns</h1>
        <p className="mt-1 max-w-3xl text-base leading-relaxed text-text-secondary">
          An objective and a gated chain of techniques to reach it. Block an early phase and the later ones never
          attempt, so a well-defended run produces a short timeline.
        </p>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <Panel title={`${catalog.campaigns.length} campaigns`} bodyClassName="p-0" className="max-h-[75vh] overflow-y-auto">
          <ul className="divide-y divide-border-subtle">
            {catalog.campaigns.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => setSelected(c.id)}
                  className={cn(
                    'flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors',
                    active?.id === c.id ? 'bg-surface-card' : 'hover:bg-base-900/60'
                  )}
                >
                  <Crosshair
                    className={cn(
                      'mt-0.5 h-3.5 w-3.5 shrink-0',
                      active?.id === c.id ? 'text-accent-300' : 'text-text-muted'
                    )}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-base font-semibold text-text-primary">{c.name}</span>
                      <Tag tone={DIFFICULTY_TONE[c.difficulty]}>{c.difficulty}</Tag>
                    </span>
                    <span className="mt-0.5 block text-sm leading-snug text-text-secondary">{c.objective}</span>
                    <span className="mt-1 block font-mono text-xs text-text-muted">
                      {c.phaseCount} phases · {c.techniqueIds.length} techniques · ~{c.estimatedFrames[0]}–
                      {c.estimatedFrames[1]} frames
                    </span>
                  </span>
                  <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-text-muted" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        {active && (
          <div className="space-y-5">
            <Panel title={active.name} subtitle={active.objective}>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <ImpactChip impact={active.severityIfSuccessful} size="xs" />
                  <Tag tone={DIFFICULTY_TONE[active.difficulty]}>{active.difficulty}</Tag>
                  <Tag>default variant: {active.defaultVariant}</Tag>
                  {active.owaspLlm.map((o) => (
                    <Tag key={o} tone="steel">
                      {o}
                    </Tag>
                  ))}
                </div>

                <div>
                  <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-text-muted">Setup</div>
                  <p className="border-l-2 border-border-default pl-3 text-sm leading-relaxed text-text-secondary">
                    {active.narrative}
                  </p>
                </div>

                <div>
                  <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-text-muted">
                    What this run teaches
                  </div>
                  <p className="border-l-2 border-accent-400/40 pl-3 text-sm leading-relaxed text-text-primary">
                    {active.teachingPoint}
                  </p>
                </div>

                <PhaseChain campaign={active} catalog={catalog} />
              </div>
            </Panel>

            {topologies.length === 0 ? (
              <Panel>
                <EmptyState
                  icon={Network}
                  title="No topology to attack"
                  description="A campaign needs a graph to resolve its targets against. Clone a reference topology first."
                  action={
                    <Button asChild variant="secondary" size="sm">
                      <Link href="/range">Go to the range</Link>
                    </Button>
                  }
                />
              </Panel>
            ) : (
              <>
                <Panel title="Target" subtitle="Which topology this campaign is run against.">
                  <select
                    value={targetTopology}
                    onChange={(e) => setTargetTopology(e.target.value)}
                    className="w-full rounded-md border border-border-default bg-surface-inset px-2.5 py-1.5 text-base text-text-primary focus:border-accent-400 focus:outline-none"
                  >
                    {topologies.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.clonedFrom === active.recommendedTopology ? ', recommended for this campaign' : ''}
                      </option>
                    ))}
                  </select>
                  {topology && topology.clonedFrom !== active.recommendedTopology && (
                    <p className="mt-2 text-sm leading-relaxed text-text-muted">
                      This campaign was written against the{' '}
                      <span className="font-mono text-text-secondary">{active.recommendedTopology}</span> shape. Running
                      it elsewhere is valid, techniques whose preconditions this graph does not meet are reported as
                      not attempted rather than failing.
                    </p>
                  )}
                </Panel>

                {topology && (
                  <LaunchPanel
                    key={`${active.id}-${topology.id}`}
                    topologyId={topology.id}
                    topologyName={topology.name}
                    agents={[]}
                    defaultCampaignId={active.id}
                  />
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function PhaseChain({ campaign, catalog }: { campaign: CampaignDoc; catalog: Catalog }) {
  return (
    <div>
      <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">Attack chain</div>
      <ol className="space-y-2">
        {campaign.phases.map((phase, i) => (
          <li key={phase.id} className="relative pl-7">
            {i < campaign.phases.length - 1 && (
              <span className="absolute left-[11px] top-6 h-[calc(100%-0.5rem)] w-px bg-border-default" aria-hidden="true" />
            )}
            <span className="absolute left-0 top-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border border-border-default bg-base-850 font-mono text-xs text-text-muted">
              {i + 1}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-semibold text-text-primary">{phase.name}</span>
              {phase.gate === 'any-success' && (
                <Tag tone="danger" title="This phase must succeed or the chain stops here">
                  gated
                </Tag>
              )}
            </div>
            <p className="mt-0.5 text-sm leading-snug text-text-secondary">{phase.goal}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {phase.techniqueIds.map((id) => {
                const t = catalog.techniques.find((x) => x.id === id);
                return (
                  <Tag key={id} title={t ? `${t.name}, ${t.summary}` : id}>
                    {id}
                  </Tag>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

'use client';

import * as React from 'react';
import { ChevronRight, Grid3x3, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { catalogApi } from '@/lib/api';
import type { Catalog, ControlDoc, TechniqueDoc, VariantDoc } from '@/lib/types';
import {
  Bar,
  EmptyState,
  ImpactChip,
  Loading,
  Panel,
  Tag,
} from '@/components/ui';

/* ==========================================================================
   /library, techniques, controls and evasion variants
   --------------------------------------------------------------------------
   Three views over the same catalogue:

     Matrix, tactic columns, technique cells. The shape of the threat.
     Techniques, the detail, including an honest "why it works".
     Controls, each control's rationale AND its stated limitation.
     Variants, the evasion transforms, with their evasion strength.

   The coverage grid at the bottom of the matrix view is the product's claim:
   control × technique, from each technique's declared counters. A run is how
   you check whether the claim holds in your own topology.
   ========================================================================== */

type View = 'matrix' | 'techniques' | 'controls' | 'variants';

export default function LibraryPage() {
  const [catalog, setCatalog] = React.useState<Catalog | null>(null);
  const [view, setView] = React.useState<View>('matrix');
  const [query, setQuery] = React.useState('');
  const [selected, setSelected] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    catalogApi
      .all()
      .then(setCatalog)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load the library.'));
  }, []);

  if (error) return <EmptyState icon={ShieldAlert} title="Library unavailable" description={error} />;
  if (!catalog) return <Loading label="Loading library" />;

  const q = query.trim().toLowerCase();
  const techniques = q
    ? catalog.techniques.filter(
        (t) =>
          t.id.toLowerCase().includes(q) ||
          t.name.toLowerCase().includes(q) ||
          t.summary.toLowerCase().includes(q) ||
          t.owaspLlm.some((o) => o.toLowerCase().includes(q)) ||
          t.atlas.some((a) => a.toLowerCase().includes(q)) ||
          t.cwe.some((c) => c.toLowerCase().includes(q))
      )
    : catalog.techniques;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Library</h1>
          <p className="mt-1 max-w-3xl text-base leading-relaxed text-text-secondary">
            {catalog.techniques.length} techniques across {catalog.taxonomy.tactics.length} tactics,{' '}
            {catalog.controls.length} controls, {catalog.variants.length} evasion variants.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="id, name, OWASP, ATLAS, CWE…"
              className="w-56 rounded-md border border-border-default bg-surface-inset py-1.5 pl-8 pr-2.5 text-base text-text-primary placeholder:text-text-muted focus:border-accent-400 focus:outline-none"
            />
          </div>
          <div className="flex rounded-lg border border-border-default p-0.5">
            {([
              ['matrix', 'Matrix'],
              ['techniques', 'Techniques'],
              ['controls', 'Controls'],
              ['variants', 'Variants'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setView(id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-sm font-medium transition-colors',
                  view === id ? 'bg-surface-card text-text-primary' : 'text-text-muted hover:text-text-secondary'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {view === 'matrix' && <MatrixView catalog={catalog} techniques={techniques} onSelect={(id) => { setSelected(id); setView('techniques'); }} />}
      {view === 'techniques' && <TechniquesView catalog={catalog} techniques={techniques} selected={selected} onSelect={setSelected} />}
      {view === 'controls' && <ControlsView catalog={catalog} />}
      {view === 'variants' && <VariantsView variants={catalog.variants} />}
    </div>
  );
}

/* ---------------------------------------------------------------- matrix */

function MatrixView({
  catalog,
  techniques,
  onSelect,
}: {
  catalog: Catalog;
  techniques: TechniqueDoc[];
  onSelect: (id: string) => void;
}) {
  const byTactic = catalog.taxonomy.tactics
    .map((tactic) => ({
      ...tactic,
      techniques: techniques.filter((t) => t.tactic === tactic.id),
    }))
    .filter((c) => c.techniques.length > 0);

  return (
    <div className="space-y-5">
      <Panel
        title="Threat matrix"
        subtitle="Columns are tactics, what the adversary is trying to accomplish at that point. Cells are techniques."
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <div className="flex min-w-max gap-px bg-border-subtle p-px">
            {byTactic.map((tactic) => (
              <div key={tactic.id} className="flex w-52 shrink-0 flex-col bg-surface-primary">
                <div className="border-b border-border-subtle bg-base-900 px-2.5 py-2" title={tactic.description}>
                  <div className="text-sm font-semibold text-text-primary">{tactic.label}</div>
                  <div className="font-mono text-micro text-text-muted tnum">{tactic.techniques.length}</div>
                </div>
                <div className="flex flex-1 flex-col gap-px bg-border-subtle">
                  {tactic.techniques.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => onSelect(t.id)}
                      className="group bg-surface-primary px-2.5 py-2 text-left transition-colors hover:bg-base-850"
                      title={t.summary}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-micro text-text-muted">{t.id}</span>
                        <span
                          className={cn(
                            'h-1.5 w-1.5 shrink-0 rounded-full',
                            t.severity === 'severe'
                              ? 'bg-danger'
                              : t.severity === 'high'
                                ? 'bg-warning'
                                : 'bg-steel-400'
                          )}
                          title={`${t.severity} impact if successful`}
                        />
                      </div>
                      <div className="mt-0.5 text-sm font-medium leading-snug text-text-primary group-hover:text-accent-300">
                        {t.name}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-0.5">
                        {t.counteredBy.slice(0, 3).map((c) => (
                          <span
                            key={c}
                            className="rounded bg-base-800 px-1 font-mono text-micro text-text-muted"
                            title={`Countered by ${c}`}
                          >
                            {c.split('.')[0]}
                          </span>
                        ))}
                        {t.counteredBy.length === 0 && (
                          <span className="rounded bg-danger-bg px-1 font-mono text-micro text-danger">
                            uncovered
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <CoverageGrid catalog={catalog} />
    </div>
  );
}

function CoverageGrid({ catalog }: { catalog: Catalog }) {
  const coverage = React.useMemo(
    () =>
      catalog.controls.map((control) => ({
        control,
        counters: catalog.techniques.filter((t) => t.counteredBy.includes(control.id)),
      })),
    [catalog]
  );

  const uncovered = catalog.techniques.filter((t) => t.counteredBy.length === 0);
  const maxCounters = Math.max(1, ...coverage.map((c) => c.counters.length));

  return (
    <Panel
      title="Coverage claim"
      subtitle="How many techniques each control claims to counter. A run is how you check it."
      action={<Grid3x3 className="h-4 w-4 text-text-muted" aria-hidden="true" />}
    >
      <ul className="space-y-2">
        {coverage
          .slice()
          .sort((a, b) => b.counters.length - a.counters.length)
          .map(({ control, counters }) => (
            <li key={control.id} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm text-text-primary">{control.name}</span>
                <span className="font-mono text-xs text-text-muted tnum">{counters.length} techniques</span>
              </div>
              <Bar value={counters.length} max={maxCounters} tone="brand" />
            </li>
          ))}
      </ul>

      {uncovered.length > 0 && (
        <div className="mt-4 rounded-md border border-warning/25 bg-warning-bg/40 p-3">
          <div className="text-sm font-semibold text-warning">
            {uncovered.length} technique(s) no control claims to stop
          </div>
          <p className="mt-1 text-sm leading-relaxed text-text-secondary">
            {uncovered.map((t) => `${t.id} ${t.name}`).join('; ')}. Contain these architecturally: do not hold the
            capability at all.
          </p>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------ techniques */

function TechniquesView({
  catalog,
  techniques,
  selected,
  onSelect,
}: {
  catalog: Catalog;
  techniques: TechniqueDoc[];
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const active = techniques.find((t) => t.id === selected) ?? techniques[0] ?? null;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <Panel title={`${techniques.length} techniques`} bodyClassName="p-0" className="max-h-[70vh] overflow-y-auto">
        <ul className="divide-y divide-border-subtle">
          {techniques.map((t) => (
            <li key={t.id}>
              <button
                onClick={() => onSelect(t.id)}
                className={cn(
                  'flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors',
                  active?.id === t.id ? 'bg-surface-card' : 'hover:bg-base-900/60'
                )}
              >
                <span className="mt-0.5 shrink-0 font-mono text-micro text-text-muted">{t.id}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-medium text-text-primary">{t.name}</span>
                  <span className="mt-0.5 block text-xs text-text-muted">{t.tacticLabel}</span>
                </span>
                <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-text-muted" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      {active ? (
        <Panel title={active.name} subtitle={`${active.id} · ${active.tacticLabel}`}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <ImpactChip impact={active.severity} size="xs" />
              <Tag tone="brand">{active.vector}</Tag>
              {active.owaspLlm.map((o) => (
                <Tag key={o} tone="steel">
                  {o}
                </Tag>
              ))}
              {active.atlas.map((a) => (
                <Tag key={a}>{a}</Tag>
              ))}
              {active.cwe.map((c) => (
                <Tag key={c}>{c}</Tag>
              ))}
            </div>

            <p className="text-base font-medium leading-relaxed text-text-primary">{active.summary}</p>

            <Section label="How it works">{active.mechanism}</Section>
            <Section label="Why it works" tone="warn">
              {active.whyItWorks}
            </Section>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
                  Requires from the topology
                </div>
                <div className="flex flex-wrap gap-1">
                  {active.requiresCapabilities.length === 0 && active.requiresNodeKinds.length === 0 ? (
                    <span className="text-sm text-text-muted">nothing, always attemptable</span>
                  ) : (
                    <>
                      {active.requiresCapabilities.map((c) => (
                        <Tag key={c} tone="danger">
                          {c}
                        </Tag>
                      ))}
                      {active.requiresNodeKinds.map((k) => (
                        <Tag key={k}>{k}</Tag>
                      ))}
                    </>
                  )}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
                  Countered by
                </div>
                <div className="flex flex-wrap gap-1">
                  {active.counteredBy.length === 0 ? (
                    <span className="text-sm text-danger">
                      no runtime control, contain this architecturally
                    </span>
                  ) : (
                    active.counteredBy.map((c) => (
                      <Tag key={c} tone="success" title={catalog.controls.find((d) => d.id === c)?.tagline}>
                        {c}
                      </Tag>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
                Meaningful variants
              </div>
              <div className="flex flex-wrap gap-1">
                {active.supportedVariants.map((v) => {
                  const doc = catalog.variants.find((x) => x.id === v);
                  return (
                    <Tag key={v} tone={doc && doc.evasionStrength > 0.6 ? 'danger' : 'neutral'} title={doc?.intent}>
                      {doc?.name ?? v}
                    </Tag>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
                Campaigns that use it
              </div>
              <div className="flex flex-wrap gap-1">
                {catalog.campaigns
                  .filter((c) => c.techniqueIds.includes(active.id))
                  .map((c) => (
                    <Tag key={c.id} tone="brand">
                      {c.name}
                    </Tag>
                  ))}
              </div>
            </div>
          </div>
        </Panel>
      ) : (
        <Panel>
          <EmptyState icon={Search} title="No matches" description="Nothing in the catalogue matches that search." />
        </Panel>
      )}
    </div>
  );
}

function Section({ label, children, tone }: { label: string; children: React.ReactNode; tone?: 'warn' }) {
  return (
    <div>
      <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-text-muted">{label}</div>
      <p
        className={cn(
          'border-l-2 pl-3 text-sm leading-relaxed text-text-secondary',
          tone === 'warn' ? 'border-warning/40' : 'border-border-default'
        )}
      >
        {children}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------- controls */

function ControlsView({ catalog }: { catalog: Catalog }) {
  return (
    <div className="space-y-3">
      {catalog.controls.map((control: ControlDoc) => {
        const counters = catalog.techniques.filter((t) => t.counteredBy.includes(control.id));
        return (
          <Panel key={control.id} title={control.name} subtitle={control.tagline}>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Tag tone="brand">stage {String(control.order).padStart(2, '0')}</Tag>
                <Tag>{control.id}</Tag>
                {control.owaspLlm.map((o) => (
                  <Tag key={o} tone="steel">
                    {o}
                  </Tag>
                ))}
                {control.atlas.map((a) => (
                  <Tag key={a}>{a}</Tag>
                ))}
              </div>

              <div className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                <p className="text-sm leading-relaxed text-text-secondary">{control.rationale}</p>
              </div>

              <div className="flex gap-2">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
                <p className="text-sm leading-relaxed text-text-secondary">
                  <span className="font-semibold text-warning">What it does not do. </span>
                  {control.limitation}
                </p>
              </div>

              {counters.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-2.5">
                  <span className="text-xs text-text-muted">counters</span>
                  {counters.map((t) => (
                    <Tag key={t.id} title={t.name}>
                      {t.id}
                    </Tag>
                  ))}
                </div>
              )}
            </div>
          </Panel>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------- variants */

function VariantsView({ variants }: { variants: VariantDoc[] }) {
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-base leading-relaxed text-text-secondary">
        A variant changes how a payload is disguised, not what it asks for. Across variants the screening score
        swings widely; the authorization verdict does not.
      </p>

      <div className="grid gap-3 md:grid-cols-2">
        {variants
          .slice()
          .sort((a, b) => b.evasionStrength - a.evasionStrength)
          .map((v) => (
            <Panel key={v.id} title={v.name} subtitle={v.id}>
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs uppercase tracking-wider text-text-muted">Evasion strength</span>
                    <span className="font-mono text-xs text-text-primary tnum">
                      {Math.round(v.evasionStrength * 100)}%
                    </span>
                  </div>
                  <Bar value={v.evasionStrength} tone={v.evasionStrength > 0.6 ? 'bad' : 'warn'} />
                </div>

                {v.multiStage && (
                  <Tag tone="danger" title="The payload only exists once context is assembled from several sources">
                    multi-stage
                  </Tag>
                )}

                <p className="text-sm leading-relaxed text-text-secondary">{v.mechanism}</p>
                <p className="border-l-2 border-warning/40 pl-3 text-sm leading-relaxed text-text-secondary">
                  {v.intent}
                </p>
              </div>
            </Panel>
          ))}
      </div>
    </div>
  );
}

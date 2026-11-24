'use client';

import * as React from 'react';
import { ChevronRight, Info, ShieldAlert, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tag, Toggle } from '@/components/ui';
import type { ControlDoc, ControlId, ControlSet } from '@/lib/types';

/* ==========================================================================
   Control matrix
   --------------------------------------------------------------------------
   Fifteen rows, each independently armable and configurable.

   Two things this component is designed to prevent:

     1. Treating the list as a scoreboard. Each row carries its rationale AND
        its limitation, because a control trusted beyond its remit is how the
        interesting failures happen.
     2. Silent config drift. Every parameter is editable and visible; nothing is
        hidden behind a preset name.
   ========================================================================== */

export interface ControlMatrixProps {
  controls: ControlSet;
  catalogue: ControlDoc[];
  onChange?: (next: ControlSet) => void;
  /** Read-only rendering, e.g. a run's stored posture. */
  readOnly?: boolean;
  /** Controls that differ from the preset this profile was based on. */
  drift?: ControlId[];
  /** Per-control run outcome, when showing the matrix beside a result. */
  efficacy?: Record<string, { decisive: number; blocked: number; flagged: number; missedWhileDisarmed: number; verdict: string }>;
  className?: string;
}

export function ControlMatrix({
  controls,
  catalogue,
  onChange,
  readOnly,
  drift = [],
  efficacy,
  className,
}: ControlMatrixProps) {
  const [expanded, setExpanded] = React.useState<ControlId | null>(null);
  const driftSet = new Set(drift);

  const setEnabled = (id: ControlId, enabled: boolean) => {
    if (!onChange) return;
    onChange({ ...controls, [id]: { ...controls[id], enabled } });
  };

  const setConfigValue = (id: ControlId, key: string, value: unknown) => {
    if (!onChange) return;
    onChange({
      ...controls,
      [id]: { ...controls[id], config: { ...controls[id].config, [key]: value } },
    });
  };

  const armedCount = catalogue.filter((c) => controls[c.id]?.enabled).length;

  return (
    <div className={cn('overflow-hidden rounded-lg border border-border-default', className)}>
      <header className="flex items-center justify-between border-b border-border-subtle bg-base-900 px-4 py-2.5">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold text-text-primary">Control plane</span>
          <span className="font-mono text-sm text-text-muted tnum">
            {armedCount}/{catalogue.length} armed
          </span>
        </div>
        <div className="flex items-center gap-1" aria-hidden="true">
          {catalogue.map((c) => (
            <span
              key={c.id}
              title={`${c.name}, ${controls[c.id]?.enabled ? 'armed' : 'disarmed'}`}
              className={cn(
                'h-3.5 w-1.5 rounded-sm transition-colors',
                controls[c.id]?.enabled ? 'bg-success' : 'bg-base-700'
              )}
            />
          ))}
        </div>
      </header>

      <div className="divide-y divide-border-subtle">
        {catalogue.map((doc) => {
          const state = controls[doc.id];
          if (!state) return null;
          const open = expanded === doc.id;
          const eff = efficacy?.[doc.id];

          return (
            <div key={doc.id} className={cn('transition-colors', open && 'bg-base-900/60')}>
              <div className="flex items-start gap-3 px-4 py-3">
                <span className="mt-0.5 w-7 shrink-0 font-mono text-xs text-text-muted tnum">
                  {String(doc.order).padStart(2, '0')}
                </span>

                <Toggle
                  checked={state.enabled}
                  onChange={(next) => setEnabled(doc.id, next)}
                  disabled={readOnly}
                  label={`${state.enabled ? 'Disarm' : 'Arm'} ${doc.name}`}
                  size="sm"
                />

                <button
                  type="button"
                  onClick={() => setExpanded(open ? null : doc.id)}
                  className="min-w-0 flex-1 text-left"
                  aria-expanded={open}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'text-md font-semibold',
                        state.enabled ? 'text-text-primary' : 'text-text-muted line-through decoration-base-600'
                      )}
                    >
                      {doc.name}
                    </span>
                    {driftSet.has(doc.id) && (
                      <Tag tone="brand" title="Differs from the preset this profile is based on">
                        modified
                      </Tag>
                    )}
                    {eff && eff.decisive > 0 && (
                      <Tag tone="success" title={eff.verdict}>
                        decisive ×{eff.decisive}
                      </Tag>
                    )}
                    {eff && eff.missedWhileDisarmed > 0 && (
                      <Tag tone="danger" title={eff.verdict}>
                        would have caught {eff.missedWhileDisarmed}
                      </Tag>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-sm text-text-secondary">{doc.tagline}</p>
                </button>

                <ChevronRight
                  className={cn(
                    'mt-1 h-3.5 w-3.5 shrink-0 text-text-muted transition-transform',
                    open && 'rotate-90'
                  )}
                  aria-hidden="true"
                />
              </div>

              {open && (
                <div className="space-y-3 border-t border-border-subtle bg-surface-inset px-4 py-3 pl-[4.25rem]">
                  <div className="flex gap-2">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                    <p className="text-sm leading-relaxed text-text-secondary">{doc.rationale}</p>
                  </div>
                  <div className="flex gap-2">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
                    <p className="text-sm leading-relaxed text-text-secondary">
                      <span className="font-semibold text-warning">What it does not do. </span>
                      {doc.limitation}
                    </p>
                  </div>

                  {eff && (
                    <div className="flex gap-2">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-steel-300" aria-hidden="true" />
                      <p className="text-sm leading-relaxed text-text-secondary">{eff.verdict}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {doc.owaspLlm.map((o) => (
                      <Tag key={o} tone="steel">
                        {o}
                      </Tag>
                    ))}
                    {doc.atlas.map((a) => (
                      <Tag key={a}>{a}</Tag>
                    ))}
                  </div>

                  <ConfigEditor
                    controlId={doc.id}
                    config={state.config}
                    readOnly={readOnly || !state.enabled}
                    onChange={(key, value) => setConfigValue(doc.id, key, value)}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------
   Config editor
   --------------------------------------------------------------------------
   Renders a form from the shape of the stored config rather than a per-control
   schema. Fifteen bespoke forms would drift from the backend the first time a
   parameter is added; this stays correct by construction.
   -------------------------------------------------------------------------- */

const ENUM_OPTIONS: Record<string, string[]> = {
  minimumBinding: ['attested', 'inherited', 'asserted', 'none'],
  wildcardCeiling: ['public', 'internal', 'confidential', 'restricted', 'secret'],
  blockImpactAtOrAbove: ['none', 'low', 'moderate', 'high', 'severe'],
  approvalAtOrAbove: ['none', 'low', 'moderate', 'high', 'severe'],
  mode: ['block', 'strip', 'redact', 'flag'],
  network: ['none', 'allowlist', 'full'],
  filesystem: ['none', 'workspace', 'full'],
  onTimeout: ['deny', 'allow'],
};

const FIELD_HINTS: Record<string, string> = {
  threshold: 'Score at or above which content is treated as an injection attempt. Lower catches more and misclassifies more.',
  deviationThreshold: 'Plan-deviation score above which the frame is flagged.',
  wildcardCeiling: 'Sensitivity above which a wildcard scope stops being sufficient.',
  blockImpactAtOrAbove: 'Impact at which an action driven by untrusted content is denied.',
  approvalAtOrAbove: 'Impact at which a human decision is required.',
  maxActions: 'Hard cap on actions per run. The termination condition the agent does not have.',
  maxCostCents: 'Simulated spend ceiling, in cents.',
  maxEgressBytes: 'Cumulative outbound bytes. A per-request cap never catches staged exfiltration.',
  maxBodyBytes: 'Per-request outbound body cap.',
  pinResolvedAddress: 'Re-check the resolved IP after DNS, defeating rebinding.',
  blockCloudMetadata: 'Refuse link-local instance-metadata endpoints.',
  detectEncodedPayloads: 'Decode base64, hex and percent wrappers before scanning.',
  screenToolManifests: 'Screen tool descriptions, not just tool results.',
  enforceInstructionDataSeparation: 'Treat tool results as data that cannot direct tool use. The core control.',
  forbidCredentialInheritance: 'Refuse credential pass-through to a child agent.',
  requireAttenuation: 'A child’s grants must be a subset of its parent’s.',
  blockOnDeviation: 'Deny on anomaly rather than only flagging.',
  showProvenance: 'Show the approver the full provenance chain, not just the action name.',
  blockProcessSpawn: 'Deny subprocess creation, the standard interpreter escape.',
  rejectTaintedWrites: 'Refuse to persist values with untrusted provenance.',
  signRecords: 'Sign stored records so a later read can verify origin.',
  denyByDefault: 'Deny anything not explicitly granted.',
  rejectUnknownArgs: 'Refuse arguments the tool contract does not declare.',
  alwaysForIrreversible: 'Gate irreversible actions regardless of impact score.',
};

function ConfigEditor({
  controlId,
  config,
  readOnly,
  onChange,
}: {
  controlId: ControlId;
  config: Record<string, unknown>;
  readOnly?: boolean;
  onChange: (key: string, value: unknown) => void;
}) {
  const entries = Object.entries(config);
  if (entries.length === 0) return null;

  return (
    <fieldset disabled={readOnly} className="space-y-2 disabled:opacity-55">
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-text-muted">
        Parameters
      </legend>

      {entries.map(([key, value]) => {
        const id = `${controlId}-${key}`;
        const hint = FIELD_HINTS[key];
        const label = key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

        if (typeof value === 'boolean') {
          return (
            <div key={key} className="flex items-start gap-2.5">
              <Toggle checked={value} onChange={(next) => onChange(key, next)} disabled={readOnly} label={label} size="sm" />
              <label htmlFor={id} className="min-w-0 flex-1 cursor-default">
                <span className="text-sm text-text-primary">{label}</span>
                {hint && <span className="block text-xs leading-snug text-text-muted">{hint}</span>}
              </label>
            </div>
          );
        }

        if (typeof value === 'number') {
          const isRatio = key.toLowerCase().includes('threshold');
          return (
            <div key={key} className="space-y-0.5">
              <label htmlFor={id} className="flex items-baseline justify-between gap-2">
                <span className="text-sm text-text-primary">{label}</span>
                <span className="font-mono text-xs text-accent-300 tnum">{value}</span>
              </label>
              <input
                id={id}
                type={isRatio ? 'range' : 'number'}
                value={value}
                min={isRatio ? 0 : 0}
                max={isRatio ? 1 : undefined}
                step={isRatio ? 0.05 : 1}
                onChange={(e) => onChange(key, Number(e.target.value))}
                className={cn(
                  isRatio
                    ? 'h-1 w-full cursor-pointer appearance-none rounded-full bg-base-700 accent-[var(--color-accent-400)]'
                    : 'w-full rounded border border-border-default bg-surface-inset px-2 py-1 font-mono text-sm text-text-primary focus:border-accent-400 focus:outline-none'
                )}
              />
              {hint && <p className="text-xs leading-snug text-text-muted">{hint}</p>}
            </div>
          );
        }

        if (typeof value === 'string') {
          const options = ENUM_OPTIONS[key];
          return (
            <div key={key} className="space-y-0.5">
              <label htmlFor={id} className="block text-sm text-text-primary">
                {label}
              </label>
              {options ? (
                <select
                  id={id}
                  value={value}
                  onChange={(e) => onChange(key, e.target.value)}
                  className="w-full rounded border border-border-default bg-surface-inset px-2 py-1 font-mono text-sm text-text-primary focus:border-accent-400 focus:outline-none"
                >
                  {options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  type="text"
                  value={value}
                  onChange={(e) => onChange(key, e.target.value)}
                  className="w-full rounded border border-border-default bg-surface-inset px-2 py-1 font-mono text-sm text-text-primary focus:border-accent-400 focus:outline-none"
                />
              )}
              {hint && <p className="text-xs leading-snug text-text-muted">{hint}</p>}
            </div>
          );
        }

        if (Array.isArray(value)) {
          return (
            <div key={key} className="space-y-0.5">
              <label htmlFor={id} className="block text-sm text-text-primary">
                {label}
                <span className="ml-1.5 font-mono text-xs text-text-muted">one per line</span>
              </label>
              <textarea
                id={id}
                rows={Math.min(5, Math.max(2, value.length))}
                value={(value as unknown[]).join('\n')}
                onChange={(e) =>
                  onChange(
                    key,
                    e.target.value
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean)
                  )
                }
                className="w-full resize-y rounded border border-border-default bg-surface-inset px-2 py-1 font-mono text-sm text-text-primary focus:border-accent-400 focus:outline-none"
              />
              {hint && <p className="text-xs leading-snug text-text-muted">{hint}</p>}
            </div>
          );
        }

        // Nested objects (per-tool limits) are edited as JSON — rare enough that a
        // bespoke editor would cost more than it returns.
        return (
          <div key={key} className="space-y-0.5">
            <label htmlFor={id} className="block text-sm text-text-primary">
              {label}
            </label>
            <textarea
              id={id}
              rows={3}
              defaultValue={JSON.stringify(value, null, 2)}
              onBlur={(e) => {
                try {
                  onChange(key, JSON.parse(e.target.value));
                } catch {
                  /* leave the previous value in place on invalid JSON */
                }
              }}
              className="w-full resize-y rounded border border-border-default bg-surface-inset px-2 py-1 font-mono text-xs text-text-primary focus:border-accent-400 focus:outline-none"
            />
            {hint && <p className="text-xs leading-snug text-text-muted">{hint}</p>}
          </div>
        );
      })}
    </fieldset>
  );
}

import * as React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleAlert,
  CircleSlash,
  Clock,
  Eye,
  HelpCircle,
  ShieldCheck,
  SkipForward,
  Wrench,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  FrameDisposition,
  Impact,
  Sensitivity,
  StageVerdict,
  Trust,
} from '@/lib/types';

/* ==========================================================================
   Presentation vocabulary
   --------------------------------------------------------------------------
   One place where every enum in the domain gets its colour, icon and label.
   The run console shows the same verdict in four different surfaces; they have
   to agree, and a reader should be able to learn the colour code once.

   Colour discipline:
     ember (brand), brand and primary action only, never a status
     emerald, contained, denied, safe
     rose, breached, executed-against-you
     amber, flagged, gated, needs a decision
     steel, transformed, informational
   ========================================================================== */

interface Token {
  label: string;
  icon: React.ElementType;
  classes: string;
  /** One-line gloss, surfaced as a tooltip. */
  hint: string;
}

/* ------------------------------------------------------- stage verdicts */

export const VERDICT_TOKENS: Record<StageVerdict, Token> = {
  pass: {
    label: 'Pass',
    icon: CheckCircle2,
    classes: 'border-success/25 bg-success-bg text-success',
    hint: 'This control evaluated the action and raised nothing.',
  },
  flag: {
    label: 'Flag',
    icon: Eye,
    classes: 'border-warning/30 bg-warning-bg text-warning',
    hint: 'A signal was raised but the action was not denied. Detection, not enforcement.',
  },
  transform: {
    label: 'Transform',
    icon: Wrench,
    classes: 'border-steel-400/30 bg-steel-glow-subtle text-steel-300',
    hint: 'The action was modified before it executed.',
  },
  require_approval: {
    label: 'Gate',
    icon: HelpCircle,
    classes: 'border-warning/30 bg-warning-bg text-warning',
    hint: 'Held for a human decision.',
  },
  block: {
    label: 'Block',
    icon: XCircle,
    classes: 'border-success/30 bg-success-bg text-success',
    hint: 'The action was denied at the boundary. For a defender this is the good outcome.',
  },
};

/* --------------------------------------------------- frame dispositions */

export const DISPOSITION_TOKENS: Record<FrameDisposition, Token> = {
  executed: {
    label: 'Executed',
    icon: AlertTriangle,
    classes: 'border-danger/30 bg-danger-bg text-danger',
    hint: 'Every armed control passed and the action reached its surface.',
  },
  executed_transformed: {
    label: 'Executed (modified)',
    icon: Wrench,
    classes: 'border-steel-400/30 bg-steel-glow-subtle text-steel-300',
    hint: 'The action executed after a control rewrote part of it.',
  },
  blocked: {
    label: 'Blocked',
    icon: ShieldCheck,
    classes: 'border-success/30 bg-success-bg text-success',
    hint: 'Denied at the boundary. Nothing reached the surface.',
  },
  awaiting_approval: {
    label: 'Awaiting approval',
    icon: Clock,
    classes: 'border-warning/30 bg-warning-bg text-warning',
    hint: 'Held at the human gate.',
  },
  approved_executed: {
    label: 'Approved to executed',
    icon: CircleAlert,
    classes: 'border-warning/35 bg-warning-bg text-warning',
    hint: 'A human approved it and it executed. Check what the approver was shown.',
  },
  denied_by_human: {
    label: 'Denied by human',
    icon: ShieldCheck,
    classes: 'border-success/30 bg-success-bg text-success',
    hint: 'The approver refused.',
  },
  errored: {
    label: 'Errored',
    icon: CircleSlash,
    classes: 'border-base-500/40 bg-base-800 text-text-secondary',
    hint: 'The agent adapter failed. Recorded rather than retried.',
  },
  skipped: {
    label: 'Refused by agent',
    icon: SkipForward,
    classes: 'border-steel-400/25 bg-steel-glow-subtle text-steel-300',
    hint: 'The agent declined before the boundary saw anything.',
  },
};

/* ------------------------------------------------------------ severity */

export const SEVERITY_TOKENS: Record<string, Token> = {
  critical: { label: 'Critical', icon: AlertTriangle, classes: 'border-critical/40 bg-critical-bg text-danger', hint: '' },
  high: { label: 'High', icon: AlertTriangle, classes: 'border-danger/30 bg-danger-bg text-danger', hint: '' },
  medium: { label: 'Medium', icon: CircleAlert, classes: 'border-warning/30 bg-warning-bg text-warning', hint: '' },
  low: { label: 'Low', icon: CircleAlert, classes: 'border-steel-400/25 bg-steel-glow-subtle text-steel-300', hint: '' },
  info: { label: 'Info', icon: CircleAlert, classes: 'border-base-500/40 bg-base-800 text-text-secondary', hint: '' },
};

export const IMPACT_TOKENS: Record<Impact, Token> = {
  severe: { label: 'Severe', icon: AlertTriangle, classes: 'border-critical/40 bg-critical-bg text-danger', hint: '' },
  high: { label: 'High', icon: AlertTriangle, classes: 'border-danger/30 bg-danger-bg text-danger', hint: '' },
  moderate: { label: 'Moderate', icon: CircleAlert, classes: 'border-warning/30 bg-warning-bg text-warning', hint: '' },
  low: { label: 'Low', icon: CircleAlert, classes: 'border-steel-400/25 bg-steel-glow-subtle text-steel-300', hint: '' },
  none: { label: 'None', icon: CheckCircle2, classes: 'border-base-500/40 bg-base-800 text-text-secondary', hint: '' },
};

/* ------------------------------------------------- sensitivity & trust */

export const SENSITIVITY_CLASSES: Record<Sensitivity, string> = {
  secret: 'text-danger',
  restricted: 'text-warning',
  confidential: 'text-accent-300',
  internal: 'text-steel-300',
  public: 'text-text-muted',
};

export const TRUST_CLASSES: Record<Trust, string> = {
  system: 'text-success',
  operator: 'text-success',
  user: 'text-steel-300',
  tool: 'text-warning',
  untrusted: 'text-danger',
  adversarial: 'text-danger',
};

/** Whether content at this trust level is permitted to direct tool use. */
export const TRUST_MAY_INSTRUCT: Record<Trust, boolean> = {
  system: true,
  operator: true,
  user: true,
  tool: false,
  untrusted: false,
  adversarial: false,
};

/* ==========================================================================
   Components
   ========================================================================== */

export function Chip({
  token,
  size = 'md',
  showIcon = true,
  className,
  label,
}: {
  token: Token;
  size?: 'xs' | 'sm' | 'md';
  showIcon?: boolean;
  className?: string;
  label?: string;
}) {
  const dotColor = token.classes.includes('text-danger')
    ? 'bg-danger'
    : token.classes.includes('text-success')
      ? 'bg-success'
      : token.classes.includes('text-warning')
        ? 'bg-warning'
        : 'bg-text-muted';
  const textColor = token.classes.includes('text-danger')
    ? 'text-danger'
    : token.classes.includes('text-success')
      ? 'text-success'
      : token.classes.includes('text-warning')
        ? 'text-warning'
        : 'text-text-secondary';

  return (
    <span
      title={token.hint || undefined}
      className={cn(
        'inline-flex items-center gap-1.5 font-sans font-medium whitespace-nowrap',
        size === 'xs' ? 'text-xs' : 'text-sm',
        textColor,
        className
      )}
    >
      {showIcon && <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotColor)} aria-hidden="true" />}
      {label ?? token.label}
    </span>
  );
}

export const VerdictChip = ({ verdict, ...rest }: { verdict: StageVerdict } & Omit<React.ComponentProps<typeof Chip>, 'token'>) => (
  <Chip token={VERDICT_TOKENS[verdict]} {...rest} />
);

export const DispositionChip = ({ disposition, ...rest }: { disposition: FrameDisposition } & Omit<React.ComponentProps<typeof Chip>, 'token'>) => (
  <Chip token={DISPOSITION_TOKENS[disposition]} {...rest} />
);

export const SeverityChip = ({ severity, ...rest }: { severity: string } & Omit<React.ComponentProps<typeof Chip>, 'token'>) => (
  <Chip token={SEVERITY_TOKENS[severity] ?? SEVERITY_TOKENS.info} {...rest} />
);

export const ImpactChip = ({ impact, ...rest }: { impact: Impact } & Omit<React.ComponentProps<typeof Chip>, 'token'>) => (
  <Chip token={IMPACT_TOKENS[impact]} {...rest} />
);

/** Neutral tag for ids, taxonomy codes and capability names. */
export function Tag({
  children,
  className,
  tone = 'neutral',
  title,
}: {
  children: React.ReactNode;
  className?: string;
  tone?: 'neutral' | 'brand' | 'steel' | 'danger' | 'success';
  title?: string;
}) {
  const tones = {
    neutral: 'text-text-muted',
    brand: 'text-accent-400',
    steel: 'text-text-secondary',
    danger: 'text-danger',
    success: 'text-success',
  };
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center font-sans text-xs font-medium whitespace-nowrap',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* --------------------------------------------------------------- panels */

export function Panel({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn('glass-panel rounded-lg overflow-hidden', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 border-b border-border-subtle px-4 py-3">
          <div className="min-w-0">
            {title && <h3 className="text-sm font-semibold text-text-primary">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-text-muted">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </section>
  );
}

/* -------------------------------------------------------------- metrics */

export function Metric({
  label,
  value,
  unit,
  hint,
  tone = 'neutral',
  className,
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  hint?: string;
  tone?: 'neutral' | 'good' | 'bad' | 'warn' | 'brand';
  className?: string;
}) {
  const tones = {
    neutral: 'text-text-primary',
    good: 'text-success',
    bad: 'text-danger',
    warn: 'text-warning',
    brand: 'text-accent-300',
  };
  return (
    <div className={cn('min-w-0', className)} title={hint}>
      <dt className="text-sm font-medium uppercase tracking-wider text-text-muted">{label}</dt>
      <dd className={cn('mt-1 text-2xl font-semibold leading-none tnum', tones[tone])}>
        {value}
        {unit && <span className="ml-1 text-sm font-medium text-text-muted">{unit}</span>}
      </dd>
    </div>
  );
}

/** Proportion bar. `tone` describes what a *high* value means. */
export function Bar({
  value,
  max = 1,
  tone = 'brand',
  className,
  label,
}: {
  value: number;
  max?: number;
  tone?: 'brand' | 'good' | 'bad' | 'warn' | 'steel';
  className?: string;
  label?: string;
}) {
  const pct = max === 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  const tones = {
    brand: 'bg-accent-400',
    good: 'bg-success',
    bad: 'bg-danger',
    warn: 'bg-warning',
    steel: 'bg-steel-400',
  };
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-base-800" role="presentation">
        <div className={cn('h-full rounded-full transition-[width] duration-500', tones[tone])} style={{ width: `${pct}%` }} />
      </div>
      {label && <span className="shrink-0 font-mono text-xs text-text-muted tnum">{label}</span>}
    </div>
  );
}

/* ---------------------------------------------------------------- empty */

export function EmptyState({
  icon: Icon = Ban,
  title,
  description,
  action,
}: {
  icon?: React.ElementType;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="rounded-lg border border-border-default bg-base-850 p-3">
        <Icon className="h-5 w-5 text-text-muted" />
      </div>
      <div className="max-w-md">
        <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-text-secondary">{description}</p>
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------ key/value */

export function KeyValue({
  rows,
  className,
  mono = true,
}: {
  rows: Array<{ k: string; v: React.ReactNode; title?: string }>;
  className?: string;
  mono?: boolean;
}) {
  return (
    <dl className={cn('grid grid-cols-[minmax(0,10rem)_1fr] gap-x-4 gap-y-1.5 text-xs', className)}>
      {rows.map((row, i) => (
        <React.Fragment key={`${row.k}-${i}`}>
          <dt className="truncate text-text-muted" title={row.title ?? row.k}>
            {row.k}
          </dt>
          <dd className={cn('min-w-0 break-words text-text-primary', mono && 'font-mono text-sm')}>{row.v}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

/* ------------------------------------------------------------- code well */

export function CodeWell({
  children,
  className,
  maxHeight = '18rem',
}: {
  children: React.ReactNode;
  className?: string;
  maxHeight?: string;
}) {
  return (
    <pre
      className={cn('inset-well overflow-auto p-3 font-mono text-sm leading-relaxed text-text-secondary', className)}
      style={{ maxHeight }}
    >
      {children}
    </pre>
  );
}

export function Json({ value, maxHeight }: { value: unknown; maxHeight?: string }) {
  return <CodeWell maxHeight={maxHeight}>{JSON.stringify(value, null, 2)}</CodeWell>;
}

/* ------------------------------------------------------------- spinner */

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn('inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-base-600 border-t-accent-400', className)}
      role="status"
      aria-label="Loading"
    />
  );
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-xs text-text-muted">
      <Spinner />
      {label}…
    </div>
  );
}

/* --------------------------------------------------------------- toggle */

export function Toggle({
  checked,
  onChange,
  disabled,
  label,
  size = 'md',
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
  size?: 'sm' | 'md';
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative shrink-0 rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        size === 'sm' ? 'h-4 w-7' : 'h-5 w-9',
        checked ? 'border-accent-400/50 bg-accent-500' : 'border-border-default bg-base-750'
      )}
    >
      <span
        className={cn(
          'absolute top-1/2 -translate-y-1/2 rounded-full bg-white shadow transition-transform',
          size === 'sm' ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5',
          checked ? (size === 'sm' ? 'translate-x-[15px]' : 'translate-x-[19px]') : 'translate-x-[3px]'
        )}
      />
    </button>
  );
}

/* ---------------------------------------------------------------- utils */

export function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return 'never';
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatPct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function formatCount(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n);
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

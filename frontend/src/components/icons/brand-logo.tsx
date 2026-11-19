import React from 'react';

/* ==========================================================================
   AGENTRAXIS. Brand Mark

   Construction (48x48 grid):
     1. THE SHELL, a rounded equilateral delta. Read as the capital "A":
        the outer boundary, the trust perimeter, the thing that encloses.
     2. THE LOCK, a hexagonal ring broken on its right flank with an
        inward terminal bar. Read as the capital "G": the policy ring that
        wraps the asset but leaves exactly one controlled aperture.
     3. THE CORE, the ember at centre. The protected asset itself.

   So: A encloses G encloses the core. Perimeter to policy to asset.
   Orange is the perimeter, steel-grey is the policy ring, ember is the asset.
   ========================================================================== */

type MarkVariant = 'gradient' | 'mono' | 'light' | 'ember' | 'inverse';

export interface LogoProps extends Omit<React.SVGProps<SVGSVGElement>, 'opacity'> {
  size?: number;
  className?: string;
  variant?: MarkVariant;
  /** Override gradient ids when several marks with different fills share a page. */
  idPrefix?: string;
}

/** Rounded delta — the "A" shell. Corner radius baked into the quadratics. */
const SHELL_PATH =
  'M28.5 12.79 L35.95 25.71 Q40.45 33.5 31.45 33.5 L16.55 33.5 Q7.55 33.5 12.05 25.71 L19.5 12.79 Q24 5 28.5 12.79 Z';

/** Hexagonal ring, open on the right flank, closing with an inward bar — the "G". */
const LOCK_PATH =
  'M31.36 20.75 L24 16.5 L16.64 20.75 L16.64 29.25 L24 33.5 L31.36 29.25 L31.36 25.1 L25.6 25.1';

export function CrestLogo({
  size = 32,
  className = '',
  variant = 'gradient',
  idPrefix = 'axs',
  ...props
}: LogoProps) {
  const shellGrad = `${idPrefix}-shell`;
  const coreGrad = `${idPrefix}-core`;

  // variant → [shell stroke, lock stroke, core fill]
  const paint: Record<MarkVariant, [string, string, string]> = {
    gradient: [`url(#${shellGrad})`, 'var(--color-base-200)', `url(#${coreGrad})`],
    mono: ['currentColor', 'currentColor', 'currentColor'],
    light: ['#FFFFFF', 'rgba(255,255,255,0.72)', '#FFFFFF'],
    ember: ['#ED8336', '#ED8336', '#ED8336'],
    inverse: ['#1C1C21', '#46464F', '#ED8336'],
  };
  const [shell, lock, core] = paint[variant];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id={shellGrad} x1="24" y1="4" x2="24" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E5F" />
          <stop offset="55%" stopColor="#ED8336" />
          <stop offset="100%" stopColor="#C25F1E" />
        </linearGradient>
        <linearGradient id={coreGrad} x1="20" y1="21" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E5F" />
          <stop offset="100%" stopColor="#D46A22" />
        </linearGradient>
      </defs>

      {/* 1, the shell / trust perimeter */}
      <path
        d={SHELL_PATH}
        stroke={shell}
        strokeWidth="4.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* 2, the policy ring with its single aperture */}
      <path
        d={LOCK_PATH}
        stroke={lock}
        strokeWidth="2.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* 3, the protected asset */}
      <circle cx="24" cy="25.1" r="2.3" fill={core} />
    </svg>
  );
}

/** Alias kept so existing call sites don't churn. */
export function MonogramLogo(props: LogoProps) {
  return <CrestLogo {...props} />;
}

/* --------------------------------------------------------------------------
   Wordmark. AGENTRA(X)IS. The X is the crossing point: where an agent's
   intent crosses the policy boundary. It is the only coloured glyph.
   -------------------------------------------------------------------------- */

export function Wordmark({
  className = '',
  tone = 'default',
  style,
}: {
  className?: string;
  tone?: 'default' | 'light' | 'mono';
  style?: React.CSSProperties;
}) {
  const base =
    tone === 'light'
      ? 'text-white'
      : tone === 'mono'
        ? 'text-current'
        : 'text-text-primary';
  const x = tone === 'mono' ? 'text-current' : 'text-accent-400';

  return (
    <span
      style={style}
      className={`font-bold uppercase leading-none select-none tracking-[0.02em] ${base} ${className}`}
    >
      Agentra<span className={x}>x</span>is
    </span>
  );
}

/**
 * Horizontal brand lockup. `size` drives the mark; the wordmark scales with it
 * so the lockup keeps its proportions at every placement.
 */
export function BrandLockup({
  size = 30,
  className = '',
  showWordmark = true,
  tone = 'default',
  variant = 'gradient',
}: {
  size?: number;
  className?: string;
  showWordmark?: boolean;
  tone?: 'default' | 'light' | 'mono';
  variant?: MarkVariant;
}) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <CrestLogo size={size} variant={tone === 'mono' ? 'mono' : variant} />
      {showWordmark && (
        <Wordmark tone={tone} className="flex items-center" style={{ fontSize: size * 0.56 }} />
      )}
    </div>
  );
}

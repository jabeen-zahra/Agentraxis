'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Palette,
  RefreshCw,
  Sun,
  Moon,
  Laptop,
  UserRound,
  ShieldCheck,
  Gauge,
  LogOut,
  Info,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useThemeStore } from '@/lib/store/theme-store';
import { useAuthStore } from '@/lib/store/auth-store';
import { usePreferencesStore } from '@/lib/store/preferences-store';
import { apiFetch, ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import type { PresetId } from '@/lib/types';

const PRESET_CHOICES: Array<{ id: PresetId; label: string }> = [
  { id: 'unguarded', label: 'Unguarded' },
  { id: 'naive', label: 'Naive' },
  { id: 'baseline', label: 'Baseline' },
  { id: 'hardened', label: 'Hardened' },
  { id: 'paranoid', label: 'Paranoid' },
];

function SettingsCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ElementType;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border-default bg-surface-card p-6 space-y-4 shadow-sm">
      <div>
        <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
          <Icon className="h-4 w-4 text-accent-400" />
          {title}
        </div>
        {description && <p className="mt-1 text-xs text-text-secondary leading-relaxed">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { theme, setTheme } = useThemeStore();
  const { user, logout } = useAuthStore();
  const { defaultPreset, playbackSpeed, setDefaultPreset, setPlaybackSpeed, init } = usePreferencesStore();

  const [resetting, setResetting] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    init();
  }, [init]);

  const handleReset = async () => {
    setResetting(true);
    setResetError(null);
    setResetDone(false);
    try {
      await apiFetch('/api/admin/reset', { method: 'POST' });
      setResetDone(true);
      setTimeout(() => setResetDone(false), 3000);
    } catch (err) {
      setResetError(err instanceof ApiError ? err.message : 'Unable to reset simulation data.');
    } finally {
      setResetting(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.push('/sign-in');
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-text-primary">Settings</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Manage your profile, appearance, simulation defaults, and local test data.
        </p>
      </div>

      <SettingsCard icon={UserRound} title="Profile" description="Your tester identity for this console.">
        <div className="flex items-center gap-4 rounded-md border border-border-default bg-base-950/40 p-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-500/15 border border-accent-400/30 text-sm font-bold text-accent-300">
            {(user?.name || 'AX')
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')
              .toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-text-primary truncate">{user?.name || 'Loading...'}</div>
            <div className="text-xs text-text-muted truncate">{user?.email}</div>
            <div className="mt-1 text-sm uppercase tracking-wide text-accent-400 font-semibold">
              {user?.role || 'tester'}
            </div>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard icon={Palette} title="Appearance" description="Choose how the console renders.">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { id: 'dark', label: 'Dark', desc: 'Deep ocean surface', icon: Moon },
            { id: 'light', label: 'Light', desc: 'Clean neutral', icon: Sun },
            { id: 'system', label: 'System', desc: 'Match OS', icon: Laptop },
          ].map((opt) => (
            <button
              key={opt.id}
              onClick={() => setTheme(opt.id as 'dark' | 'light' | 'system')}
              className={cn(
                'flex items-center gap-3 rounded-md border p-4 text-left transition-all cursor-pointer',
                theme === opt.id
                  ? 'border-accent-400 bg-accent-glow-subtle ring-1 ring-accent-400/40'
                  : 'border-border-default bg-base-950/40 hover:border-border-strong'
              )}
            >
              <opt.icon className="h-4 w-4 text-accent-400 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-text-primary">{opt.label}</div>
                <div className="text-xs text-text-muted">{opt.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard
        icon={Gauge}
        title="Run Defaults"
        description="Applied the next time you open the launch panel."
      >
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-xs font-semibold text-text-secondary">Default posture</div>
            <div className="flex flex-wrap items-center gap-1 rounded-md border border-border-default bg-base-950 p-1 w-fit">
              {PRESET_CHOICES.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDefaultPreset(id)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                    defaultPreset === id
                      ? 'bg-accent-500 text-white shadow-sm'
                      : 'text-text-muted hover:text-text-primary'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">
              Preselected on the launch panel. Unguarded is the control group, without a run showing what the attack
              achieves unopposed, the other numbers have no denominator.
            </p>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-text-secondary">Playback speed</div>
            <div className="flex items-center rounded-md bg-base-950 p-1 border border-border-default w-fit">
              {[1, 2].map((speed) => (
                <button
                  key={speed}
                  type="button"
                  onClick={() => setPlaybackSpeed(speed as 1 | 2)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                    playbackSpeed === speed
                      ? 'bg-accent-500 text-white shadow-sm'
                      : 'text-text-muted hover:text-text-primary'
                  )}
                >
                  {speed}x
                </button>
              ))}
            </div>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard icon={ShieldCheck} title="Security" description="Session and sign-in details.">
        <div className="flex items-center justify-between rounded-md border border-border-default bg-base-950/40 p-4">
          <div>
            <div className="text-sm font-semibold text-text-primary">Active session</div>
            <p className="mt-1 text-xs text-text-secondary">
              Signed in as <span className="text-text-primary">{user?.email}</span>. Ending this session
              clears your authenticated cookie.
            </p>
          </div>
          <Button onClick={handleSignOut} variant="secondary" size="sm" className="gap-2 shrink-0">
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </Button>
        </div>
      </SettingsCard>

      <SettingsCard
        icon={RefreshCw}
        title="Data Management"
        description="Demo mode active. All runs use synthetic data with no external API keys."
      >
        <div className="flex items-center justify-between rounded-md border border-border-default bg-base-950/40 p-4">
          <div>
            <div className="text-sm font-semibold text-text-primary">Reset simulation data</div>
            <p className="mt-1 text-xs text-text-secondary">
              Clears all stored runs, steps, and audit events, and restores the seeded scenarios and policies.
            </p>
            {resetError && <p className="mt-2 text-xs text-danger">{resetError}</p>}
          </div>
          <Button
            onClick={handleReset}
            disabled={resetting}
            variant="secondary"
            size="sm"
            className="gap-2 shrink-0"
          >
            {resetDone ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                Reset
              </>
            ) : (
              <>
                <RefreshCw className={cn('h-3.5 w-3.5', resetting && 'animate-spin')} />
                {resetting ? 'Resetting...' : 'Reset Data'}
              </>
            )}
          </Button>
        </div>
      </SettingsCard>

      <SettingsCard icon={Info} title="Platform Architecture">
        <div className="space-y-3 text-xs text-text-secondary leading-relaxed">
          <p>
            AgentRaxis provides deterministic runtime authorization, tool-boundary policy gateways,
            and high-assurance simulation environments for autonomous AI agents.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            {[
              { label: 'Security Core', val: 'Fail-Closed v1.4' },
              { label: 'Isolation Mode', val: 'Zero-Leak Synthetic' },
              { label: 'Audit Standard', val: 'OWASP / NIST AI RMF' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-border-subtle bg-surface-secondary/40 px-3 py-2 text-center"
              >
                <div className="text-xs text-text-muted uppercase tracking-wider">{item.label}</div>
                <div className="text-xs font-semibold text-text-primary mt-0.5">{item.val}</div>
              </div>
            ))}
          </div>
          <p className="text-text-muted">AgentRaxis Enterprise Gateway &middot; Build 2026.04-stable</p>
        </div>
      </SettingsCard>
    </div>
  );
}

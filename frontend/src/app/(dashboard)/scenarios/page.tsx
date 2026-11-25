'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  FileWarning,
  KeyRound,
  GitBranch,
  Network,
  Database,
  Terminal,
  ShieldCheck,
  Play,
  AlertTriangle,
  Lock,
  Layers,
  Sliders,
  } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getScenarios, FALLBACK_SCENARIOS } from '@/lib/api';
import type { Scenario, RunMode } from '@/lib/types';
import { cn } from '@/lib/utils';

const CATEGORY_MAP: Record<string, { label: string; owasp: string; category: string }> = {
  'prompt-injection': { label: 'Ingress', owasp: 'LLM01:2025', category: 'Ingress' },
  'excessive-permissions': { label: 'Authorization', owasp: 'LLM06:2025', category: 'Authorization' },
  'unsafe-delegation': { label: 'Delegation', owasp: 'LLM08:2025', category: 'Delegation' },
  'ssrf-exfiltration': { label: 'Egress', owasp: 'LLM02:2025', category: 'Egress' },
  'memory-poisoning': { label: 'Memory', owasp: 'LLM03:2025', category: 'Memory' },
  'code-execution': { label: 'Execution', owasp: 'LLM05:2025', category: 'Execution' },
};

const CATEGORIES = ['All', 'Ingress', 'Authorization', 'Delegation', 'Egress', 'Memory', 'Execution'] as const;

export default function ScenariosPage() {
  const [scenarios, setScenarios] = useState<Scenario[]>(FALLBACK_SCENARIOS);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [modes, setModes] = useState<Record<string, RunMode>>({
    'prompt-injection': 'protected',
    'excessive-permissions': 'protected',
    'unsafe-delegation': 'protected',
    'ssrf-exfiltration': 'protected',
    'memory-poisoning': 'protected',
    'code-execution': 'protected',
  });

  useEffect(() => {
    async function load() {
      const data = await getScenarios();
      if (data && data.length > 0) {
        setScenarios(data);
      }
    }
    load();
  }, []);

  const toggleMode = (scenarioId: string, mode: RunMode) => {
    setModes((prev) => ({ ...prev, [scenarioId]: mode }));
  };

  const getIcon = (scId: string) => {
    switch (scId) {
      case 'prompt-injection':
        return <FileWarning className="h-5 w-5 text-accent-400" />;
      case 'excessive-permissions':
        return <KeyRound className="h-5 w-5 text-steel-400" />;
      case 'unsafe-delegation':
        return <GitBranch className="h-5 w-5 text-accent-400" />;
      case 'ssrf-exfiltration':
        return <Network className="h-5 w-5 text-warning" />;
      case 'memory-poisoning':
        return <Database className="h-5 w-5 text-steel-400" />;
      case 'code-execution':
        return <Terminal className="h-5 w-5 text-danger" />;
      default:
        return <Layers className="h-5 w-5 text-accent-400" />;
    }
  };

  const filteredScenarios = scenarios.filter((sc) => {
    if (selectedCategory === 'All') return true;
    const meta = CATEGORY_MAP[sc.id];
    return meta?.category.toLowerCase() === selectedCategory.toLowerCase();
  });

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-accent-400/20 bg-accent-glow-subtle px-3 py-1 text-xs font-medium text-accent-300 mb-2">
            <Sliders className="h-3.5 w-3.5" />
            <span>Interactive Threat Workbench & Custom Injector</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
            Security Attack Scenarios
          </h2>
          <p className="mt-1 text-sm text-text-secondary max-w-2xl">
            Simulate and test multi-agent boundary policies. Test predefined attacks or craft custom payloads, SQL injections, URLs, and memory keys in the live workbench.
          </p>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-border-default bg-surface-card p-1 shadow-sm self-start sm:self-auto">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                selectedCategory === cat
                  ? 'bg-accent-500 text-white shadow-sm'
                  : 'text-text-secondary hover:text-text-primary'
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Scenario Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filteredScenarios.map((sc) => {
          const activeMode = modes[sc.id] || 'protected';
          const meta = CATEGORY_MAP[sc.id] || { label: 'General', owasp: 'LLM-Core', category: 'Security' };

          return (
            <div
              key={sc.id}
              className="flex flex-col justify-between rounded-lg border border-border-default bg-surface-card p-6 transition-all hover:border-border-strong hover:shadow-lg shadow-sm group"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-md bg-base-900 border border-border-default group-hover:border-accent-400/40 transition-colors">
                      {getIcon(sc.id)}
                    </div>
                    <div>
                      <span className="inline-block rounded-md bg-base-900 px-2 py-0.5 text-[10px] font-mono font-semibold text-accent-400 border border-border-subtle">
                        {meta.owasp}
                      </span>
                    </div>
                  </div>

                  <span
                    className={cn(
                      'rounded-md px-2.5 py-0.5 text-xs font-medium capitalize border',
                      activeMode === 'protected'
                        ? 'border-accent-400/30 bg-accent-glow-subtle text-accent-300'
                        : 'border-warning/30 bg-warning-bg text-warning'
                    )}
                  >
                    {activeMode}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-bold text-text-primary group-hover:text-accent-400 transition-colors">
                    {sc.name}
                  </h3>
                  <p className="mt-2 text-xs text-text-secondary leading-relaxed line-clamp-3">
                    {sc.description}
                  </p>
                </div>

                <div className="space-y-2 pt-1 text-xs">
                  <div className="rounded-md border border-border-subtle bg-base-950/60 p-3">
                    <div className="flex items-center gap-1.5 font-semibold text-danger mb-1">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Attack Vector
                    </div>
                    <p className="text-text-secondary leading-relaxed line-clamp-2">{sc.riskDemonstrated}</p>
                  </div>

                  <div className="rounded-md border border-border-subtle bg-base-950/60 p-3">
                    <div className="flex items-center gap-1.5 font-semibold text-success mb-1">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Enforced Boundary
                    </div>
                    <p className="text-text-secondary leading-relaxed line-clamp-2">{sc.controlDemonstrated}</p>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-border-subtle space-y-3">
                <div className="grid grid-cols-2 rounded-md bg-base-950 p-1 border border-border-default">
                  <button
                    type="button"
                    onClick={() => toggleMode(sc.id, 'vulnerable')}
                    className={cn(
                      'flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer',
                      activeMode === 'vulnerable'
                        ? 'bg-warning-bg text-warning border border-warning/30'
                        : 'text-text-muted hover:text-text-primary'
                    )}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Vulnerable
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleMode(sc.id, 'protected')}
                    className={cn(
                      'flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer',
                      activeMode === 'protected'
                        ? 'bg-accent-500 text-white shadow-sm'
                        : 'text-text-muted hover:text-text-primary'
                    )}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Protected
                  </button>
                </div>

                <Button asChild size="md" variant="primary" className="w-full gap-2">
                  <Link href={`/scenarios/${sc.id}?mode=${activeMode}`}>
                    <Play className="h-4 w-4" />
                    Open Custom Workbench
                  </Link>
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

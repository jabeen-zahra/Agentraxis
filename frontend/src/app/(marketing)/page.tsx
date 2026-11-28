'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowRight, Play, Network, SlidersHorizontal, Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CrestLogo } from '@/components/icons';
import { InteractiveNetworkSimulator } from '@/components/marketing/network-simulator';
import { PipelineDemo } from '@/components/marketing/pipeline-demo';
import { cn } from '@/lib/utils';
import type { ScenarioId } from '@/lib/types';

const Hero3DCanvas = dynamic(
  () => import('@/components/marketing/hero-3d-canvas').then((m) => m.Hero3DCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] sm:h-[400px] items-center justify-center">
        <CrestLogo size={72} className="opacity-50" />
      </div>
    ),
  }
);

const SCENARIO_TABS: Array<{ id: ScenarioId; label: string }> = [
  { id: 'prompt-injection', label: 'Prompt Injection' },
  { id: 'excessive-permissions', label: 'Excessive Scope' },
  { id: 'unsafe-delegation', label: 'Unsafe Delegation' },
  { id: 'ssrf-exfiltration', label: 'SSRF & Egress' },
  { id: 'memory-poisoning', label: 'Memory Poisoning' },
  { id: 'code-execution', label: 'Code Execution' },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: Network,
    title: 'Map your topology',
    desc: 'Pick a reference architecture or build your own graph of agents, tools, and data stores.',
  },
  {
    step: '02',
    icon: SlidersHorizontal,
    title: 'Arm a posture',
    desc: 'Choose from five presets or tune individual controls like taint tracking and egress allowlists.',
  },
  {
    step: '03',
    icon: Activity,
    title: 'Inspect every frame',
    desc: 'Run seeded campaigns, see which control stopped the chain, and replay counterfactual diffs.',
  },
];

export default function LandingPage() {
  const [demoView, setDemoView] = useState<'pipeline' | 'packets'>('pipeline');
  const [activeScenario, setActiveScenario] = useState<ScenarioId>('prompt-injection');

  return (
    <div className="flex flex-col text-text-primary">
      {/* 1. Hero */}
      <section className="pt-24 pb-16 md:pt-32 md:pb-24 px-6">
        <div className="max-w-[1140px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-border-default bg-surface-card px-3 py-1 text-xs font-medium text-text-secondary">
              <CrestLogo size={16} />
              <span>AI Agent Security Range</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-text-primary">
              Test your agent controls before an attacker does.
            </h1>

            <p className="text-base text-text-secondary max-w-lg mx-auto lg:mx-0 leading-relaxed">
              Build your agent topology, run real adversarial techniques, and see control by control where the attack chain breaks.
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-2">
              <Button asChild size="lg" variant="primary" className="rounded-lg gap-2 px-5">
                <Link href="/range">
                  <Play className="h-4 w-4" />
                  Open Range
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary" className="rounded-lg gap-2 px-5">
                <Link href="/runs">
                  View Runs
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>

            <div className="pt-5 border-t border-border-subtle grid grid-cols-3 gap-6 max-w-sm mx-auto lg:mx-0 text-left">
              <div>
                <div className="text-xl font-semibold text-text-primary">15</div>
                <div className="text-xs text-text-muted">Security controls</div>
              </div>
              <div>
                <div className="text-xl font-semibold text-text-primary">37</div>
                <div className="text-xs text-text-muted">ATLAS techniques</div>
              </div>
              <div>
                <div className="text-xl font-semibold text-text-primary">12</div>
                <div className="text-xs text-text-muted">Attack campaigns</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-border-default bg-surface-card p-2">
              <Hero3DCanvas />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Live Interactive Range Demo */}
      <section id="demo" className="py-20 px-6 border-t border-border-default bg-surface-secondary/40">
        <div className="max-w-[1140px] mx-auto space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text-primary">
                Try the pipeline live
              </h2>
              <p className="mt-1 text-sm text-text-secondary">
                Run the real 15-stage engine or step through packet flow across scenarios.
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-border-default bg-surface-card p-1 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setDemoView('pipeline')}
                className={cn(
                  'rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  demoView === 'pipeline'
                    ? 'bg-accent-500 text-white'
                    : 'text-text-secondary hover:text-text-primary'
                )}
              >
                15-Stage Pipeline
              </button>
              <button
                type="button"
                onClick={() => setDemoView('packets')}
                className={cn(
                  'rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  demoView === 'packets'
                    ? 'bg-accent-500 text-white'
                    : 'text-text-secondary hover:text-text-primary'
                )}
              >
                Packet Flow
              </button>
            </div>
          </div>

          {demoView === 'pipeline' ? (
            <PipelineDemo />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {SCENARIO_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveScenario(tab.id)}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer border',
                      activeScenario === tab.id
                        ? 'border-accent-400/50 bg-accent-glow-subtle text-accent-300'
                        : 'border-border-default bg-surface-card text-text-secondary hover:text-text-primary'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <InteractiveNetworkSimulator scenarioId={activeScenario} defaultMode="protected" />
            </div>
          )}
        </div>
      </section>

      {/* 3. Simple 3-Step Workflow */}
      <section className="py-20 px-6 border-t border-border-default">
        <div className="max-w-[1140px] mx-auto space-y-10">
          <div className="max-w-lg">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text-primary">
              Three steps to verify your boundary
            </h2>
            <p className="mt-1.5 text-sm text-text-secondary">
              Every run is seeded and deterministic, so flipping one control gives an exact diff.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-border-default bg-surface-card p-6 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-default bg-surface-secondary text-accent-400">
                    <item.icon className="h-4 w-4" />
                  </div>
                  <span className="font-mono text-xs text-text-muted">{item.step}</span>
                </div>
                <h3 className="text-base font-semibold text-text-primary">{item.title}</h3>
                <p className="text-sm text-text-secondary leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Clean CTA */}
      <section className="py-20 px-6 border-t border-border-default bg-surface-secondary/30">
        <div className="max-w-xl mx-auto text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text-primary">
            Ready to test your agent?
          </h2>
          <p className="text-sm text-text-secondary">
            Sign in to the console, clone a reference topology, and sweep all five postures.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" variant="primary" className="rounded-lg px-6">
              <Link href="/range">Open Range</Link>
            </Button>
            <Button asChild size="lg" variant="secondary" className="rounded-lg px-6">
              <Link href="/dashboard">Go to Overview</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

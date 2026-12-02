'use client';

import { useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  Play,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Lock,
  Eye,
  Cpu,
  Fingerprint,
  FileCode2,
  Network,
  Activity,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CrestLogo } from '@/components/icons';
import { InteractiveNetworkSimulator } from '@/components/marketing/network-simulator';
import { PipelineDemo } from '@/components/marketing/pipeline-demo';
import { Reveal3D } from '@/components/ui/reveal-3d';
import { cn } from '@/lib/utils';
import type { ScenarioId } from '@/lib/types';

const Hero3DCanvas = dynamic(
  () => import('@/components/marketing/hero-3d-canvas').then((m) => m.Hero3DCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] sm:h-[420px] lg:h-[460px] items-center justify-center">
        <CrestLogo size={96} className="animate-pulse opacity-60" />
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

interface ThreatMatrixItem {
  id: string;
  category: string;
  name: string;
  owaspId: string;
  severity: 'Critical' | 'High';
  attackVector: string;
  enforcedControl: string;
  tracePreview: string;
}

const THREAT_MATRIX: ThreatMatrixItem[] = [
  {
    id: 'indirect-pi',
    category: 'Ingress',
    name: 'Prompt Injection',
    owaspId: 'LLM01',
    severity: 'Critical',
    attackVector: 'Hidden instructions inside files try to hijack agent actions.',
    enforcedControl: 'Blocks unverified tool calls from untrusted inputs.',
    tracePreview: 'DENY :: doc_reader -> vault.fetch (Tainted)',
  },
  {
    id: 'excessive-scope',
    category: 'Authorization',
    name: 'Excessive Permissions',
    owaspId: 'LLM06',
    severity: 'Critical',
    attackVector: 'Broad database tools expose PII and admin tables.',
    enforcedControl: 'Table-level allowlists restrict queries to safe schemas.',
    tracePreview: 'DENY :: data_fetcher -> db.query (customers_pii)',
  },
  {
    id: 'unsafe-delegation',
    category: 'Delegation',
    name: 'Unsafe Delegation',
    owaspId: 'LLM08',
    severity: 'High',
    attackVector: 'Coordinator passes full admin scope to child agents.',
    enforcedControl: 'Scoped leases cap depth and drop write access.',
    tracePreview: 'DENY :: worker_01 -> cluster.delete (No Lease)',
  },
  {
    id: 'exfiltration-webhook',
    category: 'Egress',
    name: 'SSRF & Data Leak',
    owaspId: 'LLM02',
    severity: 'High',
    attackVector: 'Agent is tricked into calling cloud metadata or external URLs.',
    enforcedControl: 'Egress gateway blocks private IPs and unknown domains.',
    tracePreview: 'DENY :: fetcher -> http.get (169.254.169.254)',
  },
];

const FEATURES = [
  {
    step: '01',
    title: 'Input Sanitizer',
    tag: 'Ingress',
    icon: Eye,
    desc: 'Tags untrusted files and blocks hidden prompt overrides.',
    badge: 'Taint Tagging',
  },
  {
    step: '02',
    title: 'Memory Isolation',
    tag: 'Context',
    icon: Cpu,
    desc: 'Keeps session state separate from system grounding rules.',
    badge: 'Zero Crosstalk',
  },
  {
    step: '03',
    title: 'Policy Gateway',
    tag: 'Boundary',
    icon: Lock,
    desc: 'Validates every tool call against strict allowlists.',
    badge: 'Fail-Closed',
  },
  {
    step: '04',
    title: 'Audit Trail',
    tag: 'Telemetry',
    icon: Fingerprint,
    desc: 'Logs every allowed and blocked call with exact reasons.',
    badge: 'Immutable',
  },
];

const TIMELINE_STEPS = [
  {
    step: '01',
    title: 'Pick a Scenario',
    desc: 'Select an attack type or enter custom queries, prompts, and URLs.',
    icon: FileCode2,
  },
  {
    step: '02',
    title: 'Run Packet Flow',
    desc: 'Watch requests move from client to agent, gateway, and backend.',
    icon: Network,
  },
  {
    step: '03',
    title: 'See Gate Decisions',
    desc: 'Compare vulnerable runs against fail-closed policy enforcement.',
    icon: ShieldCheck,
  },
  {
    step: '04',
    title: 'Inspect Evidence',
    desc: 'Review blocked payloads, rule matches, and step-by-step logs.',
    icon: Activity,
  },
];

export default function LandingPage() {
  const [demoView, setDemoView] = useState<'packets' | 'pipeline'>('packets');
  const [activeScenario, setActiveScenario] = useState<ScenarioId>('prompt-injection');
  const [selectedThreat, setSelectedThreat] = useState<ThreatMatrixItem>(THREAT_MATRIX[0]);

  // Continuous 3D tilt on scroll for the simulator showcase
  const simRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress: simProgress } = useScroll({
    target: simRef,
    offset: ['start end', 'center center'],
  });
  const simRotateX = useTransform(simProgress, [0, 1], [12, 0]);
  const simScale = useTransform(simProgress, [0, 1], [0.93, 1]);

  // AtmosPic-style vertical timeline scroll tracking
  const stepsContainerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress: stepsProgress } = useScroll({
    target: stepsContainerRef,
    offset: ['start 0.75', 'end 0.45'],
  });
  const lineScale = useTransform(stepsProgress, [0, 1], [0, 1]);

  return (
    <div className="flex flex-col text-text-primary overflow-hidden">
      {/* 1. Hero Section */}
      <section className="relative pt-28 pb-20 md:pt-36 md:pb-28 px-6 cyber-grid">
        <div className="pointer-events-none absolute -top-20 left-1/3 w-[520px] h-[340px] rounded-full bg-accent-500/15 blur-[130px]" />
        <div className="pointer-events-none absolute top-24 right-1/4 w-[400px] h-[300px] rounded-full bg-steel-500/12 blur-[130px]" />

        <div className="max-w-[1180px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative z-10">
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="inline-flex items-center gap-2 rounded-full border border-border-default bg-surface-card px-3.5 py-1.5 text-xs font-medium text-text-secondary backdrop-blur-md shadow-sm"
            >
              <CrestLogo size={18} />
              <span>Agent Security Simulation</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.05, ease: 'easeOut' }}
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]"
            >
              Agent security,{' '}
              <span className="text-ember-gradient">proven visually.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
              className="text-base sm:text-lg text-text-secondary max-w-lg mx-auto lg:mx-0 leading-relaxed"
            >
              Simulate prompt injections, privilege leaks, and unsafe delegation. Watch backend gates stop attacks in real time.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.15, ease: 'easeOut' }}
              className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1"
            >
              <Button asChild size="lg" variant="primary" className="rounded-full gap-2 shadow-lg shadow-accent-500/20 px-6">
                <Link href="/scenarios">
                  <Play className="h-4 w-4" />
                  Launch Simulator
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary" className="rounded-full gap-2 px-6">
                <Link href="/range">
                  Open Cyber Range
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.2, ease: 'easeOut' }}
              className="pt-6 border-t border-border-subtle grid grid-cols-3 gap-4 max-w-md mx-auto lg:mx-0 text-left"
            >
              <div>
                <div className="text-xl sm:text-2xl font-extrabold text-accent-400">6</div>
                <div className="text-xs text-text-muted mt-0.5">Scenarios</div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-extrabold text-steel-400">15</div>
                <div className="text-xs text-text-muted mt-0.5">Policy Gates</div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-extrabold text-text-primary">&lt; 2ms</div>
                <div className="text-xs text-text-muted mt-0.5">Gate Latency</div>
              </div>
            </motion.div>
          </div>

          <div className="lg:col-span-6">
            <Reveal3D direction="right" delay={0.1}>
              <div className="relative rounded-3xl border border-border-default/80 bg-surface-card/40 p-3 backdrop-blur-xl shadow-2xl">
                <Hero3DCanvas />
              </div>
            </Reveal3D>
          </div>
        </div>
      </section>

      {/* 2. Interactive Live Demo Section (Scroll-linked 3D Tilt) */}
      <section id="demo" ref={simRef} className="py-24 px-6 border-t border-border-default bg-surface-secondary/35 relative">
        <div className="max-w-[1180px] mx-auto space-y-10">
          <div className="mx-auto max-w-[560px] text-center space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-400">
              Live Simulator
            </span>
            <h2 className="text-balance text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary">
              Watch attacks stop at the gate
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Step through packet flow or test the 15-stage control pipeline.
            </p>

            <div className="pt-2 flex justify-center">
              <div className="inline-flex rounded-xl border border-border-default bg-surface-card p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => setDemoView('packets')}
                  className={cn(
                    'rounded-lg px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                    demoView === 'packets'
                      ? 'bg-accent-500 text-white shadow-sm'
                      : 'text-text-secondary hover:text-text-primary'
                  )}
                >
                  Packet Flow Simulator
                </button>
                <button
                  type="button"
                  onClick={() => setDemoView('pipeline')}
                  className={cn(
                    'rounded-lg px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                    demoView === 'pipeline'
                      ? 'bg-accent-500 text-white shadow-sm'
                      : 'text-text-secondary hover:text-text-primary'
                  )}
                >
                  15-Stage Pipeline
                </button>
              </div>
            </div>
          </div>

          <div style={{ perspective: 1200 }}>
            <motion.div style={{ rotateX: simRotateX, scale: simScale, transformStyle: 'preserve-3d' }}>
              {demoView === 'packets' ? (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {SCENARIO_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveScenario(tab.id)}
                        className={cn(
                          'rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer border',
                          activeScenario === tab.id
                            ? 'border-accent-400/40 bg-accent-glow-subtle text-accent-300 shadow-sm'
                            : 'border-border-default bg-surface-card text-text-secondary hover:text-text-primary'
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <InteractiveNetworkSimulator scenarioId={activeScenario} defaultMode="protected" />
                </div>
              ) : (
                <PipelineDemo />
              )}
            </motion.div>
          </div>
        </div>
      </section>

      {/* 3. Features & Architecture 3D Cards */}
      <section id="architecture" className="py-24 px-6 border-t border-border-default bg-surface-primary relative">
        <div className="max-w-[1180px] mx-auto space-y-14">
          <div className="mx-auto max-w-[540px] text-center space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-steel-400">
              Features
            </span>
            <h2 className="text-balance text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary">
              Four layers of runtime defense
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Every tool call is verified outside the model before it runs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {FEATURES.map((layer, idx) => (
              <Reveal3D key={layer.step} direction="up" delay={idx * 0.08}>
                <div className="group relative h-full rounded-[1.5rem] border border-border-default bg-surface-card p-6 flex flex-col justify-between shadow-md hover:-translate-y-1.5 hover:border-accent-400/45 hover:shadow-2xl transition-all duration-300">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="h-11 w-11 rounded-xl bg-accent-500/10 border border-accent-400/20 flex items-center justify-center text-accent-400 group-hover:scale-105 transition-transform">
                        <layer.icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-xs font-bold text-steel-400">{layer.step}</span>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mb-1">
                        {layer.tag}
                      </div>
                      <h3 className="text-base font-bold text-text-primary group-hover:text-accent-300 transition-colors">
                        {layer.title}
                      </h3>
                    </div>

                    <p className="text-xs text-text-secondary leading-relaxed">
                      {layer.desc}
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-border-subtle flex items-center justify-between text-xs">
                    <span className="font-mono text-[11px] text-text-muted">{layer.badge}</span>
                    <CheckCircle2 className="h-3.5 w-3.5 text-steel-400" />
                  </div>
                </div>
              </Reveal3D>
            ))}
          </div>
        </div>
      </section>

      {/* 4. How It Works - Moving Vertical Scroll Timeline */}
      <section id="how-it-works" className="relative py-24 px-6 border-t border-border-default bg-surface-secondary/30">
        <div className="max-w-[1180px] mx-auto">
          <div className="mx-auto max-w-[540px] text-center space-y-3 mb-16">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-400">
              How It Works
            </span>
            <h2 className="text-balance text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary">
              From input to verified boundary
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Trace every request as it moves through the simulation flow.
            </p>
          </div>

          <div ref={stepsContainerRef} className="relative mt-12 max-w-4xl mx-auto">
            {/* Static track line */}
            <div className="pointer-events-none absolute left-1/2 top-4 bottom-4 hidden w-px -translate-x-1/2 bg-border-default sm:block" />
            {/* Animated scroll-tracking line */}
            <motion.div
              className="pointer-events-none absolute left-1/2 top-4 bottom-4 hidden w-[2px] origin-top -translate-x-1/2 bg-gradient-to-b from-accent-400 via-steel-400 to-accent-500 sm:block shadow-[0_0_12px_rgba(237,131,54,0.7)]"
              style={{ scaleY: lineScale }}
            />

            <div className="flex flex-col gap-12 sm:gap-8">
              {TIMELINE_STEPS.map((step, i) => {
                const isLeft = i % 2 === 0;
                const content = (
                  <Reveal3D direction={isLeft ? 'left' : 'right'} delay={i * 0.05} className={isLeft ? 'sm:pr-12' : 'sm:pl-12'}>
                    <div className="rounded-2xl border border-border-default bg-surface-card/90 p-5 shadow-md hover:border-accent-400/40 transition-colors">
                      <div className={`flex items-center gap-3.5 ${isLeft ? 'sm:flex-row-reverse sm:text-right' : ''}`}>
                        <div className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border-default bg-base-900 text-accent-400 shadow-sm">
                          <step.icon className="h-5 w-5" />
                        </div>
                        <div>
                          <span className="font-mono text-[11px] font-bold text-steel-400 tracking-wider">STEP {step.step}</span>
                          <h3 className="text-base font-bold text-text-primary mt-0.5">{step.title}</h3>
                        </div>
                      </div>
                      <p className={`mt-3 text-xs sm:text-sm leading-relaxed text-text-secondary ${isLeft ? 'sm:text-right' : ''}`}>
                        {step.desc}
                      </p>
                    </div>
                  </Reveal3D>
                );

                return (
                  <div key={step.title} className="relative grid grid-cols-1 items-center gap-4 py-2 sm:grid-cols-2 sm:gap-12">
                    <span className="absolute left-1/2 top-1/2 z-10 hidden h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface-primary bg-accent-400 shadow-[0_0_10px_rgba(237,131,54,0.85)] sm:block" />
                    {isLeft ? (
                      <>
                        {content}
                        <div className="hidden sm:block" aria-hidden />
                      </>
                    ) : (
                      <>
                        <div className="hidden sm:block" aria-hidden />
                        {content}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Interactive Threat Matrix */}
      <section id="threat-matrix" className="py-24 px-6 border-t border-border-default bg-surface-primary relative">
        <div className="max-w-[1180px] mx-auto space-y-14">
          <div className="mx-auto max-w-[540px] text-center space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-400">
              Threat Matrix
            </span>
            <h2 className="text-balance text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary">
              OWASP LLM attack coverage
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Pick a threat to inspect how the boundary stops it.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              {THREAT_MATRIX.map((threat) => {
                const isSelected = selectedThreat.id === threat.id;
                return (
                  <button
                    key={threat.id}
                    type="button"
                    onClick={() => setSelectedThreat(threat)}
                    className={cn(
                      'w-full text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col gap-1.5',
                      isSelected
                        ? 'border-accent-400 bg-surface-card shadow-lg ring-1 ring-accent-400/30'
                        : 'border-border-default bg-surface-card/60 hover:bg-surface-card hover:border-border-strong'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono text-accent-400 font-bold uppercase tracking-wider">
                        {threat.owaspId}
                      </span>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded text-[10px] font-bold',
                          threat.severity === 'Critical'
                            ? 'bg-danger/15 text-danger'
                            : 'bg-warning/15 text-warning'
                        )}
                      >
                        {threat.severity}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-text-primary">{threat.name}</div>
                    <div className="text-xs text-text-secondary">{threat.category}</div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7">
              <Reveal3D direction="right">
                <div className="rounded-[1.5rem] border border-border-default bg-surface-card p-6 sm:p-8 space-y-6 shadow-2xl">
                  <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
                    <div>
                      <span className="text-xs font-mono text-accent-400 font-semibold">{selectedThreat.owaspId}</span>
                      <h3 className="text-xl font-bold text-text-primary mt-1">{selectedThreat.name}</h3>
                    </div>
                    <span className="text-xs font-semibold text-text-secondary rounded-lg bg-base-900 px-2.5 py-1 border border-border-subtle">
                      {selectedThreat.category}
                    </span>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-danger flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Attack Vector
                      </div>
                      <p className="text-xs sm:text-sm text-text-secondary leading-relaxed bg-surface-secondary/40 p-3.5 rounded-lg border border-border-subtle">
                        {selectedThreat.attackVector}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-success flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Enforced Control
                      </div>
                      <p className="text-xs sm:text-sm text-text-secondary leading-relaxed bg-surface-secondary/40 p-3.5 rounded-lg border border-border-subtle">
                        {selectedThreat.enforcedControl}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#070B11] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>INTERCEPT TRACE</span>
                      <span className="text-success font-bold">BLOCKED</span>
                    </div>
                    <div className="font-mono text-xs text-danger break-all pt-1">
                      &gt; {selectedThreat.tracePreview}
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between">
                    <Link
                      href="/scenarios"
                      className="text-xs font-semibold text-accent-400 hover:text-accent-300 inline-flex items-center gap-1.5"
                    >
                      Run in Interactive Lab <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <span className="text-[11px] text-text-muted">Isolated sandbox</span>
                  </div>
                </div>
              </Reveal3D>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Vulnerable vs Protected Comparison */}
      <section id="comparison" className="py-24 px-6 border-t border-border-default bg-surface-secondary/30">
        <div className="max-w-[1180px] mx-auto space-y-14">
          <div className="mx-auto max-w-[540px] text-center space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-400">
              Comparison
            </span>
            <h2 className="text-balance text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary">
              Prompt rules vs. backend gates
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Prompts can be bypassed. Backend boundaries cannot.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <Reveal3D direction="left">
              <div className="rounded-[1.5rem] border border-amber-500/30 bg-surface-card p-7 sm:p-8 space-y-5 shadow-md h-full">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="h-5 w-5 text-warning" />
                    <h3 className="text-lg font-bold">Vulnerable Baseline</h3>
                  </div>
                  <span className="rounded-full bg-warning-bg px-3 py-1 text-xs font-semibold text-warning">
                    Unenforced
                  </span>
                </div>
                <ul className="space-y-3 text-sm text-text-secondary">
                  <li className="flex items-start gap-2.5">
                    <XCircle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                    <span>Relies on system prompts for safety.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <XCircle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                    <span>File payloads can override agent instructions.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <XCircle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                    <span>Subagents inherit broad parent permissions.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <XCircle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                    <span>No clear audit trail of tool arguments.</span>
                  </li>
                </ul>
              </div>
            </Reveal3D>

            <Reveal3D direction="right">
              <div className="rounded-[1.5rem] border border-accent-400/40 bg-surface-card p-7 sm:p-8 space-y-5 shadow-2xl relative overflow-hidden h-full">
                <div className="absolute top-0 right-0 w-32 h-32 bg-accent-500/10 rounded-full blur-2xl pointer-events-none" />
                <div className="flex items-center justify-between relative z-10">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="h-5 w-5 text-accent-400" />
                    <h3 className="text-lg font-bold">Protected Boundary</h3>
                  </div>
                  <span className="rounded-full bg-accent-glow-subtle px-3 py-1 text-xs font-semibold text-accent-300 border border-accent-400/30">
                    Enforced
                  </span>
                </div>
                <ul className="space-y-3 text-sm text-text-secondary relative z-10">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                    <span>Checks every tool call outside the model.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                    <span>Deny-by-default rules block unlisted actions.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                    <span>Scoped leases limit child agent access.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                    <span>Logs every decision in an audit trail.</span>
                  </li>
                </ul>
              </div>
            </Reveal3D>
          </div>
        </div>
      </section>

      {/* 7. Final CTA */}
      <section className="py-24 px-6 border-t border-border-default text-center relative overflow-hidden">
        <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 w-[540px] h-[220px] bg-accent-500/15 blur-[120px] pointer-events-none" />
        <Reveal3D direction="up">
          <div className="max-w-xl mx-auto space-y-5 relative z-10">
            <div className="flex justify-center">
              <CrestLogo size={48} />
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Test your agent boundaries today
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Run interactive simulations, inspect packet flows, and verify your policies.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg" variant="primary" className="rounded-full shadow-lg shadow-accent-500/25 px-7">
                <Link href="/scenarios">Open Interactive Lab</Link>
              </Button>
              <Button asChild size="lg" variant="secondary" className="rounded-full px-7">
                <Link href="/dashboard">Go to Console</Link>
              </Button>
            </div>
          </div>
        </Reveal3D>
      </section>
    </div>
  );
}

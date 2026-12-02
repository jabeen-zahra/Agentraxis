'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BrandLockup } from '@/components/icons';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { cn } from '@/lib/utils';

const NAV_LINKS = [
  { href: '#demo', label: 'Live run' },
  { href: '#architecture', label: 'Architecture' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#threat-matrix', label: 'Threats' },
  { href: '#comparison', label: 'Comparison' },
];

function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <header className={cn('fixed inset-x-0 top-0 z-50 transition-all duration-300', scrolled ? 'py-3' : 'py-5')}>
      <div
        className={cn(
          'mx-auto flex max-w-[1180px] items-center justify-between rounded-full px-4 sm:px-5 transition-all duration-300',
          scrolled
            ? 'border border-border-default/80 bg-surface-primary/80 py-2 shadow-lg backdrop-blur-md'
            : 'border border-transparent bg-transparent py-2'
        )}
      >
        <Link href="/" className="shrink-0 hover:opacity-90 transition-opacity">
          <BrandLockup size={28} />
        </Link>

        {/* Center Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-full px-3 py-1.5 text-md font-medium text-text-secondary hover:text-text-primary transition-colors hover:bg-surface-card/60"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="hidden lg:flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm" className="rounded-full text-xs font-semibold px-3.5">
            <Link href="/sign-in">Sign In</Link>
          </Button>
          <Button asChild variant="primary" size="sm" className="rounded-full text-xs font-semibold px-4 gap-1.5 shadow-sm">
            <Link href="/dashboard">
              Launch Console
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>

        {/* Mobile Hamburger Button */}
        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle />
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border-default bg-surface-card text-text-primary"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>

      {/* Mobile Animated Dropdown */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="mx-4 mt-2 rounded-lg border border-border-default bg-surface-card/95 p-4 shadow-2xl backdrop- lg:hidden"
          >
            <nav className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-surface-secondary/70 transition-colors"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="mt-3 pt-3 border-t border-border-subtle flex items-center gap-2">
              <Button asChild variant="ghost" size="sm" className="flex-1 justify-center rounded-md" onClick={() => setMobileOpen(false)}>
                <Link href="/sign-in">Sign In</Link>
              </Button>
              <Button asChild variant="primary" size="sm" className="flex-1 justify-center rounded-md" onClick={() => setMobileOpen(false)}>
                <Link href="/dashboard">Launch Console</Link>
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

function Footer() {
  return (
    <footer className="relative border-t border-border-default bg-surface-secondary/70 overflow-hidden pt-16 pb-12">
      {/* Gamma-style ambient light glow and gradient top border */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 max-w-4xl h-px bg-gradient-to-r from-transparent via-accent-400/50 to-transparent pointer-events-none" />

      {/* Gigantic stylized Gamma-style background watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 w-full select-none text-center font-extrabold tracking-[-0.04em] text-[13vw] uppercase leading-none opacity-[0.035] dark:opacity-[0.05] bg-gradient-to-b from-text-primary via-text-primary/40 to-transparent bg-clip-text text-transparent"
      >
        AGENTRAXIS
      </div>

      <div className="max-w-7xl mx-auto px-6 relative z-10">
        {/* Top Brand & Status Row */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-12 border-b border-border-subtle">
          <div className="space-y-2 max-w-md">
            <BrandLockup size={32} />
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              Deterministic runtime authorization, tool-boundary policy interceptors, and high-assurance attack simulations for autonomous AI agents.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs font-medium text-success shadow-sm">
              <span className="h-2 w-2 rounded-full bg-success" />
              <span>All Boundary Interceptors Operational</span>
            </div>
            <Button asChild size="sm" variant="primary">
              <Link href="/dashboard">Launch Console</Link>
            </Button>
          </div>
        </div>

        {/* 4 Multi-Column Directory */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-8 sm:gap-10 py-12">
          <div>
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-widest mb-4">
              Attack Scenarios
            </h3>
            <ul className="space-y-2.5 text-xs text-text-muted">
              <li>
                <Link href="/scenarios/prompt-injection" className="hover:text-text-primary transition-colors">
                  Prompt Injection Sandbox
                </Link>
              </li>
              <li>
                <Link href="/scenarios/excessive-permissions" className="hover:text-text-primary transition-colors">
                  Excessive Permissions
                </Link>
              </li>
              <li>
                <Link href="/scenarios/unsafe-delegation" className="hover:text-text-primary transition-colors">
                  Unsafe Agent Delegation
                </Link>
              </li>
              <li>
                <span className="text-text-muted/60">Lateral Memory Poisoning (Preview)</span>
              </li>
              <li>
                <span className="text-text-muted/60">Autonomous Exfiltration Gate</span>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-widest mb-4">
              Defensive Engine
            </h3>
            <ul className="space-y-2.5 text-xs text-text-muted">
              <li>
                <span className="text-text-secondary font-medium">15-stage control pipeline</span>
              </li>
              <li>
                <span className="text-text-secondary font-medium">End-to-end provenance tracking</span>
              </li>
              <li>
                <span className="text-text-secondary font-medium">Seeded, reproducible runs</span>
              </li>
              <li>
                <span className="text-text-secondary font-medium">Per-control counterfactuals</span>
              </li>
              <li>
                <span className="text-text-secondary font-medium">Bring-your-own-agent harness</span>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-widest mb-4">
              Standards & Specs
            </h3>
            <ul className="space-y-2.5 text-xs text-text-muted">
              <li>
                <span className="hover:text-text-primary transition-colors">OWASP Top 10 for LLM Applications</span>
              </li>
              <li>
                <span className="hover:text-text-primary transition-colors">MITRE ATLAS</span>
              </li>
              <li>
                <span className="hover:text-text-primary transition-colors">NIST AI RMF</span>
              </li>
              <li>
                <span className="hover:text-text-primary transition-colors">CWE mappings per technique</span>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-widest mb-4">
              Platform & Tools
            </h3>
            <ul className="space-y-2.5 text-xs text-text-muted">
              <li>
                <Link href="/range" className="hover:text-text-primary transition-colors">
                  Range &mdash; topologies
                </Link>
              </li>
              <li>
                <Link href="/library" className="hover:text-text-primary transition-colors">
                  Technique library
                </Link>
              </li>
              <li>
                <Link href="/profiles" className="hover:text-text-primary transition-colors">
                  Control postures
                </Link>
              </li>
              <li>
                <Link href="/agents" className="hover:text-text-primary transition-colors">
                  Attach an agent
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar: Clean & Branded */}
        <div className="pt-8 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-text-muted">
          <div>
            &copy; {new Date().getFullYear()} AgentRaxis. An agent security range &mdash; simulated environment, real
            enforcement logic.
          </div>
          <div className="flex items-center gap-4 text-xs text-text-muted font-medium">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-400" />
              Fail-Closed Security
            </span>
            <span>&middot;</span>
            <span>Deterministic Policy</span>
            <span>&middot;</span>
            <span>Synthetic Isolation</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface-primary flex flex-col antialiased">
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}

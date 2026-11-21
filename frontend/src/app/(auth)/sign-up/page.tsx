'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BrandLockup, CrestLogo } from '@/components/icons';
import { useAuthStore } from '@/lib/store/auth-store';
import { ApiError } from '@/lib/api/client';

export default function SignUpPage() {
  const router = useRouter();
  const signup = useAuthStore((s) => s.signup);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await signup(email, password, name);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create testing account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      {/* Left Column: Form */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-20 bg-surface-primary">
        <Link href="/" className="mb-10 w-fit hover:opacity-90 transition-opacity" aria-label="AgentRaxis Home">
          <BrandLockup size={32} />
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="w-full max-w-[390px]"
        >
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary">
            Create account
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            Provision your testing workspace and evaluate agent defensive controls.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Security Engineer"
                required
                className="w-full rounded-md border border-border-default bg-surface-secondary/80 px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-400 focus:ring-1 focus:ring-accent-400 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="engineer@company.com"
                required
                className="w-full rounded-md border border-border-default bg-surface-secondary/80 px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-400 focus:ring-1 focus:ring-accent-400 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  minLength={8}
                  required
                  className="w-full rounded-md border border-border-default bg-surface-secondary/80 px-3.5 py-2.5 pr-10 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-400 focus:ring-1 focus:ring-accent-400 focus:outline-none transition-colors font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-md border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger">
                {error}
              </div>
            )}

            <Button
              type="submit"
              size="md"
              loading={loading}
              className="mt-2 w-full justify-center rounded-full bg-text-primary text-surface-primary hover:opacity-90 transition-opacity font-bold py-2.5 gap-2 cursor-pointer shadow-md"
            >
              Create Account
              <ArrowRight size={15} />
            </Button>
          </form>

          <p className="mt-4 text-xs text-text-muted leading-relaxed">
            By creating an account you agree to simulate attacks only against synthetic, isolated sandbox environments.
          </p>

          <p className="mt-6 text-center text-xs text-text-secondary">
            Already have an account?{' '}
            <Link href="/sign-in" className="font-semibold text-accent-400 hover:text-accent-300 underline underline-offset-2">
              Sign in
            </Link>
          </p>
        </motion.div>
      </div>

      {/* Right Column: Premium High-Tech Security Visual */}
      <div className="relative hidden overflow-hidden bg-base-950 border-l border-border-default lg:flex flex-col justify-between p-12 xl:p-16">
        {/* Ambient Volumetric Lighting */}

        {/* Top Floating Brand Pill */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-2 rounded-full border border-border-default bg-surface-card/70 px-3.5 py-1.5 text-xs font-semibold text-text-secondary shadow-sm">
            <CrestLogo size={16} />
            <span>AgentRaxis Gateway 2.0</span>
          </div>
          <span className="flex items-center gap-1.5 text-sm font-mono text-success">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            Sandbox Provisioned
          </span>
        </div>

        {/* Center Architectural Nexus Card */}
        <div className="relative z-10 my-auto py-8">
          <div className="relative mx-auto max-w-md rounded-lg border border-border-default/80 bg-surface-card/60 p-8 shadow-2xl backdrop-">
            <div className="flex justify-center mb-6">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-steel-400/20" />
                <CrestLogo size={64} className="relative z-10" />
              </div>
            </div>

            <div className="text-center space-y-2 mb-8">
              <h3 className="text-lg font-bold text-text-primary tracking-tight">
                High-Assurance Security Sandbox
              </h3>
              <p className="text-xs text-text-secondary leading-relaxed">
                Test custom agent prompts, queries, and multi-agent hierarchies in an isolated environment with zero real credential risk.
              </p>
            </div>

            {/* Live Metrics Grid */}
            <div className="grid grid-cols-3 gap-3 border-t border-border-subtle pt-6 text-center">
              <div>
                <div className="text-lg font-extrabold text-accent-400 font-mono">&lt;1.2ms</div>
                <div className="text-xs text-text-muted uppercase tracking-wider mt-0.5">Latency</div>
              </div>
              <div>
                <div className="text-lg font-extrabold text-steel-400 font-mono">100%</div>
                <div className="text-xs text-text-muted uppercase tracking-wider mt-0.5">Fail-Closed</div>
              </div>
              <div>
                <div className="text-lg font-extrabold text-text-primary font-mono">Zero</div>
                <div className="text-xs text-text-muted uppercase tracking-wider mt-0.5">Leakage</div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Security Footer */}
        <div className="relative z-10 pt-4 flex items-center justify-between text-xs text-text-muted border-t border-border-subtle">
          <span>OWASP LLM Top 10 Aligned</span>
          <span>Cryptographic Audit Ledger</span>
        </div>
      </div>
    </div>
  );
}

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { MonogramLogo } from '@/components/icons';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-primary px-6 text-center text-text-primary">
      <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-base-800 border border-border-default mb-6 shadow-md">
        <MonogramLogo size={36} />
      </div>

      <span className="font-mono text-xs font-semibold uppercase tracking-widest text-accent-400">
        404 · BOUNDARY NOT FOUND
      </span>

      <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-text-primary">
        Page outside policy domain
      </h1>

      <p className="mt-2 text-sm text-text-secondary max-w-md leading-relaxed">
        The requested route or simulation identifier does not exist within the AgentRaxis sandbox hierarchy.
      </p>

      <div className="mt-8 flex gap-3">
        <Button asChild size="md" className="gap-2 bg-accent-500 hover:bg-accent-600 text-white rounded-md font-semibold">
          <Link href="/dashboard">
            <ArrowLeft className="h-4 w-4" />
            Return to Console
          </Link>
        </Button>
      </div>
    </div>
  );
}


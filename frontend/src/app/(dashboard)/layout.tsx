'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { CommandPalette } from '@/components/layout/command-palette';
import { useAuthStore } from '@/lib/store/auth-store';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const router = useRouter();
  const { status, fetchMe } = useAuthStore();

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/sign-in');
    }
  }, [status, router]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (status === 'idle' || status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-primary text-sm text-text-muted">
        Loading console...
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return null;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-surface-primary text-text-primary antialiased">
      <Suspense fallback={<div className="w-[240px] bg-surface-primary border-r border-border-default shrink-0 h-full" />}>
        <Sidebar mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col h-full overflow-hidden">
        <Suspense fallback={<div className="h-14 border-b border-border-default bg-surface-primary shrink-0" />}>
          <Topbar
            onMobileMenuClick={() => setMobileOpen(true)}
            onOpenCommandPalette={() => setCmdOpen(true)}
          />
        </Suspense>
        <main className="flex-1 overflow-y-auto p-5 sm:p-6 lg:p-8">
          <div className="w-full max-w-[1400px]">
            <Suspense fallback={<div className="p-8 text-center text-text-muted font-mono text-sm">Loading console view...</div>}>
              {children}
            </Suspense>
          </div>
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}


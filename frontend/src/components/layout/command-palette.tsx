'use client';

import { Command } from 'cmdk';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  Shield,
  Play,
  ScrollText,
  KeyRound,
  Settings,
  Search,
  LogOut,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { useThemeStore } from '@/lib/store/theme-store';
import { useAuthStore } from '@/lib/store/auth-store';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const { theme, setTheme } = useThemeStore();
  const logout = useAuthStore((s) => s.logout);

  const navigate = useCallback(
    (href: string) => {
      router.push(href);
      onClose();
    },
    [router, onClose]
  );

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-lg border border-border-default bg-surface-card shadow-3d backdrop-"
          >
            <Command className="w-full">
              <div className="flex items-center border-b border-border-default px-4">
                <Search className="h-4 w-4 text-text-muted shrink-0 mr-2.5" />
                <Command.Input
                  placeholder="Type a command or search scenarios..."
                  className="w-full bg-transparent py-4 text-sm text-text-primary placeholder:text-text-muted outline-none font-sans"
                />
              </div>

              <Command.List className="max-h-72 overflow-y-auto p-2">
                <Command.Empty className="py-6 text-center text-xs text-text-muted font-sans">
                  No matching commands or routes.
                </Command.Empty>

                <Command.Group heading="Navigation" className="text-sm uppercase tracking-wide text-text-muted px-2 py-1.5 font-bold">
                  <Command.Item
                    onSelect={() => navigate('/dashboard')}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-text-primary hover:bg-base-800 cursor-pointer"
                  >
                    <LayoutDashboard className="h-4 w-4 text-accent-400" />
                    Overview
                  </Command.Item>
                  <Command.Item
                    onSelect={() => navigate('/scenarios')}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-text-primary hover:bg-base-800 cursor-pointer"
                  >
                    <Shield className="h-4 w-4 text-warning" />
                    Attack Scenarios
                  </Command.Item>
                  <Command.Item
                    onSelect={() => navigate('/runs')}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-text-primary hover:bg-base-800 cursor-pointer"
                  >
                    <Play className="h-4 w-4 text-accent-400" />
                    Run History
                  </Command.Item>
                  <Command.Item
                    onSelect={() => navigate('/audit-log')}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-text-primary hover:bg-base-800 cursor-pointer"
                  >
                    <ScrollText className="h-4 w-4 text-success" />
                    Audit Log
                  </Command.Item>
                  <Command.Item
                    onSelect={() => navigate('/policies')}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-text-primary hover:bg-base-800 cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4 text-steel-400" />
                    Policies
                  </Command.Item>
                  <Command.Item
                    onSelect={() => navigate('/settings')}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-text-primary hover:bg-base-800 cursor-pointer"
                  >
                    <Settings className="h-4 w-4 text-text-secondary" />
                    Settings
                  </Command.Item>
                </Command.Group>

                <Command.Group heading="System" className="text-sm uppercase tracking-wide text-text-muted px-2 py-1.5 font-bold mt-2">
                  <Command.Item
                    onSelect={() => {
                      setTheme(theme === 'dark' ? 'light' : 'dark');
                      onClose();
                    }}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-text-primary hover:bg-base-800 cursor-pointer"
                  >
                    <Settings className="h-4 w-4 text-accent-400" />
                    Toggle Appearance ({theme === 'dark' ? 'Light' : 'Dark'})
                  </Command.Item>
                  <Command.Item
                    onSelect={async () => {
                      await logout();
                      onClose();
                      router.push('/sign-in');
                    }}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-text-primary hover:bg-base-800 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4 text-danger" />
                    Sign Out
                  </Command.Item>
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}


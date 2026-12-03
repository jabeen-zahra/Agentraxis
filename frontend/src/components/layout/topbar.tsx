'use client';

import { Menu, Search, User } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { ThemeToggle } from '@/components/layout/theme-toggle';

interface TopbarProps {
  onMobileMenuClick?: () => void;
  onOpenCommandPalette?: () => void;
}

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Overview',
  '/scenarios': 'Scenarios',
  '/range': 'Topologies',
  '/profiles': 'Policies',
  '/agents': 'Agents',
  '/campaigns': 'Campaigns',
  '/runs': 'Test runs',
  '/settings': 'Settings',
};

export function Topbar({ onMobileMenuClick, onOpenCommandPalette }: TopbarProps) {
  const pathname = usePathname();

  const getTitle = () => {
    for (const [route, title] of Object.entries(PAGE_TITLES)) {
      if (pathname === route || pathname.startsWith(route + '/')) {
        return title;
      }
    }
    return 'Console';
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between border-b border-border-default bg-surface-primary/85 px-4 sm:px-6 backdrop-">
      <div className="flex items-center gap-3">
        <button
          onClick={onMobileMenuClick}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-base-800 hover:text-text-primary lg:hidden border border-border-default"
          aria-label="Open sidebar menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <h1 className="text-sm font-semibold text-text-primary">
          {getTitle()}
        </h1>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          onClick={onOpenCommandPalette}
          className="flex items-center gap-2 rounded-lg border border-border-default bg-surface-card px-2.5 py-1.5 text-xs text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary cursor-pointer"
        >
          <Search className="h-3.5 w-3.5 text-text-muted" />
          <span className="hidden sm:inline">Search...</span>
          <kbd className="hidden text-xs text-text-muted sm:inline-block">
            ⌘K
          </kbd>
        </button>

        <ThemeToggle />

        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-base-800 border border-border-default text-text-secondary">
          <User className="h-4 w-4" />
        </div>
      </div>
    </header>
  );
}

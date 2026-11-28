'use client';

import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Network,
  Crosshair,
  SlidersHorizontal,
  Play,
  ScrollText,
  Bot,
  Settings,
  ChevronsLeft,
  ChevronsRight,
  LogOut,
  BookOpen,
  Shield,
  KeyRound,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { BrandLockup, CrestLogo } from '@/components/icons';
import { useAuthStore } from '@/lib/store/auth-store';

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
}

const WORKFLOW_NAV: NavItem[] = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Range', href: '/range', icon: Network },
  { label: 'Campaigns', href: '/campaigns', icon: Crosshair },
  { label: 'Runs', href: '/runs', icon: Play },
];

const CONFIGURE_NAV: NavItem[] = [
  { label: 'Postures', href: '/profiles', icon: SlidersHorizontal },
  { label: 'Agents', href: '/agents', icon: Bot },
  { label: 'Library', href: '/library', icon: BookOpen },
  { label: 'Audit Log', href: '/audit-log', icon: ScrollText },
];

interface SidebarProps {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export function Sidebar({ mobileOpen, onMobileClose }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();

  const handleLogout = async () => {
    await logout();
    router.push('/sign-in');
  };

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'AX';

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname.startsWith(href);
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}

      {/* Main Studio Sidebar (No redundant spacer) */}
      <motion.aside
        animate={{ width: collapsed ? 72 : 240 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-full shrink-0 flex-col border-r border-border-default bg-surface-primary transition-transform duration-200 lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Brand Header */}
        <div
          className={cn(
            'flex h-14 items-center border-b border-border-default transition-all',
            collapsed ? 'justify-center px-0' : 'px-5 justify-between'
          )}
        >
          <Link href="/dashboard" className="overflow-hidden flex items-center">
            {collapsed ? (
              <CrestLogo size={26} />
            ) : (
              <BrandLockup size={26} />
            )}
          </Link>
        </div>

        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4" aria-label="Sidebar">
          <div className="flex flex-col gap-0.5">
            {!collapsed && (
              <span className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-text-muted">
                Workflow
              </span>
            )}
            {WORKFLOW_NAV.map((item) => (
              <NavLink
                key={item.href}
                {...item}
                active={isActive(item.href)}
                collapsed={collapsed}
                onNavigate={onMobileClose}
              />
            ))}
          </div>

          <div className="flex flex-col gap-0.5">
            {!collapsed && (
              <span className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-text-muted">
                Configure
              </span>
            )}
            {CONFIGURE_NAV.map((item) => (
              <NavLink
                key={item.href}
                {...item}
                active={isActive(item.href)}
                collapsed={collapsed}
                onNavigate={onMobileClose}
              />
            ))}
          </div>
        </nav>

        {/* Secondary & User Footer */}
        <div className="flex flex-col gap-1 border-t border-border-default px-3 py-3 shrink-0">
          <Link
            href="/settings"
            onClick={onMobileClose}
            title={collapsed ? 'Settings' : undefined}
            className={cn(
              'group relative flex items-center gap-3 rounded-md px-3 py-2 text-md font-medium transition-colors',
              isActive('/settings')
                ? 'bg-surface-card text-text-primary font-semibold'
                : 'text-text-secondary hover:bg-surface-card/60 hover:text-text-primary',
              collapsed && 'justify-center px-0'
            )}
          >
            {isActive('/settings') && (
              <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-accent-400" />
            )}
            <Settings className="h-4 w-4 shrink-0 text-text-muted group-hover:text-text-primary" />
            {!collapsed && <span className="truncate">Settings</span>}
          </Link>

          {/* User Account Tile */}
          {user && (
            <div
              className={cn(
                'mt-2 flex items-center rounded-md border border-border-default bg-surface-card px-2.5 py-2',
                collapsed ? 'justify-center' : 'gap-2.5'
              )}
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-500/15 border border-accent-400/30 text-sm font-bold text-accent-300">
                {initials}
              </div>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-text-primary leading-tight">{user.name}</div>
                  <div className="truncate text-xs text-text-muted leading-tight">{user.email}</div>
                </div>
              )}
              {!collapsed && (
                <button
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-surface-secondary hover:text-danger transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Collapse Toggle Button */}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className={cn(
              'mt-1 flex h-9 w-full items-center rounded-md px-3 text-xs font-medium text-text-muted transition-colors hover:bg-surface-card hover:text-text-primary cursor-pointer',
              collapsed ? 'justify-center' : 'gap-3'
            )}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronsRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <>
                <ChevronsLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </motion.aside>
    </>
  );
}

/* -------------------------------------------------------------------------- */

function NavLink({
  label,
  href,
  icon: Icon,
  active,
  collapsed,
  onNavigate,
}: NavItem & { active: boolean; collapsed: boolean; onNavigate?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex items-center gap-3 rounded-md px-3 py-2 text-md font-medium transition-colors',
        active
          ? 'bg-surface-card text-text-primary font-semibold'
          : 'text-text-secondary hover:bg-surface-card/60 hover:text-text-primary',
        collapsed && 'justify-center px-0'
      )}
    >
      {active && (
        <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-accent-400" aria-hidden="true" />
      )}
      <Icon
        className={cn('h-4 w-4 shrink-0', active ? 'text-text-primary' : 'text-text-muted group-hover:text-text-primary')}
        aria-hidden="true"
      />
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
}

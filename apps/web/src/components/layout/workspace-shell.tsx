'use client';

import {
  Bell,
  FolderKanban,
  GitBranch,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useLogout, useSession } from '@/hooks/use-session';
import { useToast } from '@/components/ui/toast';

interface WorkspaceShellProps {
  children: React.ReactNode;
  onCreateProject?: () => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
}

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/github', label: 'GitHub Sync', icon: GitBranch },
  { href: '/portfolio', label: 'Portfolio', icon: Globe },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

export function WorkspaceShell({
  children,
  onCreateProject,
  searchValue = '',
  onSearchChange,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, isLoading, isError } = useSession();
  const logout = useLogout();
  const { pushToast } = useToast();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchValue);

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('devvault-theme') : null;
    if (saved === 'dark') {
      document.documentElement.classList.add('dark');
      setIsDark(true);
    }
  }, []);

  useEffect(() => {
    setLocalSearch(searchValue);
  }, [searchValue]);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('devvault-theme', next ? 'dark' : 'light');
  };

  const handleLogout = async () => {
    try {
      await logout.mutateAsync();
      pushToast('Signed out of DevVault', 'success');
      router.push('/login');
    } catch {
      pushToast('Could not sign out cleanly', 'error');
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchChange) {
      onSearchChange(localSearch);
    } else {
      router.push(`/projects?search=${encodeURIComponent(localSearch)}`);
    }
  };

  const activeWorkspace = session?.workspaces[0];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Google Workspace-style 64px top app bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="rounded-full p-2 text-muted-foreground hover:bg-muted lg:hidden"
          >
            {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-sm">
              DV
            </span>
            <div className="hidden sm:block">
              <span className="text-[17px] font-semibold tracking-tight">DevVault</span>
              {activeWorkspace && (
                <span className="ml-2 rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {activeWorkspace.name}
                </span>
              )}
            </div>
          </Link>
        </div>

        {/* Google-style rounded omnibox search */}
        <form onSubmit={handleSearchSubmit} className="hidden max-w-xl flex-1 md:block">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                onSearchChange?.(e.target.value);
              }}
              placeholder="Search projects, technologies, integrations..."
              className="h-10 w-full rounded-full border border-transparent bg-muted pl-10 pr-4 text-sm transition focus:border-border focus:bg-card focus:shadow-google focus:outline-none"
            />
          </div>
        </form>

        <div className="flex items-center gap-2">
          {onCreateProject && (
            <button
              type="button"
              onClick={onCreateProject}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm transition hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New project</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle light or dark theme"
            className="rounded-full p-2 text-muted-foreground hover:bg-muted"
          >
            {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <Link
            href="/settings"
            aria-label="Notifications and settings"
            className="rounded-full p-2 text-muted-foreground hover:bg-muted"
          >
            <Bell className="h-5 w-5" />
          </Link>
          {session?.user ? (
            <div className="flex items-center gap-2 pl-1">
              <div
                title={session.user.email}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-soft-foreground"
              >
                {session.user.displayName.slice(0, 2).toUpperCase()}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                className="rounded-full p-2 text-muted-foreground hover:bg-muted"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : !isLoading && isError ? (
            <Link
              href="/login"
              className="rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-primary hover:bg-primary-soft/50"
            >
              Sign in
            </Link>
          ) : null}
        </div>
      </header>

      <div className="mx-auto flex max-w-[1600px]">
        {/* Left Navigation Rail */}
        <aside
          className={`${
            mobileNavOpen ? 'fixed inset-y-16 left-0 z-20 block w-64 border-r border-border bg-card' : 'hidden'
          } w-64 shrink-0 px-3 py-4 lg:block`}
        >
          <nav aria-label="Workspace navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-primary-soft text-primary-soft-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LayoutDashboard, LogOut, Menu, Search, Settings, Star, Zap } from 'lucide-react';
import { CATEGORIES, TOOL_MAP, toolsIn } from '@/lib/tools';
import { useUserTools } from '@/components/user-tools-provider';
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from '@/components/ui/command';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { signOut } from '@/app/login/actions';

function NavLink({ href, active, children, onClick }: { href: string; active: boolean; children: React.ReactNode; onClick?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors ${
        active ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'
      }`}
    >
      {children}
    </Link>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { favourites } = useUserTools();

  return (
    <nav className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4 text-sm" aria-label="Tools">
      <Link href="/" onClick={onNavigate} className="flex items-center gap-2 px-2.5">
        <span className="h-7 w-7 rounded-md bg-indigo-600 flex items-center justify-center">
          <Zap className="h-4 w-4 text-white" />
        </span>
        <span className="font-semibold text-white">Snapsuite</span>
      </Link>

      <div className="space-y-0.5">
        <NavLink href="/" active={pathname === '/'} onClick={onNavigate}>
          <LayoutDashboard className="h-4 w-4" /> Dashboard
        </NavLink>
      </div>

      {favourites.length > 0 && (
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1 text-xs font-medium uppercase tracking-wide text-gray-600">Favourites</p>
          {favourites.map(slug => {
            const t = TOOL_MAP[slug];
            return (
              <NavLink key={slug} href={`/tools/${slug}`} active={pathname === `/tools/${slug}`} onClick={onNavigate}>
                <t.icon className="h-4 w-4" style={{ color: t.color }} /> {t.name}
              </NavLink>
            );
          })}
        </div>
      )}

      {CATEGORIES.map(c => (
        <div key={c.id} className="space-y-0.5">
          <p className="px-2.5 pb-1 text-xs font-medium uppercase tracking-wide text-gray-600">{c.name}</p>
          {toolsIn(c.id).map(t => (
            <NavLink key={t.slug} href={`/tools/${t.slug}`} active={pathname === `/tools/${t.slug}`} onClick={onNavigate}>
              <t.icon className="h-4 w-4" style={{ color: t.color }} /> {t.name}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ email, children }: { email: string | null; children: React.ReactNode }) {
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { recent } = useUserTools();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(o => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (slug: string) => {
    setSearchOpen(false);
    router.push(`/tools/${slug}`);
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-gray-200">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-white/10 bg-[#0D1220] lg:block">
        <Sidebar />
      </aside>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-64 p-0 bg-[#0D1220] border-white/10">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Sidebar onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-white/10 bg-[#0B0F19]/90 px-4 backdrop-blur">
          <button className="lg:hidden text-gray-400 hover:text-white" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <button
            onClick={() => setSearchOpen(true)}
            className="flex flex-1 max-w-md items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-gray-500 hover:border-white/20"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1 text-left">Search tools…</span>
            <kbd className="hidden sm:inline rounded border border-white/10 px-1.5 text-[10px] text-gray-500">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-1">
            {email ? (
              <>
                <span className="hidden md:inline text-xs text-gray-500 mr-2">{email}</span>
                <Link href="/settings" className="p-2 text-gray-400 hover:text-white" aria-label="Settings">
                  <Settings className="h-4 w-4" />
                </Link>
                <form action={signOut}>
                  <button className="p-2 text-gray-400 hover:text-white" aria-label="Sign out" title="Sign out">
                    <LogOut className="h-4 w-4" />
                  </button>
                </form>
              </>
            ) : (
              <span className="text-xs text-amber-400/80">Local mode · no login</span>
            )}
          </div>
        </header>

        <main className="px-4 py-6 md:px-8">{children}</main>
      </div>

      <CommandDialog open={searchOpen} onOpenChange={setSearchOpen}>
        <CommandInput placeholder="Search tools…" />
        <CommandList>
          <CommandEmpty>No tool found.</CommandEmpty>
          {recent.length > 0 && (
            <CommandGroup heading="Recent">
              {recent.slice(0, 4).map(slug => {
                const t = TOOL_MAP[slug];
                return (
                  <CommandItem key={`r-${slug}`} value={`recent ${t.name}`} onSelect={() => go(slug)}>
                    <t.icon className="mr-2" style={{ color: t.color }} /> {t.name}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          )}
          {CATEGORIES.map(c => (
            <CommandGroup key={c.id} heading={c.name}>
              {toolsIn(c.id).map(t => (
                <CommandItem key={t.slug} value={`${t.name} ${t.desc} ${t.keywords ?? ''}`} onSelect={() => go(t.slug)}>
                  <t.icon className="mr-2" style={{ color: t.color }} />
                  <span>{t.name}</span>
                  <span className="ml-2 truncate text-xs text-gray-500">{t.desc}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </div>
  );
}

export function FavouriteButton({ slug }: { slug: string }) {
  const { isFavourite, toggleFavourite } = useUserTools();
  const on = isFavourite(slug);
  return (
    <button
      onClick={() => toggleFavourite(slug)}
      aria-pressed={on}
      aria-label={on ? 'Remove from favourites' : 'Add to favourites'}
      title={on ? 'Remove from favourites' : 'Add to favourites'}
      className="p-1.5 rounded-md text-gray-500 hover:text-yellow-400 hover:bg-white/5"
    >
      <Star className={`h-4 w-4 ${on ? 'fill-yellow-400 text-yellow-400' : ''}`} />
    </button>
  );
}

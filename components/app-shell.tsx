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
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { signOut } from '@/app/login/actions';

function NavLink({ href, active, children, onClick }: { href: string; active: boolean; children: React.ReactNode; onClick?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors ${
        active
          ? 'bg-primary/10 font-medium text-primary'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
      }`}
    >
      {children}
    </Link>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { favourites } = useUserTools();
  const heading = 'px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80';

  return (
    <nav className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4 text-sm" aria-label="Tools">
      <Link href="/" onClick={onNavigate} className="flex items-center gap-2.5 px-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary shadow-sm">
          <Zap className="h-4 w-4 text-primary-foreground" />
        </span>
        <span className="text-base font-semibold tracking-tight text-foreground">Snapsuite</span>
      </Link>

      <div className="space-y-0.5">
        <NavLink href="/" active={pathname === '/'} onClick={onNavigate}>
          <LayoutDashboard className="h-4 w-4" /> Dashboard
        </NavLink>
      </div>

      {favourites.length > 0 && (
        <div className="space-y-0.5">
          <p className={heading}>Favourites</p>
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
          <p className={heading}>{c.name}</p>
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
  const [signOutOpen, setSignOutOpen] = useState(false);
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
    <TooltipProvider delayDuration={200}>
      <div className="min-h-screen bg-background text-foreground">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r bg-card lg:block">
          <Sidebar />
        </aside>

        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side="left" className="w-72 bg-card p-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <Sidebar onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className="lg:pl-64">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-card/90 px-4 backdrop-blur">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </Button>
            <button
              onClick={() => setSearchOpen(true)}
              className="flex max-w-md flex-1 items-center gap-2 rounded-lg border bg-background px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:border-primary/40"
            >
              <Search className="h-4 w-4" />
              <span className="flex-1 text-left">Search tools…</span>
              <kbd className="hidden rounded border bg-card px-1.5 text-[10px] sm:inline">Ctrl K</kbd>
            </button>
            <div className="ml-auto flex items-center gap-1">
              {email ? (
                <>
                  <span className="mr-2 hidden text-xs text-muted-foreground md:inline">{email}</span>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button asChild variant="ghost" size="icon" aria-label="Settings">
                        <Link href="/settings"><Settings className="h-4 w-4" /></Link>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Settings</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label="Sign out" onClick={() => setSignOutOpen(true)}>
                        <LogOut className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Sign out</TooltipContent>
                  </Tooltip>
                </>
              ) : (
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">Local mode · no login</span>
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
                    <span className="ml-2 truncate text-xs text-muted-foreground">{t.desc}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </CommandDialog>

        <AlertDialog open={signOutOpen} onOpenChange={setSignOutOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Sign out of Snapsuite?</AlertDialogTitle>
              <AlertDialogDescription>
                You’ll need your email and password to get back in. Unsaved work in an open tool will be lost.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Stay</AlertDialogCancel>
              <form action={signOut}>
                <AlertDialogAction type="submit">Sign out</AlertDialogAction>
              </form>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </TooltipProvider>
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
      className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-amber-500"
    >
      <Star className={`h-4 w-4 ${on ? 'fill-amber-400 text-amber-600' : ''}`} />
    </button>
  );
}

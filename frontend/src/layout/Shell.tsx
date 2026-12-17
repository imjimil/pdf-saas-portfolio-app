import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { ArrowLeftRight, LayoutGrid, ShieldCheck, Wrench } from 'lucide-react';
import { Logo } from '../brand/Logo';
import { ThemeToggle } from '../ui/ThemeToggle';
import { cn } from '../lib/cn';

const NAV = [
  { to: '/', label: 'Convert', icon: ArrowLeftRight },
  { to: '/tools', label: 'Tools', icon: Wrench },
  { to: '/formats', label: 'Formats', icon: LayoutGrid },
  { to: '/privacy', label: 'Privacy', icon: ShieldCheck },
];

const topClass = (isActive: boolean) =>
  cn('inline-flex h-11 items-center gap-2 rounded-full px-4 text-[0.95rem] font-semibold text-ink-soft hover:bg-thread hover:text-mulberry', isActive && 'bg-thread text-mulberry');

const tabClass = (isActive: boolean) =>
  cn(
    'flex min-h-[3.25rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-xs font-semibold transition-colors duration-200',
    isActive ? 'bg-thread text-mulberry' : 'text-ink-soft active:bg-thread',
  );

const TOOL_PATHS = ['/tools', '/pdf', '/image', '/compress', '/compare'];

/** A pair page is a conversion, so it lights up Convert; every tool page lights up Tools. */
const isActive = (to: string, path: string) =>
  to === '/' ? path === '/' || path.startsWith('/convert/') : to === '/tools' ? TOOL_PATHS.some((p) => path.startsWith(p)) : path.startsWith(to);

export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const links = (cls: (active: boolean) => string, iconSize: string) =>
    NAV.map(({ to, label, icon: Icon }) => {
      const active = isActive(to, pathname);
      return (
        <Link key={to} to={to} aria-current={active ? 'page' : undefined} className={cls(active)}>
          <Icon className={iconSize} aria-hidden />
          {label}
        </Link>
      );
    });
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-thread/70 bg-silk/90 backdrop-blur-md supports-[backdrop-filter]:bg-silk/75">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-3 sm:px-6">
          <Link to="/" aria-label="Burrow home" className="mr-auto inline-flex h-11 items-center rounded-full px-2">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {links(topClass, 'size-[1.1rem]')}
          </nav>
          <ThemeToggle />
        </div>
      </header>

      <div className="flex-1">{children}</div>

      <footer className="mt-24 border-t border-thread">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:px-6">
          <div className="mr-auto">
            <Logo size={24} />
            <p className="mt-2 max-w-sm text-[0.95rem] text-ink-soft">Every conversion runs on your device. Nothing is uploaded.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-1 text-[0.95rem]">
            <Link className="inline-flex h-11 items-center rounded-full px-3 hover:bg-thread" to="/formats">All formats</Link>
            <Link className="inline-flex h-11 items-center rounded-full px-3 hover:bg-thread" to="/tools">Tools</Link>
            <Link className="inline-flex h-11 items-center rounded-full px-3 hover:bg-thread" to="/privacy">Privacy</Link>
            <a className="inline-flex h-11 items-center rounded-full px-3 hover:bg-thread" href="https://github.com/imjimil/pdf-saas-portfolio-app">Source code</a>
          </nav>
        </div>
      </footer>

      {/* Phones: a floating tab bar in the thumb zone, like iOS. Its height is --tabbar, which fixed bars above it sit on. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md gap-1 rounded-full border border-thread bg-surface/85 p-1 shadow-panel backdrop-blur-xl md:hidden dark:shadow-none"
      >
        {links(tabClass, 'size-5')}
      </nav>
    </div>
  );
}

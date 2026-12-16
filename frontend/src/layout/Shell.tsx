import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { ShieldCheck } from 'lucide-react';
import { Logo } from '../brand/Logo';
import { ThemeToggle } from '../ui/ThemeToggle';
import { cn } from '../lib/cn';

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn('inline-flex h-11 items-center rounded-full px-4 text-[0.95rem] font-semibold hover:bg-thread', isActive && 'bg-thread');

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-thread/70 bg-silk/90 backdrop-blur-md supports-[backdrop-filter]:bg-silk/75">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-3 sm:px-6">
          <Link to="/" aria-label="Cocoon home" className="mr-auto inline-flex h-11 items-center rounded-full px-2">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center sm:flex">
            <NavLink to="/formats" className={navClass}>Formats</NavLink>
            <NavLink to="/pdf" className={navClass}>PDF tools</NavLink>
          </nav>
          <Link
            to="/privacy"
            className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[0.9rem] font-semibold text-leaf hover:bg-thread"
          >
            <ShieldCheck className="size-[1.15rem]" aria-hidden />
            <span>On-device</span>
          </Link>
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
            <Link className="inline-flex h-11 items-center rounded-full px-3 hover:bg-thread" to="/pdf">PDF tools</Link>
            <Link className="inline-flex h-11 items-center rounded-full px-3 hover:bg-thread" to="/privacy">Privacy</Link>
            <a className="inline-flex h-11 items-center rounded-full px-3 hover:bg-thread" href="https://github.com/imjimil/pdf-saas-portfolio-app">Source code</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

import type { ComponentPropsWithoutRef } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cn } from '../lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost';
type Size = 'md' | 'lg';

const base =
  'inline-flex min-h-11 min-w-11 select-none items-center justify-center gap-2 rounded-full font-semibold transition-[transform,background-color,color] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 cursor-pointer';
const variants: Record<Variant, string> = {
  primary: 'bg-mulberry text-silk hover:bg-mulberry-600',
  secondary: 'bg-thread text-mulberry hover:bg-[color-mix(in_oklab,var(--color-thread),var(--color-mulberry)_8%)]',
  ghost: 'text-mulberry hover:bg-thread',
};
const sizes: Record<Size, string> = { md: 'h-11 px-5 text-[0.95rem]', lg: 'h-14 px-7 text-[1.05rem]' };

export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', className?: string) =>
  cn(base, variants[variant], sizes[size], className);

export function Button({ variant, size, className, ...p }: ComponentPropsWithoutRef<'button'> & { variant?: Variant; size?: Size }) {
  return <button type="button" className={buttonClass(variant, size, className)} {...p} />;
}

export function ButtonLink({ variant, size, className, ...p }: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...p} />;
}

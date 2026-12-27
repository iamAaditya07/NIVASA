import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { Loader2, X } from 'lucide-react';
import { TiltCard } from './motion';

export function NivasaLogo({ inverted = false, showTagline = false }: { inverted?: boolean; showTagline?: boolean }) {
  const brandColor = inverted ? '#f5efe6' : '#234b5a';
  return (
    <div className="group flex items-center gap-2.5 select-none">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 group-hover:-rotate-3">
        <svg viewBox="0 0 100 100" className="h-10 w-10" role="img" aria-label="NIVASA logo">
          <circle
            cx="50"
            cy="50"
            r="42"
            fill={inverted ? 'transparent' : '#fffdf9'}
            stroke={brandColor}
            strokeWidth="7.8"
          />
          <line x1="27.5" y1="51.2" x2="47.2" y2="34.2" stroke={brandColor} strokeWidth="7.2" strokeLinecap="round" />
          <line x1="72.5" y1="51.2" x2="52.8" y2="34.2" stroke={brandColor} strokeWidth="7.2" strokeLinecap="round" />
          <path d="M31 53.2 H69 V78.6 Q69 82.8 64.8 82.8 H35.2 Q31 82.8 31 78.6 Z" fill={brandColor} />
          <rect x="44.7" y="66.2" width="10.6" height="16.6" rx="5.3" fill="#e7a855" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className={`text-[16px] font-bold tracking-[0.22em] ${inverted ? 'text-[#f5efe6]' : 'text-[#234b5a]'}`}>
          NIVASA
        </div>
        {showTagline && (
          <div className={`text-[11px] font-medium ${inverted ? 'text-[#f5efe6]/70' : 'text-[#706253]'}`}>
            A smarter place to belong.
          </div>
        )}
      </div>
    </div>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.975] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234b5a]/35 disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100 cursor-pointer';
  const variants: Record<string, string> = {
    primary:
      'bg-[#234b5a] text-[#fcfaf6] font-semibold shadow-sm shadow-[#234b5a]/20 hover:bg-[#1a3945] hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[#234b5a]/25',
    secondary:
      'bg-[#2e2720] text-[#fcfaf6] shadow-sm hover:bg-[#1f1b16] hover:-translate-y-0.5 hover:shadow-md',
    outline:
      'border border-[#d8cbb7] bg-[#fffdf9] text-[#234b5a] hover:border-[#234b5a]/50 hover:bg-[#ebe1d2]/60 hover:-translate-y-0.5',
    ghost: 'text-[#564a3e] hover:bg-[#ebe1d2]/70 hover:text-[#234b5a]',
    danger: 'bg-rose-700 text-white hover:bg-rose-800 hover:-translate-y-0.5 shadow-sm shadow-rose-900/15',
  };
  const sizes: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5.5 py-2.5 text-sm',
  };
  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Card({
  children,
  className = '',
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  if (interactive) {
    return (
      <TiltCard
        className={`rounded-2xl border border-[#e1d7c8] bg-[#fffdf9] shadow-[0_2px_12px_rgba(67,45,28,0.05)] transition-[border-color,box-shadow] duration-300 hover:border-[#234b5a]/32 hover:shadow-[0_22px_44px_-18px_rgba(35,75,90,0.2),0_6px_14px_-6px_rgba(67,45,28,0.06)] ${className}`}
      >
        {children}
      </TiltCard>
    );
  }
  return (
    <div
      className={`rounded-2xl border border-[#e1d7c8] bg-[#fffdf9] shadow-[0_2px_12px_rgba(67,45,28,0.05)] transition-colors duration-300 ${className}`}
    >
      {children}
    </div>
  );
}

type BadgeTone = 'slate' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'blue';

export function Badge({
  children,
  tone = 'slate',
  className = '',
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    slate: 'bg-[#efe9df] text-[#42382f] ring-[#d8cbb7]/90',
    indigo: 'bg-[#234b5a]/10 text-[#234b5a] ring-[#234b5a]/22',
    emerald: 'bg-emerald-50 text-emerald-800 ring-emerald-200/80',
    amber: 'bg-[#e7a855]/18 text-[#7d5218] ring-[#e7a855]/45',
    rose: 'bg-rose-50 text-rose-800 ring-rose-200/80',
    blue: 'bg-[#ebe1d2] text-[#234b5a] ring-[#c8b396]/70',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset transition-colors duration-200 ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function statusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (['PAID', 'APPROVED', 'RESOLVED', 'CLOSED', 'ENTRY', 'AVAILABLE', 'CLAIMED', 'RETURNED'].includes(s)) return 'emerald';
  if (['PENDING', 'ASSIGNED', 'PARTIAL', 'MEDIUM', 'WEEKEND', 'MAINTENANCE'].includes(s)) return 'amber';
  if (['OVERDUE', 'REJECTED', 'URGENT', 'HIGH', 'FLAGGED', 'LOST'].includes(s)) return 'rose';
  if (['IN_PROGRESS', 'CHECKED_OUT', 'EXIT', 'FOUND', 'EVENTS'].includes(s)) return 'indigo';
  return 'slate';
}

export function Input({
  label,
  error,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-medium text-[#42382f]">{label}</span>}
      <input
        className={`w-full rounded-xl border border-[#ded0bb] bg-[#fffdf9] px-3.5 py-2.5 text-sm text-[#1f1b16] placeholder:text-[#938574] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-[#234b5a]/45 focus:border-[#234b5a] focus:outline-none focus:ring-3 focus:ring-[#234b5a]/14 ${className}`}
        {...props}
      />
      {error && <span className="block text-xs text-rose-700">{error}</span>}
    </label>
  );
}

export function Select({
  label,
  className = '',
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-medium text-[#42382f]">{label}</span>}
      <select
        className={`w-full rounded-xl border border-[#ded0bb] bg-[#fffdf9] px-3.5 py-2.5 text-sm text-[#1f1b16] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-[#234b5a]/45 focus:border-[#234b5a] focus:outline-none focus:ring-3 focus:ring-[#234b5a]/14 ${className}`}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

export function Textarea({
  label,
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-medium text-[#42382f]">{label}</span>}
      <textarea
        className={`w-full rounded-xl border border-[#ded0bb] bg-[#fffdf9] px-3.5 py-2.5 text-sm text-[#1f1b16] placeholder:text-[#938574] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-[#234b5a]/45 focus:border-[#234b5a] focus:outline-none focus:ring-3 focus:ring-[#234b5a]/14 ${className}`}
        rows={3}
        {...props}
      />
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#1f1b16]/35 p-4 backdrop-blur-sm">
      <div className={`animate-modal-3d w-full ${maxWidth} rounded-2xl border border-[#ded0bb] bg-[#fffdf9] shadow-2xl shadow-[#1f1b16]/18 max-h-[90vh] flex flex-col`}>
        <div className="flex items-start justify-between gap-4 border-b border-[#efe9df] px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-[#1f1b16]">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-[#706253]">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-[#938574] transition-all duration-200 hover:bg-[#ebe1d2] hover:text-[#234b5a] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="animate-depth-up flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#1f1b16] sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-[#706253]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="animate-fade-up flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#c8b396] bg-[#fffdf9] px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#ebe1d2] text-[#234b5a]">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#1f1b16]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[#706253]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingScreen({ label = 'Loading NIVASA…' }: { label?: string }) {
  return (
    <div className="animate-fade-in flex min-h-[260px] flex-col items-center justify-center gap-3 text-[#706253]">
      <Loader2 className="h-6 w-6 animate-spin text-[#234b5a]" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

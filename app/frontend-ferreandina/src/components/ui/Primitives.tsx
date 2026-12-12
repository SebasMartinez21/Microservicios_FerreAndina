import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

const VARIANT_CLS: Record<ButtonVariant, string> = {
  primary: 'bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] border border-transparent',
  accent: 'bg-[var(--color-stock-ok)] text-white hover:bg-[var(--fa-emerald-700)] border border-transparent',
  secondary:
    'bg-[var(--color-surface)] text-[var(--color-ink)] border border-[var(--color-border-strong)] hover:bg-[var(--color-surface-muted)]',
  ghost: 'bg-transparent text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-ink)] border border-transparent',
  danger: 'bg-[var(--color-stock-crit)] text-white hover:bg-[var(--fa-red-700)] border border-transparent',
}

const SIZE_CLS: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-11 px-4 text-sm gap-2',
}

export function Button({ variant = 'primary', size = 'md', className = '', ...props }: ButtonProps) {
  return (
    <button
      className={`pressable inline-flex items-center justify-center rounded-[var(--radius-md)] font-medium disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLS[variant]} ${SIZE_CLS[size]} ${className}`}
      {...props}
    />
  )
}

type BadgeTone = 'neutral' | 'ok' | 'warn' | 'crit' | 'dark'

const BADGE_CLS: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--color-surface-muted)] text-[var(--color-ink-muted)] border-[var(--color-border)]',
  ok: 'bg-[var(--color-stock-ok-bg)] text-[var(--fa-emerald-700)] border-emerald-200',
  warn: 'bg-[var(--color-stock-warn-bg)] text-[var(--fa-amber-700)] border-amber-200',
  crit: 'bg-[var(--color-stock-crit-bg)] text-[var(--fa-red-700)] border-red-200',
  dark: 'bg-[var(--color-surface-dark)] text-white border-[var(--color-surface-dark)]',
}

export function Badge({
  tone = 'neutral',
  className = '',
  children,
}: {
  tone?: BadgeTone
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${BADGE_CLS[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={`rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] ${className}`}
    >
      {children}
    </div>
  )
}

export function ErrorBanner({ mensaje, onRetry }: { mensaje: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-[var(--radius-md)] border border-red-200 bg-[var(--color-stock-crit-bg)] px-3.5 py-2.5 text-sm text-[var(--fa-red-700)]"
    >
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{mensaje}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 font-medium underline underline-offset-2 hover:text-red-900"
        >
          Reintentar
        </button>
      )}
    </div>
  )
}

export function EmptyState({
  titulo,
  descripcion,
  accion,
}: {
  titulo: string
  descripcion: string
  accion?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] px-6 py-12 text-center">
      <p className="text-sm font-semibold text-[var(--color-ink)]">{titulo}</p>
      <p className="mt-1 max-w-md text-xs text-[var(--color-ink-muted)]">{descripcion}</p>
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  )
}

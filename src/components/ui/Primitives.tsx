import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, LogIn, X } from 'lucide-react';
import type { TrafficLight } from '../../domain/schemas.js';
import { TRAFFIC_LIGHT_LABELS, getTrafficLightColor } from './domain-labels.ts';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'skill';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  size?: 'md' | 'lg';
}

const BUTTON_STYLES: Record<ButtonVariant, React.CSSProperties> = {
  primary: {
    backgroundColor: 'var(--accent)',
    color: 'var(--accent-ink)',
    border: '1px solid transparent',
  },
  secondary: {
    backgroundColor: 'var(--surface-elevated)',
    color: 'var(--ink)',
    border: '1px solid var(--border)',
  },
  ghost: {
    backgroundColor: 'transparent',
    color: 'var(--ink-secondary)',
    border: '1px solid var(--border)',
  },
  danger: {
    backgroundColor: 'var(--danger-soft)',
    color: 'var(--danger)',
    border: '1px solid var(--danger)',
  },
  skill: {
    backgroundColor: 'var(--skill-soft)',
    color: 'var(--skill)',
    border: '1px solid var(--skill)',
  },
};

export function Button({
  variant = 'secondary',
  fullWidth = false,
  size = 'md',
  className = '',
  style,
  type = 'button',
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      style={{ ...BUTTON_STYLES[variant], ...style }}
      className={[
        'inline-flex items-center justify-center gap-2 rounded-2xl font-bold transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45',
        size === 'lg' ? 'min-h-[54px] px-5 text-[15px]' : 'min-h-[48px] px-4 text-sm',
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}

export type BadgeTone = 'neutral' | 'accent' | 'skill' | 'ok' | 'warn' | 'danger';

const BADGE_STYLES: Record<BadgeTone, React.CSSProperties> = {
  neutral: {
    backgroundColor: 'var(--surface-elevated)',
    color: 'var(--ink-secondary)',
    borderColor: 'var(--border)',
  },
  accent: {
    backgroundColor: 'var(--accent-soft)',
    color: 'var(--accent)',
    borderColor: 'transparent',
  },
  skill: {
    backgroundColor: 'var(--skill-soft)',
    color: 'var(--skill)',
    borderColor: 'transparent',
  },
  ok: {
    backgroundColor: 'var(--ok-soft)',
    color: 'var(--ok)',
    borderColor: 'transparent',
  },
  warn: {
    backgroundColor: 'var(--warn-soft)',
    color: 'var(--warn)',
    borderColor: 'transparent',
  },
  danger: {
    backgroundColor: 'var(--danger-soft)',
    color: 'var(--danger)',
    borderColor: 'transparent',
  },
};

export function Badge({
  tone = 'neutral',
  className = '',
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      style={BADGE_STYLES[tone]}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide whitespace-nowrap ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({
  className = '',
  children,
  id,
}: {
  className?: string;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section
      id={id}
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
      className={`rounded-3xl border p-4 ${className}`}
    >
      {children}
    </section>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[15px] font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 text-xs font-medium" style={{ color: 'var(--muted)' }}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

const activeSheetClosers: Array<() => void> = [];

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  id,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  id?: string;
}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const closer = () => onCloseRef.current();
    activeSheetClosers.push(closer);
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (activeSheetClosers[activeSheetClosers.length - 1] === closer) {
        e.stopPropagation();
        closer();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      const idx = activeSheetClosers.lastIndexOf(closer);
      if (idx >= 0) {
        activeSheetClosers.splice(idx, 1);
      }
      if (activeSheetClosers.length === 0) {
        document.body.style.overflow = '';
      }
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      id={id}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      style={{ backgroundColor: 'var(--overlay)' }}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border p-5 sm:rounded-3xl"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
              {title}
            </h3>
            {subtitle ? (
              <p className="mt-0.5 text-xs font-medium" style={{ color: 'var(--muted)' }}>
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            id={id ? `${id}-close` : 'sheet-close-btn'}
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
            style={{
              backgroundColor: 'var(--surface-elevated)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toast({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss: () => void;
}) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 z-[60] flex w-[calc(100%-24px)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border px-4 py-3 shadow-lg"
      style={{
        backgroundColor: 'var(--surface-elevated)',
        borderColor: 'var(--accent)',
        color: 'var(--ink)',
        marginTop: 'env(safe-area-inset-top)',
      }}
    >
      <CheckCircle2 size={18} style={{ color: 'var(--accent)' }} className="shrink-0" />
      <p className="flex-1 text-xs font-semibold leading-snug">{message}</p>
      <button
        id="toast-dismiss-btn"
        type="button"
        onClick={onDismiss}
        aria-label="Fermer la notification"
        className="flex h-8 w-8 items-center justify-center rounded-lg"
        style={{ color: 'var(--muted)' }}
      >
        <X size={16} />
      </button>
    </div>
  );
}

export function TrafficLightSelector({
  idPrefix,
  label,
  value,
  onChange,
}: {
  idPrefix: string;
  label: string;
  value: TrafficLight;
  onChange: (next: TrafficLight) => void;
}) {
  const options: TrafficLight[] = ['green', 'yellow', 'red'];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
          {label}
        </span>
        <span
          className="text-[11px] font-bold"
          style={{ color: getTrafficLightColor(value).fg }}
        >
          {TRAFFIC_LIGHT_LABELS[value]}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {options.map((opt) => {
          const active = value === opt;
          const colors = getTrafficLightColor(opt);
          return (
            <button
              key={opt}
              id={`${idPrefix}-${opt}`}
              type="button"
              onClick={() => onChange(opt)}
              aria-pressed={active}
              className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-colors"
              style={{
                backgroundColor: active ? colors.bg : 'var(--surface-muted)',
                borderColor: active ? colors.fg : 'var(--border)',
                color: active ? colors.fg : 'var(--muted)',
              }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: colors.dot }}
              />
              {TRAFFIC_LIGHT_LABELS[opt]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SegmentedTabs<T extends string>({
  idPrefix,
  options,
  value,
  onChange,
}: {
  idPrefix: string;
  options: Array<{ value: T; label: string; badge?: string }>;
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="grid gap-1 rounded-2xl border p-1"
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        backgroundColor: 'var(--surface-muted)',
        borderColor: 'var(--border)',
      }}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            id={`${idPrefix}-${opt.value}`}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl font-bold transition-colors whitespace-nowrap ${
              options.length >= 5 ? 'px-1 text-[11px]' : 'px-2 text-xs'
            }`}
            style={{
              backgroundColor: active ? 'var(--accent)' : 'transparent',
              color: active ? 'var(--accent-ink)' : 'var(--muted)',
            }}
          >
            <span className="leading-tight">{opt.label}</span>
            {opt.badge ? (
              <span className="mt-0.5 text-[10px] opacity-80">{opt.badge}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function AuthBanner({
  isAuthenticated,
  authLoading,
  authError,
  isEmbeddedIframe,
  displayName,
  onSignIn,
}: {
  isAuthenticated: boolean;
  authLoading: boolean;
  authError: string | null;
  isEmbeddedIframe: boolean;
  displayName: string;
  onSignIn: () => Promise<void>;
}) {
  if (isAuthenticated || authLoading) return null;

  const popupBlocked =
    Boolean(authError) &&
    (authError?.toLowerCase().includes('popup') ||
      authError?.toLowerCase().includes('bloqué') ||
      authError?.toLowerCase().includes('blocked') ||
      authError?.toLowerCase().includes('iframe'));

  return (
    <div
      id="auth-banner"
      className="mb-4 rounded-2xl border p-3.5"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border-strong)',
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
            Aperçu actif pour {displayName}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            Connecte ton compte Google pour enregistrer tes séances, PRs et réglages dans ton espace privé.
          </p>
        </div>
        <Button
          id="auth-banner-signin-btn"
          variant="primary"
          onClick={() => void onSignIn()}
          className="shrink-0 whitespace-nowrap"
        >
          <LogIn size={16} />
          Se connecter avec Google
        </Button>
      </div>

      {authError ? (
        <div
          className="mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--danger-soft)',
            borderColor: 'var(--danger)',
            color: 'var(--danger)',
          }}
        >
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <span>{authError}</span>
        </div>
      ) : null}

      {isEmbeddedIframe || popupBlocked ? (
        <a
          id="auth-open-browser-link"
          href={typeof window !== 'undefined' ? window.location.href : '/'}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2.5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold"
          style={{
            backgroundColor: 'var(--surface-elevated)',
            borderColor: 'var(--border)',
            color: 'var(--skill)',
          }}
        >
          <ExternalLink size={15} />
          Ouvrir dans le navigateur pour se connecter
        </a>
      ) : null}
    </div>
  );
}

export interface NumericInputProps {
  id?: string;
  value: number | undefined;
  onChange: (next: number | undefined) => void;
  min: number;
  max: number;
  step?: number;
  allowDecimal?: boolean;
  allowEmpty?: boolean;
  fallback?: number;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
}

function formatNumericDraft(value: number | undefined, allowDecimal: boolean): string {
  if (value === undefined || !Number.isFinite(value)) return '';
  if (!allowDecimal) return String(Math.round(value));
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}

export function NumericInput({
  id,
  value,
  onChange,
  min,
  max,
  step,
  allowDecimal = false,
  allowEmpty = false,
  fallback,
  placeholder,
  ariaLabel,
  className = '',
  style,
  disabled = false,
}: NumericInputProps) {
  const [draft, setDraft] = useState<string>(() => formatNumericDraft(value, allowDecimal));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(formatNumericDraft(value, allowDecimal));
    }
  }, [value, allowDecimal]);

  function clampNumber(raw: number): number {
    const clamped = Math.min(max, Math.max(min, raw));
    return allowDecimal ? Math.round(clamped * 10) / 10 : Math.round(clamped);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    const validPattern = allowDecimal ? /^[0-9]*([.,][0-9]*)?$/ : /^[0-9]*$/;
    if (!validPattern.test(raw)) return;

    setDraft(raw);
    const trimmed = raw.trim();
    if (trimmed === '') {
      if (allowEmpty) onChange(undefined);
      return;
    }
    if (trimmed.endsWith('.') || trimmed.endsWith(',')) return;

    const parsed = Number(trimmed.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      onChange(allowDecimal ? Math.round(parsed * 10) / 10 : Math.round(parsed));
    }
  }

  function handleFocus(e: React.FocusEvent<HTMLInputElement>) {
    focusedRef.current = true;
    const input = e.currentTarget;
    requestAnimationFrame(() => {
      try {
        input.select();
      } catch {
        // Ignore selection errors on unsupported mobile contexts.
      }
    });
  }

  function handleBlur() {
    focusedRef.current = false;
    const trimmed = draft.trim();
    if (trimmed === '') {
      if (allowEmpty) {
        onChange(undefined);
        setDraft('');
      } else {
        const next = clampNumber(fallback ?? min);
        onChange(next);
        setDraft(formatNumericDraft(next, allowDecimal));
      }
      return;
    }
    const parsed = Number(trimmed.replace(',', '.'));
    if (!Number.isFinite(parsed)) {
      if (allowEmpty) {
        onChange(undefined);
        setDraft('');
      } else {
        const next = clampNumber(fallback ?? min);
        onChange(next);
        setDraft(formatNumericDraft(next, allowDecimal));
      }
      return;
    }
    const clamped = clampNumber(parsed);
    onChange(clamped);
    setDraft(formatNumericDraft(clamped, allowDecimal));
  }

  return (
    <input
      id={id}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      pattern={allowDecimal ? undefined : '[0-9]*'}
      step={step}
      autoComplete="off"
      enterKeyHint="done"
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
      style={style}
    />
  );
}


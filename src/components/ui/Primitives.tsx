import React from 'react';
import { X, AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { MembershipStatus, PaymentStatus, RecommendationStatus, ToastMessage } from '../../types/gym';
import { getAvatarTone, getInitials } from '../../utils/helpers';

export function Avatar({
  name,
  size = 'md',
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-[11px]'
      : size === 'lg'
        ? 'w-11 h-11 text-sm'
        : size === 'xl'
          ? 'w-16 h-16 text-lg'
          : 'w-9 h-9 text-xs';

  return (
    <div
      className={`${sizeClass} ${getAvatarTone(
        name,
      )} rounded-full border flex items-center justify-center font-semibold shrink-0 select-none`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}

export function StatusText({
  status,
}: {
  status: MembershipStatus | PaymentStatus | RecommendationStatus | 'active' | 'pending' | 'revoked' | 'archived' | 'deactivated' | 'voided' | 'acknowledged' | 'completed';
}) {
  const map: Record<string, { label: string; color: string }> = {
    active: { label: 'Active', color: 'text-[#4edea3] bg-[#10b981]/12 border-[#4edea3]/25' },
    expiring: { label: 'Expiring soon', color: 'text-amber-300 bg-amber-500/12 border-amber-400/25' },
    expired: { label: 'Expired', color: 'text-[#ffb4ab] bg-[#93000a]/30 border-[#ffb4ab]/25' },
    paused: { label: 'Paused', color: 'text-[#bec6e0] bg-[#3f465c]/45 border-[#bec6e0]/20' },
    upcoming: { label: 'Upcoming', color: 'text-[#7bd0ff] bg-[#19aee8]/15 border-[#7bd0ff]/25' },
    cancelled: { label: 'Cancelled', color: 'text-[#ffb4ab] bg-[#93000a]/25 border-[#ffb4ab]/20' },
    deactivated: { label: 'Deactivated', color: 'text-[#bbcabf] bg-[#33343c] border-white/10' },
    recorded: { label: 'Recorded (unverified)', color: 'text-[#4edea3] bg-[#10b981]/12 border-[#4edea3]/25' },
    partially_paid: { label: 'Partially paid', color: 'text-[#7bd0ff] bg-[#19aee8]/15 border-[#7bd0ff]/25' },
    refunded: { label: 'Refunded', color: 'text-[#bec6e0] bg-[#3f465c]/45 border-[#bec6e0]/20' },
    disputed: { label: 'Disputed', color: 'text-amber-300 bg-amber-500/15 border-amber-400/25' },
    voided: { label: 'Voided', color: 'text-[#ffb4ab] bg-[#93000a]/25 border-[#ffb4ab]/20' },
    draft: { label: 'Draft · Pending review', color: 'text-[#7bd0ff] bg-[#19aee8]/15 border-[#7bd0ff]/25' },
    assigned: { label: 'Assigned', color: 'text-[#4edea3] bg-[#10b981]/12 border-[#4edea3]/25' },
    rejected: { label: 'Rejected', color: 'text-[#bbcabf] bg-[#33343c] border-white/10' },
    withdrawn: { label: 'Withdrawn', color: 'text-[#bec6e0] bg-[#3f465c]/45 border-[#bec6e0]/20' },
    flagged: { label: 'Flagged for review', color: 'text-amber-300 bg-amber-500/15 border-amber-400/25' },
    pending: { label: 'Pending', color: 'text-[#7bd0ff] bg-[#19aee8]/15 border-[#7bd0ff]/25' },
    revoked: { label: 'Revoked', color: 'text-[#ffb4ab] bg-[#93000a]/25 border-[#ffb4ab]/20' },
    archived: { label: 'Archived', color: 'text-[#bbcabf] bg-[#33343c] border-white/10' },
    acknowledged: { label: 'Acknowledged', color: 'text-amber-300 bg-amber-500/15 border-amber-400/25' },
    completed: { label: 'Completed', color: 'text-[#4edea3] bg-[#10b981]/12 border-[#4edea3]/25' },
  };
  const cfg = map[status] ?? {
    label: status,
    color: 'text-[#bbcabf] bg-[#292931] border-white/10',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold tracking-tight whitespace-nowrap ${cfg.color}`}
    >
      {cfg.label}
    </span>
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
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-xl bg-[#1a1b22] border border-[#3c4a42]/45 shadow-2xl`}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 px-6 py-4 bg-[#1a1b22] border-b border-[#3c4a42]/30">
          <div className="min-w-0">
            <h3 id="modal-title" className="text-lg font-semibold text-[#e3e1ec]">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-[#bbcabf] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#bbcabf] hover:text-[#e3e1ec] hover:bg-[#292931] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#4edea3] shrink-0 mt-0.5" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          ) : t.type === 'error' ? (
            <XCircle className="w-4 h-4 text-[#ffb4ab] shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#7bd0ff] shrink-0 mt-0.5" />
          );
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 rounded-xl bg-[#1e1f26] border border-[#3c4a42]/50 px-4 py-3 shadow-xl"
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-[#e3e1ec]">{t.title}</p>
              {t.detail && (
                <p className="text-xs text-[#bbcabf] mt-0.5">{t.detail}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-[#86948a] hover:text-[#e3e1ec] p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="py-12 px-6 text-center">
      <p className="text-sm font-semibold text-[#e3e1ec]">{title}</p>
      <p className="text-xs text-[#bbcabf] mt-1 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sublabel,
  accentText,
  accentColor = 'text-[#4edea3]',
  icon,
}: {
  label: string;
  value: string | number;
  sublabel: string;
  accentText?: string;
  accentColor?: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-5 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[#bbcabf]">{label}</span>
        <div className="w-9 h-9 rounded-lg bg-[#1e1f26] flex items-center justify-center shrink-0">
          {icon}
        </div>
      </div>
      <div>
        <div className="flex items-baseline gap-2.5 flex-wrap">
          <span className="text-2xl lg:text-3xl font-semibold text-[#e3e1ec] font-mono tabular-nums">
            {value}
          </span>
          {accentText && (
            <span className={`text-xs font-medium ${accentColor}`}>{accentText}</span>
          )}
        </div>
        <p className="text-xs text-[#86948a] mt-1">{sublabel}</p>
      </div>
    </div>
  );
}

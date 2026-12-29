import type {
  GymConfig,
  MemberRecord,
  MembershipStatus,
  Role,
} from '../types/gym';
import { localDateInTimeZone } from './membershipRules';

export function deriveMembershipStatus(
  member: MemberRecord,
  expiryWarningDays: number,
  todayISO?: string,
  timeZone = 'UTC',
): MembershipStatus {
  if (member.lifecycleState === 'cancelled' || member.accountStatus === 'deactivated') {
    return 'cancelled';
  }
  if (member.lifecycleState === 'paused') {
    return 'paused';
  }
  const today = todayISO ?? localDateInTimeZone(timeZone);
  if (member.startDate > today) {
    return 'upcoming';
  }
  if (member.endDate < today) {
    return 'expired';
  }
  const endMs = new Date(`${member.endDate}T00:00:00.000Z`).getTime();
  const todayMs = new Date(`${today}T00:00:00.000Z`).getTime();
  const diffDays = Math.round((endMs - todayMs) / 86_400_000);
  if (diffDays <= expiryWarningDays) {
    return 'expiring';
  }
  return 'active';
}

export function daysUntil(dateISO: string): number {
  const today = new Date().toISOString().slice(0, 10);
  const targetMs = new Date(`${dateISO}T00:00:00`).getTime();
  const todayMs = new Date(`${today}T00:00:00`).getTime();
  return Math.round((targetMs - todayMs) / 86_400_000);
}

export function formatCurrency(amount: number, currency: GymConfig['currency'] | string = 'INR'): string {
  const safeCurrency = ['INR', 'USD', 'EUR', 'GBP'].includes(currency) ? currency : 'INR';
  const locale = safeCurrency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: safeCurrency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatDateTime(iso: string, timezone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezone || undefined,
    }).format(d);
  } catch {
    return d.toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}

export function formatTimeOnly(iso: string, timezone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezone || undefined,
    }).format(d);
  } catch {
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }
}

export function formatShortDate(dateISO: string): string {
  const d = new Date(`${dateISO}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateISO;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'IF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_TONES = [
  'bg-emerald-500/15 text-[#4edea3] border-emerald-500/25',
  'bg-sky-500/15 text-[#7bd0ff] border-sky-500/25',
  'bg-slate-400/15 text-[#dae2fd] border-slate-400/25',
  'bg-amber-500/15 text-amber-300 border-amber-500/25',
  'bg-teal-500/15 text-teal-300 border-teal-500/25',
];

export function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 997;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]): void {
  const escape = (v: string | number | boolean | null | undefined) => {
    const str = v === null || v === undefined ? '' : String(v);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface DuplicateCheckResult {
  exactMatchMember?: MemberRecord;
  similarNameMembers: MemberRecord[];
}

export function checkDuplicateMember(
  members: MemberRecord[],
  candidate: { fullName: string; email: string; phone: string },
  excludeId?: string,
): DuplicateCheckResult {
  const normEmail = candidate.email.trim().toLowerCase();
  const normPhone = candidate.phone.replace(/\D/g, '');
  const normName = candidate.fullName.trim().toLowerCase();

  let exactMatchMember: MemberRecord | undefined;
  const similarNameMembers: MemberRecord[] = [];

  for (const m of members) {
    if (excludeId && m.id === excludeId) continue;
    const mEmail = m.email.trim().toLowerCase();
    const mPhone = m.phone.replace(/\D/g, '');
    if ((normEmail && mEmail === normEmail) || (normPhone && normPhone.length >= 7 && mPhone === normPhone)) {
      exactMatchMember = m;
    } else if (normName && normName.length >= 3 && m.fullName.toLowerCase().includes(normName.split(' ')[0])) {
      if (m.fullName.toLowerCase() === normName || m.fullName.toLowerCase().includes(normName)) {
        similarNameMembers.push(m);
      }
    }
  }

  return { exactMatchMember, similarNameMembers };
}

export function getRoleLabel(role: Role): string {
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'front_desk':
      return 'Front-Desk Staff';
    case 'coach':
      return 'Coach / Trainer';
    case 'billing':
      return 'Billing Staff';
    case 'member':
      return 'Member';
    case 'support':
      return 'Support Operator';
  }
}

export function getRolePermissions(role: Role) {
  return {
    canViewOverview: role === 'owner' || role === 'front_desk' || role === 'coach' || role === 'billing',
    canManageMembers: role === 'owner' || role === 'front_desk',
    canViewMembers: role === 'owner' || role === 'front_desk' || role === 'coach' || role === 'billing',
    canDeactivateMember: role === 'owner',
    canManagePlans: role === 'owner',
    canAssignPlan: role === 'owner' || role === 'front_desk',
    canCheckIn: role === 'owner' || role === 'front_desk',
    canOverrideAttendance: role === 'owner',
    canVoidAttendance: role === 'owner',
    canViewPayments: role === 'owner' || role === 'billing',
    canRecordPayment: role === 'owner' || role === 'billing',
    canCorrectPayment: role === 'owner' || role === 'billing',
    canViewFitness: role === 'owner' || role === 'coach',
    canReviewRecommendations: role === 'owner' || role === 'coach',
    canExportReports: role === 'owner',
    canManageStaff: role === 'owner',
    canManageSettings: role === 'owner',
    canViewAudit: role === 'owner' || role === 'support',
  };
}

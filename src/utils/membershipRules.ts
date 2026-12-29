import type { MemberRecord, MembershipPlan } from '../types/gym';

export type ValidationResult = { ok: true } | { ok: false; message: string };

export function localDateInTimeZone(timeZone: string, date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const part = (type: string) => parts.find((item) => item.type === type)?.value;
    const year = part('year');
    const month = part('month');
    const day = part('day');
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Invalid tenant time zones are rejected by settings validation; UTC is a safe fallback here.
  }
  return date.toISOString().slice(0, 10);
}

export function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateMembershipPlan(
  input: Pick<MembershipPlan, 'name' | 'tierLabel' | 'description' | 'durationDays' | 'price' | 'currency'>,
): ValidationResult {
  if (!input.name.trim() || input.name.trim().length > 80) {
    return { ok: false, message: 'Plan name is required and must be 80 characters or fewer.' };
  }
  if (!input.tierLabel.trim() || input.tierLabel.trim().length > 40) {
    return { ok: false, message: 'Tier label is required and must be 40 characters or fewer.' };
  }
  if (input.description.length > 500) {
    return { ok: false, message: 'Description must be 500 characters or fewer.' };
  }
  if (!Number.isInteger(input.durationDays) || input.durationDays < 1 || input.durationDays > 3650) {
    return { ok: false, message: 'Duration must be a whole number from 1 to 3,650 days.' };
  }
  if (!Number.isFinite(input.price) || input.price <= 0 || input.price > 99_999_999_999) {
    return { ok: false, message: 'Price must be a positive amount within the supported limit.' };
  }
  const priceInCents = input.price * 100;
  if (Math.abs(priceInCents - Math.round(priceInCents)) > 1e-8) {
    return { ok: false, message: 'Price can have at most two decimal places.' };
  }
  if (!['INR', 'USD', 'EUR', 'GBP'].includes(input.currency)) {
    return { ok: false, message: 'Select a supported currency.' };
  }
  return { ok: true };
}

export function validatePlanAssignment(input: {
  member: MemberRecord | undefined;
  plan: MembershipPlan | undefined;
  startDate: string;
  agreedPrice: number;
  timeZone: string;
}): ValidationResult {
  if (!input.member) return { ok: false, message: 'Member not found.' };
  if (input.member.accountStatus !== 'active') return { ok: false, message: 'Reactivate this member before assigning a plan.' };
  if (!input.plan || input.plan.status !== 'active') return { ok: false, message: 'Choose an active membership plan.' };
  if (!isISODate(input.startDate)) return { ok: false, message: 'Enter a valid membership start date.' };
  if (!Number.isFinite(input.agreedPrice) || input.agreedPrice <= 0) {
    return { ok: false, message: 'Agreed price must be a positive amount.' };
  }

  const isSameAssignment = input.member.planId === input.plan.id &&
    input.member.startDate === input.startDate &&
    input.member.agreedPrice === input.agreedPrice &&
    input.member.lifecycleState === 'active';
  if (isSameAssignment) return { ok: true };

  const today = localDateInTimeZone(input.timeZone);
  if (input.startDate < today) return { ok: false, message: 'Membership start date cannot be in the past.' };
  if (
    input.member.lifecycleState !== 'cancelled' &&
    input.member.endDate >= input.startDate
  ) {
    return { ok: false, message: `This member already has a membership through ${input.member.endDate}. Start the next plan after that date.` };
  }
  return { ok: true };
}

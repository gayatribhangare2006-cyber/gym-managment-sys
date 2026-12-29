import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import esbuild from 'esbuild';

const toModuleUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const compile = async (file) => {
  const source = await fs.readFile(new URL(file, import.meta.url), 'utf8');
  return (await esbuild.transform(source, { loader: 'ts', format: 'esm', target: 'es2022' })).code;
};
const rulesSource = await compile('../src/utils/membershipRules.ts');
const rulesUrl = toModuleUrl(rulesSource);
const rules = await import(rulesUrl);
const accessRules = await import(toModuleUrl(await compile('../src/utils/accessRules.ts')));
const helpersSource = (await compile('../src/utils/helpers.ts')).replace('"./membershipRules"', JSON.stringify(rulesUrl));
const helpers = await import(toModuleUrl(helpersSource));

const plan = {
  id: 'plan-monthly', tenantId: 'tenant-a', name: 'Monthly', tierLabel: 'Monthly',
  description: 'Gym access', durationDays: 30, price: 1499.29, currency: 'INR',
  status: 'active', updatedAt: '2026-12-01',
};

const member = {
  id: 'member-1', tenantId: 'tenant-a', fullName: 'Member One', email: 'member@example.com',
  phone: '+910000000000', planId: 'plan-monthly', planNameSnapshot: 'Monthly', agreedPrice: 1499.29,
  startDate: '2026-12-01', endDate: '2026-12-30', lifecycleState: 'active',
  accountStatus: 'active', joinedAt: '2026-12-01',
};

test('validates membership plan terms and currency', () => {
  assert.deepEqual(rules.validateMembershipPlan(plan), { ok: true });
  assert.equal(rules.validateMembershipPlan({ ...plan, name: ' ' }).ok, false);
  assert.equal(rules.validateMembershipPlan({ ...plan, durationDays: 0 }).ok, false);
  assert.equal(rules.validateMembershipPlan({ ...plan, durationDays: 1.5 }).ok, false);
  assert.equal(rules.validateMembershipPlan({ ...plan, durationDays: 3651 }).ok, false);
  assert.equal(rules.validateMembershipPlan({ ...plan, price: 0 }).ok, false);
  assert.equal(rules.validateMembershipPlan({ ...plan, price: 0.001 }).ok, false);
  assert.equal(rules.validateMembershipPlan({ ...plan, currency: 'XYZ' }).ok, false);
});

test('validates real calendar dates and converts dates in the configured timezone', () => {
  assert.equal(rules.isISODate('2026-02-28'), true);
  assert.equal(rules.isISODate('2026-02-30'), false);
  assert.equal(rules.isISODate('2026-2-03'), false);
  assert.equal(rules.localDateInTimeZone('Asia/Kolkata', new Date('2026-12-28T20:00:00Z')), '2026-12-29');
});

test('derives lifecycle and inclusive expiry statuses using the gym-local day', () => {
  const today = '2026-12-29';
  assert.equal(helpers.deriveMembershipStatus({ ...member, startDate: '2026-12-30' }, 14, today, 'Asia/Kolkata'), 'upcoming');
  assert.equal(helpers.deriveMembershipStatus({ ...member, startDate: '2026-12-01', endDate: '2027-01-15' }, 14, today, 'Asia/Kolkata'), 'active');
  assert.equal(helpers.deriveMembershipStatus({ ...member, endDate: '2027-01-12' }, 14, today, 'Asia/Kolkata'), 'expiring');
  assert.equal(helpers.deriveMembershipStatus({ ...member, endDate: '2026-12-28' }, 14, today, 'Asia/Kolkata'), 'expired');
  assert.equal(helpers.deriveMembershipStatus({ ...member, lifecycleState: 'paused' }, 14, today, 'Asia/Kolkata'), 'paused');
  assert.equal(helpers.deriveMembershipStatus({ ...member, lifecycleState: 'cancelled' }, 14, today, 'Asia/Kolkata'), 'cancelled');
  assert.equal(helpers.deriveMembershipStatus({ ...member, accountStatus: 'deactivated' }, 14, today, 'Asia/Kolkata'), 'cancelled');
});

test('rejects overlapping, invalid, archived, and deactivated membership assignments', () => {
  const input = { member, plan: { ...plan, id: 'plan-next' }, startDate: '2026-12-30', agreedPrice: 1499.29, timeZone: 'Asia/Kolkata' };
  assert.equal(rules.validatePlanAssignment(input).ok, false);
  assert.equal(rules.validatePlanAssignment({ ...input, startDate: '2026-12-31' }).ok, true);
  assert.equal(rules.validatePlanAssignment({ ...input, startDate: 'invalid' }).ok, false);
  assert.equal(rules.validatePlanAssignment({ ...input, startDate: '2026-12-31', plan: { ...input.plan, status: 'archived' } }).ok, false);
  assert.equal(rules.validatePlanAssignment({ ...input, startDate: '2026-12-31', member: { ...member, accountStatus: 'deactivated' } }).ok, false);
  assert.equal(rules.validatePlanAssignment({ ...input, startDate: '2026-12-31', agreedPrice: 0 }).ok, false);
});

test('treats a repeated identical assignment as idempotent', () => {
  assert.equal(rules.validatePlanAssignment({
    member,
    plan,
    startDate: member.startDate,
    agreedPrice: member.agreedPrice,
    timeZone: 'Asia/Kolkata',
  }).ok, true);
});

test('enforces role boundaries for attendance overrides, corrections, payments, and plans', () => {
  const roles = ['owner', 'front_desk', 'coach', 'billing', 'member', 'support'];
  for (const role of roles) {
    assert.equal(accessRules.canRecordAttendance(role), role === 'owner' || role === 'front_desk');
    assert.equal(accessRules.canVoidAttendance(role), role === 'owner');
    assert.equal(accessRules.canManagePayments(role), role === 'owner' || role === 'billing');
    assert.equal(accessRules.canManageMembershipPlans(role), role === 'owner');
    assert.equal(accessRules.canAssignMemberPlan(role), role === 'owner' || role === 'front_desk');
    assert.equal(accessRules.canManageMembershipLifecycle(role), role === 'owner');
    assert.equal(accessRules.canOverrideMembershipAttendance(role, false), role === 'owner');
    assert.equal(accessRules.canOverrideMembershipAttendance(role, true), role === 'owner' || role === 'front_desk');
  }
});

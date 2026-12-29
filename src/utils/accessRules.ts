import type { Role } from '../types/gym';

export const canRecordAttendance = (role: Role): boolean => role === 'owner' || role === 'front_desk';

export const canOverrideMembershipAttendance = (role: Role, allowFrontDeskOverride: boolean): boolean =>
  role === 'owner' || (role === 'front_desk' && allowFrontDeskOverride);

export const canVoidAttendance = (role: Role): boolean => role === 'owner';

export const canManagePayments = (role: Role): boolean => role === 'owner' || role === 'billing';

export const canManageMembershipPlans = (role: Role): boolean => role === 'owner';

export const canAssignMemberPlan = (role: Role): boolean => role === 'owner' || role === 'front_desk';

export const canManageMembershipLifecycle = (role: Role): boolean => role === 'owner';

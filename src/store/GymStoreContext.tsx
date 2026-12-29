import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_ATTENDANCE,
  INITIAL_AUDIT_LOG,
  INITIAL_CONFIG,
  INITIAL_DATA_REQUESTS,
  INITIAL_FITNESS_PROFILES,
  INITIAL_MEMBERS,
  INITIAL_PAYMENTS,
  INITIAL_PLANS,
  INITIAL_PROGRESS_ENTRIES,
  INITIAL_RECOMMENDATIONS,
  INITIAL_STAFF,
  RECOMMENDATION_CATALOG,
  ROLE_USERS,
  TENANT_ID,
} from '../data/seed';
import type {
  ActiveUser,
  AttendanceRecord,
  AuditEvent,
  DataRequest,
  ExperienceLevel,
  FitnessGoal,
  FitnessProfile,
  GymConfig,
  MemberRecord,
  MembershipPlan,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  ProgressEntry,
  ProgressUnit,
  Role,
  StaffMember,
  SupportSession,
  ToastMessage,
  WorkoutSuggestion,
} from '../types/gym';
import { deriveMembershipStatus } from '../utils/helpers';
import { isISODate, localDateInTimeZone, validateMembershipPlan, validatePlanAssignment } from '../utils/membershipRules';
import { canAssignMemberPlan, canManageMembershipLifecycle, canManageMembershipPlans, canManagePayments, canOverrideMembershipAttendance, canRecordAttendance, canVoidAttendance } from '../utils/accessRules';
import { currentSession, logout as logoutFromApi, type AuthenticatedSession } from '../services/api';

const STORAGE_KEY = 'shambhu_hc_workspace_v2';
interface PersistedAuth {
  isSignedIn: boolean;
  currentUser: ActiveUser;
  isAuthLoading: boolean;
}

function loadAuth(): PersistedAuth {
  return {
    isSignedIn: false,
    currentUser: ROLE_USERS.owner,
    isAuthLoading: true,
  };
}

interface PersistedState {
  config: GymConfig;
  plans: MembershipPlan[];
  members: MemberRecord[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  fitnessProfiles: FitnessProfile[];
  progressEntries: ProgressEntry[];
  recommendations: WorkoutSuggestion[];
  staff: StaffMember[];
  auditLog: AuditEvent[];
  supportSessions: SupportSession[];
  dataRequests: DataRequest[];
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (parsed && parsed.config && Array.isArray(parsed.members)) {
        return {
          config: parsed.config,
          plans: parsed.plans ?? INITIAL_PLANS,
          members: parsed.members,
          attendance: parsed.attendance ?? INITIAL_ATTENDANCE,
          payments: parsed.payments ?? INITIAL_PAYMENTS,
          fitnessProfiles: parsed.fitnessProfiles ?? INITIAL_FITNESS_PROFILES,
          progressEntries: parsed.progressEntries ?? INITIAL_PROGRESS_ENTRIES,
          recommendations: parsed.recommendations ?? INITIAL_RECOMMENDATIONS,
          staff: parsed.staff ?? INITIAL_STAFF,
          auditLog: parsed.auditLog ?? INITIAL_AUDIT_LOG,
          supportSessions: parsed.supportSessions ?? [],
          dataRequests: parsed.dataRequests ?? INITIAL_DATA_REQUESTS,
        };
      }
    }
  } catch {
    // Ignore storage read errors and fall back to seed data
  }
  return {
    config: INITIAL_CONFIG,
    plans: INITIAL_PLANS,
    members: INITIAL_MEMBERS,
    attendance: INITIAL_ATTENDANCE,
    payments: INITIAL_PAYMENTS,
    fitnessProfiles: INITIAL_FITNESS_PROFILES,
    progressEntries: INITIAL_PROGRESS_ENTRIES,
    recommendations: INITIAL_RECOMMENDATIONS,
    staff: INITIAL_STAFF,
    auditLog: INITIAL_AUDIT_LOG,
    supportSessions: [],
    dataRequests: INITIAL_DATA_REQUESTS,
  };
}

interface GymContextValue extends PersistedState {
  currentUser: ActiveUser;
  isSignedIn: boolean;
  isAuthLoading: boolean;
  toasts: ToastMessage[];
  activeSupportSession: SupportSession | undefined;
  switchRole: (role: Role, linkedMemberId?: string) => void;
  signInAsRole: (role: Role) => void;
  setAuthenticatedUser: (user: AuthenticatedSession) => void;
  signOut: () => void;
  dismissToast: (id: string) => void;
  pushToast: (type: ToastMessage['type'], title: string, detail?: string) => void;
  logAudit: (action: string, targetEntity: string, summary: string, reason?: string) => void;
  resetDemoData: () => void;

  // Config / Onboarding
  updateConfig: (patch: Partial<GymConfig>, reason?: string) => void;

  // Members
  addMember: (input: {
    fullName: string;
    email: string;
    phone: string;
    planId: string;
    startDate: string;
    lockerNumber?: string;
    notes?: string;
  }) => MemberRecord;
  updateMember: (memberId: string, patch: Partial<MemberRecord>, summary?: string) => void;
  assignPlanToMember: (memberId: string, planId: string, startDate: string, agreedPrice: number) => { ok: boolean; message: string };
  updateMembershipLifecycle: (
    memberId: string,
    next: 'active' | 'paused' | 'cancelled',
    reason: string,
    effectiveDate?: string,
  ) => void;
  setMemberAccountActive: (memberId: string, active: boolean, reason: string) => void;
  enrollMemberFace: (memberId: string, signature: number[], thumbnailDataUrl: string) => void;
  removeMemberFace: (memberId: string) => void;

  // Plans
  addPlan: (input: Omit<MembershipPlan, 'id' | 'tenantId' | 'updatedAt' | 'status'>) => { ok: boolean; message: string };
  updatePlan: (planId: string, patch: Partial<MembershipPlan>) => { ok: boolean; message: string };
  archivePlan: (planId: string) => { ok: boolean; message: string };

  // Attendance
  recordAttendance: (input: {
    memberId: string;
    accessPoint: string;
    overrideReason?: string;
    allowDuplicateConfirm?: boolean;
    idempotencyKey?: string;
  }) => { ok: boolean; duplicateWarning?: boolean; requiresOverride?: boolean; message: string };
  voidAttendance: (attendanceId: string, reason: string) => void;

  // Payments
  recordPayment: (input: {
    memberId: string;
    amount: number;
    date: string;
    method: PaymentMethod;
    reference: string;
    notes?: string;
    idempotencyKey?: string;
  }) => { ok: boolean; message: string };
  correctPayment: (
    paymentId: string,
    nextStatus: PaymentStatus,
    nextAmount: number,
    reason: string,
  ) => { ok: boolean; message: string };

  // Fitness & Recommendations
  updateFitnessConsent: (memberId: string, granted: boolean) => void;
  upsertFitnessProfile: (input: {
    memberId: string;
    goal: FitnessGoal;
    experienceLevel: ExperienceLevel;
    equipment: string[];
    limitations: string;
  }) => void;
  addProgressEntry: (input: {
    memberId: string;
    measure: string;
    value: number;
    unit: ProgressUnit;
    method: string;
    date: string;
    notes?: string;
  }) => void;
  generateSuggestionDraft: (memberId: string) => { ok: boolean; message: string; suggestion?: WorkoutSuggestion };
  reviewRecommendation: (
    id: string,
    decision: 'assigned' | 'rejected' | 'withdrawn',
    reviewNote: string,
    editedTitle?: string,
  ) => void;
  markRecommendationViewed: (id: string) => void;
  flagRecommendation: (id: string, flagReason: string) => void;

  // Staff
  inviteStaff: (input: { name: string; email: string; role: StaffMember['role'] }) => { ok: boolean; message: string };
  resendStaffInvite: (staffId: string) => void;
  changeStaffRole: (staffId: string, role: StaffMember['role']) => void;
  revokeStaffAccess: (staffId: string, reason: string) => void;
  restoreStaffAccess: (staffId: string) => void;

  // Support & Data Requests
  startSupportSession: (ticketRef: string, reason: string, durationMinutes: number) => void;
  endSupportSession: (sessionId: string) => void;
  submitDataRequest: (input: { type: DataRequest['type']; details: string; memberId?: string }) => void;
  advanceDataRequest: (requestId: string) => void;
}

const GymStoreContext = createContext<GymContextValue | null>(null);

export function GymStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [authState, setAuthState] = useState<PersistedAuth>(() => loadAuth());
  const currentUser = authState.currentUser;
  const isSignedIn = authState.isSignedIn;
  const isAuthLoading = authState.isAuthLoading;
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const setCurrentUser = useCallback((user: ActiveUser) => {
    setAuthState((prev) => ({ ...prev, currentUser: user }));
  }, []);

  const setIsSignedIn = useCallback((signedIn: boolean) => {
    setAuthState((prev) => ({ ...prev, isSignedIn: signedIn }));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    let mounted = true;
    void currentSession()
      .then((user) => {
        if (!mounted) return;
        setAuthState({
          isSignedIn: Boolean(user),
          currentUser: user
            ? { id: user.id, name: user.name, email: user.email, role: user.role, title: user.title, ...(user.linkedMemberId ? { linkedMemberId: user.linkedMemberId } : {}) }
            : ROLE_USERS.owner,
          isAuthLoading: false,
        });
      })
      .catch(() => {
        if (mounted) setAuthState({ isSignedIn: false, currentUser: ROLE_USERS.owner, isAuthLoading: false });
      });
    return () => { mounted = false; };
  }, []);

  const pushToast = useCallback((type: ToastMessage['type'], title: string, detail?: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, title, detail }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const activeSupportSession = useMemo(
    () =>
      state.supportSessions.find(
        (s) => s.active && new Date(s.expiresAt).getTime() > Date.now(),
      ),
    [state.supportSessions],
  );

  const appendAudit = useCallback(
    (
      prev: PersistedState,
      action: string,
      targetEntity: string,
      summary: string,
      reason?: string,
    ): AuditEvent[] => {
      const event: AuditEvent = {
        id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        tenantId: TENANT_ID,
        timestamp: new Date().toISOString(),
        actor: currentUser.name,
        actorRole: currentUser.role,
        action,
        targetEntity,
        reason,
        summary,
        supportContextId: currentUser.role === 'support' ? activeSupportSession?.id : undefined,
      };
      return [event, ...prev.auditLog];
    },
    [currentUser, activeSupportSession],
  );

  const logAudit = useCallback(
    (action: string, targetEntity: string, summary: string, reason?: string) => {
      setState((prev) => ({
        ...prev,
        auditLog: appendAudit(prev, action, targetEntity, summary, reason),
      }));
    },
    [appendAudit],
  );

  const switchRole = useCallback(
    (role: Role, linkedMemberId?: string) => {
      const base = ROLE_USERS[role];
      setCurrentUser(
        role === 'member' && linkedMemberId
          ? {
              ...base,
              linkedMemberId,
              name:
                state.members.find((m) => m.id === linkedMemberId)?.fullName ?? base.name,
              email:
                state.members.find((m) => m.id === linkedMemberId)?.email ?? base.email,
            }
          : base,
      );
      pushToast('info', `Switched view to ${base.title}`, 'Permissions updated for this session.');
    },
    [state.members, setCurrentUser, pushToast],
  );

  const signInAsRole = useCallback(
    (role: Role) => {
      if (import.meta.env.VITE_DEMO_MODE !== 'true') return;
      setAuthState({ isSignedIn: true, currentUser: ROLE_USERS[role], isAuthLoading: false });
      logAudit('AUTH_SIGN_IN', ROLE_USERS[role].email, `Signed in as ${ROLE_USERS[role].title}. Session persisted on this device.`);
      pushToast('success', `Signed in as ${ROLE_USERS[role].name}`);
    },
    [logAudit, pushToast],
  );

  const setAuthenticatedUser = useCallback((user: AuthenticatedSession) => {
    setAuthState({
      isSignedIn: true,
      isAuthLoading: false,
      currentUser: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        title: user.title,
        ...(user.linkedMemberId ? { linkedMemberId: user.linkedMemberId } : {}),
      },
    });
  }, []);

  const signOut = useCallback(() => {
    logAudit('AUTH_SIGN_OUT', currentUser.email, 'Explicit user sign-out.');
    void logoutFromApi().catch(() => undefined).finally(() => setIsSignedIn(false));
  }, [currentUser.email, logAudit, setIsSignedIn]);

  const resetDemoData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      config: INITIAL_CONFIG,
      plans: INITIAL_PLANS,
      members: INITIAL_MEMBERS,
      attendance: INITIAL_ATTENDANCE,
      payments: INITIAL_PAYMENTS,
      fitnessProfiles: INITIAL_FITNESS_PROFILES,
      progressEntries: INITIAL_PROGRESS_ENTRIES,
      recommendations: INITIAL_RECOMMENDATIONS,
      staff: INITIAL_STAFF,
      auditLog: INITIAL_AUDIT_LOG,
      supportSessions: [],
      dataRequests: INITIAL_DATA_REQUESTS,
    });
    pushToast('info', 'Workspace restored to sample data');
  }, [pushToast]);

  const updateConfig = useCallback(
    (patch: Partial<GymConfig>, reason?: string) => {
      setState((prev) => ({
        ...prev,
        config: { ...prev.config, ...patch },
        auditLog: appendAudit(
          prev,
          'SETTINGS_UPDATED',
          'Gym Configuration',
          `Updated fields: ${Object.keys(patch).join(', ')}.`,
          reason,
        ),
      }));
      pushToast('success', 'Gym settings saved', 'Historical records keep their original snapshots.');
    },
    [appendAudit, pushToast],
  );

  const addMember = useCallback(
    (input: {
      fullName: string;
      email: string;
      phone: string;
      planId: string;
      startDate: string;
      lockerNumber?: string;
      notes?: string;
    }): MemberRecord => {
      const plan = state.plans.find((p) => p.id === input.planId) ?? state.plans[0];
      const start = new Date(`${input.startDate}T00:00:00`);
      const end = new Date(start.getTime() + plan.durationDays * 86_400_000);
      const id = `SHC-${Math.floor(89100 + Math.random() * 9000)}`;
      const newMember: MemberRecord = {
        id,
        tenantId: TENANT_ID,
        fullName: input.fullName.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        planId: plan.id,
        planNameSnapshot: plan.name,
        agreedPrice: plan.price,
        startDate: input.startDate,
        endDate: end.toISOString().slice(0, 10),
        lifecycleState: 'active',
        accountStatus: 'active',
        lockerNumber: input.lockerNumber?.trim() || undefined,
        joinedAt: new Date().toISOString().slice(0, 10),
        notes: input.notes?.trim() || undefined,
      };
      setState((prev) => ({
        ...prev,
        members: [newMember, ...prev.members],
        auditLog: appendAudit(
          prev,
          'MEMBER_CREATED',
          `Member ${id}`,
          `Created record for ${newMember.fullName} with ${plan.name}.`,
        ),
      }));
      pushToast('success', `Member ${newMember.fullName} added`, `ID ${id} · ${plan.name}`);
      return newMember;
    },
    [state.plans, appendAudit, pushToast],
  );

  const updateMember = useCallback(
    (memberId: string, patch: Partial<MemberRecord>, summary?: string) => {
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m)),
        auditLog: appendAudit(
          prev,
          'MEMBER_UPDATED',
          `Member ${memberId}`,
          summary ?? `Updated fields: ${Object.keys(patch).join(', ')}.`,
        ),
      }));
      pushToast('success', 'Member record updated');
    },
    [appendAudit, pushToast],
  );

  const assignPlanToMember = useCallback(
    (memberId: string, planId: string, startDate: string, agreedPrice: number) => {
      if (!canAssignMemberPlan(currentUser.role)) {
        return { ok: false, message: 'You do not have permission to assign memberships.' };
      }
      const member = state.members.find((item) => item.id === memberId);
      const plan = state.plans.find((item) => item.id === planId);
      const validation = validatePlanAssignment({
        member,
        plan,
        startDate,
        agreedPrice,
        timeZone: state.config.timezone,
      });
      if (!validation.ok) return validation;
      if (
        member && plan &&
        member.planId === plan.id &&
        member.startDate === startDate &&
        member.agreedPrice === agreedPrice &&
        member.lifecycleState === 'active'
      ) {
        return { ok: true, message: 'This membership is already assigned.' };
      }
      setState((prev) => {
        const currentPlan = prev.plans.find((p) => p.id === planId);
        if (!currentPlan || currentPlan.status !== 'active') return prev;
        const start = new Date(`${startDate}T00:00:00.000Z`);
        const end = new Date(start.getTime() + currentPlan.durationDays * 86_400_000);
        return {
          ...prev,
          members: prev.members.map((m) =>
            m.id === memberId
              ? {
                  ...m,
                  planId: currentPlan.id,
                  planNameSnapshot: currentPlan.name,
                  agreedPrice,
                  startDate,
                  endDate: end.toISOString().slice(0, 10),
                  lifecycleState: 'active',
                  lifecycleEffectiveDate: startDate,
                  lifecycleChangedAt: new Date().toISOString(),
                  pauseReason: undefined,
                  statusReason: undefined,
                }
              : m,
          ),
          auditLog: appendAudit(
            prev,
            'MEMBERSHIP_ASSIGNED',
            `Member ${memberId}`,
            `Assigned ${currentPlan.name} starting ${startDate} (${agreedPrice} ${currentPlan.currency}).`,
          ),
        };
      });
      pushToast('success', 'Membership plan assigned');
      return { ok: true, message: 'Membership plan assigned.' };
    },
    [currentUser.role, state.members, state.plans, state.config.timezone, appendAudit, pushToast],
  );

  const updateMembershipLifecycle = useCallback(
    (memberId: string, next: 'active' | 'paused' | 'cancelled', reason: string, effectiveDate?: string) => {
      if (!canManageMembershipLifecycle(currentUser.role)) {
        pushToast('error', 'Permission denied', 'Only an owner can change membership lifecycle state.');
        return;
      }
      if (!state.members.some((member) => member.id === memberId)) {
        pushToast('error', 'Member not found');
        return;
      }
      if (!reason.trim()) {
        pushToast('error', 'A reason is required');
        return;
      }
      const appliedDate = effectiveDate ?? new Date().toISOString().slice(0, 10);
      if (!isISODate(appliedDate) || appliedDate > localDateInTimeZone(state.config.timezone)) {
        pushToast('error', 'Invalid effective date', 'Choose a valid date that is not in the future.');
        return;
      }
      const member = state.members.find((item) => item.id === memberId);
      if (member?.lifecycleState === 'cancelled' && next !== 'cancelled') {
        pushToast('warning', 'Cancelled memberships cannot be resumed', 'Assign a new plan to restart membership.');
        return;
      }
      if (member?.lifecycleState === next) {
        pushToast('info', `Membership is already ${next}`);
        return;
      }
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                lifecycleState: next,
                lifecycleEffectiveDate: appliedDate,
                lifecycleChangedAt: new Date().toISOString(),
                pauseReason: next === 'paused' ? reason : undefined,
                statusReason: reason,
              }
            : m,
        ),
        auditLog: appendAudit(
          prev,
          `MEMBERSHIP_${next.toUpperCase()}`,
          `Member ${memberId}`,
          `Changed membership lifecycle to ${next}, effective ${appliedDate}.`,
          reason,
        ),
      }));
      pushToast('success', `Membership marked ${next}`);
    },
    [currentUser.role, state.members, state.config.timezone, appendAudit, pushToast],
  );

  const setMemberAccountActive = useCallback(
    (memberId: string, active: boolean, reason: string) => {
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                accountStatus: active ? 'active' : 'deactivated',
                deactivatedReason: active ? undefined : reason,
              }
            : m,
        ),
        auditLog: appendAudit(
          prev,
          active ? 'MEMBER_REACTIVATED' : 'MEMBER_DEACTIVATED',
          `Member ${memberId}`,
          active
            ? 'Reactivated member record; historical data preserved.'
            : 'Deactivated member from active roster; history preserved.',
          reason,
        ),
      }));
      pushToast('success', active ? 'Member reactivated' : 'Member deactivated');
    },
    [appendAudit, pushToast],
  );

  const enrollMemberFace = useCallback(
    (memberId: string, signature: number[], thumbnailDataUrl: string) => {
      const enrolledAt = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                faceEnrolledAt: enrolledAt,
                faceTemplateSignature: signature,
                faceThumbnailDataUrl: thumbnailDataUrl,
              }
            : m,
        ),
        auditLog: appendAudit(
          prev,
          'FACE_ENROLLED',
          `Member ${memberId}`,
          'Enrolled facial recognition template with consent for browser-based attendance check-in.',
        ),
      }));
      pushToast('success', 'Face template enrolled', 'Member can now mark attendance using Face Scan.');
    },
    [appendAudit, pushToast],
  );

  const removeMemberFace = useCallback(
    (memberId: string) => {
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                faceEnrolledAt: undefined,
                faceTemplateSignature: undefined,
                faceThumbnailDataUrl: undefined,
              }
            : m,
        ),
        auditLog: appendAudit(
          prev,
          'FACE_REMOVED',
          `Member ${memberId}`,
          'Removed stored facial recognition template and thumbnail.',
        ),
      }));
      pushToast('info', 'Face data removed', 'Facial recognition template deleted for this member.');
    },
    [appendAudit, pushToast],
  );

  const addPlan = useCallback(
    (input: Omit<MembershipPlan, 'id' | 'tenantId' | 'updatedAt' | 'status'>) => {
      if (!canManageMembershipPlans(currentUser.role)) return { ok: false, message: 'Only an owner can create plans.' };
      const normalized = {
        ...input,
        name: input.name.trim(),
        tierLabel: input.tierLabel.trim(),
        description: input.description.trim(),
      };
      const validation = validateMembershipPlan(normalized);
      if (!validation.ok) return validation;
      if (state.plans.some((plan) => plan.status === 'active' && plan.name.toLowerCase() === normalized.name.toLowerCase())) {
        return { ok: false, message: 'An active plan with this name already exists.' };
      }
      const id = `plan_${Date.now()}`;
      const plan: MembershipPlan = {
        ...normalized,
        id,
        tenantId: TENANT_ID,
        status: 'active',
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      setState((prev) => ({
        ...prev,
        plans: [plan, ...prev.plans],
        auditLog: appendAudit(
          prev,
          'PLAN_CREATED',
          `Plan ${plan.name}`,
          `Created ${plan.name} (${plan.durationDays} days, ${plan.price} ${plan.currency}).`,
        ),
      }));
      pushToast('success', `Plan "${plan.name}" created`);
      return { ok: true, message: 'Plan created.' };
    },
    [currentUser.role, state.plans, appendAudit, pushToast],
  );

  const updatePlan = useCallback(
    (planId: string, patch: Partial<MembershipPlan>) => {
      if (!canManageMembershipPlans(currentUser.role)) return { ok: false, message: 'Only an owner can edit plans.' };
      const existing = state.plans.find((plan) => plan.id === planId);
      if (!existing) return { ok: false, message: 'Plan not found.' };
      const next = {
        name: patch.name ?? existing.name,
        tierLabel: patch.tierLabel ?? existing.tierLabel,
        description: patch.description ?? existing.description,
        durationDays: patch.durationDays ?? existing.durationDays,
        price: patch.price ?? existing.price,
        currency: patch.currency ?? existing.currency,
      };
      const validation = validateMembershipPlan(next);
      if (!validation.ok) return validation;
      if (state.plans.some((plan) => plan.id !== planId && plan.status === 'active' && plan.name.toLowerCase() === next.name.trim().toLowerCase())) {
        return { ok: false, message: 'An active plan with this name already exists.' };
      }
      setState((prev) => ({
        ...prev,
        plans: prev.plans.map((p) =>
          p.id === planId
            ? { ...p, ...next, name: next.name.trim(), tierLabel: next.tierLabel.trim(), description: next.description.trim(), updatedAt: new Date().toISOString().slice(0, 10) }
            : p,
        ),
        auditLog: appendAudit(
          prev,
          'PLAN_UPDATED',
          `Plan ${planId}`,
          `Updated plan terms (existing member snapshots remain unchanged).`,
        ),
      }));
      pushToast('success', 'Plan updated', 'Existing member contracts keep original pricing.');
      return { ok: true, message: 'Plan updated.' };
    },
    [currentUser.role, state.plans, appendAudit, pushToast],
  );

  const archivePlan = useCallback(
    (planId: string) => {
      if (!canManageMembershipPlans(currentUser.role)) return { ok: false, message: 'Only an owner can archive plans.' };
      const target = state.plans.find((plan) => plan.id === planId);
      if (!target) return { ok: false, message: 'Plan not found.' };
      if (target.status === 'archived') return { ok: true, message: 'Plan is already archived.' };
      setState((prev) => {
        const plan = prev.plans.find((p) => p.id === planId);
        return {
          ...prev,
          plans: prev.plans.map((p) =>
            p.id === planId
              ? { ...p, status: 'archived', updatedAt: new Date().toISOString().slice(0, 10) }
              : p,
          ),
          auditLog: appendAudit(
            prev,
            'PLAN_ARCHIVED',
            `Plan ${plan?.name ?? planId}`,
            'Archived plan so it cannot be assigned to new members; history preserved.',
          ),
        };
      });
      pushToast('info', 'Plan archived', 'Cannot be assigned to new members.');
      return { ok: true, message: 'Plan archived.' };
    },
    [currentUser.role, state.plans, appendAudit, pushToast],
  );

  const recordAttendance = useCallback(
    (input: {
      memberId: string;
      accessPoint: string;
      overrideReason?: string;
      allowDuplicateConfirm?: boolean;
      idempotencyKey?: string;
    }) => {
      if (!canRecordAttendance(currentUser.role)) {
        return { ok: false, message: 'Only owners and front-desk staff can record attendance.' };
      }
      const member = state.members.find((m) => m.id === input.memberId);
      if (!member) return { ok: false, message: 'Member not found.' };
      if (!input.accessPoint.trim() || input.accessPoint.trim().length > 120) {
        return { ok: false, message: 'Access point is required and must be 120 characters or fewer.' };
      }
      if (member.accountStatus === 'deactivated') {
        return { ok: false, message: 'Deactivated member cannot receive routine attendance.' };
      }

      const key = input.idempotencyKey ?? `idem_${member.id}_${Date.now()}`;
      if (state.attendance.some((a) => a.idempotencyKey === key)) {
        return { ok: false, message: 'Duplicate submission prevented (idempotent check).' };
      }

      const status = deriveMembershipStatus(member, state.config.expiryWarningDays, undefined, state.config.timezone);
      const isRestricted = status === 'expired' || status === 'paused' || status === 'upcoming' || status === 'cancelled';

      if (isRestricted && !canOverrideMembershipAttendance(currentUser.role, state.config.allowFrontDeskOverride)) {
        return { ok: false, message: 'Your role cannot override a restricted membership.' };
      }

      if (isRestricted && !input.overrideReason?.trim()) {
        return {
          ok: false,
          requiresOverride: true,
          message: `Membership is ${status}. An authorized override reason is required.`,
        };
      }

      if (!input.allowDuplicateConfirm) {
        const cooldownMs = state.config.duplicateWindowMinutes * 60_000;
        const recent = state.attendance.find(
          (a) =>
            !a.voided &&
            a.memberId === member.id &&
            Date.now() - new Date(a.timestamp).getTime() < cooldownMs,
        );
        if (recent) {
          return {
            ok: false,
            duplicateWarning: true,
            message: `${member.fullName} already checked in within the last ${state.config.duplicateWindowMinutes} minutes.`,
          };
        }
      }

      const rec: AttendanceRecord = {
        id: `att_${Date.now()}`,
        tenantId: TENANT_ID,
        idempotencyKey: key,
        memberId: member.id,
        memberName: member.fullName,
        planName: member.planNameSnapshot,
        timestamp: new Date().toISOString(),
        accessPoint: input.accessPoint.trim(),
        membershipStatusAtEntry: status,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        isOverride: isRestricted,
        overrideReason: isRestricted ? input.overrideReason?.trim() : undefined,
        voided: false,
      };

      setState((prev) => ({
        ...prev,
        attendance: [rec, ...prev.attendance],
        auditLog: appendAudit(
          prev,
          isRestricted ? 'ATTENDANCE_OVERRIDE' : 'ATTENDANCE_RECORDED',
          `Member ${member.id}`,
          isRestricted
            ? `Override check-in recorded for ${member.fullName} (${status}).`
            : `Visit recorded for ${member.fullName} at ${input.accessPoint}.`,
          rec.overrideReason,
        ),
      }));
      pushToast(
        isRestricted ? 'warning' : 'success',
        `Visit recorded for ${member.fullName}`,
        isRestricted ? `Logged with override reason.` : `${input.accessPoint} · ${status}`,
      );
      return { ok: true, message: 'Visit recorded.' };
    },
    [state.members, state.attendance, state.config, currentUser, appendAudit, pushToast],
  );

  const voidAttendance = useCallback(
    (attendanceId: string, reason: string) => {
      if (!canVoidAttendance(currentUser.role)) {
        pushToast('error', 'Permission denied', 'Only the gym owner can void attendance records.');
        return;
      }
      if (!reason.trim()) {
        pushToast('error', 'A reason is required', 'Attendance corrections must include an audit reason.');
        return;
      }
      if (!state.attendance.some((entry) => entry.id === attendanceId && !entry.voided)) {
        pushToast('warning', 'Attendance entry is unavailable', 'It may already be voided or no longer exist.');
        return;
      }
      setState((prev) => {
        const target = prev.attendance.find((a) => a.id === attendanceId);
        if (!target || target.voided) return prev;
        return {
          ...prev,
          attendance: prev.attendance.map((a) =>
            a.id === attendanceId
              ? {
                  ...a,
                  voided: true,
                  voidReason: reason.trim(),
                  voidedBy: currentUser.name,
                  voidedAt: new Date().toISOString(),
                }
              : a,
          ),
          auditLog: appendAudit(
            prev,
            'ATTENDANCE_VOIDED',
            `Attendance ${attendanceId}`,
            `Voided visit for ${target.memberName} (preserved in history).`,
            reason.trim(),
          ),
        };
      });
      pushToast('info', 'Attendance entry voided', 'Excluded from counts; original retained in audit log.');
    },
    [currentUser.name, currentUser.role, state.attendance, appendAudit, pushToast],
  );

  const recordPayment = useCallback(
    (input: {
      memberId: string;
      amount: number;
      date: string;
      method: PaymentMethod;
      reference: string;
      notes?: string;
      idempotencyKey?: string;
    }) => {
      if (!canManagePayments(currentUser.role)) {
        return { ok: false, message: 'Only owners and billing staff can record payments.' };
      }
      const member = state.members.find((m) => m.id === input.memberId);
      if (!member) return { ok: false, message: 'Select a valid member.' };
      if (!Number.isFinite(input.amount) || input.amount <= 0) {
        return { ok: false, message: 'Amount must be greater than zero.' };
      }
      if (!isISODate(input.date)) {
        return { ok: false, message: 'Enter a valid payment date.' };
      }
      if (!['Cash', 'Bank Transfer', 'Card Terminal', 'Check / Other'].includes(input.method)) {
        return { ok: false, message: 'Choose a valid payment method.' };
      }
      const refTrim = input.reference.trim();
      if (!refTrim) return { ok: false, message: 'Reference or receipt label is required.' };
      const key = input.idempotencyKey ?? `idem_pay_${member.id}_${refTrim}_${input.amount}`;
      if (state.payments.some((p) => p.idempotencyKey === key || p.reference === refTrim)) {
        return { ok: false, message: 'A payment with this reference already exists (duplicate blocked).' };
      }
      const status: PaymentStatus =
        input.amount < member.agreedPrice ? 'partially_paid' : 'recorded';
      const payment: PaymentRecord = {
        id: `pay_${Date.now()}`,
        tenantId: TENANT_ID,
        idempotencyKey: key,
        memberId: member.id,
        memberName: member.fullName,
        planName: member.planNameSnapshot,
        amount: input.amount,
        expectedAmount: member.agreedPrice,
        currency: state.config.currency,
        date: input.date,
        method: input.method,
        reference: refTrim,
        status,
        notes: input.notes?.trim() || undefined,
        recordedBy: currentUser.name,
        createdAt: new Date().toISOString(),
        verifiedLabel: 'manual_unverified',
      };
      setState((prev) => ({
        ...prev,
        payments: [payment, ...prev.payments],
        auditLog: appendAudit(
          prev,
          'PAYMENT_RECORDED',
          `Payment ${payment.id}`,
          `Recorded manual unverified payment of ${input.amount} ${payment.currency} (${input.method}) for ${member.fullName}.`,
        ),
      }));
      pushToast('success', 'Manual payment recorded', 'Labeled as unverified staff entry (not bank-verified).');
      return { ok: true, message: 'Saved.' };
    },
    [state.members, state.payments, state.config.currency, currentUser.name, currentUser.role, appendAudit, pushToast],
  );

  const correctPayment = useCallback(
    (paymentId: string, nextStatus: PaymentStatus, nextAmount: number, reason: string) => {
      if (!canManagePayments(currentUser.role)) {
        return { ok: false, message: 'Only owners and billing staff can correct payments.' };
      }
      const target = state.payments.find((p) => p.id === paymentId);
      if (!target) return { ok: false, message: 'Payment record not found.' };
      if (!['recorded', 'partially_paid', 'refunded', 'disputed', 'voided'].includes(nextStatus)) {
        return { ok: false, message: 'Choose a valid payment status.' };
      }
      if (!Number.isFinite(nextAmount) || nextAmount < 0) {
        return { ok: false, message: 'Corrected amount must be zero or greater.' };
      }
      if (target.status === 'voided' && nextStatus === 'voided') {
        return { ok: false, message: 'Duplicate reversal blocked: payment is already voided.' };
      }
      if (!reason.trim()) return { ok: false, message: 'Reason is required for payment correction.' };

      setState((prev) => ({
        ...prev,
        payments: prev.payments.map((p) =>
          p.id === paymentId
            ? {
                ...p,
                status: nextStatus,
                amount: nextAmount,
                correctionHistory: [
                  ...(p.correctionHistory ?? []),
                  {
                    timestamp: new Date().toISOString(),
                    actor: currentUser.name,
                    previousStatus: p.status,
                    previousAmount: p.amount,
                    newStatus: nextStatus,
                    newAmount: nextAmount,
                    reason: reason.trim(),
                  },
                ],
              }
            : p,
        ),
        auditLog: appendAudit(
          prev,
          `PAYMENT_${nextStatus.toUpperCase()}`,
          `Payment ${paymentId}`,
          `Corrected payment from ${target.status} (${target.amount}) to ${nextStatus} (${nextAmount}).`,
          reason.trim(),
        ),
      }));
      pushToast('info', 'Payment record corrected', 'Original amount and actor retained in audit trail.');
      return { ok: true, message: 'Updated.' };
    },
    [state.payments, currentUser.name, currentUser.role, appendAudit, pushToast],
  );

  const updateFitnessConsent = useCallback(
    (memberId: string, granted: boolean) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const existing = prev.fitnessProfiles.find((f) => f.memberId === memberId);
        const updatedProfiles = existing
          ? prev.fitnessProfiles.map((f) =>
              f.memberId === memberId
                ? {
                    ...f,
                    consentGranted: granted,
                    consentUpdatedAt: now,
                    consentHistory: [
                      { action: granted ? ('granted' as const) : ('withdrawn' as const), timestamp: now, actor: currentUser.name },
                      ...f.consentHistory,
                    ],
                  }
                : f,
            )
          : [
              {
                memberId,
                tenantId: TENANT_ID,
                consentGranted: granted,
                consentUpdatedAt: now,
                consentHistory: [
                  { action: granted ? ('granted' as const) : ('withdrawn' as const), timestamp: now, actor: currentUser.name },
                ],
                goal: 'General Fitness' as FitnessGoal,
                experienceLevel: 'beginner' as ExperienceLevel,
                equipment: ['Bodyweight'],
                limitations: '',
                updatedAt: now,
                updatedBy: currentUser.name,
              },
              ...prev.fitnessProfiles,
            ];
        return {
          ...prev,
          fitnessProfiles: updatedProfiles,
          auditLog: appendAudit(
            prev,
            granted ? 'FITNESS_CONSENT_GRANTED' : 'FITNESS_CONSENT_WITHDRAWN',
            `Member ${memberId}`,
            granted
              ? 'Explicit consent granted for fitness profile and workout suggestions.'
              : 'Consent withdrawn; new workout suggestions immediately disabled.',
          ),
        };
      });
      pushToast(
        granted ? 'success' : 'warning',
        granted ? 'Fitness data consent granted' : 'Fitness data consent withdrawn',
        granted
          ? 'Coach can now record baseline and generate catalog drafts.'
          : 'New workout recommendations are disabled immediately.',
      );
    },
    [currentUser.name, appendAudit, pushToast],
  );

  const upsertFitnessProfile = useCallback(
    (input: {
      memberId: string;
      goal: FitnessGoal;
      experienceLevel: ExperienceLevel;
      equipment: string[];
      limitations: string;
    }) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const existing = prev.fitnessProfiles.find((f) => f.memberId === input.memberId);
        if (!existing?.consentGranted) return prev;
        return {
          ...prev,
          fitnessProfiles: prev.fitnessProfiles.map((f) =>
            f.memberId === input.memberId
              ? {
                  ...f,
                  goal: input.goal,
                  experienceLevel: input.experienceLevel,
                  equipment: input.equipment,
                  limitations: input.limitations,
                  updatedAt: now,
                  updatedBy: currentUser.name,
                }
              : f,
          ),
          auditLog: appendAudit(
            prev,
            'FITNESS_PROFILE_UPDATED',
            `Member ${input.memberId}`,
            `Updated goal (${input.goal}), experience (${input.experienceLevel}), and equipment context.`,
          ),
        };
      });
      pushToast('success', 'Fitness profile saved');
    },
    [currentUser.name, appendAudit, pushToast],
  );

  const addProgressEntry = useCallback(
    (input: {
      memberId: string;
      measure: string;
      value: number;
      unit: ProgressUnit;
      method: string;
      date: string;
      notes?: string;
    }) => {
      const entry: ProgressEntry = {
        id: `prog_${Date.now()}`,
        tenantId: TENANT_ID,
        memberId: input.memberId,
        measure: input.measure.trim(),
        value: input.value,
        unit: input.unit,
        method: input.method.trim(),
        date: input.date,
        author: currentUser.name,
        notes: input.notes?.trim() || undefined,
      };
      setState((prev) => ({
        ...prev,
        progressEntries: [...prev.progressEntries, entry],
        auditLog: appendAudit(
          prev,
          'PROGRESS_RECORDED',
          `Member ${input.memberId}`,
          `Logged ${entry.measure}: ${entry.value} ${entry.unit} (${entry.method}).`,
        ),
      }));
      pushToast('success', 'Progress entry recorded', `${entry.measure}: ${entry.value} ${entry.unit}`);
    },
    [currentUser.name, appendAudit, pushToast],
  );

  const generateSuggestionDraft = useCallback(
    (memberId: string) => {
      const member = state.members.find((m) => m.id === memberId);
      const profile = state.fitnessProfiles.find((f) => f.memberId === memberId);
      if (!member || !profile) {
        return { ok: false, message: 'No fitness profile exists for this member yet.' };
      }
      if (!profile.consentGranted) {
        return {
          ok: false,
          message: 'Blocked: explicit member consent is required before generating suggestions.',
        };
      }

      // Deterministic rule-based match against reviewed catalog
      const matched =
        RECOMMENDATION_CATALOG.find(
          (r) => r.goal === profile.goal && r.experienceLevel === profile.experienceLevel,
        ) ??
        RECOMMENDATION_CATALOG.find((r) => r.goal === profile.goal) ??
        RECOMMENDATION_CATALOG[RECOMMENDATION_CATALOG.length - 1];

      const limitationFlag =
        profile.limitations &&
        /pain|injury|surgery|hernia|tear|dizzy|chest/i.test(profile.limitations);

      const suggestion: WorkoutSuggestion = {
        id: `rec_${Date.now()}`,
        tenantId: TENANT_ID,
        memberId,
        memberName: member.fullName,
        catalogRuleId: matched.id,
        title: matched.title,
        goal: profile.goal,
        experienceLevel: profile.experienceLevel,
        equipmentRequired: matched.equipment,
        rationale: `${matched.rationale} ${
          limitationFlag
            ? 'Note: Member limitation text mentions pain/injury keywords — coach must consult member before assigning.'
            : ''
        }`.trim(),
        safetyNote: matched.safetyNote,
        exercises: matched.exercises,
        status: 'draft',
        createdAt: new Date().toISOString().slice(0, 10),
      };

      setState((prev) => ({
        ...prev,
        recommendations: [suggestion, ...prev.recommendations],
        auditLog: appendAudit(
          prev,
          'RECOMMENDATION_DRAFT_CREATED',
          `Recommendation ${suggestion.id}`,
          `Generated catalog-based draft (${matched.id}) for ${member.fullName}; pending coach review.`,
        ),
      }));
      pushToast('success', 'Draft suggestion created', 'Requires coach review before assignment.');
      return { ok: true, message: 'Draft created.', suggestion };
    },
    [state.members, state.fitnessProfiles, appendAudit, pushToast],
  );

  const reviewRecommendation = useCallback(
    (
      id: string,
      decision: 'assigned' | 'rejected' | 'withdrawn',
      reviewNote: string,
      editedTitle?: string,
    ) => {
      setState((prev) => ({
        ...prev,
        recommendations: prev.recommendations.map((r) =>
          r.id === id
            ? {
                ...r,
                title: editedTitle?.trim() || r.title,
                status: decision,
                reviewedBy: currentUser.name,
                reviewedAt: new Date().toISOString().slice(0, 10),
                reviewNote: reviewNote.trim() || undefined,
              }
            : r,
        ),
        auditLog: appendAudit(
          prev,
          `RECOMMENDATION_${decision.toUpperCase()}`,
          `Recommendation ${id}`,
          `Coach marked recommendation as ${decision}.`,
          reviewNote.trim() || undefined,
        ),
      }));
      pushToast(
        decision === 'assigned' ? 'success' : 'info',
        decision === 'assigned'
          ? 'Workout suggestion assigned'
          : decision === 'rejected'
            ? 'Suggestion rejected'
            : 'Suggestion withdrawn',
      );
    },
    [currentUser.name, appendAudit, pushToast],
  );

  const markRecommendationViewed = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      recommendations: prev.recommendations.map((r) =>
        r.id === id && !r.memberViewedAt
          ? { ...r, memberViewedAt: new Date().toISOString() }
          : r,
      ),
    }));
  }, []);

  const flagRecommendation = useCallback(
    (id: string, flagReason: string) => {
      setState((prev) => ({
        ...prev,
        recommendations: prev.recommendations.map((r) =>
          r.id === id
            ? {
                ...r,
                status: 'flagged',
                flagReason: flagReason.trim(),
                flaggedAt: new Date().toISOString(),
              }
            : r,
        ),
        auditLog: appendAudit(
          prev,
          'RECOMMENDATION_FLAGGED',
          `Recommendation ${id}`,
          'Member flagged assigned workout suggestion for coach safety review.',
          flagReason.trim(),
        ),
      }));
      pushToast('warning', 'Flagged for coach review', 'Your coach has been queued to review this suggestion.');
    },
    [appendAudit, pushToast],
  );

  const inviteStaff = useCallback(
    (input: { name: string; email: string; role: StaffMember['role'] }) => {
      const normEmail = input.email.trim().toLowerCase();
      if (state.staff.some((s) => s.email.toLowerCase() === normEmail && s.status !== 'revoked')) {
        return { ok: false, message: 'An active or pending invitation already exists for this email.' };
      }
      const member: StaffMember = {
        id: `staff_${Date.now()}`,
        tenantId: TENANT_ID,
        name: input.name.trim(),
        email: input.email.trim(),
        role: input.role,
        status: 'pending',
        lastActive: 'Never',
        invitedAt: new Date().toISOString().slice(0, 10),
        deliveryState: 'delivered',
      };
      setState((prev) => ({
        ...prev,
        staff: [member, ...prev.staff],
        auditLog: appendAudit(
          prev,
          'STAFF_INVITED',
          `Staff ${member.email}`,
          `Invited ${member.name} with role ${member.role}.`,
        ),
      }));
      pushToast('success', `Invitation sent to ${member.name}`, `Role: ${member.role}`);
      return { ok: true, message: 'Invitation created.' };
    },
    [state.staff, appendAudit, pushToast],
  );

  const resendStaffInvite = useCallback(
    (staffId: string) => {
      setState((prev) => {
        const target = prev.staff.find((s) => s.id === staffId);
        if (!target) return prev;
        return {
          ...prev,
          staff: prev.staff.map((s) =>
            s.id === staffId ? { ...s, deliveryState: 'delivered' } : s,
          ),
          auditLog: appendAudit(
            prev,
            'STAFF_INVITE_RESENT',
            `Staff ${target.email}`,
            'Re-sent time-bound invitation email.',
          ),
        };
      });
      pushToast('info', 'Invitation resent');
    },
    [appendAudit, pushToast],
  );

  const changeStaffRole = useCallback(
    (staffId: string, role: StaffMember['role']) => {
      setState((prev) => {
        const target = prev.staff.find((s) => s.id === staffId);
        if (!target) return prev;
        return {
          ...prev,
          staff: prev.staff.map((s) => (s.id === staffId ? { ...s, role } : s)),
          auditLog: appendAudit(
            prev,
            'STAFF_ROLE_CHANGED',
            `Staff ${target.name}`,
            `Changed role from ${target.role} to ${role}.`,
          ),
        };
      });
      pushToast('success', 'Staff role updated');
    },
    [appendAudit, pushToast],
  );

  const revokeStaffAccess = useCallback(
    (staffId: string, reason: string) => {
      setState((prev) => {
        const target = prev.staff.find((s) => s.id === staffId);
        if (!target) return prev;
        return {
          ...prev,
          staff: prev.staff.map((s) =>
            s.id === staffId
              ? { ...s, status: 'revoked', revokedReason: reason }
              : s,
          ),
          auditLog: appendAudit(
            prev,
            'STAFF_REVOKED',
            `Staff ${target.name}`,
            'Revoked access and invalidated active sessions.',
            reason,
          ),
        };
      });
      pushToast('warning', 'Staff access revoked', 'Session access blocked immediately.');
    },
    [appendAudit, pushToast],
  );

  const restoreStaffAccess = useCallback(
    (staffId: string) => {
      setState((prev) => {
        const target = prev.staff.find((s) => s.id === staffId);
        if (!target) return prev;
        return {
          ...prev,
          staff: prev.staff.map((s) =>
            s.id === staffId
              ? { ...s, status: 'active', revokedReason: undefined }
              : s,
          ),
          auditLog: appendAudit(
            prev,
            'STAFF_RESTORED',
            `Staff ${target.name}`,
            'Restored staff access.',
          ),
        };
      });
      pushToast('success', 'Staff access restored');
    },
    [appendAudit, pushToast],
  );

  const startSupportSession = useCallback(
    (ticketRef: string, reason: string, durationMinutes: number) => {
      const now = Date.now();
      const session: SupportSession = {
        id: `sup_${now}`,
        tenantId: TENANT_ID,
        operatorName: currentUser.name,
        ticketRef: ticketRef.trim(),
        reason: reason.trim(),
        startedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + durationMinutes * 60_000).toISOString(),
        active: true,
      };
      setState((prev) => ({
        ...prev,
        supportSessions: [session, ...prev.supportSessions],
        auditLog: appendAudit(
          prev,
          'SUPPORT_ACCESS_STARTED',
          `Ticket ${session.ticketRef}`,
          `Started time-bounded read-only support session (${durationMinutes} min).`,
          session.reason,
        ),
      }));
      pushToast('warning', 'Time-bounded support access active', `Read-only · expires in ${durationMinutes} min.`);
    },
    [currentUser.name, appendAudit, pushToast],
  );

  const endSupportSession = useCallback(
    (sessionId: string) => {
      setState((prev) => ({
        ...prev,
        supportSessions: prev.supportSessions.map((s) =>
          s.id === sessionId
            ? { ...s, active: false, endedAt: new Date().toISOString() }
            : s,
        ),
        auditLog: appendAudit(
          prev,
          'SUPPORT_ACCESS_ENDED',
          `Session ${sessionId}`,
          'Support operator closed bounded access session.',
        ),
      }));
      pushToast('info', 'Support session closed');
    },
    [appendAudit, pushToast],
  );

  const submitDataRequest = useCallback(
    (input: { type: DataRequest['type']; details: string; memberId?: string }) => {
      const req: DataRequest = {
        id: `req_${Date.now()}`,
        tenantId: TENANT_ID,
        type: input.type,
        requestedBy: currentUser.name,
        memberId: input.memberId,
        details: input.details.trim(),
        status: 'pending',
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setState((prev) => ({
        ...prev,
        dataRequests: [req, ...prev.dataRequests],
        auditLog: appendAudit(
          prev,
          'DATA_REQUEST_SUBMITTED',
          `Request ${req.id}`,
          `Submitted ${req.type.replace('_', ' ')} request.`,
          req.details,
        ),
      }));
      pushToast('success', 'Request submitted', 'Tracked in administration queue.');
    },
    [currentUser.name, appendAudit, pushToast],
  );

  const advanceDataRequest = useCallback(
    (requestId: string) => {
      setState((prev) => ({
        ...prev,
        dataRequests: prev.dataRequests.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: r.status === 'pending' ? 'acknowledged' : 'completed',
              }
            : r,
        ),
        auditLog: appendAudit(
          prev,
          'DATA_REQUEST_UPDATED',
          `Request ${requestId}`,
          'Updated status of tracked data/correction request.',
        ),
      }));
      pushToast('success', 'Request status updated');
    },
    [appendAudit, pushToast],
  );

  const value = useMemo<GymContextValue>(
    () => ({
      ...state,
      currentUser,
      isSignedIn,
      isAuthLoading,
      toasts,
      activeSupportSession,
      switchRole,
      signInAsRole,
      setAuthenticatedUser,
      signOut,
      dismissToast,
      pushToast,
      logAudit,
      resetDemoData,
      updateConfig,
      addMember,
      updateMember,
      assignPlanToMember,
      updateMembershipLifecycle,
      setMemberAccountActive,
      enrollMemberFace,
      removeMemberFace,
      addPlan,
      updatePlan,
      archivePlan,
      recordAttendance,
      voidAttendance,
      recordPayment,
      correctPayment,
      updateFitnessConsent,
      upsertFitnessProfile,
      addProgressEntry,
      generateSuggestionDraft,
      reviewRecommendation,
      markRecommendationViewed,
      flagRecommendation,
      inviteStaff,
      resendStaffInvite,
      changeStaffRole,
      revokeStaffAccess,
      restoreStaffAccess,
      startSupportSession,
      endSupportSession,
      submitDataRequest,
      advanceDataRequest,
    }),
    [
      state,
      currentUser,
      isSignedIn,
      isAuthLoading,
      toasts,
      activeSupportSession,
      switchRole,
      signInAsRole,
      setAuthenticatedUser,
      signOut,
      dismissToast,
      pushToast,
      logAudit,
      resetDemoData,
      updateConfig,
      addMember,
      updateMember,
      assignPlanToMember,
      updateMembershipLifecycle,
      setMemberAccountActive,
      enrollMemberFace,
      removeMemberFace,
      addPlan,
      updatePlan,
      archivePlan,
      recordAttendance,
      voidAttendance,
      recordPayment,
      correctPayment,
      updateFitnessConsent,
      upsertFitnessProfile,
      addProgressEntry,
      generateSuggestionDraft,
      reviewRecommendation,
      markRecommendationViewed,
      flagRecommendation,
      inviteStaff,
      resendStaffInvite,
      changeStaffRole,
      revokeStaffAccess,
      restoreStaffAccess,
      startSupportSession,
      endSupportSession,
      submitDataRequest,
      advanceDataRequest,
    ],
  );

  return <GymStoreContext.Provider value={value}>{children}</GymStoreContext.Provider>;
}

export function useGymStore(): GymContextValue {
  const ctx = useContext(GymStoreContext);
  if (!ctx) {
    throw new Error('useGymStore must be used inside GymStoreProvider');
  }
  return ctx;
}

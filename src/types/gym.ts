export type Role =
  | 'owner'
  | 'front_desk'
  | 'coach'
  | 'billing'
  | 'member'
  | 'support';

export type NavSection =
  | 'overview'
  | 'members'
  | 'attendance'
  | 'plans'
  | 'payments'
  | 'reports'
  | 'staff'
  | 'settings'
  | 'member_portal'
  | 'support_console';

export type MembershipStatus =
  | 'active'
  | 'expiring'
  | 'expired'
  | 'paused'
  | 'upcoming'
  | 'cancelled';

export interface GymConfig {
  tenantId: string;
  gymName: string;
  locationCode: string;
  address: string;
  timezone: string;
  currency: 'USD' | 'EUR' | 'GBP' | 'INR';
  duplicateWindowMinutes: number;
  expiryWarningDays: number;
  allowFrontDeskOverride: boolean;
  setupComplete: boolean;
  monthlyCollectionTarget: number;
}

export interface MembershipPlan {
  id: string;
  tenantId: string;
  name: string;
  tierLabel: string;
  description: string;
  durationDays: number;
  price: number;
  currency: string;
  status: 'active' | 'archived';
  updatedAt: string;
}

export interface MemberRecord {
  id: string; // e.g., SHC-89021
  tenantId: string;
  fullName: string;
  email: string;
  phone: string;
  planId: string;
  planNameSnapshot: string;
  agreedPrice: number;
  startDate: string; // ISO YYYY-MM-DD
  endDate: string; // ISO YYYY-MM-DD
  lifecycleState: 'active' | 'paused' | 'cancelled';
  lifecycleEffectiveDate?: string;
  lifecycleChangedAt?: string;
  pauseReason?: string;
  statusReason?: string;
  accountStatus: 'active' | 'deactivated';
  deactivatedReason?: string;
  lockerNumber?: string;
  joinedAt: string;
  notes?: string; // internal staff notes (never shown in member portal)
  faceEnrolledAt?: string;
  faceTemplateSignature?: number[]; // normalized 64-dim luminance signature from canvas
  faceThumbnailDataUrl?: string; // small JPEG data URL thumbnail for verification preview
}

export interface AttendanceRecord {
  id: string;
  tenantId: string;
  idempotencyKey: string;
  memberId: string;
  memberName: string;
  planName: string;
  timestamp: string; // ISO string
  accessPoint: string;
  membershipStatusAtEntry: MembershipStatus;
  actorName: string;
  actorRole: Role;
  isOverride: boolean;
  overrideReason?: string;
  voided: boolean;
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: string;
}

export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'Card Terminal' | 'Check / Other';
export type PaymentStatus = 'recorded' | 'partially_paid' | 'refunded' | 'disputed' | 'voided';

export interface PaymentRecord {
  id: string;
  tenantId: string;
  idempotencyKey: string;
  memberId: string;
  memberName: string;
  planName: string;
  amount: number;
  expectedAmount: number;
  currency: string;
  date: string; // ISO YYYY-MM-DD
  method: PaymentMethod;
  reference: string;
  status: PaymentStatus;
  notes?: string; // internal reconciliation note (not exposed in member portal)
  recordedBy: string;
  createdAt: string;
  verifiedLabel: 'manual_unverified';
  correctionHistory?: {
    timestamp: string;
    actor: string;
    previousStatus: PaymentStatus;
    previousAmount: number;
    newStatus: PaymentStatus;
    newAmount: number;
    reason: string;
  }[];
}

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';
export type FitnessGoal =
  | 'General Fitness'
  | 'Strength Building'
  | 'Hypertrophy & Muscle Tone'
  | 'Endurance & Conditioning'
  | 'Mobility & Stability';

export interface FitnessProfile {
  memberId: string;
  tenantId: string;
  consentGranted: boolean;
  consentUpdatedAt?: string;
  consentHistory: {
    action: 'granted' | 'withdrawn';
    timestamp: string;
    actor: string;
  }[];
  goal: FitnessGoal;
  experienceLevel: ExperienceLevel;
  equipment: string[];
  limitations: string; // non-diagnostic coaching notes only
  updatedAt: string;
  updatedBy: string;
}

export type ProgressUnit = 'kg' | 'lbs' | 'reps' | 'min' | 'cm';

export interface ProgressEntry {
  id: string;
  tenantId: string;
  memberId: string;
  measure: string; // e.g., "Body Weight", "Squat 5RM", "Plank Hold", "Waist Circumference"
  value: number;
  unit: ProgressUnit;
  method: string; // e.g., "Gym Scale", "Free Weight Rack", "Stopwatch"
  date: string; // YYYY-MM-DD
  author: string;
  notes?: string;
  correctedFrom?: {
    value: number;
    reason: string;
    timestamp: string;
    actor: string;
  };
}

export interface ExerciseItem {
  name: string;
  setsRepsOrDuration: string;
  effortNote: string;
  rest: string;
}

export type RecommendationStatus = 'draft' | 'assigned' | 'rejected' | 'withdrawn' | 'flagged';

export interface WorkoutSuggestion {
  id: string;
  tenantId: string;
  memberId: string;
  memberName: string;
  catalogRuleId: string;
  title: string;
  goal: FitnessGoal;
  experienceLevel: ExperienceLevel;
  equipmentRequired: string[];
  rationale: string;
  safetyNote: string;
  exercises: ExerciseItem[];
  status: RecommendationStatus;
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  memberViewedAt?: string;
  flagReason?: string;
  flaggedAt?: string;
}

export interface StaffMember {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: Exclude<Role, 'member' | 'support'>;
  status: 'active' | 'pending' | 'revoked';
  lastActive: string;
  invitedAt: string;
  deliveryState?: 'delivered' | 'retrying' | 'failed';
  revokedReason?: string;
}

export interface AuditEvent {
  id: string;
  tenantId: string;
  timestamp: string;
  actor: string;
  actorRole: Role;
  action: string;
  targetEntity: string;
  reason?: string;
  summary: string;
  supportContextId?: string;
}

export interface SupportSession {
  id: string;
  tenantId: string;
  operatorName: string;
  reason: string;
  ticketRef: string;
  startedAt: string;
  expiresAt: string;
  active: boolean;
  endedAt?: string;
}

export interface DataRequest {
  id: string;
  tenantId: string;
  type: 'export' | 'deletion' | 'member_correction';
  requestedBy: string;
  memberId?: string;
  details: string;
  status: 'pending' | 'acknowledged' | 'completed';
  createdAt: string;
}

export interface ActiveUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  linkedMemberId?: string; // for member role
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  detail?: string;
}

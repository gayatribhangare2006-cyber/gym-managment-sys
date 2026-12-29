import React, { useState } from 'react';
import { ScanFace, Trash2 } from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import type { MemberRecord } from '../../types/gym';
import {
  deriveMembershipStatus,
  formatCurrency,
  formatDateTime,
  formatShortDate,
  getRolePermissions,
} from '../../utils/helpers';
import { localDateInTimeZone } from '../../utils/membershipRules';
import { FaceScanModal } from '../attendance/FaceScanModal';
import { Avatar, Modal, StatusText } from '../ui/Primitives';

export function MemberProfileModal({
  member,
  onClose,
}: {
  member: MemberRecord | null;
  onClose: () => void;
}) {
  const {
    config,
    currentUser,
    plans,
    attendance,
    payments,
    fitnessProfiles,
    progressEntries,
    auditLog,
    recordAttendance,
    assignPlanToMember,
    updateMembershipLifecycle,
    setMemberAccountActive,
    updateMember,
    removeMemberFace,
  } = useGymStore();

  const [assignPlanId, setAssignPlanId] = useState('');
  const [assignStartDate, setAssignStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [lifecycleReason, setLifecycleReason] = useState('');
  const [lifecycleEffectiveDate, setLifecycleEffectiveDate] = useState(localDateInTimeZone(config.timezone));
  const [editMode, setEditMode] = useState(false);
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editLocker, setEditLocker] = useState('');
  const [enrollFaceOpen, setEnrollFaceOpen] = useState(false);
  const [membershipActionError, setMembershipActionError] = useState('');

  if (!member) return null;

  const perms = getRolePermissions(currentUser.role);
  const liveMember = member;
  const status = deriveMembershipStatus(liveMember, config.expiryWarningDays, undefined, config.timezone);
  const activePlans = plans.filter((p) => p.status === 'active');
  const memberVisits = attendance.filter((a) => a.memberId === liveMember.id).slice(0, 8);
  const memberPayments = payments.filter((p) => p.memberId === liveMember.id);
  const fitness = fitnessProfiles.find((f) => f.memberId === liveMember.id);
  const memberProgress = progressEntries.filter((e) => e.memberId === liveMember.id);
  const membershipHistory = auditLog
    .filter((event) => event.targetEntity === `Member ${liveMember.id}` && event.action.startsWith('MEMBERSHIP_'))
    .slice(0, 8);

  const selectedAssignPlan = activePlans.find((p) => p.id === (assignPlanId || activePlans[0]?.id));

  return (
    <Modal
      open={Boolean(member)}
      onClose={() => {
        setEditMode(false);
        onClose();
      }}
      title={liveMember.fullName}
      subtitle={`Member ID ${liveMember.id} · Joined ${formatShortDate(liveMember.joinedAt)}`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-6">
        {/* Header summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#3c4a42]/25">
          <div className="flex items-center gap-4">
            <Avatar name={liveMember.fullName} size="xl" />
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusText status={status} />
                {liveMember.accountStatus === 'deactivated' && (
                  <StatusText status="deactivated" />
                )}
              </div>
              <p className="text-xs text-[#bbcabf]">
                {liveMember.phone} · {liveMember.email}
              </p>
              <p className="text-xs text-[#86948a]">
                {liveMember.planNameSnapshot} · {formatShortDate(liveMember.startDate)} – {formatShortDate(liveMember.endDate)}
                {liveMember.lockerNumber ? ` · Locker ${liveMember.lockerNumber}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {perms.canCheckIn && liveMember.accountStatus === 'active' && (
              <button
                type="button"
                onClick={() => {
                  const res = recordAttendance({
                    memberId: liveMember.id,
                    accessPoint: 'Member Profile',
                  });
                  if (!res.ok && res.duplicateWarning) {
                    recordAttendance({
                      memberId: liveMember.id,
                      accessPoint: 'Member Profile',
                      allowDuplicateConfirm: true,
                    });
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors"
              >
                Record Visit
              </button>
            )}
            {perms.canManageMembers && (
              <button
                type="button"
                onClick={() => {
                  setEditPhone(liveMember.phone);
                  setEditEmail(liveMember.email);
                  setEditLocker(liveMember.lockerNumber ?? '');
                  setEditMode((v) => !v);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#292931] text-[#e3e1ec] text-xs font-medium hover:bg-[#33343c]"
              >
                {editMode ? 'Cancel Edit' : 'Edit Contact'}
              </button>
            )}
          </div>
        </div>

        {/* Inline contact editor */}
        {editMode && perms.canManageMembers && (
          <form
            className="rounded-lg bg-[#12131a] border border-[#3c4a42]/35 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!editPhone.trim() || !editEmail.trim()) return;
              updateMember(
                liveMember.id,
                {
                  phone: editPhone.trim(),
                  email: editEmail.trim(),
                  lockerNumber: editLocker.trim() || undefined,
                },
                'Updated member contact details.',
              );
              setEditMode(false);
            }}
          >
            <div>
              <label className="block text-[11px] text-[#86948a] mb-1">Phone</label>
              <input
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                required
                className="w-full rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 px-3 py-1.5 text-xs text-[#e3e1ec]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#86948a] mb-1">Email</label>
              <input
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                required
                className="w-full rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 px-3 py-1.5 text-xs text-[#e3e1ec]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#86948a] mb-1">Locker</label>
              <input
                value={editLocker}
                onChange={(e) => setEditLocker(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 px-3 py-1.5 text-xs text-[#e3e1ec]"
              />
            </div>
            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3]"
              >
                Save Contact
              </button>
            </div>
          </form>
        )}

        {/* Face Recognition Enrollment Card */}
        <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {liveMember.faceThumbnailDataUrl ? (
              <img
                src={liveMember.faceThumbnailDataUrl}
                alt={`${liveMember.fullName} face template`}
                className="w-11 h-11 rounded-lg object-cover border border-[#4edea3]/45 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-lg bg-[#1a1b22] border border-[#3c4a42]/40 flex items-center justify-center text-[#86948a] shrink-0">
                <ScanFace className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#e3e1ec]">Face Recognition Attendance</p>
              <p className="text-[11px] text-[#86948a] mt-0.5">
                {liveMember.faceEnrolledAt
                  ? `Enrolled on ${formatShortDate(liveMember.faceEnrolledAt.slice(0, 10))} · Ready for Face Scan check-in`
                  : 'Not enrolled yet · Capture a face template for quick attendance'}
              </p>
            </div>
          </div>
          {perms.canManageMembers && liveMember.accountStatus === 'active' && (
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => setEnrollFaceOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#292931] text-[#4edea3] text-xs font-semibold hover:bg-[#33343c]"
              >
                <ScanFace className="w-3.5 h-3.5" />
                {liveMember.faceEnrolledAt ? 'Re-enroll Face' : 'Enroll Face'}
              </button>
              {liveMember.faceEnrolledAt && (
                <button
                  type="button"
                  onClick={() => removeMemberFace(liveMember.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#93000a]/25 text-[#ffb4ab] text-xs hover:bg-[#93000a]/40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>
          )}
        </div>

        {/* Assign plan + Lifecycle controls */}
        {(perms.canAssignPlan || perms.canDeactivateMember) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {perms.canAssignPlan && activePlans.length > 0 && (
              <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/30 p-4 space-y-3">
                <p className="text-xs font-semibold text-[#e3e1ec]">Assign / Renew Plan</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={assignPlanId || activePlans[0].id}
                    onChange={(e) => setAssignPlanId(e.target.value)}
                    className="rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 px-2.5 py-1.5 text-xs text-[#e3e1ec]"
                  >
                    {activePlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatCurrency(p.price, config.currency)})
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={assignStartDate}
                    min={localDateInTimeZone(config.timezone)}
                    onChange={(e) => setAssignStartDate(e.target.value)}
                    className="rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 px-2.5 py-1.5 text-xs text-[#e3e1ec]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedAssignPlan) return;
                    const result = assignPlanToMember(
                      liveMember.id,
                      selectedAssignPlan.id,
                      assignStartDate,
                      selectedAssignPlan.price,
                    );
                    setMembershipActionError(result.ok ? '' : result.message);
                  }}
                  className="w-full py-2 rounded-lg bg-[#292931] text-[#4edea3] text-xs font-semibold hover:bg-[#33343c] transition-colors"
                >
                  Apply Plan ({selectedAssignPlan ? formatCurrency(selectedAssignPlan.price, config.currency) : ''})
                </button>
                <p className="text-[11px] text-[#86948a]">The recorded price and plan name are saved with this membership. A renewal cannot overlap the current term.</p>
                {membershipActionError && <p role="alert" className="text-[11px] text-[#ffb4ab]">{membershipActionError}</p>}
              </div>
            )}

            {perms.canDeactivateMember && (
              <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/30 p-4 space-y-3">
                <p className="text-xs font-semibold text-[#e3e1ec]">Lifecycle & Account Status</p>
                <label className="block text-[11px] text-[#86948a]">
                  Effective date
                  <input
                    type="date"
                    value={lifecycleEffectiveDate}
                    max={localDateInTimeZone(config.timezone)}
                    onChange={(event) => setLifecycleEffectiveDate(event.target.value)}
                    className="mt-1 w-full rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 px-3 py-1.5 text-xs text-[#e3e1ec]"
                  />
                </label>
                <input
                  type="text"
                  value={lifecycleReason}
                  maxLength={500}
                  onChange={(e) => setLifecycleReason(e.target.value)}
                  placeholder="Required reason for pause, cancel, or deactivate..."
                  className="w-full rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 px-3 py-1.5 text-xs text-[#e3e1ec] placeholder:text-[#86948a]"
                />
                {liveMember.lifecycleState === 'cancelled' ? (
                  <p className="text-[11px] text-[#86948a]">This membership is cancelled. Assign an active plan to start a new membership term.</p>
                ) : <div className="flex flex-wrap gap-2">
                  {liveMember.lifecycleState === 'paused' ? (
                    <button
                      type="button"
                      disabled={!lifecycleReason.trim()}
                      onClick={() => {
                        updateMembershipLifecycle(liveMember.id, 'active', lifecycleReason.trim(), lifecycleEffectiveDate);
                        setLifecycleReason('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#10b981]/20 text-[#4edea3] text-xs font-medium disabled:opacity-40"
                    >
                      Resume
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!lifecycleReason.trim()}
                      onClick={() => {
                        updateMembershipLifecycle(liveMember.id, 'paused', lifecycleReason.trim(), lifecycleEffectiveDate);
                        setLifecycleReason('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#292931] text-[#e3e1ec] text-xs font-medium disabled:opacity-40"
                    >
                      Pause
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!lifecycleReason.trim()}
                    onClick={() => {
                      updateMembershipLifecycle(liveMember.id, 'cancelled', lifecycleReason.trim(), lifecycleEffectiveDate);
                      setLifecycleReason('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#93000a]/30 text-[#ffb4ab] text-xs font-medium disabled:opacity-40"
                  >
                    Cancel Plan
                  </button>
                  <button
                    type="button"
                    disabled={!lifecycleReason.trim()}
                    onClick={() => {
                      setMemberAccountActive(
                        liveMember.id,
                        liveMember.accountStatus !== 'active',
                        lifecycleReason.trim(),
                      );
                      setLifecycleReason('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#292931] text-[#bbcabf] text-xs font-medium disabled:opacity-40"
                  >
                    {liveMember.accountStatus === 'active' ? 'Deactivate' : 'Reactivate'}
                  </button>
                </div>}
              </div>
            )}
          </div>
        )}

        {(perms.canAssignPlan || perms.canDeactivateMember) && (
          <section className="space-y-2.5" aria-labelledby="membership-history-heading">
            <h4 id="membership-history-heading" className="text-xs font-semibold text-[#e3e1ec]">Membership history</h4>
            {membershipHistory.length === 0 ? (
              <p className="text-xs text-[#86948a]">No membership changes recorded.</p>
            ) : (
              <ol className="rounded-lg border border-[#3c4a42]/25 divide-y divide-[#3c4a42]/20">
                {membershipHistory.map((event) => (
                  <li key={event.id} className="px-3 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[#e3e1ec]">{event.summary}</span>
                      <time className="font-mono text-[11px] text-[#86948a]" dateTime={event.timestamp}>{formatDateTime(event.timestamp, config.timezone)}</time>
                    </div>
                    <p className="mt-1 text-[11px] text-[#86948a]">{event.actor} · {event.actorRole}{event.reason ? ` · Reason: ${event.reason}` : ''}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {/* Recent attendance */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-semibold text-[#e3e1ec]">Recent Visits</h4>
          {memberVisits.length === 0 ? (
            <p className="text-xs text-[#86948a]">No visits recorded yet.</p>
          ) : (
            <div className="rounded-lg border border-[#3c4a42]/25 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#12131a] text-[#86948a]">
                  <tr>
                    <th className="py-2 px-3 font-medium">Timestamp</th>
                    <th className="py-2 px-3 font-medium">Access Point</th>
                    <th className="py-2 px-3 font-medium">Recorded By</th>
                    <th className="py-2 px-3 font-medium text-right">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3c4a42]/20">
                  {memberVisits.map((v) => (
                    <tr key={v.id} className={v.voided ? 'opacity-55' : ''}>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#e3e1ec]">
                        {formatDateTime(v.timestamp, config.timezone)}
                      </td>
                      <td className="py-2 px-3 text-[#bbcabf]">{v.accessPoint}</td>
                      <td className="py-2 px-3 text-[#bbcabf]">{v.actorName}</td>
                      <td className="py-2 px-3 text-right">
                        {v.voided ? (
                          <span className="text-[#ffb4ab]">Voided</span>
                        ) : v.isOverride ? (
                          <span className="text-amber-300">Override</span>
                        ) : (
                          <span className="text-[#4edea3]">Valid</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Scoped Payments (Owner & Billing only) */}
        {perms.canViewPayments && (
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-[#e3e1ec]">Manual Payment Records</h4>
            {memberPayments.length === 0 ? (
              <p className="text-xs text-[#86948a]">No payment records logged for this member.</p>
            ) : (
              <div className="rounded-lg border border-[#3c4a42]/25 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#12131a] text-[#86948a]">
                    <tr>
                      <th className="py-2 px-3 font-medium">Date</th>
                      <th className="py-2 px-3 font-medium">Method / Ref</th>
                      <th className="py-2 px-3 font-medium text-right">Amount</th>
                      <th className="py-2 px-3 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#3c4a42]/20">
                    {memberPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 font-mono tabular-nums text-[#bbcabf]">
                          {formatShortDate(p.date)}
                        </td>
                        <td className="py-2 px-3 text-[#e3e1ec]">
                          {p.method} · <span className="font-mono text-[#86948a]">{p.reference}</span>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#e3e1ec]">
                          {formatCurrency(p.amount, p.currency)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <StatusText status={p.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Scoped Fitness Summary (Owner & Coach ONLY — hidden from Front Desk & Billing!) */}
        {perms.canViewFitness && (
          <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/30 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-[#e3e1ec]">Fitness Profile (Restricted)</h4>
              <span className={`text-[11px] font-medium ${fitness?.consentGranted ? 'text-[#4edea3]' : 'text-amber-300'}`}>
                {fitness?.consentGranted ? 'Consent granted' : 'Consent not granted / withdrawn'}
              </span>
            </div>
            {fitness?.consentGranted ? (
              <div className="text-xs text-[#bbcabf] space-y-1">
                <p>
                  Goal: <span className="text-[#e3e1ec]">{fitness.goal}</span> · Experience:{' '}
                  <span className="text-[#e3e1ec] capitalize">{fitness.experienceLevel}</span>
                </p>
                <p>Equipment: {fitness.equipment.join(', ')}</p>
                {fitness.limitations && (
                  <p className="text-[#86948a]">Coaching notes: {fitness.limitations}</p>
                )}
                <p className="text-[#86948a]">
                  Recorded progress entries: <span className="font-mono tabular-nums text-[#e3e1ec]">{memberProgress.length}</span>
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#86948a]">
                Fitness details and workout suggestions are disabled until the member grants explicit consent.
              </p>
            )}
          </div>
        )}
      </div>
      <FaceScanModal
        open={enrollFaceOpen}
        mode="enroll"
        preselectedMemberId={liveMember.id}
        onClose={() => setEnrollFaceOpen(false)}
      />
    </Modal>
  );
}

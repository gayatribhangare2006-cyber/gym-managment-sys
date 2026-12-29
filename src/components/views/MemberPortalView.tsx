import React, { useState } from 'react';
import {
  CheckCircle2,
  Flag,
  ShieldCheck,
} from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import {
  deriveMembershipStatus,
  formatDateTime,
  formatShortDate,
} from '../../utils/helpers';
import { EmptyState, Modal, StatusText } from '../ui/Primitives';

export function MemberPortalView() {
  const {
    config,
    currentUser,
    members,
    attendance,
    fitnessProfiles,
    progressEntries,
    recommendations,
    updateMember,
    updateFitnessConsent,
    markRecommendationViewed,
    flagRecommendation,
    submitDataRequest,
  } = useGymStore();

  const member = members.find((m) => m.id === (currentUser.linkedMemberId ?? 'SHC-88236'));
  const [phoneInput, setPhoneInput] = useState(member?.phone ?? '');
  const [correctionText, setCorrectionText] = useState('');
  const [flagTargetId, setFlagTargetId] = useState<string | null>(null);
  const [flagReason, setFlagReason] = useState('');

  if (!member) {
    return (
      <EmptyState
        title="No linked member profile"
        description="Contact your gym front desk to link your account."
      />
    );
  }

  const status = deriveMembershipStatus(member, config.expiryWarningDays, undefined, config.timezone);
  const myVisits = attendance.filter((a) => a.memberId === member.id);
  const myProfile = fitnessProfiles.find((f) => f.memberId === member.id);
  const myProgress = progressEntries
    .filter((p) => p.memberId === member.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  // FR-REC-03: Members see ONLY assigned or flagged-by-them items, never unreviewed drafts
  const myAssignedRecs = recommendations.filter(
    (r) =>
      r.memberId === member.id &&
      (r.status === 'assigned' || r.status === 'flagged'),
  );

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#e3e1ec] tracking-tight">
          My Membership Portal
        </h1>
        <p className="text-sm text-[#bbcabf] mt-1">
          Self-service view for {member.fullName} · {config.gymName} ({member.id}).
        </p>
      </div>

      {/* Membership Summary */}
      <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-semibold text-[#e3e1ec]">
              {member.planNameSnapshot}
            </h2>
            <StatusText status={status} />
          </div>
          <p className="text-xs text-[#bbcabf]">
            Valid {formatShortDate(member.startDate)} – {formatShortDate(member.endDate)}
            {member.lockerNumber ? ` · Locker ${member.lockerNumber}` : ''}
          </p>
          <p className="text-[11px] text-[#86948a]">
            Internal staff notes and unverified payment remarks are never displayed here.
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-xs text-[#86948a]">Recorded visits</p>
          <p className="text-2xl font-mono tabular-nums font-semibold text-[#4edea3]">
            {myVisits.filter((v) => !v.voided).length}
          </p>
        </div>
      </section>

      {/* Contact Update & Correction Request */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#e3e1ec]">Permitted Contact Update</h3>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!phoneInput.trim()) return;
              updateMember(member.id, { phone: phoneInput.trim() }, 'Member updated own phone number via portal.');
            }}
          >
            <div>
              <label className="block text-xs text-[#86948a] mb-1">Phone Number</label>
              <input
                required
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-[#292931] text-[#4edea3] text-xs font-semibold hover:bg-[#33343c]"
            >
              Update Phone
            </button>
          </form>
        </section>

        <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#e3e1ec]">Request Record Correction</h3>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!correctionText.trim()) return;
              submitDataRequest({
                type: 'member_correction',
                memberId: member.id,
                details: correctionText.trim(),
              });
              setCorrectionText('');
            }}
          >
            <textarea
              required
              rows={2}
              value={correctionText}
              onChange={(e) => setCorrectionText(e.target.value)}
              placeholder="Ask staff to correct name spelling, email, or a visit date..."
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-[#292931] text-[#e3e1ec] text-xs font-semibold hover:bg-[#33343c]"
            >
              Submit Request
            </button>
          </form>
        </section>
      </div>

      {/* Fitness Consent & Progress */}
      <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#4edea3] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-[#e3e1ec]">Fitness Data Consent</h3>
              <p className="text-xs text-[#86948a]">
                Withdrawing consent immediately disables new workout suggestions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateFitnessConsent(member.id, !myProfile?.consentGranted)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
              myProfile?.consentGranted
                ? 'bg-[#93000a]/30 text-[#ffb4ab]'
                : 'bg-[#10b981] text-[#002e1d]'
            }`}
          >
            {myProfile?.consentGranted ? 'Withdraw Consent' : 'Grant Consent'}
          </button>
        </div>

        {myProgress.length > 0 && (
          <div className="rounded-lg border border-[#3c4a42]/20 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#12131a] text-[#86948a]">
                <tr>
                  <th className="py-2 px-4 font-medium">Date</th>
                  <th className="py-2 px-4 font-medium">Measure</th>
                  <th className="py-2 px-4 font-medium text-right">Value</th>
                  <th className="py-2 px-4 font-medium">Method</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3c4a42]/15">
                {myProgress.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 px-4 font-mono tabular-nums text-[#bbcabf]">
                      {formatShortDate(p.date)}
                    </td>
                    <td className="py-2 px-4 text-[#e3e1ec]">{p.measure}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-[#4edea3]">
                      {p.value} {p.unit}
                    </td>
                    <td className="py-2 px-4 text-[#86948a]">{p.method}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Assigned Workout Suggestions */}
      <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#e3e1ec]">Assigned Workout Suggestions</h3>
          <p className="text-xs text-[#86948a]">
            General fitness guidance reviewed by your coach — not medical advice. Flag anything that feels unsuitable.
          </p>
        </div>
        {myAssignedRecs.length === 0 ? (
          <p className="text-xs text-[#86948a] py-4">
            No workout suggestions have been assigned by your coach yet.
          </p>
        ) : (
          <div className="space-y-4">
            {myAssignedRecs.map((rec) => (
              <div
                key={rec.id}
                className="rounded-lg bg-[#12131a] border border-[#3c4a42]/30 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold text-[#e3e1ec]">{rec.title}</h4>
                    <p className="text-[11px] text-[#86948a]">
                      Reviewed by {rec.reviewedBy ?? 'Coach'} · {rec.reviewedAt}
                    </p>
                  </div>
                  <StatusText status={rec.status} />
                </div>
                <p className="text-xs text-[#bbcabf]">{rec.rationale}</p>
                <p className="text-xs text-amber-200/90">{rec.safetyNote}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {rec.exercises.map((ex, i) => (
                    <div key={ex.name} className="rounded bg-[#1a1b22] p-2.5 border border-[#3c4a42]/20">
                      <p className="font-medium text-[#e3e1ec]">
                        {i + 1}. {ex.name}
                      </p>
                      <p className="text-[11px] text-[#4edea3] font-mono mt-0.5">{ex.setsRepsOrDuration}</p>
                    </div>
                  ))}
                </div>
                {rec.status === 'flagged' && rec.flagReason && (
                  <p className="text-xs text-amber-300">
                    Your flag note: {rec.flagReason} (queued for coach review)
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#3c4a42]/20">
                  <button
                    type="button"
                    onClick={() => markRecommendationViewed(rec.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#292931] text-xs text-[#4edea3]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {rec.memberViewedAt ? 'Viewed' : 'Mark as Viewed'}
                  </button>
                  {rec.status !== 'flagged' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFlagTargetId(rec.id);
                        setFlagReason('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500/15 text-xs text-amber-300"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      Flag Suitability
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Own Attendance History */}
      <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 overflow-hidden">
        <div className="px-6 py-4 border-b border-[#3c4a42]/25">
          <h3 className="text-sm font-semibold text-[#e3e1ec]">My Attendance History</h3>
        </div>
        {myVisits.length === 0 ? (
          <p className="p-6 text-xs text-[#86948a]">No visits recorded yet.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#12131a] text-[#86948a]">
              <tr>
                <th className="py-2.5 px-6 font-medium">Date & Time</th>
                <th className="py-2.5 px-4 font-medium">Location Point</th>
                <th className="py-2.5 px-6 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3c4a42]/15">
              {myVisits.map((v) => (
                <tr key={v.id} className={v.voided ? 'opacity-55' : ''}>
                  <td className="py-2.5 px-6 font-mono tabular-nums text-[#e3e1ec]">
                    {formatDateTime(v.timestamp, config.timezone)}
                  </td>
                  <td className="py-2.5 px-4 text-[#bbcabf]">{v.accessPoint}</td>
                  <td className="py-2.5 px-6 text-right">
                    {v.voided ? (
                      <span className="text-[#ffb4ab]">Voided</span>
                    ) : (
                      <span className="text-[#4edea3]">Recorded</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Flag Suitability Modal */}
      <Modal
        open={Boolean(flagTargetId)}
        onClose={() => setFlagTargetId(null)}
        title="Flag Workout Suggestion"
        subtitle="Your coach will review this note. This does not alter the suggestion automatically."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!flagTargetId || !flagReason.trim()) return;
            flagRecommendation(flagTargetId, flagReason);
            setFlagTargetId(null);
            setFlagReason('');
          }}
        >
          <textarea
            required
            rows={3}
            value={flagReason}
            onChange={(e) => setFlagReason(e.target.value)}
            placeholder="Describe discomfort, equipment gap, or why this exercise feels unsuitable..."
            className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFlagTargetId(null)}
              className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-amber-500 text-black text-xs font-semibold"
            >
              Submit Flag for Coach
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

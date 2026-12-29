import React, { useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Edit3,
  Plus,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useGymStore } from '../../store/GymStoreContext';
import type {
  ExperienceLevel,
  FitnessGoal,
  MembershipPlan,
  ProgressUnit,
} from '../../types/gym';
import {
  deriveMembershipStatus,
  formatCurrency,
  formatShortDate,
  getRolePermissions,
} from '../../utils/helpers';
import { Avatar, EmptyState, Modal, StatusText } from '../ui/Primitives';

const EQUIPMENT_OPTIONS = [
  'Bodyweight',
  'Dumbbells',
  'Barbell & Rack',
  'Cables',
  'Bench',
  'Kettlebells',
  'Resistance Bands',
  'Pull-Up Bar',
  'Rowing Machine',
  'Treadmill',
];

const GOALS: FitnessGoal[] = [
  'General Fitness',
  'Strength Building',
  'Hypertrophy & Muscle Tone',
  'Endurance & Conditioning',
  'Mobility & Stability',
];

export function PlansAndFitnessView() {
  const {
    config,
    currentUser,
    plans,
    members,
    fitnessProfiles,
    progressEntries,
    recommendations,
    addPlan,
    updatePlan,
    archivePlan,
    updateFitnessConsent,
    upsertFitnessProfile,
    addProgressEntry,
    generateSuggestionDraft,
    reviewRecommendation,
  } = useGymStore();

  const perms = getRolePermissions(currentUser.role);
  const [activeTab, setActiveTab] = useState<'plans' | 'fitness'>(
    perms.canManagePlans ? 'plans' : 'fitness',
  );

  // Plan modal state
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);
  const [planName, setPlanName] = useState('');
  const [tierLabel, setTierLabel] = useState('Monthly');
  const [planDesc, setPlanDesc] = useState('');
  const [durationDays, setDurationDays] = useState(30);
  const [planPrice, setPlanPrice] = useState(119);
  const [planError, setPlanError] = useState('');

  // Fitness state
  const activeMembers = members.filter((m) => m.accountStatus === 'active');
  const [selectedMemberId, setSelectedMemberId] = useState(
    fitnessProfiles[0]?.memberId ?? activeMembers[0]?.id ?? '',
  );
  const selectedMember = members.find((m) => m.id === selectedMemberId);
  const selectedProfile = fitnessProfiles.find((f) => f.memberId === selectedMemberId);

  // Edit profile modal
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editGoal, setEditGoal] = useState<FitnessGoal>('General Fitness');
  const [editExp, setEditExp] = useState<ExperienceLevel>('beginner');
  const [editEquip, setEditEquip] = useState<string[]>(['Bodyweight']);
  const [editLimits, setEditLimits] = useState('');

  // Add progress modal
  const [progressModalOpen, setProgressModalOpen] = useState(false);
  const [measure, setMeasure] = useState('Goblet Squat Working Weight');
  const [progValue, setProgValue] = useState('');
  const [progUnit, setProgUnit] = useState<ProgressUnit>('kg');
  const [progMethod, setProgMethod] = useState('Dumbbell Rack');
  const [progDate, setProgDate] = useState(new Date().toISOString().slice(0, 10));

  // Progress unit filter so incompatible units are NEVER plotted together
  const memberEntries = useMemo(
    () =>
      progressEntries
        .filter((e) => e.memberId === selectedMemberId)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [progressEntries, selectedMemberId],
  );

  const availableSeriesKeys = useMemo(() => {
    const map = new Map<string, { measure: string; unit: ProgressUnit }>();
    for (const e of memberEntries) {
      const key = `${e.measure}::${e.unit}`;
      if (!map.has(key)) map.set(key, { measure: e.measure, unit: e.unit });
    }
    return Array.from(map.entries());
  }, [memberEntries]);

  const [selectedSeriesKey, setSelectedSeriesKey] = useState('');
  const activeSeriesKey = availableSeriesKeys.some(([k]) => k === selectedSeriesKey)
    ? selectedSeriesKey
    : availableSeriesKeys[0]?.[0] ?? '';
  const activeSeriesMeta = availableSeriesKeys.find(([k]) => k === activeSeriesKey)?.[1];
  const chartData = useMemo(() => {
    if (!activeSeriesMeta) return [];
    return memberEntries
      .filter((e) => e.measure === activeSeriesMeta.measure && e.unit === activeSeriesMeta.unit)
      .map((e) => ({ date: e.date.slice(5), value: e.value, method: e.method }));
  }, [memberEntries, activeSeriesMeta]);

  // Review state
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [editedTitles, setEditedTitles] = useState<Record<string, string>>({});

  const memberRecs = recommendations.filter((r) => r.memberId === selectedMemberId);
  const flaggedOrDraftCount = recommendations.filter((r) => r.status === 'draft' || r.status === 'flagged').length;

  const openNewPlanModal = () => {
    setPlanError('');
    setEditingPlan(null);
    setPlanName('');
    setTierLabel('Monthly');
    setPlanDesc('');
    setDurationDays(30);
    setPlanPrice(99);
    setPlanModalOpen(true);
  };

  const openEditPlanModal = (plan: MembershipPlan) => {
    setPlanError('');
    setEditingPlan(plan);
    setPlanName(plan.name);
    setTierLabel(plan.tierLabel);
    setPlanDesc(plan.description);
    setDurationDays(plan.durationDays);
    setPlanPrice(plan.price);
    setPlanModalOpen(true);
  };

  const openProfileEditor = () => {
    setEditGoal(selectedProfile?.goal ?? 'General Fitness');
    setEditExp(selectedProfile?.experienceLevel ?? 'beginner');
    setEditEquip(selectedProfile?.equipment ?? ['Bodyweight']);
    setEditLimits(selectedProfile?.limitations ?? '');
    setProfileModalOpen(true);
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    setPlanError('');
    let result: { ok: boolean; message: string };
    if (editingPlan) {
      result = updatePlan(editingPlan.id, {
        name: planName.trim(),
        tierLabel: tierLabel.trim(),
        description: planDesc.trim(),
        durationDays: Number(durationDays),
        price: Number(planPrice),
      });
    } else {
      result = addPlan({
        name: planName.trim(),
        tierLabel: tierLabel.trim(),
        description: planDesc.trim(),
        durationDays: Number(durationDays),
        price: Number(planPrice),
        currency: config.currency,
      });
    }
    if (!result.ok) {
      setPlanError(result.message);
      return;
    }
    setPlanModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Tab Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#e3e1ec] tracking-tight">
            {activeTab === 'plans' ? 'Membership Plans' : 'Fitness & Workout Suggestions'}
          </h1>
          <p className="text-sm text-[#bbcabf] mt-1">
            {activeTab === 'plans'
              ? 'Define reusable plan terms without altering historical member contracts.'
              : 'Consent-controlled baselines, unit-separated progress trends, and coach-reviewed catalog drafts.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#1a1b22] border border-[#3c4a42]/35 self-start">
          {perms.canManagePlans && (
            <button
              type="button"
              onClick={() => setActiveTab('plans')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'plans'
                  ? 'bg-[#10b981] text-[#002e1d]'
                  : 'text-[#bbcabf] hover:text-[#e3e1ec]'
              }`}
            >
              Membership Plans
            </button>
          )}
          {perms.canViewFitness && (
            <button
              type="button"
              onClick={() => setActiveTab('fitness')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'fitness'
                  ? 'bg-[#10b981] text-[#002e1d]'
                  : 'text-[#bbcabf] hover:text-[#e3e1ec]'
              }`}
            >
              Fitness & Suggestions{flaggedOrDraftCount > 0 ? ` (${flaggedOrDraftCount})` : ''}
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: MEMBERSHIP PLANS */}
      {activeTab === 'plans' && perms.canManagePlans && (
        <div className="space-y-5">
          <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-4 space-y-3" aria-labelledby="expiring-memberships-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="expiring-memberships-heading" className="text-sm font-semibold text-[#e3e1ec]">Memberships approaching expiry</h2>
                <p className="text-[11px] text-[#86948a] mt-0.5">Includes memberships ending within the next {config.expiryWarningDays} days, including the boundary date.</p>
              </div>
              <span className="text-xs text-[#bbcabf]">
                {members.filter((member) => member.accountStatus === 'active' && deriveMembershipStatus(member, config.expiryWarningDays, undefined, config.timezone) === 'expiring').length} members
              </span>
            </div>
            {(() => {
              const expiring = members
                .filter((member) => member.accountStatus === 'active' && deriveMembershipStatus(member, config.expiryWarningDays, undefined, config.timezone) === 'expiring')
                .sort((left, right) => left.endDate.localeCompare(right.endDate));
              return expiring.length ? (
                <div className="divide-y divide-[#3c4a42]/20">
                  {expiring.slice(0, 8).map((member) => (
                    <div key={member.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-[#e3e1ec]">{member.fullName}</p>
                        <p className="text-[11px] text-[#86948a]">{member.id} · {member.planNameSnapshot}</p>
                      </div>
                      <p className="text-amber-200">Expires {formatShortDate(member.endDate)}</p>
                    </div>
                  ))}
                  {expiring.length > 8 && <p className="pt-2 text-[11px] text-[#86948a]">Showing 8 of {expiring.length}. Review the full set in the member directory.</p>}
                </div>
              ) : <p className="text-xs text-[#86948a]">No memberships are approaching expiry.</p>;
            })()}
          </section>
          <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#bbcabf]">
              <span className="font-semibold text-[#e3e1ec]">
                {plans.filter((p) => p.status === 'active').length} active plans
              </span>
              <span className="mx-2 text-[#86948a]">·</span>
              <span>
                {plans.filter((p) => p.status === 'archived').length} archived (historical only)
              </span>
            </div>
            <button
              type="button"
              onClick={openNewPlanModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Create New Plan
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {plans.map((plan) => {
              const subscriberCount = members.filter(
                (m) => m.planId === plan.id && m.accountStatus === 'active',
              ).length;
              return (
                <div
                  key={plan.id}
                  className={`rounded-xl bg-[#1a1b22] border p-6 flex flex-col justify-between gap-5 ${
                    plan.status === 'archived'
                      ? 'border-[#3c4a42]/20 opacity-70'
                      : 'border-[#3c4a42]/35 hover:border-[#4edea3]/45 transition-colors'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[11px] font-medium text-[#86948a]">
                        {plan.tierLabel} · {plan.durationDays} days
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditPlanModal(plan)}
                          title="Edit plan"
                          aria-label={`Edit ${plan.name}`}
                          className="p-1.5 rounded-lg bg-[#1e1f26] text-[#bbcabf] hover:text-[#4edea3]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {plan.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => archivePlan(plan.id)}
                            title="Archive plan"
                            aria-label={`Archive ${plan.name}`}
                            className="p-1.5 rounded-lg bg-[#1e1f26] text-[#bbcabf] hover:text-[#ffb4ab]"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-[#e3e1ec]">{plan.name}</h2>
                      <p className="text-xs text-[#bbcabf] mt-1 leading-relaxed">
                        {plan.description}
                      </p>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-semibold font-mono tabular-nums text-[#e3e1ec]">
                        {formatCurrency(plan.price, config.currency)}
                      </span>
                      <span className="text-xs text-[#86948a]">/ {plan.durationDays}d</span>
                    </div>
                  </div>
                  <div className="pt-4 border-t border-[#3c4a42]/20 flex items-center justify-between text-xs">
                    <span className="text-[#86948a]">
                      <span className="font-mono tabular-nums text-[#e3e1ec]">{subscriberCount}</span> active members
                    </span>
                    <StatusText status={plan.status} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: FITNESS PROFILES, PROGRESS & CATALOG RECOMMENDATIONS */}
      {activeTab === 'fitness' && perms.canViewFitness && (
        <div className="space-y-6">
          {/* Safety Boundary Banner (PRD Section 9.5 & NFR-FIT-01) */}
          <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/35 px-5 py-3.5 flex items-start gap-3 text-xs text-[#bbcabf]">
            <ShieldCheck className="w-4 h-4 text-[#4edea3] shrink-0 mt-0.5" />
            <p>
              Fitness profiles require explicit member consent. Workout suggestions are rule-based drafts from a reviewed general exercise catalog and must be reviewed by a coach before assignment — they are not medical advice or autonomous plans.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Left column: Member selector & consent status */}
            <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#e3e1ec]">Member Profiles</h2>
                <span className="text-[11px] text-[#86948a]">
                  {fitnessProfiles.filter((f) => f.consentGranted).length} consented
                </span>
              </div>
              <div className="space-y-2">
                {activeMembers.map((m) => {
                  const prof = fitnessProfiles.find((f) => f.memberId === m.id);
                  const pendingRecs = recommendations.filter(
                    (r) => r.memberId === m.id && (r.status === 'draft' || r.status === 'flagged'),
                  ).length;
                  const active = m.id === selectedMemberId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMemberId(m.id)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#292931] border-[#4edea3]/50'
                          : 'bg-[#12131a] border-[#3c4a42]/25 hover:border-[#3c4a42]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={m.fullName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#e3e1ec] truncate">{m.fullName}</p>
                            <p className="text-[11px] text-[#86948a] truncate">
                              {prof?.consentGranted ? prof.goal : 'Consent pending / withdrawn'}
                            </p>
                          </div>
                        </div>
                        {pendingRecs > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-amber-300 shrink-0">
                            {pendingRecs} review
                          </span>
                        )}
                      </div>
                      <div className="mt-2 pt-2 border-t border-[#3c4a42]/15 flex justify-between text-[11px]">
                        <span className={prof?.consentGranted ? 'text-[#4edea3]' : 'text-[#86948a]'}>
                          {prof?.consentGranted ? 'Consent granted' : 'No active consent'}
                        </span>
                        <span className="font-mono text-[#86948a]">{m.id}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right column: Consent + Profile + Progress Chart + Recommendations */}
            <div className="lg:col-span-2 space-y-6">
              {selectedMember && (
                <>
                  {/* Profile & Consent card */}
                  <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-[#e3e1ec]">
                          {selectedMember.fullName}
                        </h3>
                        <p className="text-xs text-[#86948a]">
                          Fitness profile & consent control · {selectedMember.id}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateFitnessConsent(
                              selectedMember.id,
                              !selectedProfile?.consentGranted,
                            )
                          }
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            selectedProfile?.consentGranted
                              ? 'bg-[#93000a]/30 text-[#ffb4ab] hover:bg-[#93000a]/45'
                              : 'bg-[#10b981] text-[#002e1d] hover:bg-[#4edea3]'
                          }`}
                        >
                          {selectedProfile?.consentGranted ? 'Withdraw Consent' : 'Record Explicit Consent'}
                        </button>
                        {selectedProfile?.consentGranted && (
                          <button
                            type="button"
                            onClick={openProfileEditor}
                            className="px-3.5 py-1.5 rounded-lg bg-[#292931] text-[#e3e1ec] text-xs font-medium hover:bg-[#33343c]"
                          >
                            Edit Profile
                          </button>
                        )}
                      </div>
                    </div>

                    {selectedProfile?.consentGranted ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#3c4a42]/20 text-xs">
                        <div>
                          <p className="text-[#86948a]">Goal</p>
                          <p className="text-[#e3e1ec] font-medium mt-0.5">{selectedProfile.goal}</p>
                        </div>
                        <div>
                          <p className="text-[#86948a]">Experience</p>
                          <p className="text-[#e3e1ec] font-medium mt-0.5 capitalize">
                            {selectedProfile.experienceLevel}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#86948a]">Equipment</p>
                          <p className="text-[#e3e1ec] font-medium mt-0.5">
                            {selectedProfile.equipment.join(', ')}
                          </p>
                        </div>
                        <div className="sm:col-span-3">
                          <p className="text-[#86948a]">Non-Diagnostic Coaching Limitations</p>
                          <p className="text-[#bbcabf] mt-0.5">
                            {selectedProfile.limitations || 'None stated.'}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg bg-[#12131a] border border-amber-400/25 p-4 text-xs text-amber-200 flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <p>
                          Consent is absent or withdrawn. Per PRD FR-FIT-04, profile editing and new workout suggestion drafts are disabled until the member grants consent again.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Progress Entries & Unit-Separated Trend Chart */}
                  <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[#e3e1ec]">
                          Progress Tracking (Unit-Separated)
                        </h3>
                        <p className="text-xs text-[#86948a]">
                          Incompatible units are never combined on the same chart.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {availableSeriesKeys.length > 0 && (
                          <select
                            aria-label="Select measurement series"
                            value={activeSeriesKey}
                            onChange={(e) => setSelectedSeriesKey(e.target.value)}
                            className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-2.5 py-1.5 text-xs text-[#e3e1ec]"
                          >
                            {availableSeriesKeys.map(([key, meta]) => (
                              <option key={key} value={key}>
                                {meta.measure} ({meta.unit})
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          disabled={!selectedProfile?.consentGranted}
                          onClick={() => setProgressModalOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#292931] text-[#4edea3] text-xs font-semibold hover:bg-[#33343c] disabled:opacity-40 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Log Progress
                        </button>
                      </div>
                    </div>

                    {chartData.length >= 2 && activeSeriesMeta ? (
                      <div className="h-52 w-full pt-2">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={chartData}>
                            <CartesianGrid stroke="#3c4a42" strokeOpacity={0.25} vertical={false} />
                            <XAxis dataKey="date" stroke="#86948a" fontSize={11} tickLine={false} />
                            <YAxis
                              stroke="#86948a"
                              fontSize={11}
                              tickLine={false}
                              unit={` ${activeSeriesMeta.unit}`}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#12131a',
                                borderColor: '#3c4a42',
                                borderRadius: 8,
                                fontSize: 12,
                                color: '#e3e1ec',
                              }}
                              formatter={(v) => [`${v} ${activeSeriesMeta.unit}`, activeSeriesMeta.measure]}
                            />
                            <Line
                              type="monotone"
                              dataKey="value"
                              stroke="#4edea3"
                              strokeWidth={2.5}
                              dot={{ r: 4, fill: '#4edea3' }}
                              activeDot={{ r: 6 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <p className="text-xs text-[#86948a] py-4 text-center">
                        {memberEntries.length === 0
                          ? 'No progress entries logged yet.'
                          : 'Add at least two entries with the same measurement and unit to view a trend chart.'}
                      </p>
                    )}

                    {memberEntries.length > 0 && (
                      <div className="rounded-lg border border-[#3c4a42]/20 overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#12131a] text-[#86948a]">
                            <tr>
                              <th className="py-2 px-3 font-medium">Date</th>
                              <th className="py-2 px-3 font-medium">Measure</th>
                              <th className="py-2 px-3 font-medium text-right">Value</th>
                              <th className="py-2 px-3 font-medium">Method</th>
                              <th className="py-2 px-3 font-medium text-right">Author</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#3c4a42]/15">
                            {[...memberEntries].reverse().map((e) => (
                              <tr key={e.id}>
                                <td className="py-2 px-3 font-mono tabular-nums text-[#bbcabf] whitespace-nowrap">
                                  {formatShortDate(e.date)}
                                </td>
                                <td className="py-2 px-3 text-[#e3e1ec]">{e.measure}</td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-[#4edea3] whitespace-nowrap">
                                  {e.value} {e.unit}
                                </td>
                                <td className="py-2 px-3 text-[#bbcabf]">{e.method}</td>
                                <td className="py-2 px-3 text-right text-[#86948a]">{e.author}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Catalog-Based Workout Suggestion Drafts & Coach Review */}
                  <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[#e3e1ec]">
                          Workout Suggestion Catalog & Coach Review
                        </h3>
                        <p className="text-xs text-[#86948a]">
                          Unreviewed suggestions remain labeled Draft until a coach approves and assigns them.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!selectedProfile?.consentGranted}
                        onClick={() => generateSuggestionDraft(selectedMember.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] disabled:opacity-40 whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Generate Draft from Catalog
                      </button>
                    </div>

                    {memberRecs.length === 0 ? (
                      <EmptyState
                        title="No workout suggestions yet"
                        description="Ensure member consent is active, then generate a catalog-based draft for coach review."
                      />
                    ) : (
                      <div className="space-y-4">
                        {memberRecs.map((rec) => (
                          <div
                            key={rec.id}
                            className="rounded-lg bg-[#12131a] border border-[#3c4a42]/30 p-5 space-y-4"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="space-y-1 flex-1 min-w-0">
                                {rec.status === 'draft' || rec.status === 'flagged' ? (
                                  <input
                                    aria-label="Edit suggestion title"
                                    value={editedTitles[rec.id] ?? rec.title}
                                    onChange={(e) =>
                                      setEditedTitles((prev) => ({ ...prev, [rec.id]: e.target.value }))
                                    }
                                    className="w-full max-w-md bg-[#1a1b22] border border-[#3c4a42]/45 rounded px-2.5 py-1 text-sm font-semibold text-[#e3e1ec]"
                                  />
                                ) : (
                                  <h4 className="text-sm font-semibold text-[#e3e1ec]">{rec.title}</h4>
                                )}
                                <p className="text-[11px] text-[#86948a]">
                                  Rule <span className="font-mono">{rec.catalogRuleId}</span> · {rec.goal} · {rec.experienceLevel}
                                </p>
                              </div>
                              <StatusText status={rec.status} />
                            </div>

                            {rec.status === 'flagged' && rec.flagReason && (
                              <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 p-3 text-xs text-amber-200">
                                <strong>Member Flag:</strong> {rec.flagReason}
                              </div>
                            )}

                            <div className="space-y-2 text-xs">
                              <p className="text-[#bbcabf]">
                                <span className="text-[#86948a] font-medium">Rationale: </span>
                                {rec.rationale}
                              </p>
                              <p className="text-amber-200/90">
                                <span className="font-medium">Safety note: </span>
                                {rec.safetyNote}
                              </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {rec.exercises.map((ex, i) => (
                                <div
                                  key={ex.name}
                                  className="rounded-lg bg-[#1a1b22] border border-[#3c4a42]/20 p-3 text-xs"
                                >
                                  <div className="flex justify-between gap-2">
                                    <span className="font-medium text-[#e3e1ec]">
                                      {i + 1}. {ex.name}
                                    </span>
                                    <span className="text-[#4edea3] font-mono text-[11px] whitespace-nowrap">
                                      {ex.setsRepsOrDuration}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#86948a] mt-1">
                                    {ex.effortNote} · Rest: {ex.rest}
                                  </p>
                                </div>
                              ))}
                            </div>

                            {/* Coach review actions */}
                            <div className="pt-3 border-t border-[#3c4a42]/20 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                              <input
                                value={reviewNotes[rec.id] ?? rec.reviewNote ?? ''}
                                onChange={(e) =>
                                  setReviewNotes((prev) => ({ ...prev, [rec.id]: e.target.value }))
                                }
                                placeholder="Coach review note (optional for approve, recommended for reject)..."
                                className="flex-1 rounded-lg bg-[#1a1b22] border border-[#3c4a42]/40 px-3 py-1.5 text-xs text-[#e3e1ec] placeholder:text-[#86948a]"
                              />
                              <div className="flex items-center gap-2 shrink-0">
                                {rec.status !== 'assigned' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      reviewRecommendation(
                                        rec.id,
                                        'assigned',
                                        reviewNotes[rec.id] ?? '',
                                        editedTitles[rec.id],
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3]"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Approve & Assign
                                  </button>
                                )}
                                {rec.status === 'draft' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      reviewRecommendation(
                                        rec.id,
                                        'rejected',
                                        reviewNotes[rec.id] ?? 'Not suitable for member right now.',
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#292931] text-[#bbcabf] text-xs font-medium hover:text-[#ffb4ab]"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    Reject
                                  </button>
                                )}
                                {(rec.status === 'assigned' || rec.status === 'flagged') && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      reviewRecommendation(
                                        rec.id,
                                        'withdrawn',
                                        reviewNotes[rec.id] ?? 'Withdrawn during coach review.',
                                      )
                                    }
                                    className="px-3 py-1.5 rounded-lg bg-[#93000a]/30 text-[#ffb4ab] text-xs font-medium"
                                  >
                                    Withdraw
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create/Edit Plan Modal */}
      <Modal
        open={planModalOpen}
        onClose={() => { setPlanModalOpen(false); setPlanError(''); }}
        title={editingPlan ? `Edit ${editingPlan.name}` : 'Create Membership Plan'}
        subtitle="Changes apply to new assignments only; existing member contracts keep their original price."
      >
        <form onSubmit={handleSavePlan} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Plan Name *</label>
              <input
                required
                value={planName}
                maxLength={80}
                onChange={(e) => { setPlanName(e.target.value); setPlanError(''); }}
                placeholder="e.g., 6-Month Commitment"
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Cadence Label *</label>
              <input
                required
                value={tierLabel}
                maxLength={40}
                onChange={(e) => { setTierLabel(e.target.value); setPlanError(''); }}
                placeholder="Monthly / Quarterly / Annual"
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Description</label>
            <textarea
              rows={2}
              value={planDesc}
              maxLength={500}
              onChange={(e) => { setPlanDesc(e.target.value); setPlanError(''); }}
              placeholder="Included gym access and terms..."
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Duration (Days) *</label>
              <input
                type="number"
                min={1}
                max={3650}
                step={1}
                required
                value={durationDays}
                onChange={(e) => { setDurationDays(Number(e.target.value)); setPlanError(''); }}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm font-mono tabular-nums text-[#e3e1ec]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Price ({config.currency}) *</label>
              <input
                type="number"
                min={0.01}
                max={99999999999}
                step="0.01"
                required
                value={planPrice}
                onChange={(e) => { setPlanPrice(Number(e.target.value)); setPlanError(''); }}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm font-mono tabular-nums text-[#e3e1ec]"
              />
            </div>
          </div>
          {planError && <p role="alert" className="text-xs text-[#ffb4ab]">{planError}</p>}
          <div className="flex justify-end gap-2 pt-3 border-t border-[#3c4a42]/25">
            <button
              type="button"
              onClick={() => { setPlanModalOpen(false); setPlanError(''); }}
              className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3]"
            >
              Save Plan
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Fitness Profile Modal */}
      <Modal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title="Update Fitness Profile"
        subtitle="Non-diagnostic training context used solely for coach-reviewed workout suggestions."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!selectedMember) return;
            upsertFitnessProfile({
              memberId: selectedMember.id,
              goal: editGoal,
              experienceLevel: editExp,
              equipment: editEquip.length > 0 ? editEquip : ['Bodyweight'],
              limitations: editLimits,
            });
            setProfileModalOpen(false);
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Primary Goal</label>
              <select
                value={editGoal}
                onChange={(e) => setEditGoal(e.target.value as FitnessGoal)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              >
                {GOALS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Experience Level</label>
              <select
                value={editExp}
                onChange={(e) => setEditExp(e.target.value as ExperienceLevel)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#bbcabf] mb-2">Available Equipment</label>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT_OPTIONS.map((eq) => {
                const checked = editEquip.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() =>
                      setEditEquip((prev) =>
                        checked ? prev.filter((x) => x !== eq) : [...prev, eq],
                      )
                    }
                    className={`px-3 py-1 rounded-md border text-xs transition-colors ${
                      checked
                        ? 'bg-[#10b981]/20 border-[#4edea3]/50 text-[#4edea3]'
                        : 'bg-[#12131a] border-[#3c4a42]/35 text-[#bbcabf]'
                    }`}
                  >
                    {eq}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">
              Optional Non-Diagnostic Coaching Notes / Limitations
            </label>
            <textarea
              rows={2}
              value={editLimits}
              onChange={(e) => setEditLimits(e.target.value)}
              placeholder="Do not enter clinical/medical diagnoses."
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#3c4a42]/25">
            <button
              type="button"
              onClick={() => setProfileModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3]"
            >
              Save Profile
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Progress Modal */}
      <Modal
        open={progressModalOpen}
        onClose={() => setProgressModalOpen(false)}
        title="Record Progress Entry"
        subtitle="Each entry records a named measure, unit, method, date, and author."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const val = Number(progValue);
            if (!selectedMember || !measure.trim() || !Number.isFinite(val) || val <= 0) return;
            addProgressEntry({
              memberId: selectedMember.id,
              measure,
              value: val,
              unit: progUnit,
              method: progMethod,
              date: progDate,
            });
            setProgValue('');
            setProgressModalOpen(false);
          }}
        >
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Measurement Name *</label>
            <input
              required
              value={measure}
              onChange={(e) => setMeasure(e.target.value)}
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Value *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={progValue}
                onChange={(e) => setProgValue(e.target.value)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm font-mono tabular-nums text-[#e3e1ec]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Unit *</label>
              <select
                value={progUnit}
                onChange={(e) => setProgUnit(e.target.value as ProgressUnit)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              >
                <option value="kg">kg</option>
                <option value="lbs">lbs</option>
                <option value="reps">reps</option>
                <option value="min">min</option>
                <option value="cm">cm</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Date *</label>
              <input
                type="date"
                required
                value={progDate}
                onChange={(e) => setProgDate(e.target.value)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Equipment / Method *</label>
            <input
              required
              value={progMethod}
              onChange={(e) => setProgMethod(e.target.value)}
              placeholder="e.g., Dumbbell Rack, Stopwatch, Tape"
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#3c4a42]/25">
            <button
              type="button"
              onClick={() => setProgressModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3]"
            >
              Save Entry
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

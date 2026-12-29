import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Download,
  History,
  ScanFace,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import type { AttendanceRecord, MemberRecord } from '../../types/gym';
import {
  deriveMembershipStatus,
  downloadCSV,
  formatDateTime,
  formatShortDate,
  getRolePermissions,
} from '../../utils/helpers';
import { localDateInTimeZone } from '../../utils/membershipRules';
import { FaceScanModal } from '../attendance/FaceScanModal';
import { Avatar, EmptyState, Modal, StatusText } from '../ui/Primitives';

export function AttendanceView({
  onOpenMember,
}: {
  onOpenMember: (member: MemberRecord) => void;
}) {
  const {
    config,
    currentUser,
    members,
    attendance,
    recordAttendance,
    voidAttendance,
    logAudit,
    pushToast,
  } = useGymStore();
  const perms = getRolePermissions(currentUser.role);

  const [lookup, setLookup] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState(members[0]?.id ?? '');
  const [accessPoint, setAccessPoint] = useState('Reception Desk');
  const [overrideReason, setOverrideReason] = useState('');
  const [duplicatePrompt, setDuplicatePrompt] = useState<{ memberId: string; message: string } | null>(null);
  const [voidTarget, setVoidTarget] = useState<AttendanceRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'valid' | 'overrides' | 'voided'>('all');
  const [historyMemberId, setHistoryMemberId] = useState('all');
  const [historyFromDate, setHistoryFromDate] = useState('');
  const [historyToDate, setHistoryToDate] = useState('');
  const [faceScanOpen, setFaceScanOpen] = useState(false);

  const searchMatches = useMemo(() => {
    const q = lookup.trim().toLowerCase();
    if (!q) return [];
    return members
      .filter((m) => `${m.fullName} ${m.phone} ${m.id}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [lookup, members]);

  const selectedMember = members.find((m) => m.id === selectedMemberId) ?? members[0];
  const selectedStatus = selectedMember
    ? deriveMembershipStatus(selectedMember, config.expiryWarningDays, undefined, config.timezone)
    : 'expired';
  const isRestricted =
    selectedStatus === 'expired' ||
    selectedStatus === 'paused' ||
    selectedStatus === 'upcoming' ||
    selectedStatus === 'cancelled';

  const memberRecentVisits = useMemo(() => {
    if (!selectedMember) return [];
    return attendance.filter((a) => a.memberId === selectedMember.id && !a.voided);
  }, [attendance, selectedMember]);

  const filteredHistory = useMemo(() => {
    return attendance.filter((a) => {
      if (historyMemberId !== 'all' && a.memberId !== historyMemberId) return false;
      const localDate = localDateInTimeZone(config.timezone, new Date(a.timestamp));
      if (historyFromDate && localDate < historyFromDate) return false;
      if (historyToDate && localDate > historyToDate) return false;
      if (historyFilter === 'valid') return !a.voided;
      if (historyFilter === 'overrides') return a.isOverride;
      if (historyFilter === 'voided') return a.voided;
      return true;
    });
  }, [attendance, historyFilter, historyMemberId, historyFromDate, historyToDate, config.timezone]);

  const overrideRecords = useMemo(
    () => attendance.filter((a) => a.isOverride || a.voided).slice(0, 6),
    [attendance],
  );

  const handleRecord = (allowDuplicate = false) => {
    if (!selectedMember) return;
    const canOverride = currentUser.role === 'owner' || (currentUser.role === 'front_desk' && config.allowFrontDeskOverride);
    if (isRestricted && !canOverride) {
      pushToast('error', 'Override not permitted', 'Only the Gym Owner can override restricted memberships under current policy.');
      return;
    }
    const res = recordAttendance({
      memberId: selectedMember.id,
      accessPoint,
      overrideReason: isRestricted ? overrideReason : undefined,
      allowDuplicateConfirm: allowDuplicate,
    });
    if (res.duplicateWarning) {
      setDuplicatePrompt({ memberId: selectedMember.id, message: res.message });
      return;
    }
    if (res.requiresOverride) {
      pushToast('warning', 'Override reason required', res.message);
      return;
    }
    if (res.ok) {
      setOverrideReason('');
      setDuplicatePrompt(null);
    }
  };

  const handleExport = () => {
    if (!perms.canExportReports) return;
    downloadCSV(
      `shambhu-attendance-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Member ID', 'Member Name', 'Plan', 'Timestamp', 'Access Point', 'Status At Entry', 'Override', 'Override Reason', 'Voided', 'Void Reason', 'Actor'],
      filteredHistory.map((a) => [
        a.id,
        a.memberId,
        a.memberName,
        a.planName,
        a.timestamp,
        a.accessPoint,
        a.membershipStatusAtEntry,
        a.isOverride,
        a.overrideReason ?? '',
        a.voided,
        a.voidReason ?? '',
        a.actorName,
      ]),
    );
    logAudit('EXPORT_ATTENDANCE_CSV', 'Attendance Log', `Exported ${filteredHistory.length} attendance rows.`);
    pushToast('success', 'Attendance CSV exported');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#e3e1ec] tracking-tight">
            Front-Desk Check-In
          </h1>
          <p className="text-sm text-[#bbcabf] mt-1">
            Browser-based arrival logging with membership status checks, {config.duplicateWindowMinutes}-minute duplicate guard, and auditable overrides.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="text-xs text-[#86948a] whitespace-nowrap">
            Timezone: {config.timezone}
          </span>
          <button
            type="button"
            onClick={() => setFaceScanOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors whitespace-nowrap"
          >
            <ScanFace className="w-4 h-4" />
            Face Scan Check-In
          </button>
        </div>
      </div>

      {/* Prominent Instant Lookup Bar */}
      <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/35 p-5 space-y-3 relative">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="checkin-lookup" className="text-xs font-semibold text-[#e3e1ec]">
            Instant Member Lookup
          </label>
          <span className="text-[11px] text-[#86948a]">Name, phone, or member ID</span>
        </div>
        <div className="relative">
          <Search className="w-4 h-4 text-[#86948a] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="checkin-lookup"
            type="search"
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
            placeholder="Start typing e.g. Aarav, Prathamesh, or SHC-88236..."
            className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/50 pl-10 pr-4 py-3 text-sm text-[#e3e1ec] placeholder:text-[#86948a] focus:border-[#4edea3] focus:outline-none"
          />
        </div>
        {searchMatches.length > 0 && (
          <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 divide-y divide-[#3c4a42]/20 overflow-hidden">
            {searchMatches.map((m) => {
              const st = deriveMembershipStatus(m, config.expiryWarningDays, undefined, config.timezone);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedMemberId(m.id);
                    setLookup('');
                    setOverrideReason('');
                  }}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#1e1f26] text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={m.fullName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#e3e1ec] truncate">{m.fullName}</p>
                      <p className="text-[11px] text-[#86948a] font-mono tabular-nums">
                        {m.id} · {m.phone}
                      </p>
                    </div>
                  </div>
                  <StatusText status={st} />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Grid: Today's Queue + Selected Member Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Check-In History Table */}
        <section className="lg:col-span-2 rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 overflow-hidden flex flex-col">
          <div className="p-5 border-b border-[#3c4a42]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <History className="w-4 h-4 text-[#4edea3]" />
              <h2 className="text-sm font-semibold text-[#e3e1ec]">Attendance History</h2>
              <span className="text-xs font-mono tabular-nums text-[#86948a]">
                ({filteredHistory.length})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter attendance by member"
                value={historyMemberId}
                onChange={(event) => setHistoryMemberId(event.target.value)}
                className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-2.5 py-1.5 text-[11px] text-[#e3e1ec]"
              >
                <option value="all">All members</option>
                {members.map((member) => <option key={member.id} value={member.id}>{member.fullName} ({member.id})</option>)}
              </select>
              <label className="flex items-center gap-1 text-[11px] text-[#86948a]">
                From
                <input aria-label="Attendance start date" type="date" value={historyFromDate} onChange={(event) => setHistoryFromDate(event.target.value)} className="rounded bg-[#12131a] border border-[#3c4a42]/45 px-2 py-1 text-[#e3e1ec]" />
              </label>
              <label className="flex items-center gap-1 text-[11px] text-[#86948a]">
                To
                <input aria-label="Attendance end date" type="date" value={historyToDate} onChange={(event) => setHistoryToDate(event.target.value)} className="rounded bg-[#12131a] border border-[#3c4a42]/45 px-2 py-1 text-[#e3e1ec]" />
              </label>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#12131a] border border-[#3c4a42]/35">
                {(['all', 'valid', 'overrides', 'voided'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setHistoryFilter(tab)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-colors ${
                      historyFilter === tab
                        ? 'bg-[#292931] text-[#4edea3]'
                        : 'text-[#86948a] hover:text-[#e3e1ec]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              {perms.canExportReports && (
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#292931] text-[11px] font-medium text-[#e3e1ec] hover:bg-[#33343c]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              )}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <EmptyState
              title="No attendance entries match this filter"
              description={historyFromDate && historyToDate && historyFromDate > historyToDate
                ? 'Choose a start date on or before the end date.'
                : 'Record a member visit from the right panel or adjust the filters.'}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#12131a] border-b border-[#3c4a42]/25 text-[11px] text-[#86948a]">
                    <th className="py-3 px-5 font-medium">Member</th>
                    <th className="py-3 px-4 font-medium">Timestamp</th>
                    <th className="py-3 px-4 font-medium">Point</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Actor</th>
                    {perms.canVoidAttendance && (
                      <th className="py-3 px-5 font-medium text-right">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3c4a42]/15 text-xs">
                  {filteredHistory.map((a) => {
                    const memberObj = members.find((m) => m.id === a.memberId);
                    return (
                      <tr
                        key={a.id}
                        className={`hover:bg-[#1e1f26] transition-colors ${a.voided ? 'opacity-55' : ''}`}
                      >
                        <td className="py-3 px-5">
                          <button
                            type="button"
                            onClick={() => memberObj && onOpenMember(memberObj)}
                            className="flex items-center gap-2.5 text-left"
                          >
                            <Avatar name={a.memberName} size="sm" />
                            <div>
                              <p className="font-medium text-[#e3e1ec]">{a.memberName}</p>
                              <p className="text-[11px] text-[#86948a] font-mono tabular-nums">{a.memberId}</p>
                            </div>
                          </button>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[#bbcabf] whitespace-nowrap">
                          {formatDateTime(a.timestamp, config.timezone)}
                        </td>
                        <td className="py-3 px-4 text-[#bbcabf] whitespace-nowrap">{a.accessPoint}</td>
                        <td className="py-3 px-4">
                          {a.voided ? (
                            <StatusText status="voided" />
                          ) : (
                            <StatusText status={a.membershipStatusAtEntry} />
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#86948a] whitespace-nowrap">
                          {a.actorName}
                          {a.isOverride ? ' · Override' : ''}
                        </td>
                        {perms.canVoidAttendance && (
                          <td className="py-3 px-5 text-right">
                            {!a.voided && (
                              <button
                                type="button"
                                onClick={() => setVoidTarget(a)}
                                title="Void attendance record with reason"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#ffb4ab] hover:bg-[#93000a]/30 transition-colors"
                              >
                                <Ban className="w-3 h-3" />
                                Void
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Selected Member Check-In Panel */}
        <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 flex flex-col justify-between gap-6">
          {selectedMember ? (
            <>
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#e3e1ec]">Selected Member</h2>
                  <span className="text-[11px] font-mono tabular-nums text-[#86948a]">
                    {selectedMember.id}
                  </span>
                </div>

                <div className="flex flex-col items-center text-center gap-2.5 pb-5 border-b border-[#3c4a42]/25">
                  <Avatar name={selectedMember.fullName} size="xl" />
                  <div>
                    <h3 className="text-base font-semibold text-[#e3e1ec]">
                      {selectedMember.fullName}
                    </h3>
                    <p className="text-xs text-[#bbcabf]">{selectedMember.planNameSnapshot}</p>
                  </div>
                  <StatusText status={selectedStatus} />
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-3 py-1 border-b border-[#3c4a42]/15">
                    <span className="text-[#86948a]">Validity Ends</span>
                    <span className="font-mono tabular-nums text-[#e3e1ec]">
                      {formatShortDate(selectedMember.endDate)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 py-1 border-b border-[#3c4a42]/15">
                    <span className="text-[#86948a]">Valid Visits Recorded</span>
                    <span className="font-mono tabular-nums text-[#e3e1ec]">
                      {memberRecentVisits.length}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 py-1 border-b border-[#3c4a42]/15">
                    <span className="text-[#86948a]">Access Point</span>
                    <select
                      aria-label="Access point"
                      value={accessPoint}
                      onChange={(e) => setAccessPoint(e.target.value)}
                      className="bg-[#12131a] border border-[#3c4a42]/45 rounded px-2 py-0.5 text-xs text-[#e3e1ec]"
                    >
                      <option>Reception Desk</option>
                      <option>Front Tablet</option>
                      <option>Side Entrance Desk</option>
                    </select>
                  </div>
                  <div className="flex justify-between gap-3 py-1">
                    <span className="text-[#86948a]">Switch Member</span>
                    <select
                      aria-label="Select member to check in"
                      value={selectedMember.id}
                      onChange={(e) => {
                        setSelectedMemberId(e.target.value);
                        setOverrideReason('');
                      }}
                      className="bg-[#12131a] border border-[#3c4a42]/45 rounded px-2 py-0.5 text-xs text-[#e3e1ec] max-w-[160px]"
                    >
                      {members
                        .filter((m) => m.accountStatus === 'active')
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.fullName}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Restricted Membership Explicit Warning */}
                {isRestricted && (
                  <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 p-3.5 space-y-2">
                    <div className="flex items-start gap-2 text-xs text-amber-200">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <p>
                        Membership is <strong>{selectedStatus}</strong>. Normal check-in is blocked unless an authorized override reason is recorded.
                      </p>
                    </div>
                    {perms.canOverrideAttendance || config.allowFrontDeskOverride ? (
                      <textarea
                        rows={2}
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="Mandatory override reason (audited)..."
                        className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec] placeholder:text-[#86948a]"
                      />
                    ) : (
                      <p className="text-[11px] text-[#ffb4ab]">
                        Override policy requires Owner authorization.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={
                    selectedMember.accountStatus !== 'active' ||
                    (isRestricted && !perms.canOverrideAttendance && !config.allowFrontDeskOverride)
                  }
                  onClick={() => handleRecord(false)}
                  className="w-full py-3 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isRestricted ? 'Record Override Visit' : 'Record Visit'}
                </button>
                <p className="text-center text-[11px] text-[#86948a]">
                  Actor: {currentUser.name} · Idempotent write guard active
                </p>
              </div>
            </>
          ) : (
            <EmptyState
              title="No active members"
              description="Add a member before recording attendance."
            />
          )}
        </section>
      </div>

      {/* Override & Correction Audit Strip */}
      <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-300" />
          <div>
            <h2 className="text-sm font-semibold text-[#e3e1ec]">
              Attendance Override & Correction Log
            </h2>
            <p className="text-xs text-[#86948a]">
              Mandatory reason capture preserved immutably; voided entries are excluded from visit totals.
            </p>
          </div>
        </div>
        {overrideRecords.length === 0 ? (
          <p className="text-xs text-[#86948a]">No overrides or voided visits logged.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {overrideRecords.map((r) => (
              <div
                key={r.id}
                className="rounded-lg bg-[#12131a] border border-[#3c4a42]/25 p-4 flex flex-col justify-between gap-2.5 text-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#e3e1ec] truncate">{r.memberName}</span>
                    <span className={`text-[11px] font-medium ${r.voided ? 'text-[#ffb4ab]' : 'text-amber-300'}`}>
                      {r.voided ? 'Voided' : 'Override'}
                    </span>
                  </div>
                  <p className="text-[#bbcabf]">
                    {r.voided ? r.voidReason : r.overrideReason}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#3c4a42]/20 flex justify-between text-[11px] text-[#86948a]">
                  <span>{r.voided ? r.voidedBy : r.actorName}</span>
                  <span className="font-mono tabular-nums">
                    {formatDateTime(r.voidedAt ?? r.timestamp, config.timezone)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Duplicate Cooldown Confirmation Modal */}
      <Modal
        open={Boolean(duplicatePrompt)}
        onClose={() => setDuplicatePrompt(null)}
        title="Possible Duplicate Check-In"
        subtitle={`Inside ${config.duplicateWindowMinutes}-minute cooldown window`}
      >
        <div className="space-y-4 text-xs text-[#bbcabf]">
          <p>{duplicatePrompt?.message}</p>
          <p className="text-[#86948a]">
            Only confirm if this is a legitimate second visit. Double-clicks are prevented automatically.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDuplicatePrompt(null)}
              className="px-4 py-2 rounded-lg bg-[#292931] text-[#e3e1ec]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleRecord(true)}
              className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] font-semibold"
            >
              Confirm Legitimate Visit
            </button>
          </div>
        </div>
      </Modal>

      {/* Void Visit Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => {
          setVoidTarget(null);
          setVoidReason('');
        }}
        title="Void Attendance Entry"
        subtitle={voidTarget ? `${voidTarget.memberName} · ${formatDateTime(voidTarget.timestamp, config.timezone)}` : ''}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!voidTarget || !voidReason.trim()) return;
            voidAttendance(voidTarget.id, voidReason.trim());
            setVoidTarget(null);
            setVoidReason('');
          }}
        >
          <p className="text-xs text-[#bbcabf]">
            Voiding preserves the original event in the audit log while excluding it from attendance counts.
          </p>
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Required Reason *</label>
            <textarea
              required
              rows={3}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Explain why this entry was erroneous..."
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setVoidTarget(null);
                setVoidReason('');
              }}
              className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#93000a] text-[#ffdad6] text-xs font-semibold"
            >
              Void Entry
            </button>
          </div>
        </form>
      </Modal>

      <FaceScanModal
        open={faceScanOpen}
        mode="checkin"
        onClose={() => setFaceScanOpen(false)}
        onCheckedIn={(memberId) => setSelectedMemberId(memberId)}
      />
    </div>
  );
}

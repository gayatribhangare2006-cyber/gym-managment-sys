import React, { useMemo } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CreditCard,
  ScanLine,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import type { MemberRecord, NavSection } from '../../types/gym';
import {
  daysUntil,
  deriveMembershipStatus,
  formatCurrency,
  formatDateTime,
  getRolePermissions,
} from '../../utils/helpers';
import { Avatar, EmptyState, StatCard, StatusText } from '../ui/Primitives';

export function OverviewView({
  onNavigate,
  onOpenMember,
  onTriggerAddMember,
}: {
  onNavigate: (section: NavSection) => void;
  onOpenMember: (member: MemberRecord) => void;
  onTriggerAddMember: () => void;
}) {
  const { config, currentUser, members, attendance, payments, recommendations } = useGymStore();
  const perms = getRolePermissions(currentUser.role);

  const metrics = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    const expiringList: MemberRecord[] = [];

    for (const m of members) {
      if (m.accountStatus !== 'active') continue;
      const st = deriveMembershipStatus(m, config.expiryWarningDays, undefined, config.timezone);
      if (st === 'active') active++;
      else if (st === 'expiring') {
        active++;
        expiring++;
        expiringList.push(m);
      } else if (st === 'expired') {
        expired++;
      }
    }

    expiringList.sort((a, b) => a.endDate.localeCompare(b.endDate));

    const validVisits = attendance.filter((a) => !a.voided);
    const todayISO = new Date().toISOString().slice(0, 10);
    const todayVisits = validVisits.filter((a) => a.timestamp.slice(0, 10) === todayISO).length;

    const validPayments = payments.filter((p) => p.status !== 'voided' && p.status !== 'refunded');
    const recordedTotal = validPayments.reduce((sum, p) => sum + p.amount, 0);
    const pendingDraftRecs = recommendations.filter((r) => r.status === 'draft' || r.status === 'flagged').length;

    return { active, expiring, expired, expiringList, validVisits, todayVisits, recordedTotal, pendingDraftRecs };
  }, [members, attendance, payments, recommendations, config.expiryWarningDays]);

  return (
    <div className="space-y-8">
      {/* Page Header & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#e3e1ec] tracking-tight">
            Dashboard Overview
          </h1>
          <p className="text-sm text-[#bbcabf] mt-1">
            Welcome back, {currentUser.name.split(' ')[0]}. Operational snapshot for {config.gymName}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {perms.canCheckIn && (
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 text-xs font-medium text-[#e3e1ec] hover:border-[#4edea3] transition-colors whitespace-nowrap"
            >
              <ScanLine className="w-3.5 h-3.5 text-[#4edea3]" />
              Record Visit
            </button>
          )}
          {perms.canManageMembers && (
            <button
              type="button"
              onClick={onTriggerAddMember}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 text-xs font-medium text-[#e3e1ec] hover:border-[#4edea3] transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#4edea3]" />
              Add Member
            </button>
          )}
          {perms.canManagePlans && (
            <button
              type="button"
              onClick={() => onNavigate('plans')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors whitespace-nowrap"
            >
              Manage Plans
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Active Members"
          value={metrics.active}
          sublabel={`${metrics.expired} expired · active roster only`}
          icon={<Users className="w-4 h-4 text-[#4edea3]" />}
        />
        <StatCard
          label="Expiring Soon"
          value={metrics.expiring}
          accentText={metrics.expiring > 0 ? 'Follow-up' : 'Clear'}
          accentColor={metrics.expiring > 0 ? 'text-amber-300' : 'text-[#4edea3]'}
          sublabel={`Within next ${config.expiryWarningDays} days`}
          icon={<CalendarClock className="w-4 h-4 text-amber-300" />}
        />
        <StatCard
          label="Today's Visits"
          value={metrics.todayVisits}
          sublabel={`${metrics.validVisits.length} total valid visits logged`}
          icon={<UserCheck className="w-4 h-4 text-[#7bd0ff]" />}
        />
        {perms.canViewPayments ? (
          <StatCard
            label="Recorded Payments"
            value={formatCurrency(metrics.recordedTotal, config.currency)}
            accentText="Manual"
            accentColor="text-[#7bd0ff]"
            sublabel="Unverified entries · excludes voided"
            icon={<CreditCard className="w-4 h-4 text-[#4edea3]" />}
          />
        ) : (
          <StatCard
            label="Coach Review Queue"
            value={metrics.pendingDraftRecs}
            sublabel="Draft or flagged workout suggestions"
            icon={<CalendarClock className="w-4 h-4 text-[#7bd0ff]" />}
          />
        )}
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Attendance Table */}
        <section className="lg:col-span-2 rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 overflow-hidden flex flex-col">
          <div className="px-6 py-5 border-b border-[#3c4a42]/25 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#e3e1ec]">Recent Attendance</h2>
              <p className="text-xs text-[#86948a] mt-0.5">
                Gym-local time ({config.timezone}) · voided events marked explicitly
              </p>
            </div>
            {(perms.canCheckIn || currentUser.role === 'owner') && (
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4edea3] hover:underline whitespace-nowrap"
              >
                View all
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {attendance.length === 0 ? (
            <EmptyState
              title="No visits recorded yet"
              description="Check in a member at reception to see live visit history appear here."
              actionLabel="Go to Check-In"
              onAction={() => onNavigate('attendance')}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#12131a] border-b border-[#3c4a42]/25 text-[11px] text-[#86948a]">
                    <th className="py-3 px-6 font-medium">Member</th>
                    <th className="py-3 px-4 font-medium">Plan</th>
                    <th className="py-3 px-4 font-medium">Time</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-6 font-medium text-right">Recorded By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3c4a42]/15 text-xs">
                  {attendance.slice(0, 6).map((a) => {
                    const memberObj = members.find((m) => m.id === a.memberId);
                    return (
                      <tr
                        key={a.id}
                        className={`hover:bg-[#1e1f26] transition-colors ${a.voided ? 'opacity-55' : ''}`}
                      >
                        <td className="py-3.5 px-6">
                          <button
                            type="button"
                            onClick={() => memberObj && onOpenMember(memberObj)}
                            className="flex items-center gap-3 text-left hover:text-[#4edea3] transition-colors"
                          >
                            <Avatar name={a.memberName} size="sm" />
                            <div>
                              <p className="font-medium text-[#e3e1ec]">{a.memberName}</p>
                              <p className="text-[11px] text-[#86948a] font-mono tabular-nums">{a.memberId}</p>
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-[#bbcabf] whitespace-nowrap">{a.planName}</td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-[#bbcabf] whitespace-nowrap">
                          {formatDateTime(a.timestamp, config.timezone)}
                        </td>
                        <td className="py-3.5 px-4">
                          {a.voided ? (
                            <StatusText status="voided" />
                          ) : (
                            <StatusText status={a.membershipStatusAtEntry} />
                          )}
                        </td>
                        <td className="py-3.5 px-6 text-right text-[#86948a] whitespace-nowrap">
                          {a.actorName}
                          {a.isOverride ? ' · Override' : ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Expiring Soon Follow-up Panel */}
        <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#e3e1ec]">Expiring Soon</h2>
              <span className="text-xs font-mono tabular-nums text-amber-300">
                {metrics.expiringList.length} due
              </span>
            </div>
            <p className="text-xs text-[#86948a]">
              Active memberships ending within {config.expiryWarningDays} days. Cancelled records are excluded.
            </p>
            {metrics.expiringList.length === 0 ? (
              <p className="text-xs text-[#bbcabf] py-6 text-center">
                No memberships are approaching expiry inside the current threshold.
              </p>
            ) : (
              <div className="space-y-2.5">
                {metrics.expiringList.map((m) => {
                  const left = daysUntil(m.endDate);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onOpenMember(m)}
                      className="w-full text-left p-3 rounded-lg bg-[#12131a] border border-[#3c4a42]/25 hover:border-[#4edea3]/50 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={m.fullName} size="md" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#e3e1ec] truncate">{m.fullName}</p>
                          <p className="text-[11px] text-[#86948a] truncate">{m.planNameSnapshot}</p>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-amber-300 whitespace-nowrap shrink-0">
                        {left === 0 ? 'Today' : `${left}d left`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('members')}
            className="w-full py-2.5 rounded-lg bg-[#292931] text-xs font-medium text-[#e3e1ec] hover:bg-[#33343c] transition-colors"
          >
            Open Member Directory
          </button>
        </section>
      </div>
    </div>
  );
}

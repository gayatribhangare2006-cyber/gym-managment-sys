import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useGymStore } from '../../store/GymStoreContext';
import {
  deriveMembershipStatus,
  downloadCSV,
  formatCurrency,
  formatDateTime,
} from '../../utils/helpers';
import { localDateInTimeZone } from '../../utils/membershipRules';
import { StatCard } from '../ui/Primitives';

export function ReportsView() {
  const {
    config,
    members,
    attendance,
    payments,
    fitnessProfiles,
    progressEntries,
    auditLog,
    logAudit,
    pushToast,
  } = useGymStore();

  const [range, setRange] = useState<'7d' | '30d' | 'all'>('30d');

  const cutoffDate = useMemo(() => {
    if (range === 'all') return '';
    const daysIncludingToday = range === '7d' ? 7 : 30;
    const today = localDateInTimeZone(config.timezone);
    const cutoff = new Date(`${today}T00:00:00.000Z`);
    cutoff.setUTCDate(cutoff.getUTCDate() - (daysIncludingToday - 1));
    return cutoff.toISOString().slice(0, 10);
  }, [range, config.timezone]);

  const scopedAttendance = useMemo(
    () => attendance.filter((a) => !cutoffDate || localDateInTimeZone(config.timezone, new Date(a.timestamp)) >= cutoffDate),
    [attendance, cutoffDate, config.timezone],
  );
  const scopedVisits = useMemo(() => scopedAttendance.filter((a) => !a.voided), [scopedAttendance]);

  const scopedPayments = useMemo(
    () => payments.filter((p) => !cutoffDate || p.date >= cutoffDate),
    [payments, cutoffDate],
  );
  const scopedValidPayments = useMemo(
    () => scopedPayments.filter((payment) => payment.status !== 'voided' && payment.status !== 'refunded'),
    [scopedPayments],
  );

  const recordedTotal = useMemo(
    () => scopedValidPayments.reduce((s, p) => s + p.amount, 0),
    [scopedValidPayments],
  );

  const statusCounts = useMemo(() => {
    const counts = { active: 0, expiring: 0, expired: 0, paused: 0 };
    for (const m of members) {
      if (m.accountStatus !== 'active') continue;
      const st = deriveMembershipStatus(m, config.expiryWarningDays, undefined, config.timezone);
      if (st === 'active') counts.active++;
      else if (st === 'expiring') counts.expiring++;
      else if (st === 'expired') counts.expired++;
      else if (st === 'paused') counts.paused++;
    }
    return counts;
  }, [members, config.expiryWarningDays, config.timezone]);

  const dailyChartData = useMemo(() => {
    const buckets = new Map<string, number>();
    const today = localDateInTimeZone(config.timezone);
    for (let i = 6; i >= 0; i--) {
      const d = new Date(`${today}T00:00:00.000Z`);
      d.setUTCDate(d.getUTCDate() - i);
      buckets.set(d.toISOString().slice(0, 10), 0);
    }
    for (const a of attendance) {
      if (a.voided) continue;
      const key = localDateInTimeZone(config.timezone, new Date(a.timestamp));
      if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
    return Array.from(buckets.entries()).map(([day, visits]) => ({ day: day.slice(5), visits }));
  }, [attendance, config.timezone]);

  const exportMembers = () => {
    downloadCSV(
      `shambhu-members-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Member ID', 'Full Name', 'Email', 'Phone', 'Plan', 'Agreed Price', 'Currency', 'Start Date', 'End Date', 'Derived Status', 'Account Status', 'Timezone'],
      members.map((m) => [
        m.id,
        m.fullName,
        m.email,
        m.phone,
        m.planNameSnapshot,
        m.agreedPrice,
        config.currency,
        m.startDate,
        m.endDate,
        deriveMembershipStatus(m, config.expiryWarningDays, undefined, config.timezone),
        m.accountStatus,
        config.timezone,
      ]),
    );
    logAudit('EXPORT_MEMBERS_CSV', 'Member Directory', `Exported ${members.length} member records.`);
    pushToast('success', 'Members CSV downloaded');
  };

  const exportAttendance = () => {
    downloadCSV(
      `shambhu-attendance-${range}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Event ID', 'Member ID', 'Member Name', 'Plan', 'Timestamp', 'Access Point', 'Status At Entry', 'Override', 'Voided', 'Actor'],
      scopedAttendance.map((a) => [
        a.id,
        a.memberId,
        a.memberName,
        a.planName,
        a.timestamp,
        a.accessPoint,
        a.membershipStatusAtEntry,
        a.isOverride,
        a.voided,
        a.actorName,
      ]),
    );
    logAudit('EXPORT_ATTENDANCE_CSV', 'Attendance Records', `Exported ${scopedAttendance.length} attendance events for ${range}.`);
    pushToast('success', 'Attendance CSV downloaded');
  };

  const exportPayments = () => {
    downloadCSV(
      `shambhu-payments-${range}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Payment ID', 'Member ID', 'Member Name', 'Amount', 'Currency', 'Date', 'Method', 'Reference', 'Status', 'Label', 'Recorded By'],
      scopedPayments.map((p) => [
        p.id,
        p.memberId,
        p.memberName,
        p.amount,
        p.currency,
        p.date,
        p.method,
        p.reference,
        p.status,
        'Manual unverified record (not bank settlement)',
        p.recordedBy,
      ]),
    );
    logAudit('EXPORT_PAYMENTS_CSV', 'Payment Records', `Exported ${scopedPayments.length} manual payment records for ${range}.`);
    pushToast('success', 'Payments CSV downloaded');
  };

  const exportFitnessSummary = () => {
    const consentedIds = new Set(
      fitnessProfiles.filter((f) => f.consentGranted).map((f) => f.memberId),
    );
    const consentedEntries = progressEntries.filter((e) => consentedIds.has(e.memberId));
    downloadCSV(
      `shambhu-fitness-consented-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Member ID', 'Date', 'Measure', 'Value', 'Unit', 'Method', 'Author', 'Notice'],
      consentedEntries.map((e) => [
        e.memberId,
        e.date,
        e.measure,
        e.value,
        e.unit,
        e.method,
        e.author,
        'Consented training record only; no medical diagnosis or outcome prediction',
      ]),
    );
    logAudit(
      'EXPORT_FITNESS_CSV',
      'Fitness Progress',
      `Exported ${consentedEntries.length} consented progress entries (unit-separated).`,
    );
    pushToast('success', 'Consented fitness CSV downloaded');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#e3e1ec] tracking-tight">
            Operational Reports & Exports
          </h1>
          <p className="text-sm text-[#bbcabf] mt-1">
            Scoped to {config.gymName} ({config.timezone}). Every CSV export is logged in the audit trail.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#1a1b22] border border-[#3c4a42]/35 self-start">
          {([
            ['7d', 'Last 7 days'],
            ['30d', 'Last 30 days'],
            ['all', 'All time'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                range === key
                  ? 'bg-[#10b981] text-[#002e1d] font-semibold'
                  : 'text-[#bbcabf] hover:text-[#e3e1ec]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Valid Visits"
          value={scopedVisits.length}
          sublabel="Excludes voided attendance records"
          icon={<FileSpreadsheet className="w-4 h-4 text-[#4edea3]" />}
        />
        <StatCard
          label="Active / Expiring"
          value={`${statusCounts.active} / ${statusCounts.expiring}`}
          sublabel={`${statusCounts.expired} expired · ${statusCounts.paused} paused`}
          icon={<FileSpreadsheet className="w-4 h-4 text-[#7bd0ff]" />}
        />
        <StatCard
          label="Recorded Payments"
          value={formatCurrency(recordedTotal, config.currency)}
          sublabel={`${scopedValidPayments.length} manual unverified active entries`}
          icon={<FileSpreadsheet className="w-4 h-4 text-[#4edea3]" />}
        />
        <StatCard
          label="Consented Profiles"
          value={fitnessProfiles.filter((f) => f.consentGranted).length}
          sublabel="Eligible for progress CSV export"
          icon={<ShieldCheck className="w-4 h-4 text-[#7bd0ff]" />}
        />
      </div>

      {/* Chart + Export Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#e3e1ec]">7-Day Valid Check-In Volume</h2>
              <p className="text-xs text-[#86948a]">Computed directly from live workspace records</p>
            </div>
            <span className="text-[11px] font-mono text-[#86948a]">{config.timezone}</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyChartData}>
                <CartesianGrid stroke="#3c4a42" strokeOpacity={0.25} vertical={false} />
                <XAxis dataKey="day" stroke="#86948a" fontSize={11} tickLine={false} />
                <YAxis stroke="#86948a" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#12131a',
                    borderColor: '#3c4a42',
                    borderRadius: 8,
                    fontSize: 12,
                    color: '#e3e1ec',
                  }}
                />
                <Bar dataKey="visits" name="Valid Visits" fill="#4edea3" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#e3e1ec]">Data Export Center</h2>
              <p className="text-xs text-[#86948a] mt-0.5">
                Tenant-scoped CSV downloads with headers and timezone metadata.
              </p>
            </div>
            <div className="space-y-2.5">
              {[
                { title: 'Members Master List', desc: `${members.length} records`, onClick: exportMembers },
                { title: 'Attendance Logs', desc: `${scopedAttendance.length} events incl. voided · ${range}`, onClick: exportAttendance },
                { title: 'Manual Payment Records', desc: `${scopedPayments.length} entries · unverified · ${range}`, onClick: exportPayments },
                { title: 'Fitness Progress (Consent-Only)', desc: 'Unit-separated · no diagnosis', onClick: exportFitnessSummary },
              ].map((item) => (
                <div
                  key={item.title}
                  className="p-3 rounded-lg bg-[#12131a] border border-[#3c4a42]/25 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#e3e1ec] truncate">{item.title}</p>
                    <p className="text-[11px] text-[#86948a] truncate">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={item.onClick}
                    aria-label={`Download ${item.title}`}
                    className="p-2 rounded-lg bg-[#292931] text-[#4edea3] hover:bg-[#10b981] hover:text-[#002e1d] transition-colors shrink-0"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-[#86948a] pt-2 border-t border-[#3c4a42]/20">
            All exports append an immutable event to the System Audit Log.
          </p>
        </section>
      </div>

      {/* Recent Audit Summary */}
      <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 overflow-hidden">
        <div className="px-6 py-4 border-b border-[#3c4a42]/25">
          <h2 className="text-sm font-semibold text-[#e3e1ec]">Recent Export & Compliance Events</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#12131a] text-[#86948a]">
              <tr>
                <th className="py-2.5 px-6 font-medium">Timestamp</th>
                <th className="py-2.5 px-4 font-medium">Actor</th>
                <th className="py-2.5 px-4 font-medium">Action</th>
                <th className="py-2.5 px-6 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3c4a42]/15">
              {auditLog.slice(0, 6).map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 px-6 font-mono tabular-nums text-[#bbcabf] whitespace-nowrap">
                    {formatDateTime(a.timestamp, config.timezone)}
                  </td>
                  <td className="py-2.5 px-4 text-[#e3e1ec] whitespace-nowrap">{a.actor}</td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-[#4edea3] whitespace-nowrap">
                    {a.action}
                  </td>
                  <td className="py-2.5 px-6 text-[#bbcabf]">{a.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

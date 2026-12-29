import React, { useMemo, useState } from 'react';
import { Download, RotateCcw, Search, Sparkles } from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import type { GymConfig } from '../../types/gym';
import { downloadCSV, formatDateTime, getRoleLabel, getRolePermissions } from '../../utils/helpers';
import { StatusText } from '../ui/Primitives';

export function SettingsView({
  onLaunchSetup,
}: {
  onLaunchSetup: () => void;
}) {
  const {
    config,
    currentUser,
    auditLog,
    dataRequests,
    updateConfig,
    logAudit,
    submitDataRequest,
    advanceDataRequest,
    resetDemoData,
    pushToast,
  } = useGymStore();

  const perms = getRolePermissions(currentUser.role);
  const [draft, setDraft] = useState<GymConfig>(config);
  const [auditQuery, setAuditQuery] = useState('');
  const [reqType, setReqType] = useState<'export' | 'deletion'>('export');
  const [reqDetails, setReqDetails] = useState('');

  const filteredAudit = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return auditLog;
    return auditLog.filter((a) =>
      `${a.actor} ${a.action} ${a.targetEntity} ${a.summary} ${a.reason ?? ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [auditLog, auditQuery]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateConfig({
      gymName: draft.gymName.trim(),
      locationCode: draft.locationCode.trim(),
      address: draft.address.trim(),
      timezone: draft.timezone,
      currency: draft.currency,
      duplicateWindowMinutes: Math.max(5, Number(draft.duplicateWindowMinutes) || 45),
      expiryWarningDays: Math.max(1, Number(draft.expiryWarningDays) || 14),
      allowFrontDeskOverride: draft.allowFrontDeskOverride,
    });
  };

  const handleExportAudit = () => {
    downloadCSV(
      `shambhu-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Timestamp', 'Actor', 'Role', 'Action', 'Target', 'Reason', 'Summary'],
      filteredAudit.map((a) => [
        a.id,
        a.timestamp,
        a.actor,
        a.actorRole,
        a.action,
        a.targetEntity,
        a.reason ?? '',
        a.summary,
      ]),
    );
    logAudit('EXPORT_AUDIT_CSV', 'System Audit Log', `Exported ${filteredAudit.length} audit entries.`);
    pushToast('success', 'Audit log CSV exported');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#e3e1ec] tracking-tight">
            {perms.canManageSettings ? 'Gym Settings & Audit History' : 'Audit History'}
          </h1>
          <p className="text-sm text-[#bbcabf] mt-1">
            {perms.canManageSettings
              ? 'Manage locale, duplicate/override policy, data requests, and append-only audit logs.'
              : 'Read-only append-only audit trail under active support session.'}
          </p>
        </div>
        {perms.canManageSettings && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onLaunchSetup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 text-xs font-medium text-[#e3e1ec] hover:border-[#4edea3]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#4edea3]" />
              Setup Wizard
            </button>
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 text-xs font-medium text-[#bbcabf] hover:text-[#ffb4ab]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Sample Data
            </button>
          </div>
        )}
      </div>

      {perms.canManageSettings && (
        <form onSubmit={handleSave} className="space-y-8">
          {/* Gym Profile & Locale */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div>
              <h2 className="text-base font-semibold text-[#e3e1ec]">Gym Profile & Locale</h2>
              <p className="text-xs text-[#86948a] mt-1">
                Changing timezone or currency does not retroactively rewrite historical records.
              </p>
            </div>
            <div className="lg:col-span-2 rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#bbcabf] mb-1">Gym Name</label>
                  <input
                    required
                    value={draft.gymName}
                    onChange={(e) => setDraft({ ...draft, gymName: e.target.value })}
                    className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#bbcabf] mb-1">Location Code</label>
                  <input
                    required
                    value={draft.locationCode}
                    onChange={(e) => setDraft({ ...draft, locationCode: e.target.value })}
                    className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm font-mono text-[#e3e1ec]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#bbcabf] mb-1">Time Zone</label>
                  <select
                    value={draft.timezone}
                    onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
                    className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="America/New_York">America/New_York (ET)</option>
                    <option value="America/Chicago">America/Chicago (CT)</option>
                    <option value="America/Los_Angeles">America/Los_Angeles (PT)</option>
                    <option value="Europe/London">Europe/London (GMT/BST)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#bbcabf] mb-1">Base Currency</label>
                  <select
                    value={draft.currency}
                    onChange={(e) =>
                      setDraft({ ...draft, currency: e.target.value as GymConfig['currency'] })
                    }
                    className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#bbcabf] mb-1">Physical Address</label>
                <textarea
                  rows={2}
                  value={draft.address}
                  onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                  className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
                />
              </div>
            </div>
          </section>

          {/* Check-in & Override Policies */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-6 border-t border-[#3c4a42]/20">
            <div>
              <h2 className="text-base font-semibold text-[#e3e1ec]">Check-in & Override Policies</h2>
              <p className="text-xs text-[#86948a] mt-1">
                Browser-based lookup and local face-scan check-in controls with audited overrides.
              </p>
            </div>
            <div className="lg:col-span-2 rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#bbcabf] mb-1">Duplicate Cooldown Window (Minutes)</label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={draft.duplicateWindowMinutes}
                    onChange={(e) =>
                      setDraft({ ...draft, duplicateWindowMinutes: Number(e.target.value) })
                    }
                    className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm font-mono tabular-nums text-[#e3e1ec]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#bbcabf] mb-1">Expiry Warning Threshold (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={draft.expiryWarningDays}
                    onChange={(e) =>
                      setDraft({ ...draft, expiryWarningDays: Number(e.target.value) })
                    }
                    className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm font-mono tabular-nums text-[#e3e1ec]"
                  />
                </div>
              </div>
              <label className="flex items-start justify-between gap-4 p-4 rounded-lg bg-[#12131a] border border-[#3c4a42]/25 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-[#e3e1ec]">
                    Allow Front-Desk Override with Mandatory Reason
                  </p>
                  <p className="text-[11px] text-[#86948a] mt-0.5">
                    When disabled, only the Gym Owner can override expired, paused, or upcoming memberships.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.allowFrontDeskOverride}
                  onChange={(e) =>
                    setDraft({ ...draft, allowFrontDeskOverride: e.target.checked })
                  }
                  className="mt-1 h-4 w-4 rounded border-[#3c4a42] bg-[#1a1b22] text-[#10b981]"
                />
              </label>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setDraft(config)}
                  className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3]"
                >
                  Save Configurations
                </button>
              </div>
            </div>
          </section>

          {/* Data Export/Deletion & Member Correction Queue (FR-OPS-02) */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-6 border-t border-[#3c4a42]/20">
            <div>
              <h2 className="text-base font-semibold text-[#e3e1ec]">Data & Correction Requests</h2>
              <p className="text-xs text-[#86948a] mt-1">
                Tracked workflow for gym export/deletion requests and member profile correction tickets.
              </p>
            </div>
            <div className="lg:col-span-2 rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <select
                  aria-label="Request type"
                  value={reqType}
                  onChange={(e) => setReqType(e.target.value as 'export' | 'deletion')}
                  className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
                >
                  <option value="export">Full Tenant Export Request</option>
                  <option value="deletion">Tenant Deletion Request</option>
                </select>
                <input
                  value={reqDetails}
                  onChange={(e) => setReqDetails(e.target.value)}
                  placeholder="Scope or reason..."
                  className="flex-1 rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
                />
                <button
                  type="button"
                  disabled={!reqDetails.trim()}
                  onClick={() => {
                    submitDataRequest({ type: reqType, details: reqDetails });
                    setReqDetails('');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#292931] text-[#4edea3] text-xs font-semibold hover:bg-[#33343c] disabled:opacity-40 whitespace-nowrap"
                >
                  Submit Request
                </button>
              </div>
              <div className="divide-y divide-[#3c4a42]/20 rounded-lg border border-[#3c4a42]/25 bg-[#12131a]">
                {dataRequests.map((r) => (
                  <div key={r.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-[#e3e1ec] capitalize">
                        {r.type.replace('_', ' ')} · <span className="text-[#86948a] font-normal">{r.requestedBy}</span>
                      </p>
                      <p className="text-[11px] text-[#bbcabf] mt-0.5">{r.details}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusText status={r.status} />
                      {r.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => advanceDataRequest(r.id)}
                          className="text-[11px] text-[#4edea3] hover:underline"
                        >
                          {r.status === 'pending' ? 'Acknowledge' : 'Complete'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </form>
      )}

      {/* Append-Only System Audit Log */}
      <section className="space-y-4 pt-6 border-t border-[#3c4a42]/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#e3e1ec]">System Audit Log</h2>
            <p className="text-xs text-[#86948a]">
              Append-only record of sensitive actions, overrides, consent changes, exports, and support access.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#86948a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={auditQuery}
                onChange={(e) => setAuditQuery(e.target.value)}
                placeholder="Filter events..."
                className="rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 pl-8 pr-3 py-1.5 text-xs text-[#e3e1ec]"
              />
            </div>
            <button
              type="button"
              onClick={handleExportAudit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#292931] text-xs font-medium text-[#e3e1ec] hover:bg-[#33343c]"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#12131a] border-b border-[#3c4a42]/25 text-[11px] text-[#86948a]">
                  <th className="py-3 px-5 font-medium">Timestamp</th>
                  <th className="py-3 px-4 font-medium">Actor</th>
                  <th className="py-3 px-4 font-medium">Action</th>
                  <th className="py-3 px-4 font-medium">Target</th>
                  <th className="py-3 px-5 font-medium">Summary / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3c4a42]/15">
                {filteredAudit.map((a) => (
                  <tr key={a.id} className="hover:bg-[#1e1f26]">
                    <td className="py-3 px-5 font-mono tabular-nums text-[#bbcabf] whitespace-nowrap">
                      {formatDateTime(a.timestamp, config.timezone)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-[#e3e1ec] font-medium">{a.actor}</p>
                      <p className="text-[11px] text-[#86948a]">{getRoleLabel(a.actorRole)}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#4edea3] whitespace-nowrap">
                      {a.action}
                    </td>
                    <td className="py-3 px-4 text-[#bbcabf] whitespace-nowrap">{a.targetEntity}</td>
                    <td className="py-3 px-5 text-[#bbcabf]">
                      <p>{a.summary}</p>
                      {a.reason && (
                        <p className="text-[11px] text-amber-200/90 mt-0.5">Reason: {a.reason}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

import React, { useState } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import { formatDateTime } from '../../utils/helpers';

export function SupportConsoleView() {
  const {
    config,
    activeSupportSession,
    supportSessions,
    auditLog,
    startSupportSession,
    endSupportSession,
  } = useGymStore();

  const [ticketRef, setTicketRef] = useState('SUP-2041');
  const [reason, setReason] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#e3e1ec] tracking-tight">
          Support Break-Glass Access
        </h1>
        <p className="text-sm text-[#bbcabf] mt-1">
          Restricted platform support workflow. Zero standing access to customer records.
        </p>
      </div>

      {!activeSupportSession ? (
        <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/35 p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#292931] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#e3e1ec]">Tenant Context Locked</h2>
              <p className="text-xs text-[#bbcabf] mt-1">
                Start a time-bounded, read-only session with a verified support ticket and explicit reason. Every session is logged immutably for the gym owner.
              </p>
            </div>
          </div>

          <form
            className="space-y-4 pt-2 border-t border-[#3c4a42]/20"
            onSubmit={(e) => {
              e.preventDefault();
              if (!ticketRef.trim() || !reason.trim()) return;
              startSupportSession(ticketRef, reason, durationMinutes);
              setReason('');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#bbcabf] mb-1">Support Ticket Reference *</label>
                <input
                  required
                  value={ticketRef}
                  onChange={(e) => setTicketRef(e.target.value)}
                  className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm font-mono text-[#e3e1ec]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#bbcabf] mb-1">Session Duration</label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
                >
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Explicit Access Reason *</label>
              <textarea
                required
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Investigating duplicate check-in report requested by owner..."
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-amber-500 text-black text-xs font-semibold hover:bg-amber-400 transition-colors"
            >
              Request Read-Only Support Session
            </button>
          </form>
        </section>
      ) : (
        <section className="rounded-xl bg-[#1a1b22] border border-amber-400/35 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-[#e3e1ec]">
                  Active Read-Only Session · {activeSupportSession.ticketRef}
                </h2>
                <p className="text-xs text-[#bbcabf] mt-0.5">
                  Gym: {config.gymName} ({config.locationCode}) · Expires{' '}
                  {formatDateTime(activeSupportSession.expiresAt, config.timezone)}
                </p>
                <p className="text-xs text-amber-200 mt-1">
                  Reason: {activeSupportSession.reason}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => endSupportSession(activeSupportSession.id)}
              className="px-4 py-2 rounded-lg bg-[#93000a] text-[#ffdad6] text-xs font-semibold shrink-0"
            >
              End Session Now
            </button>
          </div>

          <div className="border-t border-[#3c4a42]/25 pt-4 space-y-2">
            <p className="text-xs font-semibold text-[#e3e1ec]">
              Recent Tenant Audit Context (Read-Only)
            </p>
            <div className="rounded-lg border border-[#3c4a42]/20 bg-[#12131a] divide-y divide-[#3c4a42]/15 text-xs">
              {auditLog.slice(0, 5).map((a) => (
                <div key={a.id} className="p-3 flex justify-between gap-4">
                  <div className="min-w-0">
                    <span className="font-mono text-[#4edea3] mr-2">{a.action}</span>
                    <span className="text-[#bbcabf]">{a.summary}</span>
                  </div>
                  <span className="font-mono text-[#86948a] whitespace-nowrap">
                    {formatDateTime(a.timestamp, config.timezone)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {supportSessions.length > 0 && (
        <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#e3e1ec]">Session History</h3>
          <div className="divide-y divide-[#3c4a42]/15 text-xs">
            {supportSessions.map((s) => (
              <div key={s.id} className="py-2.5 flex justify-between gap-4">
                <div>
                  <span className="font-mono text-[#e3e1ec]">{s.ticketRef}</span> ·{' '}
                  <span className="text-[#bbcabf]">{s.reason}</span>
                </div>
                <span className={s.active ? 'text-amber-300' : 'text-[#86948a]'}>
                  {s.active ? 'Active' : 'Closed'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

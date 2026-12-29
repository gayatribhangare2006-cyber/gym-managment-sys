import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  Edit3,
  Plus,
  Search,
} from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import type { PaymentMethod, PaymentRecord, PaymentStatus } from '../../types/gym';
import {
  downloadCSV,
  formatCurrency,
  formatShortDate,
  getRolePermissions,
} from '../../utils/helpers';
import { Avatar, EmptyState, Modal, StatCard, StatusText } from '../ui/Primitives';

export function PaymentsView() {
  const {
    config,
    currentUser,
    members,
    payments,
    recordPayment,
    correctPayment,
    logAudit,
    pushToast,
  } = useGymStore();

  const perms = getRolePermissions(currentUser.role);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Record payment modal
  const [recordOpen, setRecordOpen] = useState(false);
  const [memberId, setMemberId] = useState(members[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState<PaymentMethod>('Bank Transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Correction modal
  const [correctTarget, setCorrectTarget] = useState<PaymentRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<PaymentStatus>('voided');
  const [nextAmount, setNextAmount] = useState('');
  const [correctReason, setCorrectReason] = useState('');
  const [correctError, setCorrectError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (methodFilter !== 'all' && p.method !== methodFilter) return false;
      if (fromDate && p.date < fromDate) return false;
      if (toDate && p.date > toDate) return false;
      if (q) {
        const hay = `${p.memberName} ${p.memberId} ${p.reference} ${p.method}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payments, statusFilter, methodFilter, fromDate, toDate, search]);

  const summary = useMemo(() => {
    const valid = payments.filter((p) => p.status !== 'voided' && p.status !== 'refunded');
    const totalRecorded = valid.reduce((s, p) => s + p.amount, 0);
    const partialCount = payments.filter((p) => p.status === 'partially_paid').length;
    const disputedCount = payments.filter((p) => p.status === 'disputed').length;
    const voidedCount = payments.filter((p) => p.status === 'voided').length;
    return { totalRecorded, partialCount, disputedCount, voidedCount };
  }, [payments]);

  const handleRecordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = recordPayment({
      memberId,
      amount: Number(amount),
      date,
      method,
      reference,
      notes,
    });
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    setAmount('');
    setReference('');
    setNotes('');
    setRecordOpen(false);
  };

  const handleCorrectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctTarget) return;
    setCorrectError('');
    const res = correctPayment(
      correctTarget.id,
      nextStatus,
      Number(nextAmount),
      correctReason,
    );
    if (!res.ok) {
      setCorrectError(res.message);
      return;
    }
    setCorrectTarget(null);
    setCorrectReason('');
  };

  const handleExport = () => {
    if (!perms.canExportReports && currentUser.role !== 'billing') return;
    downloadCSV(
      `shambhu-payments-manual-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Member ID', 'Member Name', 'Plan', 'Amount', 'Currency', 'Date', 'Method', 'Reference', 'Status', 'Verification Note', 'Recorded By'],
      filtered.map((p) => [
        p.id,
        p.memberId,
        p.memberName,
        p.planName,
        p.amount,
        p.currency,
        p.date,
        p.method,
        p.reference,
        p.status,
        'Manual staff record — not bank-verified settlement',
        p.recordedBy,
      ]),
    );
    logAudit('EXPORT_PAYMENTS_CSV', 'Payment Records', `Exported ${filtered.length} manual payment rows.`);
    pushToast('success', 'Payments CSV exported');
  };

  const selectedMemberForForm = members.find((m) => m.id === memberId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#e3e1ec] tracking-tight">
            Payment Records & Reconciliation
          </h1>
          <p className="text-sm text-[#bbcabf] mt-1">
            Staff-entered manual reconciliation ledger. Records are not verified bank settlement or online checkout.
          </p>
        </div>
        {perms.canRecordPayment && (
          <button
            type="button"
            onClick={() => {
              const first = members[0];
              if (first) {
                setMemberId(first.id);
                setAmount(String(first.agreedPrice));
              }
              setRecordOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Record Manual Payment
          </button>
        )}
      </div>

      {/* Explicit unverified disclaimer */}
      <div className="rounded-xl bg-[#1a1b22] border border-amber-400/25 px-5 py-3 flex items-start gap-2.5 text-xs text-amber-200/90">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
        <p>
          All entries below are labeled <strong>Manual · Unverified</strong>. Voiding or correcting a record retains the original amount and actor in the audit trail while automatically recalculating totals.
        </p>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <StatCard
          label="Recorded Totals (Active)"
          value={formatCurrency(summary.totalRecorded, config.currency)}
          accentText="Excl. voided/refunded"
          accentColor="text-[#7bd0ff]"
          sublabel="Manual entries · verify against bank statements"
          icon={<AlertCircle className="w-4 h-4 text-[#4edea3]" />}
        />
        <StatCard
          label="Partially Paid Entries"
          value={summary.partialCount}
          sublabel="Amount below agreed plan price"
          icon={<AlertCircle className="w-4 h-4 text-[#7bd0ff]" />}
        />
        <StatCard
          label="Disputed / Voided"
          value={`${summary.disputedCount} / ${summary.voidedCount}`}
          accentText={summary.disputedCount > 0 ? 'Review' : 'Clear'}
          accentColor={summary.disputedCount > 0 ? 'text-amber-300' : 'text-[#4edea3]'}
          sublabel="Preserved immutably without hard deletion"
          icon={<AlertCircle className="w-4 h-4 text-amber-300" />}
        />
      </div>

      {/* Filters */}
      <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#86948a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member or receipt reference..."
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 pl-9 pr-3 py-2 text-xs text-[#e3e1ec]"
            />
          </div>
          <select
            aria-label="Filter by payment status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
          >
            <option value="all">All Statuses</option>
            <option value="recorded">Recorded (unverified)</option>
            <option value="partially_paid">Partially paid</option>
            <option value="disputed">Disputed</option>
            <option value="refunded">Refunded</option>
            <option value="voided">Voided</option>
          </select>
          <select
            aria-label="Filter by payment method"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as typeof methodFilter)}
            className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
          >
            <option value="all">All Methods</option>
            <option value="Cash">Cash</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Card Terminal">Card Terminal</option>
            <option value="Check / Other">Check / Other</option>
          </select>
          <label className="flex items-center gap-1.5 text-[11px] text-[#86948a]">
            From
            <input aria-label="Payment start date" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-2 py-2 text-[#e3e1ec]" />
          </label>
          <label className="flex items-center gap-1.5 text-[11px] text-[#86948a]">
            To
            <input aria-label="Payment end date" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-2 py-2 text-[#e3e1ec]" />
          </label>
        </div>
        {(perms.canExportReports || currentUser.role === 'billing') && (
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#292931] text-xs font-medium text-[#e3e1ec] hover:bg-[#33343c] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="No payment records found"
            description={fromDate && toDate && fromDate > toDate
              ? 'Choose a start date on or before the end date.'
              : 'Adjust filters or record a new manual payment entry.'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#12131a] border-b border-[#3c4a42]/25 text-[11px] text-[#86948a]">
                  <th className="py-3.5 px-6 font-medium">Member</th>
                  <th className="py-3.5 px-4 font-medium">Date</th>
                  <th className="py-3.5 px-4 font-medium">Method & Reference</th>
                  <th className="py-3.5 px-4 font-medium text-right">Amount</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-6 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3c4a42]/15 text-xs">
                {filtered.map((p) => (
                  <tr
                    key={p.id}
                    className={`hover:bg-[#1e1f26] transition-colors ${p.status === 'voided' ? 'opacity-60' : ''}`}
                  >
                    <td className="py-3.5 px-6">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={p.memberName} size="sm" />
                        <div>
                          <p className="font-medium text-[#e3e1ec]">{p.memberName}</p>
                          <p className="text-[11px] text-[#86948a] font-mono tabular-nums">
                            {p.memberId} · {p.planName}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-[#bbcabf] whitespace-nowrap">
                      {formatShortDate(p.date)}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-[#e3e1ec]">{p.method}</p>
                      <p className="text-[11px] text-[#86948a] font-mono">{p.reference}</p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#e3e1ec] whitespace-nowrap">
                      {formatCurrency(p.amount, p.currency)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusText status={p.status} />
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      {perms.canCorrectPayment && (
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectTarget(p);
                            setNextStatus(p.status === 'voided' ? 'disputed' : 'voided');
                            setNextAmount(String(p.amount));
                            setCorrectReason('');
                            setCorrectError('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] text-[#bbcabf] hover:text-[#4edea3] hover:bg-[#292931]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Correct
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Manual Payment Modal */}
      <Modal
        open={recordOpen}
        onClose={() => {
          setFormError('');
          setRecordOpen(false);
        }}
        title="Record Manual Payment"
        subtitle="Staff reconciliation entry only — does not verify bank settlement or charge a card."
      >
        <form onSubmit={handleRecordSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Member *</label>
            <select
              value={memberId}
              onChange={(e) => {
                setMemberId(e.target.value);
                const m = members.find((x) => x.id === e.target.value);
                if (m) setAmount(String(m.agreedPrice));
              }}
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({m.id}) — {m.planNameSnapshot}
                </option>
              ))}
            </select>
            {selectedMemberForForm && (
              <p className="text-[11px] text-[#86948a] mt-1">
                Agreed plan price: <span className="font-mono">{formatCurrency(selectedMemberForForm.agreedPrice, config.currency)}</span>
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Amount ({config.currency}) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm font-mono tabular-nums text-[#e3e1ec]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Date *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Method Label *</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              >
                <option>Bank Transfer</option>
                <option>Cash</option>
                <option>Card Terminal</option>
                <option>Check / Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Reference / Receipt # *</label>
              <input
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g., UTR-999120"
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm font-mono text-[#e3e1ec]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Internal Reconciliation Note</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Never exposed in the member portal."
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
            />
          </div>
          {formError && <p className="text-xs text-[#ffb4ab]">{formError}</p>}
          <div className="flex justify-end gap-2 pt-3 border-t border-[#3c4a42]/25">
            <button
              type="button"
              onClick={() => setRecordOpen(false)}
              className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3]"
            >
              Save Manual Record
            </button>
          </div>
        </form>
      </Modal>

      {/* Correct / Void Modal */}
      <Modal
        open={Boolean(correctTarget)}
        onClose={() => setCorrectTarget(null)}
        title="Correct or Void Payment Record"
        subtitle={correctTarget ? `${correctTarget.memberName} · Ref ${correctTarget.reference}` : ''}
      >
        <form onSubmit={handleCorrectSubmit} className="space-y-4">
          <p className="text-xs text-[#bbcabf]">
            Records are never hard-deleted. Original amount, status, and actor remain in the audit trail.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">New Status</label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as PaymentStatus)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              >
                <option value="voided">Voided</option>
                <option value="refunded">Refunded</option>
                <option value="disputed">Disputed</option>
                <option value="partially_paid">Partially paid</option>
                <option value="recorded">Recorded (unverified)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Adjusted Amount</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={nextAmount}
                onChange={(e) => setNextAmount(e.target.value)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm font-mono tabular-nums text-[#e3e1ec]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Mandatory Reason *</label>
            <textarea
              rows={3}
              required
              value={correctReason}
              onChange={(e) => setCorrectReason(e.target.value)}
              placeholder="Explain why this record is being corrected or voided..."
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
            />
          </div>
          {correctTarget?.correctionHistory && correctTarget.correctionHistory.length > 0 && (
            <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/25 p-3 space-y-1 text-[11px] text-[#86948a]">
              <p className="font-semibold text-[#bbcabf]">Prior Corrections</p>
              {correctTarget.correctionHistory.map((h, idx) => (
                <p key={idx}>
                  {h.previousStatus} → {h.newStatus} by {h.actor}: {h.reason}
                </p>
              ))}
            </div>
          )}
          {correctError && <p className="text-xs text-[#ffb4ab]">{correctError}</p>}
          <div className="flex justify-end gap-2 pt-3 border-t border-[#3c4a42]/25">
            <button
              type="button"
              onClick={() => setCorrectTarget(null)}
              className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#93000a] text-[#ffdad6] text-xs font-semibold"
            >
              Apply Correction
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

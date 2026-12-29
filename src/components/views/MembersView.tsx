import React, { useMemo, useState } from 'react';
import { Eye, Plus, Search, UserCheck, AlertTriangle } from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import type { MemberRecord, MembershipStatus } from '../../types/gym';
import {
  checkDuplicateMember,
  deriveMembershipStatus,
  formatCurrency,
  formatShortDate,
  getRolePermissions,
} from '../../utils/helpers';
import { Avatar, EmptyState, Modal, StatusText } from '../ui/Primitives';

export function MembersView({
  globalSearch,
  onOpenMember,
  addModalOpen,
  setAddModalOpen,
}: {
  globalSearch: string;
  onOpenMember: (member: MemberRecord) => void;
  addModalOpen: boolean;
  setAddModalOpen: (open: boolean) => void;
}) {
  const { config, currentUser, members, plans, addMember, recordAttendance } = useGymStore();
  const perms = getRolePermissions(currentUser.role);

  const [localSearch, setLocalSearch] = useState(globalSearch);
  const [statusFilter, setStatusFilter] = useState<'all' | MembershipStatus | 'deactivated'>('all');
  const [planFilter, setPlanFilter] = useState('all');

  // Add Member form state
  const activePlans = plans.filter((p) => p.status === 'active');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [planId, setPlanId] = useState(activePlans[0]?.id ?? '');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [lockerNumber, setLockerNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [overrideSimilar, setOverrideSimilar] = useState(false);
  const [formError, setFormError] = useState('');

  const effectiveQuery = (localSearch || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return members.filter((m) => {
      const derived = deriveMembershipStatus(m, config.expiryWarningDays, undefined, config.timezone);
      if (statusFilter === 'deactivated') {
        if (m.accountStatus !== 'deactivated') return false;
      } else if (statusFilter !== 'all') {
        if (m.accountStatus !== 'active' || derived !== statusFilter) return false;
      } else {
        if (m.accountStatus === 'deactivated') return false;
      }

      if (planFilter !== 'all' && m.planId !== planFilter) return false;

      if (effectiveQuery) {
        const hay = `${m.fullName} ${m.email} ${m.phone} ${m.id}`.toLowerCase();
        if (!hay.includes(effectiveQuery)) return false;
      }
      return true;
    });
  }, [members, statusFilter, planFilter, effectiveQuery, config.expiryWarningDays]);

  const dupCheck = useMemo(() => {
    if (!fullName && !email && !phone) return { similarNameMembers: [] };
    return checkDuplicateMember(members, { fullName, email, phone });
  }, [members, fullName, email, phone]);

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setPhone('');
    setPlanId(activePlans[0]?.id ?? '');
    setStartDate(new Date().toISOString().slice(0, 10));
    setLockerNumber('');
    setNotes('');
    setOverrideSimilar(false);
    setFormError('');
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      setFormError('Full name, email, and phone are required.');
      return;
    }
    if (dupCheck.exactMatchMember) {
      setFormError(
        `Exact duplicate identifier matches ${dupCheck.exactMatchMember.fullName} (${dupCheck.exactMatchMember.id}). Creation blocked.`,
      );
      return;
    }
    if (dupCheck.similarNameMembers.length > 0 && !overrideSimilar) {
      setFormError('Similar name found in this gym. Confirm below to proceed with creating a distinct record.');
      return;
    }
    addMember({
      fullName,
      email,
      phone,
      planId: planId || activePlans[0]?.id,
      startDate,
      lockerNumber,
      notes,
    });
    resetForm();
    setAddModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#e3e1ec] tracking-tight">
            Member Directory
          </h1>
          <p className="text-sm text-[#bbcabf] mt-1">
            Search by name, phone, or member ID within {config.gymName}.
          </p>
        </div>
        {perms.canManageMembers && (
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add New Member
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#86948a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search name, phone, email, or ID..."
            className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 pl-9 pr-3 py-2 text-sm text-[#e3e1ec] placeholder:text-[#86948a] focus:border-[#4edea3] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by membership plan"
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec] focus:border-[#4edea3] focus:outline-none"
          >
            <option value="all">All Plans</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.status === 'archived' ? ' (Archived)' : ''}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec] focus:border-[#4edea3] focus:outline-none"
          >
            <option value="all">Active Roster (excl. deactivated)</option>
            <option value="active">Active</option>
            <option value="expiring">Expiring Soon</option>
            <option value="expired">Expired</option>
            <option value="paused">Paused</option>
            <option value="upcoming">Upcoming</option>
            <option value="cancelled">Cancelled</option>
            <option value="deactivated">Deactivated Records</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="No matching members"
            description="Adjust your search query or filters. Empty searches never expose cross-gym records."
            actionLabel="Clear Filters"
            onAction={() => {
              setLocalSearch('');
              setPlanFilter('all');
              setStatusFilter('all');
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#12131a] border-b border-[#3c4a42]/25 text-[11px] text-[#86948a]">
                  <th className="py-3.5 px-6 font-medium">Member</th>
                  <th className="py-3.5 px-4 font-medium">Contact</th>
                  <th className="py-3.5 px-4 font-medium">Plan</th>
                  <th className="py-3.5 px-4 font-medium">Valid Until</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3c4a42]/15 text-xs">
                {filtered.map((m) => {
                  const status = deriveMembershipStatus(m, config.expiryWarningDays, undefined, config.timezone);
                  return (
                    <tr key={m.id} className="hover:bg-[#1e1f26] transition-colors">
                      <td className="py-3.5 px-6">
                        <button
                          type="button"
                          onClick={() => onOpenMember(m)}
                          className="flex items-center gap-3 text-left"
                        >
                          <Avatar name={m.fullName} size="md" />
                          <div>
                            <p className="font-medium text-[#e3e1ec] hover:text-[#4edea3] transition-colors">
                              {m.fullName}
                            </p>
                            <p className="text-[11px] text-[#86948a] font-mono tabular-nums">
                              {m.id}
                              {m.lockerNumber ? ` · Locker ${m.lockerNumber}` : ''}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-[#e3e1ec] font-mono tabular-nums">{m.phone}</p>
                        <p className="text-[11px] text-[#86948a]">{m.email}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-[#e3e1ec]">{m.planNameSnapshot}</p>
                        <p className="text-[11px] text-[#86948a] font-mono tabular-nums">
                          {formatCurrency(m.agreedPrice, config.currency)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-[#bbcabf] whitespace-nowrap">
                        {formatShortDate(m.endDate)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <StatusText status={status} />
                          {m.accountStatus === 'deactivated' && <StatusText status="deactivated" />}
                        </div>
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenMember(m)}
                            title="View member profile"
                            aria-label={`View profile for ${m.fullName}`}
                            className="p-2 rounded-lg text-[#bbcabf] hover:text-[#e3e1ec] hover:bg-[#292931] transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {perms.canCheckIn && m.accountStatus === 'active' && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = recordAttendance({
                                  memberId: m.id,
                                  accessPoint: 'Directory Quick Action',
                                });
                                if (!res.ok && res.requiresOverride) {
                                  onOpenMember(m);
                                }
                              }}
                              title="Record visit"
                              aria-label={`Record visit for ${m.fullName}`}
                              className="p-2 rounded-lg text-[#bbcabf] hover:text-[#4edea3] hover:bg-[#292931] transition-colors"
                            >
                              <UserCheck className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="px-6 py-3 bg-[#12131a] border-t border-[#3c4a42]/25 flex items-center justify-between text-xs text-[#86948a]">
          <span>
            Showing <span className="font-mono tabular-nums text-[#e3e1ec]">{filtered.length}</span> of{' '}
            <span className="font-mono tabular-nums text-[#e3e1ec]">{members.length}</span> tenant records
          </span>
          <span>Duplicate phone/email checks enforced</span>
        </div>
      </div>

      {/* Add Member Modal with FR-MEM-05 duplicate protection */}
      <Modal
        open={addModalOpen}
        onClose={() => {
          resetForm();
          setAddModalOpen(false);
        }}
        title="Add New Member"
        subtitle="Exact phone/email matches are blocked automatically. Similar names trigger a warning."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Full Name *</label>
            <input
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setOverrideSimilar(false);
              }}
              placeholder="e.g., Pooja Kulkarni"
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pooja@example.in"
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Phone *</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98220 12345"
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
            </div>
          </div>

          {/* Duplicate detection banners */}
          {dupCheck.exactMatchMember && (
            <div className="rounded-lg bg-[#93000a]/25 border border-[#ffb4ab]/30 p-3 flex items-start gap-2.5 text-xs text-[#ffdad6]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Exact duplicate identifier detected</p>
                <p className="mt-0.5">
                  Matches {dupCheck.exactMatchMember.fullName} ({dupCheck.exactMatchMember.id}). Creation is blocked until corrected.
                </p>
              </div>
            </div>
          )}

          {!dupCheck.exactMatchMember && dupCheck.similarNameMembers.length > 0 && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 p-3 space-y-2 text-xs text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  Similar name already exists: {dupCheck.similarNameMembers.map((m) => `${m.fullName} (${m.id})`).join(', ')}.
                </p>
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-[#e3e1ec]">
                <input
                  type="checkbox"
                  checked={overrideSimilar}
                  onChange={(e) => setOverrideSimilar(e.target.checked)}
                  className="rounded border-[#3c4a42] bg-[#12131a] text-[#10b981]"
                />
                <span>Confirmed this is a different person</span>
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Membership Plan *</label>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              >
                {activePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatCurrency(p.price, config.currency)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Locker (optional)</label>
              <input
                value={lockerNumber}
                onChange={(e) => setLockerNumber(e.target.value)}
                placeholder="e.g., B-210"
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Internal Note (optional)</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Staff-only note"
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-[#ffb4ab]">{formError}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#3c4a42]/25">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setAddModalOpen(false);
              }}
              className="px-4 py-2 rounded-lg bg-[#292931] text-xs font-medium text-[#e3e1ec] hover:bg-[#33343c]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(dupCheck.exactMatchMember)}
              className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] disabled:opacity-40"
            >
              Create Member
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

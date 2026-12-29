import React, { useMemo, useState } from 'react';
import { Mail, Plus, RotateCcw, Shield, UserX } from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import type { StaffMember } from '../../types/gym';
import { getRoleLabel } from '../../utils/helpers';
import { Avatar, Modal, StatCard, StatusText } from '../ui/Primitives';

const PERMISSION_MATRIX = [
  { role: 'Owner', scope: 'Gym settings, plans, members, attendance, payments, staff, exports, audit' },
  { role: 'Front-Desk Staff', scope: 'Member lookup & creation, visit check-in, override request (no exports, payments, or fitness)' },
  { role: 'Coach / Trainer', scope: 'Consenting fitness profiles, progress entries, workout suggestion review (no billing or staff admin)' },
  { role: 'Billing Staff', scope: 'Membership lookup & manual payment records (no staff admin or fitness notes)' },
  { role: 'Member', scope: 'Own profile, plan status, attendance, fitness consent, progress & assigned suggestions only' },
  { role: 'Support Operator', scope: 'Zero standing access; time-bounded, reason-captured, read-only break-glass session only' },
];

export function StaffView() {
  const {
    staff,
    inviteStaff,
    resendStaffInvite,
    changeStaffRole,
    revokeStaffAccess,
    restoreStaffAccess,
  } = useGymStore();

  const [roleFilter, setRoleFilter] = useState<'all' | StaffMember['role']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StaffMember['status']>('all');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffMember['role']>('front_desk');
  const [inviteError, setInviteError] = useState('');

  const [revokeTarget, setRevokeTarget] = useState<StaffMember | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  const filtered = useMemo(
    () =>
      staff.filter((s) => {
        if (roleFilter !== 'all' && s.role !== roleFilter) return false;
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        return true;
      }),
    [staff, roleFilter, statusFilter],
  );

  const activeCount = staff.filter((s) => s.status === 'active').length;
  const pendingCount = staff.filter((s) => s.status === 'pending').length;
  const revokedCount = staff.filter((s) => s.status === 'revoked').length;

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError('');
    const res = inviteStaff({ name: inviteName, email: inviteEmail, role: inviteRole });
    if (!res.ok) {
      setInviteError(res.message);
      return;
    }
    setInviteName('');
    setInviteEmail('');
    setInviteOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#e3e1ec] tracking-tight">
            Staff & Role Permissions
          </h1>
          <p className="text-sm text-[#bbcabf] mt-1">
            Invite staff with least-privilege roles. Revoking access immediately blocks protected actions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Invite Staff Member
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <StatCard
          label="Active Staff"
          value={activeCount}
          sublabel="Scoped to this gym tenant"
          icon={<Shield className="w-4 h-4 text-[#4edea3]" />}
        />
        <StatCard
          label="Pending Invitations"
          value={pendingCount}
          sublabel="Idempotent invite delivery tracked"
          icon={<Mail className="w-4 h-4 text-[#7bd0ff]" />}
        />
        <StatCard
          label="Revoked Accounts"
          value={revokedCount}
          sublabel="Historical actions remain attributed"
          icon={<UserX className="w-4 h-4 text-[#ffb4ab]" />}
        />
      </div>

      {/* Staff Table */}
      <div className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 overflow-hidden">
        <div className="p-4 border-b border-[#3c4a42]/25 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter staff by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
              className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-1.5 text-xs text-[#e3e1ec]"
            >
              <option value="all">All Roles</option>
              <option value="owner">Owner</option>
              <option value="front_desk">Front-Desk Staff</option>
              <option value="coach">Coach / Trainer</option>
              <option value="billing">Billing Staff</option>
            </select>
            <select
              aria-label="Filter staff by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-1.5 text-xs text-[#e3e1ec]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending Invitation</option>
              <option value="revoked">Revoked</option>
            </select>
          </div>
          <span className="text-xs text-[#86948a]">
            {filtered.length} of {staff.length} staff records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#12131a] border-b border-[#3c4a42]/25 text-[11px] text-[#86948a]">
                <th className="py-3 px-6 font-medium">Staff Member</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Last Active</th>
                <th className="py-3 px-6 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3c4a42]/15 text-xs">
              {filtered.map((s) => (
                <tr key={s.id} className={`hover:bg-[#1e1f26] ${s.status === 'revoked' ? 'opacity-65' : ''}`}>
                  <td className="py-3.5 px-6">
                    <div className="flex items-center gap-3">
                      <Avatar name={s.name} size="sm" />
                      <div>
                        <p className={`font-medium text-[#e3e1ec] ${s.status === 'revoked' ? 'line-through' : ''}`}>
                          {s.name}
                        </p>
                        <p className="text-[11px] text-[#86948a]">{s.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <select
                      aria-label={`Role for ${s.name}`}
                      disabled={s.status === 'revoked'}
                      value={s.role}
                      onChange={(e) => changeStaffRole(s.id, e.target.value as StaffMember['role'])}
                      className="rounded bg-[#12131a] border border-[#3c4a42]/40 px-2 py-1 text-xs text-[#e3e1ec] disabled:opacity-50"
                    >
                      <option value="owner">Owner</option>
                      <option value="front_desk">Front-Desk Staff</option>
                      <option value="coach">Coach / Trainer</option>
                      <option value="billing">Billing Staff</option>
                    </select>
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusText status={s.status} />
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#86948a] whitespace-nowrap">
                    {s.lastActive}
                  </td>
                  <td className="py-3.5 px-6 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {s.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => resendStaffInvite(s.id)}
                          title="Resend invitation"
                          className="p-1.5 rounded-lg text-[#7bd0ff] hover:bg-[#292931]"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {s.status === 'revoked' ? (
                        <button
                          type="button"
                          onClick={() => restoreStaffAccess(s.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] text-[#4edea3] hover:bg-[#292931]"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restore
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] text-[#ffb4ab] hover:bg-[#93000a]/30"
                        >
                          <UserX className="w-3 h-3" />
                          Revoke
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Permissions Reference Matrix */}
      <section className="rounded-xl bg-[#1a1b22] border border-[#3c4a42]/30 p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#e3e1ec]">Least-Privilege Role Matrix</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {PERMISSION_MATRIX.map((row) => (
            <div key={row.role} className="rounded-lg bg-[#12131a] border border-[#3c4a42]/20 p-3.5">
              <p className="font-semibold text-[#4edea3]">{row.role}</p>
              <p className="text-[#bbcabf] mt-1">{row.scope}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Invite Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => {
          setInviteError('');
          setInviteOpen(false);
        }}
        title="Invite Staff Member"
        subtitle="Time-bound invitation scoped to this gym only."
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Full Name *</label>
            <input
              required
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Email Address *</label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Assigned Role *</label>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as StaffMember['role'])}
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
            >
              <option value="front_desk">{getRoleLabel('front_desk')}</option>
              <option value="coach">{getRoleLabel('coach')}</option>
              <option value="billing">{getRoleLabel('billing')}</option>
              <option value="owner">{getRoleLabel('owner')}</option>
            </select>
          </div>
          {inviteError && <p className="text-xs text-[#ffb4ab]">{inviteError}</p>}
          <div className="flex justify-end gap-2 pt-3 border-t border-[#3c4a42]/25">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3]"
            >
              Send Invitation
            </button>
          </div>
        </form>
      </Modal>

      {/* Revoke Modal */}
      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => {
          setRevokeTarget(null);
          setRevokeReason('');
        }}
        title="Revoke Staff Access"
        subtitle={revokeTarget ? `${revokeTarget.name} · ${revokeTarget.email}` : ''}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!revokeTarget || !revokeReason.trim()) return;
            revokeStaffAccess(revokeTarget.id, revokeReason.trim());
            setRevokeTarget(null);
            setRevokeReason('');
          }}
        >
          <p className="text-xs text-[#bbcabf]">
            Access is blocked immediately and historical actions remain attributed to this user.
          </p>
          <div>
            <label className="block text-xs text-[#bbcabf] mb-1">Reason for Revocation *</label>
            <textarea
              required
              rows={2}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRevokeTarget(null)}
              className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#93000a] text-[#ffdad6] text-xs font-semibold"
            >
              Revoke Access
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

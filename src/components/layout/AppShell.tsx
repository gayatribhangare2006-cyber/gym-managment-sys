import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  CreditCard,
  Dumbbell,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  UserCheck,
  Users,
  X,
  BadgeCheck,
  HelpCircle,
} from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import type { NavSection, Role } from '../../types/gym';
import { getRoleLabel, getRolePermissions } from '../../utils/helpers';
import { Avatar, Modal } from '../ui/Primitives';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
}

export function AppShell({
  activeSection,
  onNavigate,
  globalSearch,
  onGlobalSearchChange,
  children,
}: {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  globalSearch: string;
  onGlobalSearchChange: (q: string) => void;
  children: React.ReactNode;
}) {
  const { config, currentUser, switchRole, signOut, members, activeSupportSession } = useGymStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const perms = getRolePermissions(currentUser.role);

  const navItems: NavItem[] =
    currentUser.role === 'member'
      ? [
          { id: 'member_portal', label: 'My Membership', icon: UserCheck, visible: true },
        ]
      : currentUser.role === 'support'
        ? [
            { id: 'support_console', label: 'Support Access', icon: ShieldAlert, visible: true },
            { id: 'settings', label: 'Audit History', icon: Settings, visible: Boolean(activeSupportSession) },
          ]
        : [
            { id: 'overview', label: 'Overview', icon: LayoutDashboard, visible: perms.canViewOverview },
            { id: 'members', label: 'Members', icon: Users, visible: perms.canViewMembers },
            { id: 'attendance', label: 'Attendance', icon: UserCheck, visible: perms.canCheckIn || currentUser.role === 'owner' },
            { id: 'plans', label: currentUser.role === 'coach' ? 'Fitness & Plans' : 'Plans & Fitness', icon: BarChart3, visible: perms.canManagePlans || perms.canViewFitness },
            { id: 'payments', label: 'Payments', icon: CreditCard, visible: perms.canViewPayments },
            { id: 'reports', label: 'Reports', icon: FileSpreadsheet, visible: perms.canExportReports },
            { id: 'staff', label: 'Staff & Roles', icon: BadgeCheck, visible: perms.canManageStaff },
            { id: 'settings', label: 'Settings', icon: Settings, visible: perms.canManageSettings },
          ];

  const visibleItems = navItems.filter((item) => item.visible);

  const handleNav = (id: NavSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const roles: Role[] = ['owner', 'front_desk', 'coach', 'billing', 'member', 'support'];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#1a1b22]">
      {/* Brand header */}
      <div className="px-5 py-5 flex items-center justify-between border-b border-[#3c4a42]/25">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#10b981] text-[#002e1d] flex items-center justify-center shrink-0">
            <Dumbbell className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-semibold text-[#e3e1ec] text-sm truncate">
              {config.gymName}
            </p>
            <p className="text-[11px] text-[#86948a] truncate">
              {config.locationCode} · {config.timezone.split('/')[1]?.replace('_', ' ') ?? config.timezone}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="md:hidden p-1.5 rounded-lg text-[#bbcabf] hover:text-[#e3e1ec]"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Workspace navigation">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#292931] text-[#4edea3]'
                  : 'text-[#bbcabf] hover:bg-[#1e1f26] hover:text-[#e3e1ec]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        {/* Demo-only role preview. Production role comes exclusively from the API session. */}
        {import.meta.env.VITE_DEMO_MODE === 'true' && <div className="pt-6 mt-6 border-t border-[#3c4a42]/25 px-1">
          <label
            htmlFor="role-preview-select"
            className="block text-[11px] font-medium text-[#86948a] mb-1.5 px-2"
          >
            Preview role workspace
          </label>
          <select
            id="role-preview-select"
            value={currentUser.role}
            onChange={(e) => {
              const nextRole = e.target.value as Role;
              switchRole(nextRole, nextRole === 'member' ? 'SHC-88236' : undefined);
              if (nextRole === 'member') onNavigate('member_portal');
              else if (nextRole === 'support') onNavigate('support_console');
              else if (nextRole === 'coach') onNavigate('plans');
              else if (nextRole === 'billing') onNavigate('payments');
              else if (nextRole === 'front_desk') onNavigate('attendance');
              else onNavigate('overview');
              setMobileOpen(false);
            }}
            className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-xs text-[#e3e1ec] focus:border-[#4edea3] focus:outline-none"
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {getRoleLabel(r)}
              </option>
            ))}
          </select>
          {currentUser.role === 'member' && (
            <select
              aria-label="Select member portal account"
              value={currentUser.linkedMemberId ?? 'SHC-88236'}
              onChange={(e) => switchRole('member', e.target.value)}
              className="w-full mt-2 rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-1.5 text-xs text-[#bbcabf] focus:border-[#4edea3] focus:outline-none"
            >
              {members
                .filter((m) => m.accountStatus === 'active')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.id})
                  </option>
                ))}
            </select>
          )}
        </div>}
      </nav>

      {/* Account footer */}
      <div className="p-4 border-t border-[#3c4a42]/25 bg-[#0d0e15] flex items-center gap-3">
        <Avatar name={currentUser.name} size="md" />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-[#e3e1ec] truncate">{currentUser.name}</p>
          <p className="text-[11px] text-[#86948a] truncate">{getRoleLabel(currentUser.role)}</p>
        </div>
        <button
          type="button"
          onClick={signOut}
          title="Sign out"
          aria-label="Sign out"
          className="p-2 rounded-lg text-[#bbcabf] hover:text-[#ffb4ab] hover:bg-[#1e1f26] transition-colors shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  const sectionTitleMap: Record<NavSection, string> = {
    overview: 'Overview',
    members: 'Members',
    attendance: 'Attendance',
    plans: 'Plans & Fitness',
    payments: 'Payments',
    reports: 'Reports',
    staff: 'Staff & Roles',
    settings: 'Settings & Audit',
    member_portal: 'Member Portal',
    support_console: 'Support Access',
  };

  return (
    <div className="min-h-screen flex bg-[#12131a] text-[#e3e1ec]">
      {/* Desktop persistent sidebar */}
      <aside className="hidden md:block w-[256px] fixed inset-y-0 left-0 z-30 border-r border-[#3c4a42]/25">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full border-r border-[#3c4a42]/35 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 md:pl-[256px] flex flex-col min-w-0">
        {/* Top bar: clean 3-zone contract */}
        <header className="sticky top-0 z-20 h-16 bg-[#12131a]/95 backdrop-blur border-b border-[#3c4a42]/25 px-4 sm:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 rounded-lg text-[#bbcabf] hover:bg-[#1e1f26]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#86948a] hidden sm:inline whitespace-nowrap">
                {config.gymName}
              </span>
              <span className="text-[#86948a] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#e3e1ec] truncate whitespace-nowrap">
                {sectionTitleMap[activeSection]}
              </span>
            </div>
          </div>

          {/* Search box (only for staff roles with member search access) */}
          {perms.canViewMembers && currentUser.role !== 'support' && (
            <div className="hidden sm:block relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#86948a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => {
                  onGlobalSearchChange(e.target.value);
                  if (activeSection !== 'members' && activeSection !== 'attendance' && e.target.value.trim().length > 0) {
                    onNavigate('members');
                  }
                }}
                placeholder="Search name, phone, or ID..."
                aria-label="Search members"
                className="w-full rounded-lg bg-[#1a1b22] border border-[#3c4a42]/40 pl-9 pr-3 py-1.5 text-sm text-[#e3e1ec] placeholder:text-[#86948a] focus:border-[#4edea3] focus:outline-none"
              />
            </div>
          )}

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Support and help"
              className="p-2 rounded-lg text-[#bbcabf] hover:text-[#4edea3] hover:bg-[#1e1f26] transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (perms.canCheckIn) onNavigate('attendance');
                else if (currentUser.role === 'member') onNavigate('member_portal');
                else onNavigate('settings');
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors whitespace-nowrap shrink-0"
            >
              {perms.canCheckIn
                ? 'Quick Check-In'
                : currentUser.role === 'member'
                  ? 'My Plan'
                  : 'View Audit'}
            </button>
          </div>
        </header>

        {/* Active support break-glass banner when elevated */}
        {currentUser.role === 'support' && activeSupportSession && (
          <div className="px-4 sm:px-8 py-2.5 bg-amber-500/10 border-b border-amber-400/25 flex items-center justify-between gap-4 text-xs text-amber-200">
            <div className="flex items-center gap-2 min-w-0">
              <Activity className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Time-bounded read-only support access active · Ticket {activeSupportSession.ticketRef} · Reason: {activeSupportSession.reason}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('support_console')}
              className="text-amber-300 font-semibold hover:underline whitespace-nowrap shrink-0"
            >
              Manage session
            </button>
          </div>
        )}

        {/* Content canvas */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Support route modal (FR-SUP-01) */}
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Gym Support & Escalation"
        subtitle="Clear ownership for operational, member, and privacy questions."
      >
        <div className="space-y-4 text-sm text-[#bbcabf]">
          <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/30 p-4 space-y-1">
            <p className="text-xs font-semibold text-[#e3e1ec]">Gym Operations Desk</p>
            <p className="text-xs">
              {config.gymName} ({config.locationCode}) · {config.address}
            </p>
            <p className="text-xs text-[#86948a]">
              For membership dates, payment receipts, pause requests, or attendance corrections, contact the gym owner or front desk.
            </p>
          </div>
          <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/30 p-4 space-y-1">
            <p className="text-xs font-semibold text-[#e3e1ec]">Manual Payment & Safety Notices</p>
            <p className="text-xs text-[#86948a]">
              Payment entries are manual staff records for reconciliation and do not verify bank settlement. Workout suggestions are general fitness guidance reviewed by a coach — not medical advice.
            </p>
          </div>
          <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/30 p-4 space-y-1">
            <p className="text-xs font-semibold text-[#e3e1ec]">Platform Technical Support</p>
            <p className="text-xs text-[#86948a]">
              Support operators have zero standing access to gym data. Any investigation requires an explicit, time-bounded, audited support session.
            </p>
          </div>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="px-4 py-2 rounded-lg bg-[#292931] text-[#e3e1ec] text-xs font-medium hover:bg-[#33343c]"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

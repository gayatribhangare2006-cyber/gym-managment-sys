import React, { Suspense, lazy, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { ToastStack } from './components/ui/Primitives';
import { GymStoreProvider, useGymStore } from './store/GymStoreContext';
import type { NavSection, Role } from './types/gym';

const AuthScreen = lazy(() => import('./components/views/AuthScreen').then((module) => ({ default: module.AuthScreen })));
const MemberProfileModal = lazy(() => import('./components/members/MemberProfileModal').then((module) => ({ default: module.MemberProfileModal })));
const AttendanceView = lazy(() => import('./components/views/AttendanceView').then((module) => ({ default: module.AttendanceView })));
const MemberPortalView = lazy(() => import('./components/views/MemberPortalView').then((module) => ({ default: module.MemberPortalView })));
const MembersView = lazy(() => import('./components/views/MembersView').then((module) => ({ default: module.MembersView })));
const OverviewView = lazy(() => import('./components/views/OverviewView').then((module) => ({ default: module.OverviewView })));
const PaymentsView = lazy(() => import('./components/views/PaymentsView').then((module) => ({ default: module.PaymentsView })));
const PlansAndFitnessView = lazy(() => import('./components/views/PlansAndFitnessView').then((module) => ({ default: module.PlansAndFitnessView })));
const ReportsView = lazy(() => import('./components/views/ReportsView').then((module) => ({ default: module.ReportsView })));
const SettingsView = lazy(() => import('./components/views/SettingsView').then((module) => ({ default: module.SettingsView })));
const SetupWizardModal = lazy(() => import('./components/views/SetupWizardModal').then((module) => ({ default: module.SetupWizardModal })));
const StaffView = lazy(() => import('./components/views/StaffView').then((module) => ({ default: module.StaffView })));
const SupportConsoleView = lazy(() => import('./components/views/SupportConsoleView').then((module) => ({ default: module.SupportConsoleView })));

function SectionLoading() {
  return (
    <div role="status" className="min-h-[40vh] flex items-center justify-center text-sm text-[#bbcabf]">
      Loading workspace…
    </div>
  );
}

function defaultSectionForRole(role: Role): NavSection {
  if (role === 'member') return 'member_portal';
  if (role === 'support') return 'support_console';
  if (role === 'coach') return 'plans';
  if (role === 'billing') return 'payments';
  if (role === 'front_desk') return 'attendance';
  return 'overview';
}

function WorkspaceApp() {
  const { isSignedIn, isAuthLoading, currentUser, members, toasts, dismissToast } = useGymStore();
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [globalSearch, setGlobalSearch] = useState('');
  const [profileMemberId, setProfileMemberId] = useState<string | null>(null);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);

  if (isAuthLoading) {
    return <SectionLoading />;
  }

  if (!isSignedIn) {
    return (
      <Suspense fallback={<SectionLoading />}>
        <AuthScreen
          onSignedIn={(role) => setActiveSection(defaultSectionForRole(role))}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </Suspense>
    );
  }

  const profileMember = profileMemberId
    ? members.find((m) => m.id === profileMemberId) ?? null
    : null;

  const renderView = () => {
    if (currentUser.role === 'member') {
      return <MemberPortalView />;
    }
    if (currentUser.role === 'support' && activeSection !== 'settings') {
      return <SupportConsoleView />;
    }
    switch (activeSection) {
      case 'overview':
        return (
          <OverviewView
            onNavigate={setActiveSection}
            onOpenMember={(m) => setProfileMemberId(m.id)}
            onTriggerAddMember={() => {
              setActiveSection('members');
              setAddMemberOpen(true);
            }}
          />
        );
      case 'members':
        return (
          <MembersView
            globalSearch={globalSearch}
            onOpenMember={(m) => setProfileMemberId(m.id)}
            addModalOpen={addMemberOpen}
            setAddModalOpen={setAddMemberOpen}
          />
        );
      case 'attendance':
        return (
          <AttendanceView onOpenMember={(m) => setProfileMemberId(m.id)} />
        );
      case 'plans':
        return <PlansAndFitnessView />;
      case 'payments':
        return <PaymentsView />;
      case 'reports':
        return <ReportsView />;
      case 'staff':
        return <StaffView />;
      case 'settings':
        return <SettingsView onLaunchSetup={() => setSetupOpen(true)} />;
      case 'member_portal':
        return <MemberPortalView />;
      case 'support_console':
        return <SupportConsoleView />;
      default:
        return (
          <OverviewView
            onNavigate={setActiveSection}
            onOpenMember={(m) => setProfileMemberId(m.id)}
            onTriggerAddMember={() => {
              setActiveSection('members');
              setAddMemberOpen(true);
            }}
          />
        );
    }
  };

  return (
    <Suspense fallback={<SectionLoading />}>
      <AppShell
        activeSection={activeSection}
        onNavigate={setActiveSection}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
      >
        {renderView()}
      </AppShell>

      <MemberProfileModal
        member={profileMember}
        onClose={() => setProfileMemberId(null)}
      />

      <SetupWizardModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </Suspense>
  );
}

export default function App() {
  return (
    <GymStoreProvider>
      <WorkspaceApp />
    </GymStoreProvider>
  );
}

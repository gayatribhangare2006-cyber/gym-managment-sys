import React, { useState } from 'react';
import { useGymStore } from '../../store/GymStoreContext';
import type { GymConfig, StaffMember } from '../../types/gym';
import { Modal } from '../ui/Primitives';

export function SetupWizardModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { config, plans, updateConfig, addPlan, inviteStaff } = useGymStore();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [gymName, setGymName] = useState(config.gymName);
  const [timezone, setTimezone] = useState(config.timezone);
  const [currency, setCurrency] = useState<GymConfig['currency']>(config.currency);

  const [planName, setPlanName] = useState('');
  const [planDays, setPlanDays] = useState(30);
  const [planPrice, setPlanPrice] = useState(1799);

  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<StaffMember['role']>('front_desk');

  const activePlansCount = plans.filter((p) => p.status === 'active').length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Gym Setup Wizard"
      subtitle={`Step ${step} of 3 · ${step === 1 ? 'Gym Profile & Locale' : step === 2 ? 'Membership Plan' : 'Invite Staff (Optional)'}`}
    >
      <div className="space-y-5">
        {/* Progress bar */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1 rounded-full ${n <= step ? 'bg-[#4edea3]' : 'bg-[#292931]'}`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-[#bbcabf] mb-1">Gym Name *</label>
              <input
                value={gymName}
                onChange={(e) => setGymName(e.target.value)}
                className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#bbcabf] mb-1">Time Zone</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
                >
                  <option value="Asia/Kolkata">Asia/Kolkata</option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="America/Chicago">America/Chicago</option>
                  <option value="America/Los_Angeles">America/Los_Angeles</option>
                  <option value="Europe/London">Europe/London</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#bbcabf] mb-1">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as GymConfig['currency'])}
                  className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!gymName.trim()}
                onClick={() => {
                  updateConfig({ gymName: gymName.trim(), timezone, currency });
                  setStep(2);
                }}
                className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold"
              >
                Save & Continue
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <p className="text-xs text-[#bbcabf]">
              You currently have <strong>{activePlansCount}</strong> active plan(s). Completion requires at least one plan. Add another below or skip if ready.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="New plan name"
                className="sm:col-span-3 rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
              <div>
                <label className="block text-[11px] text-[#86948a] mb-1">Days</label>
                <input
                  type="number"
                  min={1}
                  value={planDays}
                  onChange={(e) => setPlanDays(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-1.5 text-sm font-mono text-[#e3e1ec]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[#86948a] mb-1">Price ({currency})</label>
                <input
                  type="number"
                  min={1}
                  value={planPrice}
                  onChange={(e) => setPlanPrice(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-1.5 text-sm font-mono text-[#e3e1ec]"
                />
              </div>
            </div>
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  if (planName.trim()) {
                    addPlan({
                      name: planName.trim(),
                      tierLabel: `${planDays}d`,
                      description: 'Created during workspace setup.',
                      durationDays: planDays,
                      price: planPrice,
                      currency,
                    });
                  }
                  setStep(3);
                }}
                className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold"
              >
                {planName.trim() ? 'Add Plan & Continue' : 'Continue'}
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <p className="text-xs text-[#bbcabf]">
              Optionally invite a staff member with least-privilege permissions, then finish setup.
            </p>
            <input
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Staff name (optional)"
              className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="Email (optional)"
                className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              />
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as StaffMember['role'])}
                className="rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]"
              >
                <option value="front_desk">Front-Desk Staff</option>
                <option value="coach">Coach / Trainer</option>
                <option value="billing">Billing Staff</option>
              </select>
            </div>
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  if (staffName.trim() && staffEmail.trim()) {
                    inviteStaff({ name: staffName, email: staffEmail, role: staffRole });
                  }
                  updateConfig({ setupComplete: true });
                  onClose();
                }}
                className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold"
              >
                Complete Setup
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

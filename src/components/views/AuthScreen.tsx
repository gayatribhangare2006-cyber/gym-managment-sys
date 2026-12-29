import React, { useState } from 'react';
import { Dumbbell, ShieldCheck } from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import type { Role } from '../../types/gym';
import { login } from '../../services/api';

export function AuthScreen({ onSignedIn }: { onSignedIn: (role: Role) => void }) {
  const { config, setAuthenticatedUser } = useGymStore();
  const [workspaceCode, setWorkspaceCode] = useState(config.locationCode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'recover'>('signin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login({ workspaceCode, email, password });
      setAuthenticatedUser(user);
      onSignedIn(user.role);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#12131a] text-[#e3e1ec] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl bg-[#1a1b22] border border-[#3c4a42]/40 p-8 space-y-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#10b981] text-[#002e1d] flex items-center justify-center shrink-0">
            <Dumbbell className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#e3e1ec]">{config.gymName}</h1>
            <p className="text-xs text-[#86948a]">Workspace Sign-In · {config.locationCode}</p>
          </div>
        </div>

        {mode === 'signin' ? (
          <form className="space-y-4" onSubmit={(event) => void submit(event)}>
            <div>
              <label htmlFor="workspace-code" className="block text-xs text-[#bbcabf] mb-1">Workspace code</label>
              <input id="workspace-code" autoComplete="organization" required maxLength={32} value={workspaceCode} onChange={(event) => setWorkspaceCode(event.target.value)} className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]" />
            </div>
            <div>
              <label htmlFor="login-email" className="block text-xs text-[#bbcabf] mb-1">Email</label>
              <input id="login-email" type="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]" />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-xs text-[#bbcabf] mb-1">Password</label>
              <input id="login-password" type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-lg bg-[#12131a] border border-[#3c4a42]/45 px-3 py-2 text-sm text-[#e3e1ec]" />
            </div>
            {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
            <button type="submit" disabled={busy} className="w-full py-2.5 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] disabled:opacity-60 transition-colors">
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
            <p className="text-[11px] text-[#86948a] text-center">Your session is held in a secure, HTTP-only cookie.</p>
            <div className="flex items-center justify-between text-xs text-[#86948a]">
              <button type="button" onClick={() => { setError(''); setMode('recover'); }} className="hover:text-[#4edea3]">Recover account</button>
              <span className="inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-[#4edea3]" />Tenant-scoped</span>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-[#bbcabf]">Password reset email delivery has not been configured for this deployment. Contact your gym owner to regain access.</p>
            <button type="button" onClick={() => setMode('signin')} className="w-full py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]">Back to sign in</button>
          </div>
        )}
      </div>
    </div>
  );
}

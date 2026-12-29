import type { Role } from '../types/gym';

export interface AuthenticatedSession {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  linkedMemberId?: string;
}

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      credentials: 'same-origin',
      headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
    });
  } catch {
    throw new ApiError('Cannot reach the Gym Management API. Start the backend and try again.', 0, 'NETWORK_ERROR');
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({})) as {
    user?: AuthenticatedSession;
    error?: { code?: string; message?: string };
  };
  if (!response.ok) {
    throw new ApiError(body.error?.message ?? 'The request could not be completed.', response.status, body.error?.code);
  }
  return body as T;
}

export async function login(input: { workspaceCode: string; email: string; password: string }): Promise<AuthenticatedSession> {
  const result = await request<{ user: AuthenticatedSession }>('/auth/login', { method: 'POST', body: JSON.stringify(input) });
  return result.user;
}

export async function currentSession(): Promise<AuthenticatedSession | null> {
  try {
    const result = await request<{ user: AuthenticatedSession }>('/auth/me');
    return result.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function logout(): Promise<void> {
  await request<void>('/auth/logout', { method: 'POST' });
}

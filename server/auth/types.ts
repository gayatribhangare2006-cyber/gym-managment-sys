import type { Request } from 'express';
import type { USER_ROLES } from '../models/User.js';

export type UserRole = (typeof USER_ROLES)[number];

export interface AuthenticatedUser {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  linkedMemberId?: string;
  tokenVersion: number;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthenticatedUser;
}

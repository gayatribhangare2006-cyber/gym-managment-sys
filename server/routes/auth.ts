import { compare } from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { ACCESS_TOKEN_TTL_SECONDS, getJwtSecret, signAccessToken } from '../auth/token.js';
import type { AuthenticatedRequest } from '../auth/types.js';
import { Tenant } from '../models/Tenant.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

export const AUTH_COOKIE = 'gym_access';
export const authRouter = Router();

const loginSchema = z.object({
  workspaceCode: z.string().trim().min(2).max(32).regex(/^[a-zA-Z0-9_-]+$/).transform((value) => value.toUpperCase()),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
}).strict();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'LOGIN_RATE_LIMITED', message: 'Too many sign-in attempts. Try again later.' } },
});

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/api',
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  };
}

authRouter.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const tenant = await Tenant.findOne({ locationCode: input.workspaceCode, status: 'active' }).select('tenantId').lean();
    const user = tenant
      ? await User.findOne({ tenantId: tenant.tenantId, email: input.email, status: 'active' }).select('+passwordHash')
      : null;

    const validPassword = user ? await compare(input.password, user.passwordHash) : false;
    if (!tenant || !user || !validPassword) {
      res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Workspace code, email, or password is incorrect.' } });
      return;
    }

    const token = signAccessToken({ sub: String(user._id), tenantId: user.tenantId, tokenVersion: user.tokenVersion }, getJwtSecret());
    res.cookie(AUTH_COOKIE, token, cookieOptions());
    res.status(200).json({
      user: {
        id: String(user._id), tenantId: user.tenantId, name: user.name, email: user.email,
        role: user.role, title: user.title,
        ...(user.linkedMemberId ? { linkedMemberId: user.linkedMemberId } : {}),
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const { tokenVersion: _tokenVersion, ...user } = req.auth!;
  res.json({ user });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE, { ...cookieOptions(), maxAge: undefined });
  res.status(204).end();
});

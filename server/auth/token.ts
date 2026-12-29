import jwt, { type JwtPayload } from 'jsonwebtoken';

export interface AccessClaims {
  sub: string;
  tenantId: string;
  tokenVersion: number;
}

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const ISSUER = 'gym-management-api';
const AUDIENCE = 'gym-management-web';

export function signAccessToken(claims: AccessClaims, secret: string): string {
  return jwt.sign(claims, secret, {
    algorithm: 'HS256',
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    issuer: ISSUER,
    audience: AUDIENCE,
  });
}

export function verifyAccessToken(token: string, secret: string): AccessClaims | null {
  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: AUDIENCE,
    }) as JwtPayload;
    if (typeof decoded.sub !== 'string' || typeof decoded.tenantId !== 'string' || typeof decoded.tokenVersion !== 'number') {
      return null;
    }
    return { sub: decoded.sub, tenantId: decoded.tenantId, tokenVersion: decoded.tokenVersion };
  } catch {
    return null;
  }
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32 || /change.?me|replace.?me|example/i.test(secret)) {
    throw new Error('JWT_ACCESS_SECRET must be configured with at least 32 non-placeholder characters.');
  }
  return secret;
}

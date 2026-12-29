import { getJwtSecret, verifyAccessToken } from "../auth/token.js";
import { Tenant } from "../models/Tenant.js";
import { User } from "../models/User.js";
const COOKIE_NAME = "gym_access";
async function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  const claims = token ? verifyAccessToken(token, getJwtSecret()) : null;
  if (!claims) {
    res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Please sign in to continue." } });
    return;
  }
  try {
    const user = await User.findOne({ _id: claims.sub, tenantId: claims.tenantId, status: "active" }).select("tenantId name email role title linkedMemberId tokenVersion").lean();
    if (!user || user.tokenVersion !== claims.tokenVersion) {
      res.status(401).json({ error: { code: "SESSION_REVOKED", message: "Your session is no longer valid." } });
      return;
    }
    const tenant = await Tenant.findOne({ tenantId: user.tenantId, status: "active" }).select("_id").lean();
    if (!tenant) {
      res.status(403).json({ error: { code: "TENANT_UNAVAILABLE", message: "This workspace is unavailable." } });
      return;
    }
    req.auth = {
      id: String(user._id),
      tenantId: user.tenantId,
      name: user.name,
      email: user.email,
      role: user.role,
      title: user.title,
      ...user.linkedMemberId ? { linkedMemberId: user.linkedMemberId } : {},
      tokenVersion: user.tokenVersion
    };
    next();
  } catch (error) {
    next(error);
  }
}
function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.auth) {
      res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Please sign in to continue." } });
      return;
    }
    if (!roles.includes(req.auth.role)) {
      res.status(403).json({ error: { code: "FORBIDDEN", message: "You do not have permission to perform this action." } });
      return;
    }
    next();
  };
}
export {
  requireAuth,
  requireRoles
};

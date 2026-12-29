import 'dotenv/config';
import { hash } from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Tenant } from '../models/Tenant.js';
import { User } from '../models/User.js';

const email = process.env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_OWNER_PASSWORD;
const name = process.env.BOOTSTRAP_OWNER_NAME?.trim();
const locationCode = (process.env.BOOTSTRAP_TENANT_CODE ?? 'SHC-SGM-01').trim().toUpperCase();
const tenantName = (process.env.BOOTSTRAP_TENANT_NAME ?? 'Shambhu Health Club').trim();

if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('BOOTSTRAP_OWNER_EMAIL must be a valid email.');
if (!password || password.length < 12 || password.length > 128) throw new Error('BOOTSTRAP_OWNER_PASSWORD must be 12 to 128 characters.');
if (!name || name.length > 120) throw new Error('BOOTSTRAP_OWNER_NAME is required and must be at most 120 characters.');
if (!/^[A-Z0-9_-]{2,32}$/.test(locationCode)) throw new Error('BOOTSTRAP_TENANT_CODE must contain 2 to 32 letters, numbers, hyphens, or underscores.');
if (!tenantName || tenantName.length > 120) throw new Error('BOOTSTRAP_TENANT_NAME is required and must be at most 120 characters.');
await connectDatabase(process.env.MONGODB_URI);
try {
  let tenant = await Tenant.findOne({ locationCode });
  if (!tenant) {
    tenant = await Tenant.create({
      tenantId: `tenant_${locationCode.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name: tenantName,
      locationCode,
      timezone: 'Asia/Kolkata',
      status: 'active',
    });
  }
  if (await User.exists({ tenantId: tenant.tenantId, email })) {
    throw new Error('An account with this email already exists in this workspace. Bootstrap does not modify existing accounts.');
  }
  const passwordHash = await hash(password, 12);
  await User.create({
    tenantId: tenant.tenantId,
    name,
    email,
    passwordHash,
    role: 'owner',
    title: 'Gym Owner',
    status: 'active',
  });
  console.info(`Created owner account for workspace ${tenant.locationCode}.`);
} finally {
  await disconnectDatabase();
}

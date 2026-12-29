import mongoose from 'mongoose';
import { Tenant } from '../models/Tenant.js';
import { User } from '../models/User.js';

export async function connectDatabase(uri: string): Promise<void> {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    autoIndex: false,
  });
  // Ensure tenant boundaries and unique account indexes exist before accepting traffic.
  await Promise.all([Tenant.init(), User.init()]);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

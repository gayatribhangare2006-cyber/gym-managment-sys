import mongoose, { Schema, type InferSchemaType } from 'mongoose';

export const USER_ROLES = ['owner', 'front_desk', 'coach', 'billing', 'member', 'support'] as const;

const userSchema = new Schema(
  {
    tenantId: { type: String, required: true, immutable: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    linkedMemberId: { type: String, trim: true, maxlength: 64 },
    status: { type: String, enum: ['active', 'disabled'], required: true, default: 'active' },
    tokenVersion: { type: Number, required: true, default: 0 },
  },
  { timestamps: true, versionKey: false },
);

userSchema.index({ tenantId: 1, email: 1 }, { unique: true });

export type UserDocument = InferSchemaType<typeof userSchema>;
export const User = mongoose.models.User || mongoose.model('User', userSchema);

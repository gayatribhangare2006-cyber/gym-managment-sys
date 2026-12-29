import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const tenantSchema = new Schema(
  {
    tenantId: { type: String, required: true, unique: true, immutable: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    locationCode: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 32 },
    timezone: { type: String, required: true, default: 'Asia/Kolkata' },
    status: { type: String, enum: ['active', 'suspended'], default: 'active', required: true },
  },
  { timestamps: true, versionKey: false },
);

export type TenantDocument = InferSchemaType<typeof tenantSchema>;
export const Tenant = mongoose.models.Tenant || mongoose.model('Tenant', tenantSchema);

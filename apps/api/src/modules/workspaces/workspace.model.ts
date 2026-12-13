import mongoose, { type Document, Schema } from 'mongoose';
import { INVITE_STATUSES, ROLES, type InviteStatus, type Role } from '@tandem/shared';

export interface WorkspaceDocument extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  ownerId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const workspaceSchema = new Schema<WorkspaceDocument>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

export const WorkspaceModel =
  (mongoose.models.Workspace as mongoose.Model<WorkspaceDocument>) ||
  mongoose.model<WorkspaceDocument>('Workspace', workspaceSchema);

export interface MembershipDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

const membershipSchema = new Schema<MembershipDocument>(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ROLES, required: true, default: 'member' },
  },
  { timestamps: true },
);

membershipSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1 });

export const MembershipModel =
  (mongoose.models.Membership as mongoose.Model<MembershipDocument>) ||
  mongoose.model<MembershipDocument>('Membership', membershipSchema);

export interface InviteDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  email: string;
  role: Role;
  tokenHash: string;
  status: InviteStatus;
  expiresAt: Date;
  createdAt: Date;
}

const inviteSchema = new Schema<InviteDocument>(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ROLES, required: true, default: 'member' },
    tokenHash: { type: String, required: true, index: true },
    status: { type: String, enum: INVITE_STATUSES, required: true, default: 'pending' },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

inviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const InviteModel =
  (mongoose.models.Invite as mongoose.Model<InviteDocument>) ||
  mongoose.model<InviteDocument>('Invite', inviteSchema);

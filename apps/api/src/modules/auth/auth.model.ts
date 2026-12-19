import mongoose, { type Document, Schema } from 'mongoose';

export interface UserDocument extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    avatarUrl: { type: String, default: null },
  },
  { timestamps: true },
);

export const UserModel =
  (mongoose.models.User as mongoose.Model<UserDocument>) ||
  mongoose.model<UserDocument>('User', userSchema);

export interface RefreshTokenDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  familyId: string;
  tokenHash: string;
  revokedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
}

const refreshTokenSchema = new Schema<RefreshTokenDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    familyId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    revokedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshTokenModel =
  (mongoose.models.RefreshToken as mongoose.Model<RefreshTokenDocument>) ||
  mongoose.model<RefreshTokenDocument>('RefreshToken', refreshTokenSchema);

export interface RefreshFamilyDocument extends Document {
  familyId: string;
  revokedAt: Date | null;
  expiresAt: Date;
}

const refreshFamilySchema = new Schema<RefreshFamilyDocument>({
  familyId: { type: String, required: true, unique: true },
  revokedAt: { type: Date, default: null },
  expiresAt: { type: Date, required: true },
});
refreshFamilySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshFamilyModel =
  (mongoose.models.RefreshFamily as mongoose.Model<RefreshFamilyDocument>) ||
  mongoose.model<RefreshFamilyDocument>('RefreshFamily', refreshFamilySchema);

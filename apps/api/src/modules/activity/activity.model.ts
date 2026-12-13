import mongoose, { type Document, Schema } from 'mongoose';
import { ACTIVITY_TYPES, type ActivityType } from '@tandem/shared';

export interface ActivityDocument extends Document {
  _id: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId | null;
  actorId: mongoose.Types.ObjectId;
  type: ActivityType;
  meta: Record<string, unknown>;
  createdAt: Date;
}

const activitySchema = new Schema<ActivityDocument>(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    meta: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

activitySchema.index({ projectId: 1, createdAt: -1 });
activitySchema.index({ taskId: 1, createdAt: -1 });

export const ActivityModel =
  (mongoose.models.Activity as mongoose.Model<ActivityDocument>) ||
  mongoose.model<ActivityDocument>('Activity', activitySchema);

import mongoose, { type Document, Schema } from 'mongoose';
import { PRIORITIES, type Priority } from '@tandem/shared';

export interface ChecklistItemSubdoc {
  id: string;
  text: string;
  completed: boolean;
}

export interface AttachmentSubdoc {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedBy: mongoose.Types.ObjectId;
  uploadedAt: Date;
}

export interface LabelSubdoc {
  name: string;
  color: string;
}

export interface TaskDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  columnId: mongoose.Types.ObjectId;
  number: number;
  key: string;
  title: string;
  description: string;
  assigneeIds: mongoose.Types.ObjectId[];
  reporterId: mongoose.Types.ObjectId;
  priority: Priority;
  labels: LabelSubdoc[];
  dueDate: Date | null;
  position: string;
  version: number;
  completedAt: Date | null;
  lastEditedById: mongoose.Types.ObjectId | null;
  checklist: ChecklistItemSubdoc[];
  attachments: AttachmentSubdoc[];
  dueSoonNotifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const checklistSchema = new Schema<ChecklistItemSubdoc>(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    completed: { type: Boolean, default: false },
  },
  { _id: false },
);

const attachmentSchema = new Schema<AttachmentSubdoc>(
  {
    id: { type: String, required: true },
    filename: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    url: { type: String, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const labelSubSchema = new Schema<LabelSubdoc>(
  {
    name: { type: String, required: true },
    color: { type: String, required: true },
  },
  { _id: false },
);

const taskSchema = new Schema<TaskDocument>(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    columnId: { type: Schema.Types.ObjectId, ref: 'Column', required: true },
    number: { type: Number, required: true },
    key: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    assigneeIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    priority: { type: String, enum: PRIORITIES, required: true, default: 'medium' },
    labels: { type: [labelSubSchema], default: [] },
    dueDate: { type: Date, default: null },
    position: { type: String, required: true },
    version: { type: Number, required: true, default: 1 },
    completedAt: { type: Date, default: null },
    lastEditedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    checklist: { type: [checklistSchema], default: [] },
    attachments: { type: [attachmentSchema], default: [] },
    dueSoonNotifiedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

taskSchema.index({ projectId: 1, columnId: 1, position: 1 });
// Supports project-wide ordered board reads and cursor pages without a blocking sort.
taskSchema.index({ projectId: 1, position: 1, _id: 1 });
taskSchema.index({ projectId: 1, assigneeIds: 1 });
taskSchema.index({ projectId: 1, dueDate: 1 });
taskSchema.index({ title: 'text', description: 'text' });

export const TaskModel =
  (mongoose.models.Task as mongoose.Model<TaskDocument>) ||
  mongoose.model<TaskDocument>('Task', taskSchema);

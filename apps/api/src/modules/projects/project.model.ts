import mongoose, { type Document, Schema } from 'mongoose';
import { COLUMN_CATEGORIES, type ColumnCategory } from '@tandem/shared';

export interface ProjectDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  name: string;
  key: string;
  description: string;
  taskCounter: number;
  archived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const projectSchema = new Schema<ProjectDocument>(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    name: { type: String, required: true, trim: true },
    key: { type: String, required: true, uppercase: true, trim: true },
    description: { type: String, default: '' },
    taskCounter: { type: Number, default: 0 },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true },
);

projectSchema.index({ workspaceId: 1, key: 1 }, { unique: true });

export const ProjectModel =
  (mongoose.models.Project as mongoose.Model<ProjectDocument>) ||
  mongoose.model<ProjectDocument>('Project', projectSchema);

export interface ColumnDocument extends Document {
  _id: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  name: string;
  position: string;
  category: ColumnCategory;
  wipLimit: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const columnSchema = new Schema<ColumnDocument>(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    name: { type: String, required: true, trim: true },
    position: { type: String, required: true },
    category: { type: String, enum: COLUMN_CATEGORIES, required: true, default: 'todo' },
    wipLimit: { type: Number, default: null },
  },
  { timestamps: true },
);

columnSchema.index({ projectId: 1, position: 1 });

export const ColumnModel =
  (mongoose.models.Column as mongoose.Model<ColumnDocument>) ||
  mongoose.model<ColumnDocument>('Column', columnSchema);

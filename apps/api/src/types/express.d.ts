import type { Role } from '@tandem/shared';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        name: string;
      };
      workspaceId?: string;
      resolvedProjectId?: string;
      membership?: {
        id: string;
        workspaceId: string;
        userId: string;
        role: Role;
      };
      validatedQuery?: unknown;
    }
  }
}

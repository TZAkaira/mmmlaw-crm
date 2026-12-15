import { Prisma } from '@prisma/client';

interface AuthUser {
  userId: string;
  role: string;
}

/**
 * Returns role-scoped visibility filter for Case queries.
 * Case remains the central access boundary for tasks/messages in later phases.
 */
export function getCaseVisibilityWhere(user?: AuthUser): Prisma.CaseWhereInput {
  if (!user) {
    return { id: '__NO_ACCESS__' };
  }

  switch (user.role) {
    case 'ADMIN':
      return {};
    case 'MANAGER':
      return {
        AND: [
          { deletedAt: null },
          {
            OR: [
              { supervisorManagerId: user.userId },
              { createdByManagerId: user.userId },
            ],
          },
        ],
      };
    case 'EMPLOYEE':
      return {
        AND: [
          { deletedAt: null },
          {
            OR: [
              { assignedEmployeeId: user.userId },
              {
                assignedEmployees: {
                  some: { employeeId: user.userId },
                },
              },
            ],
          },
        ],
      };
    case 'CLIENT':
      return {
        AND: [
          { deletedAt: null },
          {
            clientId: user.userId,
          },
        ],
      };
    default:
      return { id: '__NO_ACCESS__' };
  }
}

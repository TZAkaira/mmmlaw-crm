import { prisma } from '../lib/prisma';

interface TeamPayload {
  managerId: string;
  name: string;
  slogan?: string;
}

const MAX_TEAMS_PER_MANAGER = 5;

/**
 * Returns manager teams ordered by creation date.
 */
export async function getManagerTeams(managerId: string) {
  return prisma.team.findMany({
    where: { managerId },
    orderBy: [{ createdAt: 'asc' }],
    include: {
      _count: {
        select: {
          employees: true,
          cases: true,
        },
      },
    },
  });
}

/**
 * Ensures manager does not exceed team cap and creates team.
 */
export async function createTeamForManager(payload: TeamPayload) {
  const { managerId, name, slogan } = payload;

  const existingCount = await prisma.team.count({ where: { managerId } });
  if (existingCount >= MAX_TEAMS_PER_MANAGER) {
    throw new Error(`Manager can have up to ${MAX_TEAMS_PER_MANAGER} teams only`);
  }

  return prisma.team.create({
    data: {
      managerId,
      name,
      slogan: slogan || null,
    },
  });
}

/**
 * Returns manager's first team or creates default "Delta Team".
 */
export async function getOrCreateDefaultTeam(managerId: string) {
  const existing = await prisma.team.findFirst({
    where: { managerId },
    orderBy: { createdAt: 'asc' },
  });

  if (existing) return existing;

  return createTeamForManager({
    managerId,
    name: 'Delta Team',
    slogan: 'Trusted. Precise. Relentless.',
  });
}

/**
 * Validates team ownership for manager-scoped APIs.
 */
export async function validateManagerOwnsTeam(
  managerId: string,
  teamId: string
) {
  const team = await prisma.team.findFirst({
    where: { id: teamId, managerId },
    select: { id: true },
  });

  if (!team) {
    throw new Error('Team does not belong to current manager');
  }

  return true;
}

/**
 * Backfill utility: attach orphan manager employees to manager default team.
 */
export async function backfillEmployeesToDefaultTeam(managerId: string) {
  const defaultTeam = await getOrCreateDefaultTeam(managerId);

  const updated = await prisma.employee.updateMany({
    where: {
      managerId,
      teamId: null,
    },
    data: {
      teamId: defaultTeam.id,
    },
  });

  return {
    teamId: defaultTeam.id,
    updatedEmployees: updated.count,
  };
}

/**
 * Backfill utility: attach orphan manager cases to manager default team.
 */
export async function backfillCasesToDefaultTeam(managerId: string) {
  const defaultTeam = await getOrCreateDefaultTeam(managerId);

  const updated = await prisma.case.updateMany({
    where: {
      supervisorManagerId: managerId,
      teamId: null,
    },
    data: {
      teamId: defaultTeam.id,
    },
  });

  return {
    teamId: defaultTeam.id,
    updatedCases: updated.count,
  };
}

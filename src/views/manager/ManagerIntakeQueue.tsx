import { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, CheckCircle, Clock, Eye, TrendingUp, Users, XCircle } from 'lucide-react';
import {
  useAcceptIntakeWithEmployeesMutation,
  useDeferIntakeMutation,
  useFormattedManagerTabIntakes,
  useManagerIntakeStats,
  useRejectIntakeMutation,
  type IntakeRequest,
  type ManagerWorkQueueTabKey,
} from '../../controllers/intakeController';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../shared/lib/useApi';
import { Button } from '../../shared/ui/button';
import { Badge } from '../../shared/ui/badge';
import { useAuth } from '@/hooks/useAuth';
import IntakeActionModal from '@/views/common/modals/IntakeActionModal';
import IntakeAcceptModal from '@/views/common/modals/IntakeAcceptModal';
import AdminIntakeDetailDrawer from '@/views/admin/AdminIntakeDetailDrawer';
import { copy } from '@/shared/copy';

const t = copy.admin.managerIntakeQueue;

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

const TAB_KEYS: ManagerWorkQueueTabKey[] = ['needs_review', 'active', 'completed', 'deferred', 'rejected', 'escalated', 'history'];
const MANAGER_QUEUE_TABS = TAB_KEYS.map((key) => ({
  key,
  label: t.tabs[key as keyof typeof t.tabs],
}));

const PERIOD_KEYS = ['all', '30d', '90d'] as const;
const STATS_PERIODS = PERIOD_KEYS.map((key) => ({
  key,
  label: t.statsPeriods[key as keyof typeof t.statsPeriods],
}));

interface ManagerOption {
  id: string;
  fullName?: string;
  name?: string;
  email?: string;
  isActive?: boolean;
  isDeleted?: boolean;
  deletedAt?: string | null;
}

type DecisionAction = 'accept' | 'reject' | 'defer';
type ActionType = 'reject' | 'defer' | null;

type ManagerQueueIntake = IntakeRequest & {
  isOverdue: boolean;
  timeRemaining: string;
  urgencyBadge: string;
  priorityColor: string;
  statusDisplay: string;
  statusColor: string;
  daysAgo: string;
};

function getEmptyMessage(tab: ManagerWorkQueueTabKey) {
  return t.emptyMessages[tab as keyof typeof t.emptyMessages] || t.emptyMessages.default;
}

function getPriorityClasses(priority: string) {
  if (priority === 'URGENT') return 'bg-[#C94D4D]/10 text-[#C94D4D]';
  if (priority === 'HIGH') return 'bg-[#E8975E]/10 text-[#E8975E]';
  if (priority === 'MEDIUM') return 'bg-[#C6A85E]/10 text-[#C6A85E]';
  return 'bg-[#2E7D5B]/10 text-[#2E7D5B]';
}

function getStatusClasses(status: string) {
  if (status === 'REJECTED') return 'bg-[#C94D4D]/10 text-[#C94D4D]';
  if (status === 'ESCALATED_TO_ADMIN') return 'bg-[#C6A85E]/10 text-[#C6A85E]';
  if (status === 'COMPLETED') return 'bg-[#2E7D5B]/10 text-[#2E7D5B]';
  return 'bg-[#0F3B2E]/10 text-[#0F3B2E]';
}

export function ManagerIntakeQueue() {
  const [activeTab, setActiveTab] = useState<ManagerWorkQueueTabKey>('needs_review');
  const [statsPeriod, setStatsPeriod] = useState<'all' | '30d' | '90d'>('all');
  const [selectedIntake, setSelectedIntake] = useState<ManagerQueueIntake | null>(null);
  const [actionType, setActionType] = useState<ActionType>(null);
  const [acceptModalOpen, setAcceptModalOpen] = useState(false);
  const [actionReason, setActionReason] = useState('');
  const [deferManagerId, setDeferManagerId] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [viewIntakeId, setViewIntakeId] = useState<string | null>(null);
  const [drawerAssignable, setDrawerAssignable] = useState(false);
  const [reviewedIntakeIds, setReviewedIntakeIds] = useState<Set<string>>(new Set());
  const { get, post } = useApi();
  const { user } = useAuth();

  const {
    data: intakes,
    isLoading,
    error,
    refetch,
  } = useFormattedManagerTabIntakes(activeTab);

  const { data: statsResponse } = useManagerIntakeStats(statsPeriod);

  const { data: managersResponse } = useQuery({
    queryKey: ['other-managers'],
    queryFn: async () => {
      try {
        return await get('/managers');
      } catch (err) {
        console.error('Failed to fetch managers:', err);
        return { data: [] };
      }
    },
    staleTime: 5 * 60 * 1000,
  });

  const rawManagers: ManagerOption[] = managersResponse?.data || [];
  const otherManagers = rawManagers.filter((manager) => {
    if (!manager?.id) return false;
    if (manager.id === user?.id) return false;
    if (manager.isDeleted || manager.deletedAt) return false;
    if (manager.isActive === false) return false;
    return true;
  });

  const {
    data: teamsResponse,
    isLoading: isLoadingTeams,
    refetch: refetchTeams,
  } = useQuery({
    queryKey: ['manager-teams'],
    queryFn: async () => {
      try {
        return await get('/managers/me/teams');
      } catch (err) {
        console.error('Failed to fetch manager teams:', err);
        return { data: [] };
      }
    },
    staleTime: 2 * 60 * 1000,
  });

  const {
    data: employeesResponse,
    isLoading: isLoadingEmployees,
    refetch: refetchEmployees,
  } = useQuery({
    queryKey: ['manager-team-employees'],
    queryFn: async () => {
      try {
        return await get('/managers/me/employees');
      } catch (err) {
        console.error('Failed to fetch manager employees:', err);
        return { data: [] };
      }
    },
    staleTime: 2 * 60 * 1000,
  });

  const managerTeams = teamsResponse?.data || [];
  const managerEmployees = employeesResponse?.data || [];

  const acceptWithEmployeesMutation = useAcceptIntakeWithEmployeesMutation(
    selectedIntake?.id || ''
  );
  const rejectMutation = useRejectIntakeMutation(selectedIntake?.id || '');
  const deferMutation = useDeferIntakeMutation(selectedIntake?.id || '');

  const handleActionClick = (intake: ManagerQueueIntake, action: DecisionAction) => {
    setSelectedIntake(intake);
    setActionReason('');
    setDeferManagerId('');

    if (action === 'accept') {
      setActionType(null);
      setAcceptModalOpen(true);
      return;
    }

    setAcceptModalOpen(false);
    setActionType(action);
  };

  const handleViewClick = (intake: ManagerQueueIntake, assignable = false) => {
    setSelectedIntake(intake);
    setViewIntakeId(intake.id);
    setDrawerAssignable(assignable);
    setReviewedIntakeIds((prev) => new Set(prev).add(intake.id));
    setDrawerOpen(true);
  };

  const handleAssignFromDrawer = () => {
    setDrawerOpen(false);
    setViewIntakeId(null);
    setDrawerAssignable(false);
    setAcceptModalOpen(true);
  };

  const handleConfirmAccept = async (
    employeeIds: string[],
    teamId?: string
  ) => {
    if (!selectedIntake) return;

    try {
      await acceptWithEmployeesMutation.mutateAsync({
        employeeIds,
        teamId,
      });

      setAcceptModalOpen(false);
      setSelectedIntake(null);
      await refetch();
    } catch (err) {
      console.error('Accept with employees failed:', err);
    }
  };

  const handleAutoCreateEmployee = async (teamId?: string) => {
    try {
      await post('/managers/me/employees/auto-create', {
        teamId,
      });

      await Promise.all([refetchEmployees(), refetchTeams()]);
    } catch (err) {
      console.error('Auto-create employee failed:', err);
    }
  };

  const handleConfirmAction = async () => {
    if (!selectedIntake) return;

    try {
      if (actionType === 'reject') {
        await rejectMutation.mutateAsync({ rejectionReason: actionReason.trim() });
      } else if (actionType === 'defer') {
        await deferMutation.mutateAsync({
          newManagerId: deferManagerId,
          deferralReason: actionReason.trim(),
        });
      }

      setSelectedIntake(null);
      setActionType(null);
      await refetch();
    } catch (err) {
      console.error('Action failed:', err);
    }
  };

  const canConfirm =
    (actionType === 'reject' && actionReason.trim().length >= 10) ||
    (actionType === 'defer' && !!deferManagerId && actionReason.trim().length >= 10);

  const stats = statsResponse?.data || {
    needsReviewCount: 0,
    convertedToCasesCount: 0,
    completedCount: 0,
    rejectedByMeCount: 0,
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-3xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-12 text-center">
        <p className="text-[#9A9A9A]">{t.loading}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-3xl border border-[#C94D4D]/30 bg-[#C94D4D]/5 p-6">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#C94D4D] mt-1" />
          <p className="text-[#C94D4D]">{t.errorLoading}</p>
        </div>
      </div>
    );
  }

  const tabIntakes = (intakes || []) as ManagerQueueIntake[];

  return (
    <div className="w-full bg-[#F7F3EE] min-h-screen p-8">
      <motion.div variants={containerVariants} initial="hidden" animate="show" className="max-w-6xl mx-auto space-y-8">
        <motion.div variants={itemVariants} className="space-y-2">
          <h1 className="text-[32px] font-medium text-[#1C1C1C]">{t.title}</h1>
          <p className="text-[14px] text-[#9A9A9A]">{t.subtitle}</p>
        </motion.div>

        <motion.div variants={itemVariants} className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {STATS_PERIODS.map((period) => (
              <button
                key={period.key}
                onClick={() => setStatsPeriod(period.key)}
                className={`px-4 py-2 rounded-full border text-[12px] font-medium transition-colors ${
                  statsPeriod === period.key
                    ? 'bg-[#0F3B2E] text-white border-[#0F3B2E]'
                    : 'bg-white text-[#5A5A5A] border-[#E8E1D8]'
                }`}
              >
                {period.label}
              </button>
            ))}
          </div>
          <p className="text-[12px] text-[#9A9A9A]">{t.statsFilterNote}</p>
        </motion.div>

        <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-white rounded-3xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] text-[#9A9A9A] mb-2">{t.stats.needsReview}</p>
                <p className="text-[28px] font-medium text-[#0F3B2E]">{stats.needsReviewCount}</p>
              </div>
              <Clock className="w-10 h-10 text-[#C6A85E]/30" />
            </div>
          </div>
          <div className="bg-white rounded-3xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] text-[#9A9A9A] mb-2">{t.stats.convertedToCases}</p>
                <p className="text-[28px] font-medium text-[#0F3B2E]">{stats.convertedToCasesCount}</p>
              </div>
              <TrendingUp className="w-10 h-10 text-[#C6A85E]/30" />
            </div>
          </div>
          <div className="bg-white rounded-3xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] text-[#9A9A9A] mb-2">{t.stats.completed}</p>
                <p className="text-[28px] font-medium text-[#2E7D5B]">{stats.completedCount}</p>
              </div>
              <CheckCircle className="w-10 h-10 text-[#2E7D5B]/30" />
            </div>
          </div>
          <div className="bg-white rounded-3xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] text-[#9A9A9A] mb-2">{t.stats.rejectedByMe}</p>
                <p className="text-[28px] font-medium text-[#C94D4D]">{stats.rejectedByMeCount}</p>
              </div>
              <XCircle className="w-10 h-10 text-[#C94D4D]/30" />
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="bg-white rounded-3xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 overflow-hidden">
          <div className="border-b border-[#E8E1D8] px-6 flex items-center gap-1 overflow-x-auto">
            {MANAGER_QUEUE_TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-3.5 text-[13px] font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'border-[#0F3B2E] text-[#0F3B2E]'
                    : 'border-transparent text-[#9A9A9A] hover:text-[#5A5A5A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {!tabIntakes.length ? (
            <div className="p-12 text-center">
              <CheckCircle className="w-16 h-16 text-[#2E7D5B]/30 mx-auto mb-4" />
              <p className="text-[#9A9A9A]">{getEmptyMessage(activeTab)}</p>
            </div>
          ) : (
            <div className="divide-y divide-[#E8E1D8]">
              {tabIntakes.map((intake) => (
                <div
                  key={intake.id}
                  className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 p-6 hover:bg-[#F7F3EE] transition-colors"
                >
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {intake.isOverdue && <AlertCircle className="w-4 h-4 text-[#C94D4D]" />}
                      <h3 className="text-[15px] font-medium text-[#1C1C1C] truncate">{intake.client.fullName}</h3>
                      <Badge className={`text-[11px] px-2.5 py-1 rounded-full ${getPriorityClasses(intake.priority)}`}>
                        {intake.priority}
                      </Badge>
                      <Badge className={`text-[11px] px-2.5 py-1 rounded-full ${getStatusClasses(intake.status)}`}>
                        {intake.statusDisplay}
                      </Badge>
                    </div>
                    <p className="text-[13px] text-[#9A9A9A]">
                      {intake.caseType} • {intake.daysAgo}
                    </p>
                    <p className="text-[13px] text-[#6F6F6F] line-clamp-2">{intake.description}</p>

                    <div className="flex flex-wrap gap-3 text-[12px] text-[#5A5A5A]">
                      <span>{t.labels.deadline}: {intake.timeRemaining}</span>
                      {intake.createdCase?.caseNumber && <span>{t.labels.case}: #{intake.createdCase.caseNumber}</span>}
                      {intake.assignedToManager?.fullName && <span>{t.labels.owner}: {intake.assignedToManager.fullName}</span>}
                      {intake.previousManager?.fullName && <span>{t.labels.previous}: {intake.previousManager.fullName}</span>}
                      {intake.reviewedByAdmin?.fullName && <span>{t.labels.admin}: {intake.reviewedByAdmin.fullName}</span>}
                      {intake.createdCase?.assignedEmployees?.length ? (
                        <span>
                          {t.labels.team}: {intake.createdCase.assignedEmployees.map((assignment) => assignment.employee.fullName).join(', ')}
                        </span>
                      ) : null}
                      {intake.deferralReason && <span>{t.labels.deferral}: {intake.deferralReason}</span>}
                      {intake.rejectionReason && <span>{t.labels.rejection}: {intake.rejectionReason}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap xl:justify-end">
                    {activeTab === 'needs_review' ? (
                      <>
                        <Button
                          onClick={() => handleViewClick(intake, true)}
                          variant="outline"
                          className="border-[#E8E1D8] text-[#0F3B2E] text-[12px] px-4 py-2 rounded-lg"
                        >
                          <Eye className="w-4 h-4 me-1.5" />
                          {t.actions.viewIntake}
                        </Button>
                        <Button
                          onClick={() => handleActionClick(intake, 'accept')}
                          disabled={!reviewedIntakeIds.has(intake.id)}
                          title={!reviewedIntakeIds.has(intake.id) ? t.actions.reviewRequired : undefined}
                          className="bg-[#2E7D5B] hover:bg-[#2E7D5B]/90 text-white text-[12px] px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#2E7D5B]"
                        >
                          {t.actions.assignTeam}
                        </Button>
                        <Button
                          onClick={() => handleActionClick(intake, 'reject')}
                          className="bg-[#C94D4D] hover:bg-[#C94D4D]/90 text-white text-[12px] px-4 py-2 rounded-lg transition-colors"
                        >
                          {t.actions.reject}
                        </Button>
                        <Button
                          onClick={() => handleActionClick(intake, 'defer')}
                          className="bg-[#C6A85E] hover:bg-[#C6A85E]/90 text-white text-[12px] px-4 py-2 rounded-lg transition-colors"
                        >
                          {t.actions.defer}
                        </Button>
                        {!reviewedIntakeIds.has(intake.id) && (
                          <p className="basis-full text-[11px] text-[#9A9A9A] xl:text-end">
                            {t.actions.reviewRequired}
                          </p>
                        )}
                      </>
                    ) : (
                      <Button
                        onClick={() => handleViewClick(intake)}
                        variant="outline"
                        className="border-[#E8E1D8] text-[#0F3B2E] text-[12px] px-4 py-2 rounded-lg"
                      >
                        <Eye className="w-4 h-4 me-1.5" />
                        {t.actions.viewIntake}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      </motion.div>

      <IntakeActionModal
        isOpen={!!actionType}
        onClose={() => setActionType(null)}
        selectedIntake={selectedIntake}
        actionType={actionType}
        actionReason={actionReason}
        setActionReason={setActionReason}
        deferManagerId={deferManagerId}
        setDeferManagerId={setDeferManagerId}
        otherManagers={otherManagers}
        canConfirm={canConfirm}
        onConfirm={handleConfirmAction}
        isLoading={rejectMutation.isPending || deferMutation.isPending}
      />

      <IntakeAcceptModal
        isOpen={acceptModalOpen}
        onClose={() => {
          setAcceptModalOpen(false);
          setSelectedIntake(null);
        }}
        onConfirm={handleConfirmAccept}
        availableEmployees={managerEmployees}
        availableTeams={managerTeams}
        isLoading={acceptWithEmployeesMutation.isPending}
        isLoadingEmployees={isLoadingEmployees}
        isLoadingTeams={isLoadingTeams}
        onAutoCreateEmployee={handleAutoCreateEmployee}
      />

      <AdminIntakeDetailDrawer
        intakeId={viewIntakeId}
        isOpen={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setViewIntakeId(null);
          setDrawerAssignable(false);
        }}
        mode="manager"
        onAssign={drawerAssignable ? handleAssignFromDrawer : undefined}
      />
    </div>
  );
}

export default ManagerIntakeQueue;

import { tr } from '@/shared/copy';
import { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, CheckCircle, Clock, Eye, TrendingUp, Users, Briefcase } from 'lucide-react';
import {
  useFormattedAdminPendingIntakes,
  useFormattedAdminAllIntakes,
  useAdminAssignIntakeMutation,
  intakeQueryKeys,
} from '../../controllers/intakeController';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../../shared/lib/useApi';
import { Button } from '../../shared/ui/button';
import { IntakeStatusBadge } from '@/app/components/ui/IntakeStatusBadge';
import AssignIntakeModal from '@/views/common/modals/AssignIntakeModal';
import AdminIntakeDetailDrawer from './AdminIntakeDetailDrawer';
import { copy } from '@/shared/copy';

const t = copy.admin.intakeManagement;

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

const TAB_KEYS = ['pending', 'assigned', 'in_progress', 'completed', 'rejected', 'all'] as const;
const TABS = TAB_KEYS.map((key) => ({
  key,
  label: t.tabs[key as keyof typeof t.tabs],
}));

type TabKey = (typeof TABS)[number]['key'];

interface FormattedIntake {
  id: string;
  clientId: string;
  caseType: string;
  description: string;
  priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
  status: string;
  createdAt: string;
  reviewDeadline: string;
  client: {
    id: string;
    email: string;
    fullName: string;
    phone?: string;
  };
  assignedToManager?: {
    id: string;
    email: string;
    fullName: string;
  };
  createdCase?: {
    id: string;
    caseNumber: string;
    status: string;
    assignedEmployees?: Array<{
      role: string;
      employee: { id: string; fullName: string; email: string };
    }>;
  };
  isOverdue: boolean;
  timeRemaining: string;
  priorityColor: string;
  statusDisplay: string;
  statusColor: string;
  daysAgo: string;
}

export function AdminIntakeManagement() {
  const [activeTab, setActiveTab] = useState<TabKey>('pending');
  const [selectedIntake, setSelectedIntake] = useState<FormattedIntake | null>(null);
  const [assignDialog, setAssignDialog] = useState(false);
  const [selectedManager, setSelectedManager] = useState('');
  const [assignError, setAssignError] = useState('');
  const [viewIntakeId, setViewIntakeId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { get } = useApi();
  const qc = useQueryClient();

  // Pending intakes (for stats)
  const { data: pendingIntakes } = useFormattedAdminPendingIntakes();

  // Tab-filtered intakes
  const {
    data: intakes,
    isLoading,
    error,
    refetch,
  } = useFormattedAdminAllIntakes(activeTab);

  // Managers for assignment
  const { data: managersResponse } = useQuery({
    queryKey: ['managers'],
    queryFn: async () => {
      try {
        return await get('/managers');
      } catch {
        return { data: [] };
      }
    },
    staleTime: 5 * 60 * 1000,
  });
  const managers = managersResponse?.data || [];

  const assignMutation = useAdminAssignIntakeMutation(selectedIntake?.id || '');

  const handleAssignClick = (intake: FormattedIntake) => {
    setSelectedIntake(intake);
    setAssignDialog(true);
    setAssignError('');
  };

  const handleAssignConfirm = async () => {
    if (!selectedIntake || !selectedManager) return;
    try {
      await assignMutation.mutateAsync({ managerId: selectedManager });
      setAssignDialog(false);
      setSelectedIntake(null);
      setSelectedManager('');
      setAssignError('');
      refetch();
    } catch (err: any) {
      setAssignError(err?.response?.data?.message || err?.message || tr('Failed to assign intake', 'تعذّر إسناد الطلب'));
    }
  };

  const handleViewHover = (intakeId: string) => {
    qc.prefetchQuery({
      queryKey: intakeQueryKeys.detail(intakeId),
      queryFn: () => get(`/intakes/${intakeId}`),
      staleTime: 2 * 60 * 1000,
    });
  };

  const handleViewClick = (intake: FormattedIntake) => {
    setViewIntakeId(intake.id);
    setDrawerOpen(true);
  };

  const handleAssignFromDrawer = (intakeId: string) => {
    setDrawerOpen(false);
    const intake = intakes?.find((i: FormattedIntake) => i.id === intakeId);
    if (intake) {
      setTimeout(() => handleAssignClick(intake), 150);
    }
  };

  // Stats
  const pendingCount = pendingIntakes?.length || 0;
  const overdueCount = pendingIntakes?.filter((i: FormattedIntake) => i.isOverdue).length || 0;
  const highPriorityCount = pendingIntakes?.filter(
    (i: FormattedIntake) => i.priority === 'HIGH' || i.priority === 'URGENT'
  ).length || 0;

  return (
    <div className="w-full bg-[#F7F3EE] min-h-screen p-8">
      <motion.div variants={containerVariants} initial="hidden" animate="show" className="max-w-6xl mx-auto space-y-8">

        {/* Stats Cards */}
        <motion.div variants={itemVariants} className="grid grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] text-[#9A9A9A] mb-2">{t.stats.pendingReview}</p>
                <p className="text-[28px] font-medium text-[#0F3B2E]">{pendingCount}</p>
              </div>
              <Clock className="w-10 h-10 text-[#C6A85E]/30" />
            </div>
          </div>
          <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#C94D4D]/20 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] text-[#C94D4D] mb-2">{t.stats.overdue}</p>
                <p className="text-[28px] font-medium text-[#C94D4D]">{overdueCount}</p>
              </div>
              <AlertCircle className="w-10 h-10 text-[#C94D4D]/30" />
            </div>
          </div>
          <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#C6A85E]/20 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] text-[#C6A85E] mb-2">{t.stats.highPriority}</p>
                <p className="text-[28px] font-medium text-[#C6A85E]">{highPriorityCount}</p>
              </div>
              <TrendingUp className="w-10 h-10 text-[#C6A85E]/30" />
            </div>
          </div>
        </motion.div>

        {/* Tab Bar + Intake List */}
        <motion.div variants={itemVariants} className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 overflow-hidden">
          {/* Tabs */}
          <div className="border-b border-[#E8E1D8] px-6 flex items-center gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-3.5 text-[13px] font-medium border-b-2 transition-colors ${
                  activeTab === tab.key
                    ? 'border-[#0F3B2E] text-[#0F3B2E]'
                    : 'border-transparent text-[#9A9A9A] hover:text-[#5A5A5A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Loading */}
          {isLoading && (
            <div className="flex items-center justify-center p-12">
              <p className="text-[#9A9A9A]">{t.loading}</p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="p-6">
              <div className="rounded-xl border border-[#C94D4D]/30 bg-[#C94D4D]/5 p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-[#C94D4D] mt-0.5" />
                <p className="text-[#C94D4D] text-[13px]">{t.errorLoading}</p>
              </div>
            </div>
          )}

          {/* Empty */}
          {!isLoading && !error && (!intakes || intakes.length === 0) && (
            <div className="p-12 text-center">
              <CheckCircle className="w-16 h-16 text-[#2E7D5B]/30 mx-auto mb-4" />
              <p className="text-[#9A9A9A]">{t.emptyState}</p>
            </div>
          )}

          {/* Intake List */}
          {!isLoading && !error && intakes && intakes.length > 0 && (
            <div className="divide-y divide-[#E8E1D8]">
              {intakes.map((intake: FormattedIntake) => (
                <div
                  key={intake.id}
                  className="flex items-center justify-between p-5 hover:bg-[#F7F3EE] transition-colors"
                >
                  {/* Client & Case Info */}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[15px] font-medium text-[#1C1C1C] truncate">
                      {intake.client.fullName}
                    </h3>
                    <p className="text-[13px] text-[#9A9A9A] mt-0.5">
                      {intake.caseType} · {intake.daysAgo}
                    </p>
                    {/* Manager name for assigned+ */}
                    {intake.assignedToManager && activeTab !== 'pending' && (
                      <p className="text-[12px] text-[#5A5A5A] mt-1 flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {t.manager}: {intake.assignedToManager.fullName}
                      </p>
                    )}
                    {/* Assigned employees + case number for in_progress/completed */}
                    {intake.createdCase && (activeTab === 'in_progress' || activeTab === 'completed' || activeTab === 'all') && (
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-[12px] text-[#0F3B2E] font-medium flex items-center gap-1">
                          <Briefcase className="w-3 h-3" />
                          #{intake.createdCase.caseNumber}
                        </span>
                        {intake.createdCase.assignedEmployees && intake.createdCase.assignedEmployees.length > 0 && (
                          <div className="flex items-center gap-1">
                            {intake.createdCase.assignedEmployees.map((ae) => (
                              <span
                                key={ae.employee.id}
                                className="text-[11px] bg-[#0F3B2E]/8 text-[#0F3B2E] px-2 py-0.5 rounded-full"
                              >
                                {ae.employee.fullName}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Priority, Status & Time */}
                  <div className="flex items-center gap-2 mx-4 shrink-0">
                    <span
                      className={`text-[12px] px-2.5 py-1 rounded-full font-medium ${
                        intake.priority === 'URGENT'
                          ? 'bg-[#C94D4D]/10 text-[#C94D4D]'
                          : intake.priority === 'HIGH'
                            ? 'bg-[#E8975E]/10 text-[#E8975E]'
                            : intake.priority === 'MEDIUM'
                              ? 'bg-[#C6A85E]/10 text-[#C6A85E]'
                              : 'bg-[#2E7D5B]/10 text-[#2E7D5B]'
                      }`}
                    >
                      {intake.priority}
                    </span>
                    <IntakeStatusBadge status={intake.status as any} size="sm" />
                    {activeTab === 'pending' && (
                      <span
                        className={`text-[12px] px-2.5 py-1 rounded-full ${
                          intake.isOverdue
                            ? 'bg-[#C94D4D]/10 text-[#C94D4D]'
                            : 'bg-[#2E7D5B]/10 text-[#2E7D5B]'
                        }`}
                      >
                        {intake.timeRemaining}
                      </span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      onMouseEnter={() => handleViewHover(intake.id)}
                      onClick={() => handleViewClick(intake)}
                      variant="outline"
                      className="border-[#E8E1D8] text-[#5A5A5A] hover:bg-[#F7F3EE] hover:text-[#0F3B2E] text-[13px] px-4 py-2 rounded-lg"
                    >
                      <Eye className="w-4 h-4 me-1.5" />
                      {t.viewButton}
                    </Button>
                    {activeTab === 'pending' && (
                      <Button
                        onClick={() => handleAssignClick(intake)}
                        className="bg-[#0F3B2E] hover:bg-[#0F3B2E]/90 text-white text-[13px] px-5 py-2 rounded-lg"
                      >
                        {t.assignButton}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      </motion.div>

      {/* Assign Modal */}
      <AssignIntakeModal
        isOpen={assignDialog}
        onClose={() => setAssignDialog(false)}
        selectedIntake={selectedIntake}
        selectedManager={selectedManager}
        setSelectedManager={setSelectedManager}
        managers={managers}
        onConfirm={handleAssignConfirm}
        error={assignError}
        isLoading={assignMutation.isPending}
      />

      {/* View Intake Drawer */}
      <AdminIntakeDetailDrawer
        intakeId={viewIntakeId}
        isOpen={drawerOpen}
        onClose={() => { setDrawerOpen(false); setViewIntakeId(null); }}
        onAssign={handleAssignFromDrawer}
      />
    </div>
  );
}

export default AdminIntakeManagement;

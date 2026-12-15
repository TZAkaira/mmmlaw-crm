import { tr } from '@/shared/copy';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
} from '@/shared/ui/sheet';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';
import { useGetIntakeById } from '../../controllers/intakeController';
import type { IntakeRequest } from '@/shared/hooks/useIntakeQueries';
import {
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  User,
  Users,
  AlertTriangle,
} from 'lucide-react';
import { useState } from 'react';
import { copy } from '@/shared/copy';
import { IntakeDocumentsList } from '@/views/common/documents/IntakeDocumentsList';
import { enumLabel } from '@/shared/lib/enumLabel';

const t = copy.admin.intakeDetailDrawer;
const isRTL = copy.direction === 'rtl';

interface AdminIntakeDetailDrawerProps {
  intakeId: string | null;
  isOpen: boolean;
  onClose: () => void;
  mode?: 'admin' | 'manager';
  onAssign?: (intakeId: string) => void;
}

interface LifecycleEventItem {
  id: string;
  eventType: string;
  occurredAt: string;
  metadata?: string | null;
  performedBy?: { id: string; fullName: string } | null;
}

const priorityConfig: Record<string, { labelKey: keyof typeof t.priority; color: string }> = {
  URGENT: { labelKey: 'urgent', color: 'bg-[#C94D4D]/10 text-[#C94D4D] border-[#C94D4D]/20' },
  HIGH: { labelKey: 'high', color: 'bg-[#E8975E]/10 text-[#E8975E] border-[#E8975E]/20' },
  MEDIUM: { labelKey: 'medium', color: 'bg-[#C6A85E]/10 text-[#C6A85E] border-[#C6A85E]/20' },
  LOW: { labelKey: 'low', color: 'bg-[#2E7D5B]/10 text-[#2E7D5B] border-[#2E7D5B]/20' },
};

const LIFECYCLE_STEP_KEYS = [
  { key: 'INTAKE_SUBMITTED', labelKey: 'submitted' },
  { key: 'ASSIGNED_TO_MANAGER', labelKey: 'assigned' },
  { key: 'MANAGER_ACCEPTED', labelKey: 'accepted' },
  { key: 'CASE_CREATED', labelKey: 'caseCreated' },
  { key: 'CASE_IN_PROGRESS', labelKey: 'inProgress' },
  { key: 'CASE_COMPLETED', labelKey: 'completed' },
] as const;

function DrawerSkeleton() {
  return (
    <div className="flex flex-col h-full">
      <div className="bg-[#0F3B2E] p-6 space-y-3">
        <Skeleton className="h-3 w-24 bg-white/20" />
        <Skeleton className="h-6 w-48 bg-white/20" />
        <div className="flex gap-2">
          <Skeleton className="h-6 w-20 bg-white/20 rounded-full" />
          <Skeleton className="h-6 w-20 bg-white/20 rounded-full" />
        </div>
      </div>
      <div className="p-6 space-y-6">
        <div className="bg-[#F7F3EE] rounded-xl p-4 space-y-3">
          <Skeleton className="h-4 w-32 bg-[#E8E1D8]" />
          <Skeleton className="h-4 w-48 bg-[#E8E1D8]" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3 w-20 bg-[#E8E1D8]" />
          <Skeleton className="h-20 w-full bg-[#E8E1D8]" />
        </div>
      </div>
    </div>
  );
}

function LifecycleStepper({ events }: { events: Array<{ eventType: string; occurredAt: string }> }) {
  const completedTypes = new Set(events.map((e) => e.eventType));

  const isRejected = completedTypes.has('MANAGER_REJECTED');

  let currentIndex = -1;
  for (let i = LIFECYCLE_STEP_KEYS.length - 1; i >= 0; i--) {
    if (completedTypes.has(LIFECYCLE_STEP_KEYS[i].key)) {
      currentIndex = i;
      break;
    }
  }

  return (
    <div className="flex items-center gap-0 w-full">
      {LIFECYCLE_STEP_KEYS.map((step, i) => {
        const isCompleted = i <= currentIndex;
        const isCurrent = i === currentIndex;

        return (
          <div key={step.key} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                  isRejected && i > currentIndex
                    ? 'bg-[#E8E1D8] text-[#9A9A9A]'
                    : isCompleted
                      ? 'bg-[#2E7D5B] text-white'
                      : isCurrent
                        ? 'bg-[#C6A85E] text-white'
                        : 'bg-[#E8E1D8] text-[#9A9A9A]'
                }`}
              >
                {isCompleted ? <Check className="w-3 h-3" /> : i + 1}
              </div>
              <span
                className={`text-[9px] mt-1 text-center leading-tight w-14 ${
                  isCompleted ? 'text-[#2E7D5B] font-medium' : 'text-[#9A9A9A]'
                }`}
              >
                {t.lifecycle[step.labelKey as keyof typeof t.lifecycle]}
              </span>
            </div>
            {i < LIFECYCLE_STEP_KEYS.length - 1 && (
              <div
                className={`h-px flex-1 mx-1 ${
                  i < currentIndex ? 'bg-[#2E7D5B]' : 'bg-[#E8E1D8]'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function parseLifecycleMetadata(metadata?: string | null) {
  if (!metadata) return {};
  try {
    return JSON.parse(metadata) as Record<string, string>;
  } catch {
    return {};
  }
}

function buildAssignmentTimeline(intake: IntakeRequest | undefined) {
  if (!intake?.lifecycleEvents) return [];

  return intake.lifecycleEvents
    .filter((event) => event.eventType === 'ASSIGNED_TO_MANAGER')
    .map((event) => {
      const metadata = parseLifecycleMetadata(event.metadata);
      return {
        id: event.id,
        occurredAt: event.occurredAt,
        managerName:
          metadata.managerName ||
          metadata.managerEmail ||
          intake.assignedToManager?.fullName ||
          tr('Manager', 'مدير'),
        assignedBy: event.performedBy?.fullName || tr('System', 'النظام'),
        note:
          metadata.deferralReason
            ? `${t.deferralReason}: ${metadata.deferralReason}`
            : undefined,
      };
    });
}

export default function AdminIntakeDetailDrawer({
  intakeId,
  isOpen,
  onClose,
  mode = 'admin',
  onAssign,
}: AdminIntakeDetailDrawerProps) {
  const navigate = useNavigate();
  const { data: response, isLoading, error, refetch } = useGetIntakeById(intakeId);
  const intake = response?.data as IntakeRequest | undefined;
  const [snapshotOpen, setSnapshotOpen] = useState(false);

  const isOverdue = intake ? new Date(intake.reviewDeadline) < new Date() : false;
  const priority = intake ? priorityConfig[intake.priority] || priorityConfig.MEDIUM : null;

  const snapshot = useMemo(() => {
    if (!intake?.submissionSnapshot) return null;
    try {
      return JSON.parse(intake.submissionSnapshot);
    } catch {
      return null;
    }
  }, [intake?.submissionSnapshot]);

  const lifecycleEvents = intake?.lifecycleEvents || [];
  const assignedEmployees = intake?.createdCase?.assignedEmployees || [];
  const assignmentTimeline = useMemo(() => buildAssignmentTimeline(intake), [intake]);

  const showAssignButton =
    mode === 'admin' && intake?.status === 'SUBMITTED' && typeof onAssign === 'function';
  const showManagerAssignButton = mode === 'manager' && typeof onAssign === 'function';
  const showViewCaseButton =
    !!intake?.createdCase &&
    (intake.status === 'ACCEPTED' || intake.status === 'IN_PROGRESS' || intake.status === 'COMPLETED');
  const viewCaseHref =
    mode === 'manager' ? `/manager/cases/${intake?.createdCase?.id}` : `/dashboard/cases/${intake?.createdCase?.id}`;

  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  return (
    <Sheet open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side={isRTL ? 'left' : 'right'}
        className={`w-full sm:max-w-lg p-0 flex flex-col bg-white ${isRTL ? 'border-r' : 'border-l'} border-[#E8E1D8]/60 [&>[data-slot=sheet-close]]:top-5 ${isRTL ? '[&>[data-slot=sheet-close]]:left-5' : '[&>[data-slot=sheet-close]]:right-5'} [&>[data-slot=sheet-close]]:text-white [&>[data-slot=sheet-close]]:opacity-90 [&>[data-slot=sheet-close]]:hover:opacity-100`}
      >
        {isLoading && <DrawerSkeleton />}

        {error && (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-[#C94D4D]/10 flex items-center justify-center mb-4">
              <AlertCircle className="w-6 h-6 text-[#C94D4D]" />
            </div>
            <p className="text-[15px] font-medium text-[#1C1C1C] mb-1">{t.errorTitle}</p>
            <p className="text-[13px] text-[#9A9A9A] mb-4">{t.errorDesc}</p>
            <Button
              onClick={() => refetch()}
              variant="outline"
              className="border-[#E8E1D8] text-[#5A5A5A] text-[13px]"
            >
              <RefreshCw className="w-4 h-4 me-1.5" />
              {t.retryButton}
            </Button>
          </div>
        )}

        {!isLoading && !error && intake && (
          <>
            {/* Hero Header */}
            <SheetHeader className="bg-gradient-to-br from-[#0F3B2E] to-[#0F3B2E]/90 p-6 space-y-3 rounded-none">
              <SheetDescription className="text-[#C6A85E] text-[11px] uppercase tracking-[0.15em] font-semibold m-0">
                {intake.caseType}
              </SheetDescription>
              <SheetTitle className="text-xl font-semibold text-white m-0">
                {intake.client.fullName}
              </SheetTitle>
              <p className="text-[12px] text-white/50 font-mono">
                #{intake.id.substring(0, 8)}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {priority && (
                  <span className={`inline-flex items-center text-[11px] font-medium px-2.5 py-1 rounded-full border ${priority.color}`}>
                    {t.priority[priority.labelKey]} {t.priorityLabel}
                  </span>
                )}
                <span
                  className={`inline-flex items-center text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                    isOverdue
                      ? 'bg-[#C94D4D]/15 text-[#ff8a8a] border-[#C94D4D]/30'
                      : 'bg-white/10 text-white/80 border-white/20'
                  }`}
                >
                  <Clock className="w-3 h-3 me-1" />
                  {isOverdue ? t.overdueLabel : `${t.dueLabel} ${new Date(intake.reviewDeadline).toLocaleDateString()}`}
                </span>
              </div>
            </SheetHeader>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">

              {/* Lifecycle Stepper */}
              {lifecycleEvents.length > 0 && (
                <section>
                  <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3">
                    {t.lifecycle.title}
                  </h3>
                  <div className="bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] p-4">
                    <LifecycleStepper events={lifecycleEvents} />
                  </div>
                </section>
              )}

              {/* Escalation Banner */}
              {intake.escalatedToAdminAt && (
                <div className="flex items-start gap-3 bg-[#C6A85E]/10 border border-[#C6A85E]/30 rounded-xl p-4">
                  <AlertTriangle className="w-5 h-5 text-[#C6A85E] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[13px] font-medium text-[#C6A85E]">{t.escalatedToAdmin}</p>
                    <p className="text-[12px] text-[#C6A85E]/70">
                      {t.escalatedOn} {new Date(intake.escalatedToAdminAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              )}

              {/* Client Information */}
              <section>
                <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3">
                  {t.clientInfo}
                </h3>
                <div className="bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#0F3B2E]/10 flex items-center justify-center">
                      <User className="w-4 h-4 text-[#0F3B2E]" />
                    </div>
                    <p className="text-[13px] font-medium text-[#1C1C1C]">{intake.client.fullName}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#0F3B2E]/10 flex items-center justify-center">
                      <Mail className="w-4 h-4 text-[#0F3B2E]" />
                    </div>
                    <p className="text-[13px] text-[#5A5A5A]">{intake.client.email}</p>
                  </div>
                  {intake.client.phone && (
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#0F3B2E]/10 flex items-center justify-center">
                        <Phone className="w-4 h-4 text-[#0F3B2E]" />
                      </div>
                      <p className="text-[13px] text-[#5A5A5A]">{intake.client.phone}</p>
                    </div>
                  )}
                </div>
              </section>

              {/* Case Details */}
              <section>
                <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3">
                  {t.caseDetails}
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#9A9A9A]" />
                    <span className="text-[13px] text-[#5A5A5A]">{t.typeLabel}:</span>
                    <span className="text-[13px] font-medium text-[#1C1C1C]">{intake.caseType}</span>
                  </div>
                  {intake.preferredArea && (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#9A9A9A]" />
                      <span className="text-[13px] text-[#5A5A5A]">{t.areaLabel}:</span>
                      <span className="text-[13px] font-medium text-[#1C1C1C]">{intake.preferredArea}</span>
                    </div>
                  )}
                </div>
              </section>

              {/* Description */}
              <section>
                <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3">
                  {t.description}
                </h3>
                <div className={`bg-[#0F3B2E]/5 ${isRTL ? 'border-r-4 rounded-l-lg' : 'border-l-4 rounded-r-lg'} border-[#C6A85E] p-4 max-h-[200px] overflow-y-auto`}>
                  <p className="text-[13px] text-[#1C1C1C] leading-relaxed whitespace-pre-wrap">
                    {intake.description}
                  </p>
                </div>
              </section>

              {/* Attached Documents (visible before case conversion) */}
              <section>
                <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3">
                  {isRTL ? 'المستندات المرفقة' : 'Attached Documents'}
                </h3>
                <IntakeDocumentsList intakeRequestId={intake.id} />
              </section>

              {/* Assignment Timeline */}
              {(mode === 'manager' || assignmentTimeline.length > 0) && (
                <section>
                  <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3">
                    {t.assignmentTimeline}
                  </h3>
                  <div className="rounded-xl border border-[#E8E1D8] bg-[#F7F3EE] p-4 space-y-3">
                    {assignmentTimeline.length > 0 ? (
                      assignmentTimeline.map((entry) => (
                        <div key={entry.id} className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[13px] font-medium text-[#1C1C1C]">{entry.managerName}</p>
                            <p className="text-[12px] text-[#6F6F6F]">
                              {t.assignedBy} {entry.assignedBy}
                            </p>
                            {entry.note && (
                              <p className="text-[12px] text-[#9A9A9A] mt-1">{entry.note}</p>
                            )}
                          </div>
                          <p className="text-[11px] text-[#9A9A9A] whitespace-nowrap">
                            {new Date(entry.occurredAt).toLocaleDateString()}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-[13px] text-[#9A9A9A]">{t.noAssignmentHistory}</p>
                    )}
                  </div>
                </section>
              )}

              {/* Reviewed By Admin */}
              {intake.reviewedByAdmin && (
                <section>
                  <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3">
                    {t.reviewedByAdmin}
                  </h3>
                  <div className="rounded-xl border border-[#E8E1D8] bg-white p-4">
                    <p className="text-[13px] font-medium text-[#1C1C1C]">
                      {intake.reviewedByAdmin.fullName}
                    </p>
                    <p className="text-[12px] text-[#9A9A9A]">{intake.reviewedByAdmin.email}</p>
                  </div>
                </section>
              )}

              {/* Assigned Team */}
              {assignedEmployees.length > 0 && (
                <section>
                  <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3">
                    {t.assignedTeam}
                  </h3>
                  <div className="bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] p-4 space-y-2">
                    {assignedEmployees.map((ae) => (
                      <div key={ae.employee.id} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-[#0F3B2E]/10 flex items-center justify-center">
                            <Users className="w-3.5 h-3.5 text-[#0F3B2E]" />
                          </div>
                          <div>
                            <p className="text-[13px] font-medium text-[#1C1C1C]">{ae.employee.fullName}</p>
                            <p className="text-[11px] text-[#9A9A9A]">{ae.employee.email}</p>
                          </div>
                        </div>
                        <span className="text-[11px] bg-[#C6A85E]/10 text-[#C6A85E] px-2 py-0.5 rounded-full">
                          {enumLabel('caseRole', ae.role)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Timeline */}
              <section>
                <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3">
                  {t.timeline}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white border border-[#E8E1D8] rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1">
                      <Calendar className="w-3.5 h-3.5 text-[#9A9A9A]" />
                      <span className="text-[11px] text-[#9A9A9A]">{t.submittedLabel}</span>
                    </div>
                    <p className="text-[13px] font-medium text-[#1C1C1C]">
                      {new Date(intake.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className={`bg-white border rounded-lg p-3 ${isOverdue ? 'border-[#C94D4D]/40' : 'border-[#E8E1D8]'}`}>
                    <div className="flex items-center gap-1.5 mb-1">
                      <Clock className="w-3.5 h-3.5 text-[#9A9A9A]" />
                      <span className="text-[11px] text-[#9A9A9A]">{t.deadlineLabel}</span>
                    </div>
                    <p className={`text-[13px] font-medium ${isOverdue ? 'text-[#C94D4D]' : 'text-[#1C1C1C]'}`}>
                      {new Date(intake.reviewDeadline).toLocaleString()}
                      {isOverdue && <span className="ms-1 text-[11px]">{t.overdueLabel}</span>}
                    </p>
                  </div>
                  {intake.assignedToManager && (
                    <div className="bg-white border border-[#E8E1D8] rounded-lg p-3">
                      <div className="flex items-center gap-1.5 mb-1">
                        <User className="w-3.5 h-3.5 text-[#9A9A9A]" />
                        <span className="text-[11px] text-[#9A9A9A]">{t.assignedToLabel}</span>
                      </div>
                      <p className="text-[13px] font-medium text-[#1C1C1C]">
                        {intake.assignedToManager.fullName}
                      </p>
                    </div>
                  )}
                  {intake.acceptedAt && (
                    <div className="bg-white border border-[#E8E1D8] rounded-lg p-3">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Calendar className="w-3.5 h-3.5 text-[#9A9A9A]" />
                        <span className="text-[11px] text-[#9A9A9A]">{t.acceptedLabel}</span>
                      </div>
                      <p className="text-[13px] font-medium text-[#2E7D5B]">
                        {new Date(intake.acceptedAt).toLocaleString()}
                      </p>
                    </div>
                  )}
                </div>
              </section>

              {/* Rejection Reason */}
              {intake.rejectionReason && (
                <div className="bg-[#C94D4D]/5 border border-[#C94D4D]/20 rounded-xl p-4">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[#C94D4D] mb-2">
                    {t.rejectionReason}
                  </p>
                  <p className="text-[13px] text-[#C94D4D]/80">{intake.rejectionReason}</p>
                </div>
              )}

              {/* Deferral Reason */}
              {intake.deferralReason && (
                <div className="bg-[#C6A85E]/5 border border-[#C6A85E]/20 rounded-xl p-4">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[#C6A85E] mb-2">
                    {t.deferralReason}
                  </p>
                  <p className="text-[13px] text-[#C6A85E]/80">{intake.deferralReason}</p>
                </div>
              )}

              {/* Created Case */}
              {intake.createdCase && (
                <div className="bg-[#2E7D5B]/5 border border-[#2E7D5B]/20 rounded-xl p-4">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[#2E7D5B] mb-2">
                    {t.caseCreatedLabel}
                  </p>
                  <p className="text-[13px] text-[#2E7D5B]">
                    Case #{intake.createdCase.caseNumber} — {intake.createdCase.status}
                  </p>
                </div>
              )}

              {/* Submission Snapshot */}
              {snapshot && (
                <section>
                  <button
                    onClick={() => setSnapshotOpen(!snapshotOpen)}
                    className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3 hover:text-[#5A5A5A] transition-colors"
                  >
                    {t.originalSubmission}
                    {snapshotOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                  {snapshotOpen && (
                    <div className="bg-[#F7F3EE] rounded-xl border border-dashed border-[#E8E1D8] p-4 space-y-2">
                      {Object.entries(snapshot).map(([key, value]) => (
                        <div key={key} className="flex items-start gap-2">
                          <span className="text-[11px] text-[#9A9A9A] capitalize min-w-[80px]">{key}:</span>
                          <span className="text-[12px] text-[#1C1C1C]">{String(value)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Audit Trail */}
              {intake.auditLog && intake.auditLog.length > 0 && (
                <section>
                  <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-3">
                    {t.auditTrail}
                  </h3>
                  <div className="space-y-0">
                    {intake.auditLog.map((log, index) => (
                      <div key={log.id} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                              index === 0 ? 'bg-[#C6A85E]' : 'bg-[#E8E1D8]'
                            }`}
                          />
                          {index < intake.auditLog!.length - 1 && (
                            <div className="w-px flex-1 bg-[#E8E1D8] my-1" />
                          )}
                        </div>
                        <div className="pb-4">
                          <p className="text-[13px] font-medium text-[#1C1C1C]">{log.action}</p>
                          <p className="text-[11px] text-[#9A9A9A]">
                            {log.performedBy?.fullName || tr('System', 'النظام')} &middot;{' '}
                            {new Date(log.timestamp).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Conditional Footer */}
            <SheetFooter className="border-t border-[#E8E1D8] p-4 flex-row gap-3">
              <Button
                onClick={onClose}
                variant="outline"
                className="flex-1 border-[#E8E1D8] text-[#5A5A5A] hover:bg-[#F7F3EE] text-[13px]"
              >
                {t.closeButton}
              </Button>
              {showAssignButton && (
                <Button
                  onClick={() => onAssign?.(intake.id)}
                  className="flex-1 bg-[#0F3B2E] hover:bg-[#0F3B2E]/90 text-white text-[13px]"
                >
                  {t.assignIntakeButton}
                  <ArrowIcon className="w-4 h-4 ms-1.5" />
                </Button>
              )}
              {showManagerAssignButton && (
                <Button
                  onClick={() => onAssign?.(intake.id)}
                  className="flex-1 bg-[#0F3B2E] hover:bg-[#0F3B2E]/90 text-white text-[13px]"
                >
                  {t.assignTeamButton}
                  <ArrowIcon className="w-4 h-4 ms-1.5" />
                </Button>
              )}
              {showViewCaseButton && intake.createdCase && (
                <Button
                  onClick={() => {
                    onClose();
                    navigate(viewCaseHref);
                  }}
                  className="flex-1 bg-[#0F3B2E] hover:bg-[#0F3B2E]/90 text-white text-[13px]"
                >
                  {t.viewCaseButton}
                  <ExternalLink className="w-4 h-4 ms-1.5" />
                </Button>
              )}
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

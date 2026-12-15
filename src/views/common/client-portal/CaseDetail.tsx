import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, User, Calendar, Clock, FileText, Download, CheckCircle2, Circle, MessageCircle } from 'lucide-react';
import { Badge, cn } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { CaseDocumentsSection } from '../documents/CaseDocumentsSection';

const statusVariants: Record<string, 'success' | 'warning' | 'default' | 'neutral'> = {
  active: 'success',
  review: 'default',
  completed: 'neutral',
};

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
};

interface PortalCaseDetailResponse {
  id: string;
  caseNumber: string;
  title?: string | null;
  type?: string | null;
  status: string;
  description?: string | null;
  openDate?: string;
  estimatedConclusion?: string | null;
  progressPercentage?: number;
  assignedEmployee?: {
    user?: {
      fullName?: string | null;
    };
  } | null;
  supervisorManager?: {
    user?: {
      fullName?: string | null;
    };
  } | null;
  timeline?: Array<{
    id: string;
    eventType?: string;
    description: string;
    timestamp: string;
  }>;
  documents?: Array<{
    id: string;
    fileName: string;
    fileType?: string | null;
    fileSize?: number | null;
    uploadedDate: string;
  }>;
}

function normalizeStatus(status: string): keyof typeof statusVariants {
  switch (status) {
    case 'ACTIVE':
      return 'active';
    case 'CLOSED':
      return 'completed';
    case 'UNDER_REVIEW':
    case 'PENDING':
    case 'DELAYED':
    default:
      return 'review';
  }
}

function progressFromStatus(_status: keyof typeof statusVariants, value?: number): number {
  // Progress is derived server-side (real task completion or a workflow baseline).
  // The UI never fabricates a percentage — clamp the real value, default to 0.
  return typeof value === 'number' ? Math.max(0, Math.min(100, value)) : 0;
}

function mapCaseType(type: string | null | undefined, isArabic: boolean): string {
  if (!type) {
    return isArabic ? 'قضية قانونية' : 'Legal Case';
  }

  const enLabels: Record<string, string> = {
    CRIMINAL: 'Criminal Case',
    CIVIL: 'Civil Case',
    CORPORATE: 'Corporate Case',
    LABOR: 'Labor Case',
    REAL_ESTATE: 'Real Estate Case',
    FAMILY: 'Family Case',
    OTHER: 'Legal Matter',
  };

  const arLabels: Record<string, string> = {
    CRIMINAL: 'قضية جنائية',
    CIVIL: 'قضية مدنية',
    CORPORATE: 'قضية شركات',
    LABOR: 'قضية عمالية',
    REAL_ESTATE: 'قضية عقارية',
    FAMILY: 'قضية أسرية',
    OTHER: 'مسألة قانونية',
  };

  return (isArabic ? arLabels[type] : enLabels[type]) || type;
}

function formatDate(value?: string | null, isArabic = false): string {
  if (!value) return '—';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString(isArabic ? 'ar-SA' : undefined, {
    year: 'numeric',
    month: 'long',
    day: '2-digit',
  });
}

function formatDateTime(value?: string | null, isArabic = false): string {
  if (!value) return '—';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString(isArabic ? 'ar-SA' : undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';

  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

function timelineTitle(eventType: string | undefined, isArabic: boolean): string {
  const enMap: Record<string, string> = {
    CREATED: 'Case Created',
    UPDATE: 'Case Updated',
    HEARING: 'Hearing Scheduled',
    DOCUMENT_UPLOAD: 'Document Uploaded',
    STATUS_CHANGE: 'Status Changed',
    NOTE_ADDED: 'Note Added',
    ASSIGNMENT_CHANGE: 'Assignment Updated',
    PAYMENT_RECEIVED: 'Payment Received',
    TASK_COMPLETED: 'Task Completed',
    EMPLOYEE_ADDED: 'Team Member Added',
    PROGRESS_UPDATED: 'Progress Updated',
  };

  const arMap: Record<string, string> = {
    CREATED: 'تم إنشاء القضية',
    UPDATE: 'تم تحديث القضية',
    HEARING: 'تحديد جلسة',
    DOCUMENT_UPLOAD: 'رفع مستند',
    STATUS_CHANGE: 'تغيير الحالة',
    NOTE_ADDED: 'إضافة ملاحظة',
    ASSIGNMENT_CHANGE: 'تحديث الإسناد',
    PAYMENT_RECEIVED: 'استلام دفعة',
    TASK_COMPLETED: 'إتمام مهمة',
    EMPLOYEE_ADDED: 'إضافة عضو فريق',
    PROGRESS_UPDATED: 'تحديث التقدم',
  };

  if (!eventType) {
    return isArabic ? 'تحديث القضية' : 'Case Update';
  }

  return (isArabic ? arMap[eventType] : enMap[eventType]) || (isArabic ? 'تحديث القضية' : 'Case Update');
}

export const PortalCaseDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { get } = useApi();
  const page = copy.portal.caseDetail;
  const isArabic = copy.direction === 'rtl';
  const fallbackCaseKey = id && id in page.cases
    ? (id as keyof typeof page.cases)
    : null;
  const fallbackCase = fallbackCaseKey ? page.cases[fallbackCaseKey] : null;

  const { data: response, isLoading, error } = useQuery({
    queryKey: ['portal-case-detail', id],
    queryFn: async () => get<{ data: PortalCaseDetailResponse }>(`/cases/${id}`),
    enabled: !!id && !fallbackCase,
    staleTime: 60 * 1000,
  });

  const liveCase = response?.data;

  const caseStatus = fallbackCase
    ? fallbackCase.status
    : normalizeStatus(liveCase?.status || 'UNDER_REVIEW');

  const caseNumber = fallbackCase
    ? fallbackCase.id
    : (liveCase?.caseNumber || id || '—');

  const caseTitle = fallbackCase
    ? fallbackCase.type
    : (liveCase?.title || mapCaseType(liveCase?.type, isArabic));

  const caseDescription = fallbackCase
    ? fallbackCase.description
    : (liveCase?.description || (isArabic ? 'لا يوجد وصف متاح.' : 'No description provided.'));

  const lawyerName = fallbackCase
    ? fallbackCase.lawyer
    : (
      liveCase?.supervisorManager?.user?.fullName ||
      liveCase?.assignedEmployee?.user?.fullName ||
      (isArabic ? 'الفريق القانوني' : 'Legal Team')
    );

  const startDate = fallbackCase
    ? fallbackCase.startDate
    : formatDate(liveCase?.openDate, isArabic);

  const expectedEnd = fallbackCase
    ? fallbackCase.expectedEnd
    : formatDate(liveCase?.estimatedConclusion, isArabic);

  const progress = fallbackCase
    ? fallbackCase.progress
    : progressFromStatus(caseStatus, liveCase?.progressPercentage);

  const timelineItems = useMemo(() => {
    if (fallbackCase) {
      return page.timelineSteps.map((step) => ({
        title: step.title,
        desc: step.desc,
        date: step.date,
        completed: step.completed,
      }));
    }

    const liveTimeline = liveCase?.timeline || [];

    if (liveTimeline.length === 0) {
      return [];
    }

    return [...liveTimeline]
      .reverse()
      .map((item, index, arr) => ({
        title: timelineTitle(item.eventType, isArabic),
        desc: item.description,
        date: formatDateTime(item.timestamp, isArabic),
        completed: index < arr.length - 1,
      }));
  }, [fallbackCase, page.timelineSteps, liveCase?.timeline, isArabic]);

  const documents = useMemo(() => {
    if (fallbackCase) {
      return page.documents;
    }

    return (liveCase?.documents || []).map((document) => ({
      name: document.fileName,
      ext: (document.fileType || 'FILE').toUpperCase(),
      size: formatBytes(document.fileSize),
      date: formatDate(document.uploadedDate, isArabic),
    }));
  }, [fallbackCase, page.documents, liveCase?.documents, isArabic]);

  const BackIcon = copy.direction === 'ltr' ? ArrowLeft : ArrowRight;

  if (!fallbackCase && isLoading) {
    return (
      <motion.div variants={containerVariants} initial="hidden" animate="show" className="max-w-[900px] mx-auto px-6 pt-10 pb-8">
        <motion.div variants={itemVariants} className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-8 text-center text-[#9A9A9A]">
          {isArabic ? 'جاري تحميل تفاصيل القضية...' : 'Loading case details...'}
        </motion.div>
      </motion.div>
    );
  }

  if (!fallbackCase && (error || !liveCase)) {
    return (
      <motion.div variants={containerVariants} initial="hidden" animate="show" className="max-w-[900px] mx-auto px-6 pt-10 pb-8 space-y-4">
        <motion.div variants={itemVariants}>
          <button
            onClick={() => navigate('/portal/cases')}
            className="inline-flex items-center gap-1.5 text-[13px] text-[#9A9A9A] hover:text-[#C6A85E] transition-colors"
          >
            <BackIcon className="w-4 h-4" />
            {page.backToCases}
          </button>
        </motion.div>

        <motion.div variants={itemVariants} className="bg-[#FEE8E8] border border-[#FCCAC7] rounded-2xl p-6 text-[#C94D4D] text-[14px]">
          {isArabic ? 'تعذر تحميل تفاصيل القضية.' : 'Unable to load case details.'}
        </motion.div>
      </motion.div>
    );
  }

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="max-w-[900px] mx-auto px-6 pt-10 pb-8">
      <motion.div variants={itemVariants} className="mb-8">
        <button
          onClick={() => navigate('/portal/cases')}
          className="inline-flex items-center gap-1.5 text-[13px] text-[#9A9A9A] hover:text-[#C6A85E] transition-colors"
        >
          <BackIcon className="w-4 h-4" />
          {page.backToCases}
        </button>
      </motion.div>

      <motion.div variants={itemVariants} className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-8 mb-6">
        <div className="flex items-start justify-between mb-6">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <span className="text-[13px] text-[#C6A85E]">#{caseNumber}</span>
              <Badge variant={statusVariants[caseStatus]}>{page.statusLabels[caseStatus]}</Badge>
            </div>
            <h1 className="text-[22px] text-[#1C1C1C] mb-2">{caseTitle}</h1>
            <p className="text-[14px] text-[#9A9A9A] leading-[1.8] max-w-[600px]">{caseDescription}</p>
          </div>
          <button
            onClick={() => navigate('/portal/messages')}
            className="hidden sm:flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E8E1D8] text-[13px] text-[#6F6F6F] hover:border-[#C6A85E]/30 hover:text-[#C6A85E] transition-all"
          >
            <MessageCircle className="w-4 h-4" strokeWidth={1.5} />
            {page.messageLawyer}
          </button>
        </div>

        <div className="h-px bg-[#F4EFE9] mb-6" />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
          {[
            { icon: User, label: page.labels.lawyer, value: lawyerName },
            { icon: Calendar, label: page.labels.startDate, value: startDate },
            { icon: Clock, label: page.labels.expectedEnd, value: expectedEnd, gold: true },
            { icon: CheckCircle2, label: page.labels.progress, value: `${progress}%`, gold: true },
          ].map((item) => (
            <div key={item.label}>
              <div className="flex items-center gap-1.5 mb-1.5">
                <item.icon className="w-3.5 h-3.5 text-[#C4BDB3]" />
                <span className="text-[11px] text-[#C4BDB3]">{item.label}</span>
              </div>
              <p className={cn('text-[14px]', item.gold ? 'text-[#C6A85E]' : 'text-[#1C1C1C]')}>{item.value}</p>
            </div>
          ))}
        </div>
      </motion.div>

      <motion.div variants={itemVariants} className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-8 mb-6">
        <h2 className="text-[16px] text-[#1C1C1C] mb-8">{page.sections.timeline}</h2>
        {timelineItems.length === 0 ? (
          <p className="text-[13px] text-[#9A9A9A]">
            {isArabic ? 'لا توجد تحديثات زمنية بعد.' : 'No timeline updates yet.'}
          </p>
        ) : (
          <div className="space-y-0">
            {timelineItems.map((step, index) => {
              const isLast = index === timelineItems.length - 1;
              return (
                <div key={`${step.title}-${index}`} className="flex gap-5">
                  <div className="flex flex-col items-center">
                    {step.completed ? (
                      <div className="w-8 h-8 rounded-full bg-[#2E7D5B]/10 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-4 h-4 text-[#2E7D5B]" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#F4EFE9] flex items-center justify-center shrink-0 border border-[#E8E1D8]">
                        <Circle className="w-3 h-3 text-[#C4BDB3]" />
                      </div>
                    )}
                    {!isLast && (
                      <div className={cn('w-px flex-1 min-h-[40px] my-1', step.completed ? 'bg-[#2E7D5B]/20' : 'bg-[#E8E1D8]')} />
                    )}
                  </div>
                  <div className={cn('pb-8', isLast && 'pb-0')}>
                    <p className={cn('text-[14px] mb-0.5', step.completed ? 'text-[#1C1C1C]' : 'text-[#C4BDB3]')}>{step.title}</p>
                    <p className="text-[12px] text-[#9A9A9A] mb-1">{step.desc}</p>
                    <span className="text-[11px] text-[#C4BDB3]">{step.date}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </motion.div>

      <motion.div variants={itemVariants}>
        <h2 className="text-[16px] text-[#1C1C1C] mb-3">{page.sections.documents}</h2>
        {id ? (
          <CaseDocumentsSection caseId={id} role="CLIENT" caseClosed={liveCase?.status === 'CLOSED'} />
        ) : (
          <p className="text-[13px] text-[#9A9A9A]">
            {isArabic ? 'لا توجد مستندات مرفوعة لهذه القضية بعد.' : 'No documents uploaded for this case yet.'}
          </p>
        )}
      </motion.div>
    </motion.div>
  );
};

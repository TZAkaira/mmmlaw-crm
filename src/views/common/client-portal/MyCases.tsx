import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, User } from 'lucide-react';
import { Badge } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';

const statusVariants: Record<string, 'success' | 'warning' | 'default' | 'neutral'> = {
  active: 'success',
  review: 'default',
  completed: 'neutral',
  postponed: 'warning',
};

const statusColors: Record<string, string> = {
  active: '#2E7D5B',
  review: '#0F3B2E',
  completed: '#9A9A9A',
  postponed: '#C6A85E',
};

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
};

interface PortalCaseListItem {
  id: string;
  caseNumber: string;
  title?: string | null;
  type?: string | null;
  description?: string | null;
  status: string;
  progressPercentage?: number;
  openDate?: string;
  createdAt?: string;
  managerName?: string | null;
  assignedToName?: string | null;
}

function normalizeStatus(status: string): keyof typeof statusVariants {
  switch (status) {
    case 'ACTIVE':
      return 'active';
    case 'UNDER_REVIEW':
    case 'PENDING':
      return 'review';
    case 'DELAYED':
      return 'postponed';
    case 'CLOSED':
      return 'completed';
    default:
      return 'review';
  }
}

function fallbackProgress(status: keyof typeof statusVariants): number {
  switch (status) {
    case 'active':
      return 60;
    case 'review':
      return 35;
    case 'postponed':
      return 15;
    case 'completed':
      return 100;
    default:
      return 0;
  }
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

function mapStage(status: string, isArabic: boolean): string {
  const enMap: Record<string, string> = {
    ACTIVE: 'Active Work',
    UNDER_REVIEW: 'Under Review',
    PENDING: 'Pending Start',
    DELAYED: 'Delayed',
    CLOSED: 'Closed',
  };

  const arMap: Record<string, string> = {
    ACTIVE: 'قيد العمل',
    UNDER_REVIEW: 'قيد المراجعة',
    PENDING: 'بانتظار البدء',
    DELAYED: 'مؤجلة',
    CLOSED: 'مغلقة',
  };

  return (isArabic ? arMap[status] : enMap[status]) || (isArabic ? 'قيد المتابعة' : 'In Progress');
}

export const MyCases = () => {
  const navigate = useNavigate();
  const { get } = useApi();
  const page = copy.portal.myCases;
  const isArabic = copy.direction === 'rtl';
  const ChevronIcon = copy.direction === 'ltr' ? ChevronRight : ChevronLeft;

  const { data: response, isLoading, error } = useQuery({
    queryKey: ['portal-cases-list'],
    queryFn: async () => get<{ data: PortalCaseListItem[] }>('/cases'),
    staleTime: 60 * 1000,
  });

  const displayCases = useMemo(() => {
    const liveCases = response?.data || [];

    return liveCases.map((caseItem) => {
      const uiStatus = normalizeStatus(caseItem.status);
      // Progress is derived server-side; never fabricate in the UI.
      const progress = Math.max(
        0,
        Math.min(100, typeof caseItem.progressPercentage === 'number' ? caseItem.progressPercentage : 0)
      );

      const rawDate = caseItem.openDate || caseItem.createdAt;
      const started = rawDate
        ? new Date(rawDate).toLocaleDateString(isArabic ? 'ar-SA' : undefined, {
            year: 'numeric',
            month: 'long',
            day: '2-digit',
          })
        : '-';

      return {
        id: caseItem.id,
        caseNumber: caseItem.caseNumber,
        status: uiStatus,
        title: caseItem.title || mapCaseType(caseItem.type, isArabic),
        lawyer:
          caseItem.managerName ||
          caseItem.assignedToName ||
          (isArabic ? 'الفريق القانوني' : 'Legal Team'),
        stage: mapStage(caseItem.status, isArabic),
        progress,
        started,
      };
    });
  }, [response?.data, isArabic]);

  if (isLoading) {
    return (
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="max-w-[900px] mx-auto px-6 pt-10 pb-8"
      >
        <motion.div variants={itemVariants} className="mb-10">
          <h1 className="text-[24px] text-[#1C1C1C] mb-1">{page.title}</h1>
          <p className="text-[14px] text-[#9A9A9A]">{page.subtitle}</p>
        </motion.div>
        <motion.div variants={itemVariants} className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-8 text-center text-[#9A9A9A]">
          {isArabic ? 'جاري تحميل القضايا...' : 'Loading your cases...'}
        </motion.div>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="max-w-[900px] mx-auto px-6 pt-10 pb-8"
      >
        <motion.div variants={itemVariants} className="mb-10">
          <h1 className="text-[24px] text-[#1C1C1C] mb-1">{page.title}</h1>
          <p className="text-[14px] text-[#9A9A9A]">{page.subtitle}</p>
        </motion.div>
        <motion.div variants={itemVariants} className="bg-[#FEE8E8] border border-[#FCCAC7] rounded-2xl p-6 text-[#C94D4D] text-[14px]">
          {isArabic ? 'تعذر تحميل القضايا من قاعدة البيانات.' : 'Unable to load cases from the database.'}
        </motion.div>
      </motion.div>
    );
  }

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="max-w-[900px] mx-auto px-6 pt-10 pb-8">
      <motion.div variants={itemVariants} className="mb-10">
        <h1 className="text-[24px] text-[#1C1C1C] mb-1">{page.title}</h1>
        <p className="text-[14px] text-[#9A9A9A]">{page.subtitle}</p>
      </motion.div>

      {displayCases.length === 0 ? (
        <motion.div variants={itemVariants} className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-10 text-center text-[#9A9A9A] text-[14px]">
          {isArabic ? 'لا توجد قضايا مرتبطة بحسابك حالياً.' : 'No cases are linked to your account yet.'}
        </motion.div>
      ) : (
      <div className="space-y-4">
        {displayCases.map((caseItem) => (
          <motion.div
            key={caseItem.id}
            variants={itemVariants}
            whileHover={{ y: -2 }}
            transition={{ duration: 0.2 }}
            onClick={() => navigate(`/portal/cases/${caseItem.id}`)}
            className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6 cursor-pointer hover:border-[#C6A85E]/20 transition-all duration-300"
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center gap-2.5 mb-1">
                  <span className="text-[12px] text-[#C6A85E]">#{caseItem.caseNumber}</span>
                  <Badge variant={statusVariants[caseItem.status]}>{page.statusLabels[caseItem.status]}</Badge>
                </div>
                <h3 className="text-[16px] text-[#1C1C1C]">{caseItem.title}</h3>
              </div>
              <ChevronIcon className="w-5 h-5 text-[#DDD6CC] mt-0.5" />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#9A9A9A] mb-4">
              <div className="flex items-center gap-1.5">
                <User className="w-3 h-3" />
                <span>{caseItem.lawyer}</span>
              </div>
              <span>{page.labels.stage}: {caseItem.stage}</span>
              <span>{page.labels.started}: {caseItem.started}</span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] text-[#C4BDB3]">{page.labels.progress}</span>
                <span className="text-[11px] text-[#C6A85E]">{caseItem.progress}%</span>
              </div>
              <div className="h-[5px] bg-[#F4EFE9] rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${caseItem.progress}%` }}
                  transition={{ duration: 0.7, delay: 0.2, ease: 'easeOut' }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: statusColors[caseItem.status] }}
                />
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      )}
    </motion.div>
  );
};

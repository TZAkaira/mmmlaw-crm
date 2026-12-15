import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  FileText,
  MessageCircle,
  Scale,
  User,
} from 'lucide-react';
import { Badge } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';

const statusVariants: Record<string, 'success' | 'warning' | 'default' | 'neutral'> = {
  active: 'success',
  review: 'default',
  completed: 'neutral',
};

const statusColors: Record<string, string> = {
  active: '#2E7D5B',
  review: '#0F3B2E',
  completed: '#6F6F6F',
};

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } },
};

const categoryTint: Record<string, string> = {
  '/portal/cases': '#0F3B2E',
  '/portal/messages': '#C6A85E',
  '/portal/documents': '#2E7D5B',
  '/portal/invoices': '#123F35',
};

interface PortalCaseListItem {
  id: string;
  caseNumber: string;
  title?: string | null;
  type?: string | null;
  status: string;
  progressPercentage?: number;
  managerName?: string | null;
  assignedToName?: string | null;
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

function getProgress(_status: keyof typeof statusVariants, progress?: number): number {
  // Progress is derived server-side; the UI never fabricates a percentage.
  return typeof progress === 'number' ? Math.max(0, Math.min(100, progress)) : 0;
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

export const ClientDashboard = () => {
  const navigate = useNavigate();
  const { get } = useApi();
  const page = copy.portal.dashboard;
  const isArabic = copy.direction === 'rtl';
  const ChevronIcon = copy.direction === 'ltr' ? ChevronRight : ChevronLeft;

  const { data: response, isLoading, error } = useQuery({
    queryKey: ['portal-dashboard-cases'],
    queryFn: async () => get<{ data: PortalCaseListItem[] }>('/cases'),
    staleTime: 60 * 1000,
  });

  const categories = useMemo(() => {
    const portalCasesLabel = isArabic ? 'قضاياتي' : 'My Cases';

    return [
      { label: portalCasesLabel, path: '/portal/cases', icon: Scale },
      ...page.quickLinks.map((item) => ({
        ...item,
        icon: item.path.includes('messages') ? MessageCircle : item.path.includes('documents') ? FileText : User,
      })),
    ];
  }, [isArabic, page.quickLinks]);

  const displayCases = useMemo(() => {
    const liveCases = response?.data || [];

    return liveCases.map((caseItem) => {
      const status = normalizeStatus(caseItem.status);
      const progress = getProgress(status, caseItem.progressPercentage);

      return {
        id: caseItem.id,
        caseNumber: caseItem.caseNumber,
        status,
        type: caseItem.title || mapCaseType(caseItem.type, isArabic),
        lawyer:
          caseItem.managerName ||
          caseItem.assignedToName ||
          (isArabic ? 'الفريق القانوني' : 'Legal Team'),
        stage: mapStage(caseItem.status, isArabic),
        progress,
      };
    });
  }, [response?.data, isArabic]);

  const summary = useMemo(() => {
    const total = displayCases.length;
    const active = displayCases.filter((item) => item.status !== 'completed').length;
    const completed = displayCases.filter((item) => item.status === 'completed').length;
    const avgProgress =
      total > 0
        ? Math.round(
            displayCases.reduce((acc, item) => acc + item.progress, 0) / total
          )
        : 0;

    return {
      total,
      active,
      completed,
      avgProgress,
    };
  }, [displayCases]);

  const recentCases = useMemo(() => displayCases.slice(0, 4), [displayCases]);

  const heroStats = [
    {
      label: isArabic ? 'إجمالي القضايا' : 'Total Cases',
      value: summary.total,
    },
    {
      label: isArabic ? 'القضايا النشطة' : 'Active Cases',
      value: summary.active,
    },
    {
      label: isArabic ? 'متوسط التقدم' : 'Avg. Progress',
      value: `${summary.avgProgress}%`,
    },
  ];

  const categoryTitle = isArabic ? 'فئات البوابة' : 'Portal Categories';
  const categorySubtitle = isArabic
    ? 'اختر القسم الذي تريد متابعته بسرعة.'
    : 'Jump into what matters using these quick squares.';

  const viewAllCasesLabel = isArabic ? 'عرض جميع القضايا' : 'View all cases';

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="max-w-[1080px] mx-auto px-4 sm:px-6 pt-8 sm:pt-10 pb-10 space-y-8"
    >
      <motion.section
        variants={itemVariants}
        className="relative overflow-hidden rounded-[28px] border border-[#0F3B2E]/12 bg-gradient-to-br from-[#0F3B2E] via-[#144637] to-[#0B2D23] px-5 sm:px-8 py-7 sm:py-9 text-white"
      >
        <div className="absolute -top-16 -right-10 h-40 w-40 rounded-full bg-[#C6A85E]/25 blur-2xl" />
        <div className="absolute -bottom-20 -left-12 h-48 w-48 rounded-full bg-[#D4B76A]/20 blur-2xl" />
        <div className="absolute inset-0 opacity-[0.08] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:24px_24px]" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-6 items-end">
          <div>
            <div className="w-12 h-12 mb-5 bg-white/10 rounded-2xl flex items-center justify-center border border-white/20">
              <Scale className="w-6 h-6 text-[#E9D8B4]" />
            </div>
            <h1 className="text-[24px] sm:text-[30px] leading-tight mb-2">{page.welcomeTitle}</h1>
            <p className="text-[14px] sm:text-[15px] text-white/75 leading-7 max-w-[60ch]">
              {page.welcomeSubtitle}
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <button
                onClick={() => navigate('/portal/cases')}
                className="h-11 px-4 rounded-xl bg-[#C6A85E] text-[#0F3B2E] text-[13px] font-semibold hover:bg-[#D4B76A] transition-colors"
              >
                {viewAllCasesLabel}
              </button>
              <button
                onClick={() => navigate('/portal/messages')}
                className="h-11 px-4 rounded-xl bg-white/10 border border-white/20 text-white text-[13px] hover:bg-white/15 transition-colors"
              >
                {isArabic ? 'مراسلة الفريق' : 'Message Team'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {heroStats.map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-white/20 bg-white/10 backdrop-blur-sm p-3 text-center"
              >
                <p className="text-[18px] sm:text-[20px] font-semibold">{item.value}</p>
                <p className="text-[10px] sm:text-[11px] text-white/70 mt-1">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      <motion.section variants={itemVariants} className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[15px] sm:text-[17px] text-[#1C1C1C]">{categoryTitle}</h2>
            <p className="text-[12px] text-[#8A8A8A] mt-1">{categorySubtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {categories.map((item) => {
            const Icon = item.icon;
            const tint = categoryTint[item.path] || '#0F3B2E';

            return (
              <motion.button
                key={item.path}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => navigate(item.path)}
                className={`group relative aspect-square rounded-2xl border border-[#E8E1D8]/70 bg-white p-4 sm:p-5 shadow-[0_8px_28px_rgba(15,59,46,0.06)] transition-all ${copy.direction === 'ltr' ? 'text-left' : 'text-right'}`}
              >
                <div
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center border"
                  style={{
                    backgroundColor: `${tint}14`,
                    borderColor: `${tint}33`,
                  }}
                >
                  <Icon className="w-5 h-5" style={{ color: tint }} strokeWidth={1.8} />
                </div>

                <div className="absolute inset-x-4 sm:inset-x-5 bottom-4 sm:bottom-5">
                  <p className="text-[13px] sm:text-[14px] text-[#1C1C1C] font-medium line-clamp-2">{item.label}</p>
                  <div className="mt-2 flex items-center gap-1 text-[11px]" style={{ color: tint }}>
                    <span>{isArabic ? 'الانتقال' : 'Open'}</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </div>
                </div>

                <div className="absolute inset-0 rounded-2xl ring-1 ring-transparent group-hover:ring-[#C6A85E]/45 transition-all" />
              </motion.button>
            );
          })}
        </div>
      </motion.section>

      <motion.section variants={itemVariants} className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[15px] sm:text-[17px] text-[#1C1C1C]">{page.currentCasesTitle}</h2>
          <button
            onClick={() => navigate('/portal/cases')}
            className="text-[12px] text-[#C6A85E] hover:text-[#D4B76A] transition-colors"
          >
            {viewAllCasesLabel}
          </button>
        </div>

        {isLoading ? (
          <div className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-7 text-center text-[#9A9A9A] text-[14px]">
            {isArabic ? 'جاري تحميل القضايا...' : 'Loading your cases...'}
          </div>
        ) : error ? (
          <div className="bg-[#FEE8E8] border border-[#FCCAC7] rounded-2xl p-6 text-[#C94D4D] text-[14px]">
            {isArabic ? 'تعذر تحميل القضايا من قاعدة البيانات.' : 'Unable to load cases from the database.'}
          </div>
        ) : recentCases.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-8 text-center text-[#9A9A9A] text-[14px]">
            {isArabic ? 'لا توجد قضايا مرتبطة بحسابك حالياً.' : 'No active cases found for your account yet.'}
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recentCases.map((caseItem) => (
          <motion.div
            key={caseItem.id}
            whileHover={{ y: -2 }}
            transition={{ duration: 0.2 }}
            onClick={() => navigate(`/portal/cases/${caseItem.id}`)}
            className="bg-white rounded-2xl shadow-[0_6px_20px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/60 p-5 sm:p-6 cursor-pointer hover:border-[#C6A85E]/35 transition-all duration-300"
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <span className="text-[13px] text-[#C6A85E]">#{caseItem.caseNumber}</span>
                  <Badge variant={statusVariants[caseItem.status]}>{page.statusLabels[caseItem.status]}</Badge>
                </div>
                <h3 className="text-[16px] sm:text-[17px] text-[#1C1C1C] line-clamp-1">{caseItem.type}</h3>
              </div>
              <ChevronIcon className="w-5 h-5 text-[#DDD6CC] mt-1" />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[12px] sm:text-[13px] text-[#8B8B8B] mb-5">
              <span className="inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                {page.labels.lawyer}: {caseItem.lawyer}
              </span>
              <span className="text-[#DDD6CC]">•</span>
              <span>{page.labels.stage}: {caseItem.stage}</span>
            </div>

            <div className="relative">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] text-[#9A9A9A]">{page.labels.progress}</span>
                <span className="text-[12px] text-[#C6A85E]">{caseItem.progress}%</span>
              </div>
              <div className="h-[6px] bg-[#F4EFE9] rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${caseItem.progress}%` }}
                  transition={{ duration: 0.8, delay: 0.3, ease: 'easeOut' }}
                  className="h-full rounded-full shadow-[0_0_14px_rgba(0,0,0,0.08)]"
                  style={{ background: `linear-gradient(90deg, ${statusColors[caseItem.status]}, ${statusColors[caseItem.status]}CC)` }}
                />
              </div>
            </div>
          </motion.div>
          ))}
        </div>
        )}
      </motion.section>
    </motion.div>
  );
};

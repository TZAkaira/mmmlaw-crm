import { useMemo } from "react";
import { useNavigate } from "react-router";
import {
  Users,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getCurrentLanguage } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';

interface DashboardSummary {
  teamSize: number;
  activeEmployees: number;
  teamProductivity: number;
  tasksCompleted: number;
  overdueTasks: number;
}

interface DashboardTeamMember {
  id: string;
  name: string;
  role: string;
  department: string;
  isActive: boolean;
  productivity: number;
  tasksCompleted: number;
  tasksActive: number;
}

interface DashboardPayload {
  summary: DashboardSummary;
  teamMembers: DashboardTeamMember[];
}

export function ManagerDashboard() {
  const navigate = useNavigate();
  const isArabic = getCurrentLanguage() === 'ar';
  const { get } = useApi();

  const {
    data: dashboard,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['manager-dashboard-overview'],
    queryFn: async () => {
      const response = await get<{ data?: DashboardPayload }>('/managers/me/dashboard');
      return response?.data || {
        summary: {
          teamSize: 0,
          activeEmployees: 0,
          teamProductivity: 0,
          tasksCompleted: 0,
          overdueTasks: 0,
        },
        teamMembers: [],
      };
    },
    staleTime: 2 * 60 * 1000,
  });

  const summary = dashboard?.summary || {
    teamSize: 0,
    activeEmployees: 0,
    teamProductivity: 0,
    tasksCompleted: 0,
    overdueTasks: 0,
  };

  const teamMembers = dashboard?.teamMembers || [];
  const highlightedMembers = useMemo(() => teamMembers.slice(0, 3), [teamMembers]);

  const summaryCards = [
    {
      label: isArabic ? 'حجم الفريق' : 'Team Size',
      value: summary.teamSize,
      icon: Users,
      color: "#0F3B2E",
      bg: "bg-[#0F3B2E]/10",
    },
    {
      label: isArabic ? 'إنتاجية الفريق' : 'Team Productivity',
      value: `${summary.teamProductivity}%`,
      icon: TrendingUp,
      color: "#2E7D5B",
      bg: "bg-[#2E7D5B]/10",
    },
    {
      label: isArabic ? 'المهام المكتملة' : 'Tasks Completed',
      value: summary.tasksCompleted,
      icon: CheckCircle2,
      color: "#C6A85E",
      bg: "bg-[#C6A85E]/10",
    },
    {
      label: isArabic ? 'المهام المتأخرة' : 'Overdue Tasks',
      value: summary.overdueTasks,
      icon: AlertTriangle,
      color: "#C04B4B",
      bg: "bg-[#C04B4B]/10",
    },
  ];

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <Loader2 className="w-10 h-10 animate-spin text-[#C6A85E] mx-auto mb-4" />
        <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
          {isArabic ? 'جاري تحميل بيانات لوحة المدير...' : 'Loading manager dashboard...'}
        </p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#C04B4B]/20">
        <AlertCircle className="w-10 h-10 text-[#C04B4B] mx-auto mb-4" />
        <p className="text-[#C04B4B]" style={{ fontSize: '16px' }}>
          {isArabic ? 'تعذر تحميل لوحة المدير' : 'Failed to load manager dashboard'}
        </p>
        <button
          onClick={() => refetch()}
          className="mt-4 px-4 py-2 rounded-lg bg-[#C6A85E] text-white hover:bg-[#D4B76A] transition-colors"
        >
          {isArabic ? 'إعادة المحاولة' : 'Retry'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Welcome Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[#1C1C1C] mb-1">{isArabic ? 'مرحباً بعودتك، المدير' : 'Welcome back, Manager'}</h1>
          <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
            {isArabic ? 'نظرة عامة على أداء فريقك' : 'Team performance overview and quick actions'}
          </p>
        </div>
      </div>

      {/* Summary Cards - 4 columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 hover:shadow-[0px_12px_32px_rgba(0,0,0,0.08)] transition-all duration-300"
          >
            <div className="flex items-center justify-between mb-4">
              <div className={`w-11 h-11 ${card.bg} rounded-xl flex items-center justify-center`}>
                <card.icon className="w-5 h-5" style={{ color: card.color }} />
              </div>
            </div>
            <p className="text-[#1C1C1C] mb-1" style={{ fontSize: '36px', fontWeight: 700, lineHeight: 1.1 }}>
              {card.value}
            </p>
            <p className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>
              {card.label}
            </p>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-[#1C1C1C]">{isArabic ? 'الإجراءات السريعة' : 'Quick Actions'}</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
              onClick={() => navigate('/manager/tasks/new')}
            className="bg-white rounded-2xl p-5 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 hover:shadow-[0px_12px_32px_rgba(0,0,0,0.08)] transition-all duration-300 text-left group"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[#1C1C1C] font-semibold" style={{ fontSize: '15px' }}>
                {isArabic ? 'تعيين مهمة' : 'Assign Task'}
              </h3>
              <ArrowRight className="w-4 h-4 text-[#C6A85E] group-hover:translate-x-1 transition-transform" />
            </div>
            <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
              {isArabic ? 'أنشئ وعيّن مهمة جديدة لفريقك' : 'Create and assign new tasks to team members'}
            </p>
          </button>

          <button
            onClick={() => navigate('/manager/reports')}
            className="bg-white rounded-2xl p-5 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 hover:shadow-[0px_12px_32px_rgba(0,0,0,0.08)] transition-all duration-300 text-left group"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[#1C1C1C] font-semibold" style={{ fontSize: '15px' }}>
                {isArabic ? 'عرض التقارير' : 'View Reports'}
              </h3>
              <ArrowRight className="w-4 h-4 text-[#C6A85E] group-hover:translate-x-1 transition-transform" />
            </div>
            <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
              {isArabic ? 'تحليلات أداء الفريق والمقاييس' : 'Team performance analytics and metrics'}
            </p>
          </button>

          <button
            onClick={() => navigate('/manager/team')}
            className="bg-white rounded-2xl p-5 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 hover:shadow-[0px_12px_32px_rgba(0,0,0,0.08)] transition-all duration-300 text-left group"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[#1C1C1C] font-semibold" style={{ fontSize: '15px' }}>
                {isArabic ? 'إدارة الفريق' : 'Manage Team'}
              </h3>
              <ArrowRight className="w-4 h-4 text-[#C6A85E] group-hover:translate-x-1 transition-transform" />
            </div>
            <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
              {isArabic ? 'عرض وإدارة أعضاء فريقك' : 'View and manage your team members'}
            </p>
          </button>
        </div>
      </div>

      {/* Team Members Quick List */}
      <div>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-[#1C1C1C]">{isArabic ? 'أعضاء الفريق' : 'Team Members'}</h2>
          <button
            onClick={() => navigate('/manager/team')}
            className="flex items-center gap-1.5 text-[#C6A85E] hover:text-[#D4B76A] transition-colors"
            style={{ fontSize: '14px' }}
          >
            <span>{isArabic ? 'عرض الكل' : 'View all'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {highlightedMembers.length > 0 ? (
            highlightedMembers.map((member) => (
              <div
                key={member.id}
                className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 hover:shadow-[0px_12px_32px_rgba(0,0,0,0.08)] transition-all duration-300 cursor-pointer"
                onClick={() => navigate(`/manager/team/${member.id}`)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-[#C6A85E]/15 rounded-full flex items-center justify-center">
                        <span className="text-[#C6A85E] font-bold text-sm">{member.name.charAt(0)}</span>
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[#1C1C1C] font-medium truncate">{member.name}</h3>
                        <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
                          {member.role || (isArabic ? 'غير محدد' : 'Unassigned')}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 ml-4">
                    <div className="text-right">
                      <p className="text-[#1C1C1C] font-semibold" style={{ fontSize: '14px' }}>
                        {member.productivity}%
                      </p>
                      <p className="text-[#6F6F6F]" style={{ fontSize: '12px' }}>
                        {isArabic ? 'إنتاجية' : 'Productivity'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[#1C1C1C] font-semibold" style={{ fontSize: '14px' }}>
                        {member.tasksActive}
                      </p>
                      <p className="text-[#6F6F6F]" style={{ fontSize: '12px' }}>
                        {isArabic ? 'مهام' : 'Tasks'}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#C6A85E] flex-shrink-0" />
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="bg-white rounded-2xl p-8 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
              <Users className="w-10 h-10 text-[#DDD6CC] mx-auto mb-3" />
              <p className="text-[#6F6F6F]" style={{ fontSize: '15px' }}>
                {isArabic ? 'لا يوجد أعضاء فريق بعد' : 'No team members yet'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

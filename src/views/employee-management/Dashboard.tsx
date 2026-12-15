import { useNavigate } from "react-router";
import { CheckCircle2, Clock, AlertTriangle, ArrowLeft, Calendar } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/lib/useApi";
import { useAuth } from '@/hooks/useAuth';
import { getCurrentLanguage } from '@/shared/copy';
import {
  ApiTaskItem,
  fetchEmployeeTasksResponse,
  formatDate,
  getPriorityColor,
  getStatusColor,
  getStatusLabel,
  mapApiTaskToView,
} from './taskUtils';

export function Dashboard() {
  const navigate = useNavigate();
  const { get } = useApi();
  const { user } = useAuth();
  const isArabic = getCurrentLanguage() === 'ar';

  const { data, isLoading, error } = useQuery({
    queryKey: ['employee-dashboard-tasks'],
    queryFn: async () => fetchEmployeeTasksResponse(get),
    staleTime: 30 * 1000,
  });

  const tasks = (data?.data || []).map(mapApiTaskToView);

  const activeTasks = tasks.filter((t) => t.status === 'in-progress').length;
  const completedTasks = tasks.filter((t) => t.status === 'completed').length;
  const overdueTasks = tasks.filter((t) => t.status === 'overdue').length;

  const todayTasks = tasks.filter(
    (t) => t.status !== 'completed' && t.status !== 'cancelled'
  );

  const summaryCards = [
    {
      label: isArabic ? 'المهام النشطة' : 'Active Tasks',
      value: activeTasks,
      icon: Clock,
      color: "#C6A85E",
      bg: "bg-[#C6A85E]/10",
    },
    {
      label: isArabic ? 'المهام المكتملة' : 'Completed Tasks',
      value: completedTasks,
      icon: CheckCircle2,
      color: "#2E7D5B",
      bg: "bg-[#2E7D5B]/10",
    },
    {
      label: isArabic ? 'المهام المتأخرة' : 'Overdue Tasks',
      value: overdueTasks,
      icon: AlertTriangle,
      color: "#C04B4B",
      bg: "bg-[#C04B4B]/10",
    },
  ];

  const today = new Date();
  const todayLabel = today.toLocaleDateString(isArabic ? 'ar-SA' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-8 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)]">
        <p className="text-[#6F6F6F]">
          {isArabic ? 'جاري تحميل لوحة المهام...' : 'Loading dashboard...'}
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-2xl p-8 text-center border border-[#C04B4B]/20">
        <p className="text-[#C04B4B]">
          {isArabic ? 'تعذر تحميل لوحة المهام.' : 'Failed to load dashboard tasks.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Welcome Section */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-[#1C1C1C] mb-1">
            {isArabic
              ? `مرحبا بعودتك، ${user?.fullName || 'الموظف'}`
              : `Welcome back, ${user?.fullName?.split(' ')[0] || 'there'}`}
          </h1>
          <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
            {isArabic ? 'هذه قائمة مهامك الحالية' : 'Here is your current task queue'}
          </p>
        </div>
        <div className="flex items-center gap-2 text-[#6F6F6F]" style={{ fontSize: '14px' }}>
          <Calendar className="w-4 h-4" />
          <span>{todayLabel}</span>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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

      {/* Today's Tasks */}
      <div>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-[#1C1C1C]">{isArabic ? 'المهام الحالية' : 'Current Tasks'}</h2>
          <button
            onClick={() => navigate('/workspace/tasks')}
            className="flex items-center gap-1.5 text-[#C6A85E] hover:text-[#D4B76A] transition-colors"
            style={{ fontSize: '14px' }}
          >
            <span>{isArabic ? 'عرض الكل' : 'View all'}</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {todayTasks.map((task, index) => (
            <div
              key={task.id}
              className="bg-white rounded-2xl p-5 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 hover:shadow-[0px_12px_32px_rgba(0,0,0,0.08)] transition-all duration-300 cursor-pointer group"
              onClick={() => navigate(`/workspace/task/${task.id}`)}
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${getPriorityColor(task.priority)}`} />
                    <h3 className="text-[#1C1C1C] truncate">{task.title}</h3>
                  </div>
                  <p className="text-[#6F6F6F] ml-5.5 line-clamp-1" style={{ fontSize: '14px' }}>
                    {task.description}
                  </p>
                </div>

                <div className="flex items-center gap-3 ml-5.5 sm:ml-0">
                  <span className="text-[#6F6F6F] flex-shrink-0" style={{ fontSize: '13px' }}>
                    {formatDate(task.deadline, isArabic ? 'ar-SA' : 'en-US')}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-lg flex-shrink-0 ${getStatusColor(task.status)}`}
                    style={{ fontSize: '12px', fontWeight: 600 }}
                  >
                    {getStatusLabel(task.status, isArabic)}
                  </span>
                  <button
                    className="px-4 py-1.5 bg-[#0F3B2E] hover:bg-[#123F35] text-white rounded-xl transition-all flex-shrink-0 opacity-0 group-hover:opacity-100"
                    style={{ fontSize: '13px' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/workspace/task/${task.id}`);
                    }}
                  >
                    {isArabic ? 'عرض' : 'View'}
                  </button>
                </div>
              </div>
            </div>
          ))}

          {todayTasks.length === 0 && (
            <div className="bg-white rounded-2xl p-8 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
              <p className="text-[#6F6F6F]">
                {isArabic
                  ? 'لا توجد مهام حالية. سيتم عرض المهام الجديدة هنا.'
                  : 'No current tasks. New assignments will appear here.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

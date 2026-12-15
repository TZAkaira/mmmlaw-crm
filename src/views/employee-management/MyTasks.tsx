import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Search, Filter } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/lib/useApi";
import { getCurrentLanguage } from '@/shared/copy';
import {
  ApiTaskItem,
  TaskViewStatus,
  fetchEmployeeTasksResponse,
  formatDate,
  getPriorityColor,
  getPriorityLabel,
  getStatusColor,
  getStatusLabel,
  mapApiTaskToView,
} from './taskUtils';

type FilterStatus = "all" | TaskViewStatus;

export function MyTasks() {
  const navigate = useNavigate();
  const { get } = useApi();
  const isArabic = getCurrentLanguage() === 'ar';
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");

  const { data, isLoading, error } = useQuery({
    queryKey: ['employee-my-tasks'],
    queryFn: async () => {
      return fetchEmployeeTasksResponse(get);
    },
    staleTime: 30 * 1000,
  });

  const tasks = useMemo(
    () => (data?.data || []).map(mapApiTaskToView),
    [data]
  );

  const statuses: FilterStatus[] = [
    "all",
    "in-progress",
    "completed",
    "pending",
    "overdue",
    "cancelled",
  ];
  const statusLabels: Record<FilterStatus, string> = {
    all: isArabic ? 'الكل' : 'All',
    "in-progress": isArabic ? 'قيد التنفيذ' : 'In Progress',
    completed: isArabic ? 'مكتملة' : 'Completed',
    pending: isArabic ? 'قيد الانتظار' : 'Pending',
    overdue: isArabic ? 'متأخرة' : 'Overdue',
    cancelled: isArabic ? 'ملغاة' : 'Cancelled',
  };

  const filteredTasks = tasks.filter((task) => {
    const matchesSearch =
      task.title.toLowerCase().includes(search.toLowerCase()) ||
      task.description.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = filterStatus === "all" || task.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const statusCounts = {
    all: tasks.length,
    "in-progress": tasks.filter((t) => t.status === "in-progress").length,
    completed: tasks.filter((t) => t.status === "completed").length,
    pending: tasks.filter((t) => t.status === "pending").length,
    overdue: tasks.filter((t) => t.status === "overdue").length,
    cancelled: tasks.filter((t) => t.status === "cancelled").length,
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-8 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)]">
        <p className="text-[#6F6F6F]">
          {isArabic ? 'جاري تحميل المهام...' : 'Loading tasks...'}
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-2xl p-8 text-center border border-[#C04B4B]/20">
        <p className="text-[#C04B4B]">
          {isArabic ? 'تعذر تحميل المهام.' : 'Failed to load tasks.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-[#1C1C1C]">{isArabic ? 'كل المهام' : 'All Tasks'}</h1>
        <span className="text-[#6F6F6F]" style={{ fontSize: "14px" }}>
          {filteredTasks.length} {isArabic ? 'مهمة' : 'tasks'}
        </span>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isArabic ? 'ابحث في المهام...' : 'Search tasks...'}
          className="w-full pl-11 pr-4 py-3 bg-white border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] placeholder:text-[#6F6F6F]/50 focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all shadow-[0px_2px_8px_rgba(0,0,0,0.04)]"
        />
      </div>

      {/* Status filter pills */}
      <div className="flex flex-wrap gap-2">
        {statuses.map((status) => (
          <button
            key={status}
            onClick={() => setFilterStatus(status)}
            className={`px-4 py-2 rounded-xl transition-all duration-300 ${
              filterStatus === status
                ? "bg-[#0F3B2E] text-white"
                : "bg-white text-[#6F6F6F] hover:bg-[#F4EFE9] border border-[#DDD6CC]/50"
            }`}
            style={{ fontSize: "13px" }}
          >
            {statusLabels[status]}
            <span className="ml-1.5 opacity-70">({statusCounts[status]})</span>
          </button>
        ))}
      </div>

      {/* Task List */}
      <div className="space-y-3">
        {filteredTasks.map((task) => (
          <div
            key={task.id}
            className="bg-white rounded-2xl p-5 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 hover:shadow-[0px_12px_32px_rgba(0,0,0,0.08)] transition-all duration-300"
          >
            <div className="flex flex-col gap-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1.5 ${getPriorityColor(task.priority)}`}
                  />
                  <div>
                    <h3 className="text-[#1C1C1C] mb-1">{task.title}</h3>
                    <p className="text-[#6F6F6F]" style={{ fontSize: "14px" }}>
                      {task.description && task.description.length > 80
                        ? task.description.slice(0, 80) + "..."
                        : task.description || (isArabic ? 'بدون وصف' : 'No description')}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-lg flex-shrink-0 ${getStatusColor(task.status)}`}
                  style={{ fontSize: "12px", fontWeight: 600 }}
                >
                  {getStatusLabel(task.status, isArabic)}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 ml-5.5">
                <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-[#6F6F6F]" style={{ fontSize: "13px" }}>
                  <span>{isArabic ? 'تاريخ التكليف' : 'Assigned'}: {formatDate(task.assignedDate, isArabic ? 'ar-SA' : 'en-US')}</span>
                  <span>{isArabic ? 'الموعد النهائي' : 'Deadline'}: {formatDate(task.deadline, isArabic ? 'ar-SA' : 'en-US')}</span>
                  <span className="flex items-center gap-1.5">
                    <div className={`w-2 h-2 rounded-full ${getPriorityColor(task.priority)}`} />
                    {getPriorityLabel(task.priority, isArabic)}
                  </span>
                  {task.caseNumber && <span>#{task.caseNumber}</span>}
                </div>

                <button
                  onClick={() => navigate(`/workspace/task/${task.id}`)}
                  className="px-5 py-2 bg-[#0F3B2E] hover:bg-[#123F35] text-white rounded-xl transition-all flex-shrink-0"
                  style={{ fontSize: "13px" }}
                >
                  {isArabic ? 'عرض المهمة' : 'View Task'}
                </button>
              </div>

              {/* Progress bar */}
              <div className="ml-5.5">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[#6F6F6F]" style={{ fontSize: "12px" }}>
                    {isArabic ? 'التقدم' : 'Progress'}
                  </span>
                  <span className="text-[#1C1C1C]" style={{ fontSize: "12px", fontWeight: 600 }}>
                    {task.progress}%
                  </span>
                </div>
                <div className="h-2 bg-[#F4EFE9] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${task.progress}%`,
                      backgroundColor: task.progress === 100 ? "#2E7D5B" : "#C6A85E",
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        ))}

        {filteredTasks.length === 0 && (
          <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)]">
            <Filter className="w-12 h-12 text-[#DDD6CC] mx-auto mb-3" />
            <p className="text-[#6F6F6F]">{isArabic ? 'لا توجد مهام تطابق البحث' : 'No tasks match your search'}</p>
          </div>
        )}
      </div>
    </div>
  );
}

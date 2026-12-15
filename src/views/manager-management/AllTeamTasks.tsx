import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ListTodo,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  User,
  Loader2,
  AlertCircle,
  Plus,
  Send,
} from "lucide-react";
import { getCurrentLanguage } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { enumLabel } from '@/shared/lib/enumLabel';

type TaskStatusView =
  | 'pending'
  | 'in-progress'
  | 'completed'
  | 'delayed'
  | 'cancelled';

type TaskPriorityView = 'low' | 'medium' | 'high';

interface TaskListItem {
  id: string;
  taskRef: string;
  title: string;
  assignedTo: string;
  assigneeId: string;
  status: TaskStatusView;
  priority: TaskPriorityView;
  dueDate: string;
  completedDate?: string | null;
  caseId?: string | null;
  caseNumber?: string | null;
  completionPercentage: number;
}

interface ManagerEmployeeItem {
  id: string;
}

function normalizeStatus(value?: string): TaskStatusView {
  const normalized = (value || '').toUpperCase();

  if (normalized === 'COMPLETED') return 'completed';
  if (normalized === 'IN_PROGRESS') return 'in-progress';
  if (normalized === 'DELAYED') return 'delayed';
  if (normalized === 'CANCELLED') return 'cancelled';
  return 'pending';
}

function normalizePriority(value?: string): TaskPriorityView {
  const normalized = (value || '').toUpperCase();

  if (normalized === 'LOW') return 'low';
  if (normalized === 'HIGH' || normalized === 'URGENT' || normalized === 'CRITICAL') {
    return 'high';
  }

  return 'medium';
}

function fallbackCompletionFromStatus(status: TaskStatusView): number {
  if (status === 'completed') return 100;
  if (status === 'in-progress') return 60;
  if (status === 'delayed') return 35;
  if (status === 'cancelled') return 0;
  return 15;
}

export function AllTeamTasks() {
  const navigate = useNavigate();
  const isArabic = getCurrentLanguage() === 'ar';
  const { get, post } = useApi();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterPriority, setFilterPriority] = useState("all");
  const [activeMessageTaskId, setActiveMessageTaskId] = useState<string | null>(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [isSendingTaskMessage, setIsSendingTaskMessage] = useState(false);
  const [messageFeedback, setMessageFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const {
    data: allTasks,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['manager-team-tasks'],
    queryFn: async () => {
      const [taskResponse, employeeResponse] = await Promise.all([
        get<{ data?: any[] }>('/tasks'),
        get<{ data?: ManagerEmployeeItem[] }>('/managers/me/employees'),
      ]);

      const managerEmployeeIds = new Set(
        (employeeResponse?.data || []).map((employee) => employee.id)
      );

      const tasks = (taskResponse?.data || [])
        .filter((task) => managerEmployeeIds.has(task.assigneeId))
        .map((task): TaskListItem => ({
          id: task.id,
          taskRef: task.taskId || task.id,
          title: task.title,
          assignedTo: task.assignedToName || task.assignee?.user?.fullName || (isArabic ? 'غير محدد' : 'Unassigned'),
          assigneeId: task.assigneeId,
          status: normalizeStatus(task.status),
          priority: normalizePriority(task.priority),
          dueDate: task.dueDate || task.deadline,
          completedDate: task.completedDate || null,
          caseId: task.caseId || null,
          caseNumber: task.caseNumber || null,
          completionPercentage:
            typeof task.completionPercentage === 'number'
              ? task.completionPercentage
              : fallbackCompletionFromStatus(normalizeStatus(task.status)),
        }));

      return tasks;
    },
    staleTime: 60 * 1000,
    refetchInterval: 15 * 1000,
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
  });

  const tasks = allTasks || [];
  const averageCompletion =
    tasks.length > 0
      ? Math.round(
          tasks.reduce((sum, task) => sum + (task.completionPercentage || 0), 0) /
            tasks.length
        )
      : 0;

  const formatDate = (value?: string | null) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';

    if (isArabic) {
      return date.toLocaleDateString('ar-SA');
    }

    return date.toISOString().split('T')[0];
  };

  const buildTaskMessageTemplate = (task: TaskListItem) => {
    const marker = `[TASK_REF:${task.id}]`;
    const caseRef = task.caseNumber || task.caseId || '-';

    if (isArabic) {
      return `${marker}\nمرجع القضية: ${caseRef}\nمرجع المهمة: ${task.taskRef}\nالرجاء تزويدي بتحديث واضح حول حالة هذه المهمة وأي عوائق موجودة.`;
    }

    return `${marker}\nCase Reference: ${caseRef}\nTask Reference: ${task.taskRef}\nPlease share an update on this task status and mention any blockers.`;
  };

  const openTaskMessageComposer = (task: TaskListItem) => {
    if (!task.caseId) {
      setMessageFeedback({
        type: 'error',
        text: isArabic
          ? 'لا يمكن إرسال رسالة مباشرة لأن المهمة غير مرتبطة بقضية.'
          : 'Cannot send a direct message because this task is not linked to a case.',
      });
      return;
    }

    setMessageFeedback(null);
    setActiveMessageTaskId(task.id);
    setMessageDraft(buildTaskMessageTemplate(task));
  };

  const closeTaskMessageComposer = () => {
    setActiveMessageTaskId(null);
    setMessageDraft('');
  };

  const sendTaskMessageToAssignee = async (task: TaskListItem) => {
    if (!task.caseId) {
      setMessageFeedback({
        type: 'error',
        text: isArabic
          ? 'القضية غير متاحة لهذه المهمة.'
          : 'Case reference is not available for this task.',
      });
      return;
    }

    const content = messageDraft.trim();
    if (!content) {
      setMessageFeedback({
        type: 'error',
        text: isArabic ? 'يرجى إدخال نص الرسالة.' : 'Please enter a message.',
      });
      return;
    }

    setIsSendingTaskMessage(true);
    setMessageFeedback(null);

    try {
      const query = new URLSearchParams({
        caseId: task.caseId,
        taskId: task.id,
        taskRef: task.taskRef,
        taskTitle: task.title,
        from: 'manager-tasks',
      }).toString();

      await post(`/managers/me/employees/${task.assigneeId}/messages`, {
        content,
        caseId: task.caseId,
        priority: task.status === 'delayed' ? 'HIGH' : 'NORMAL',
        actionUrl: `/workspace/messages?${query}`,
      });

      setMessageFeedback({
        type: 'success',
        text: isArabic
          ? `تم إرسال رسالة المهمة إلى ${task.assignedTo}.`
          : `Task message was sent to ${task.assignedTo}.`,
      });
      closeTaskMessageComposer();
    } catch (error: any) {
      setMessageFeedback({
        type: 'error',
        text:
          error?.message ||
          (isArabic
            ? 'تعذر إرسال الرسالة إلى الموظف.'
            : 'Failed to send message to assignee.'),
      });
    } finally {
      setIsSendingTaskMessage(false);
    }
  };

  // Filter tasks
  const filteredTasks = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();

    return tasks.filter((task) => {
      const caseRef = `${task.caseNumber || ''} ${task.caseId || ''}`.toLowerCase();
      const matchesSearch =
        task.title.toLowerCase().includes(term) ||
        task.assignedTo.toLowerCase().includes(term) ||
        caseRef.includes(term);

      const matchesStatus =
        filterStatus === 'all' ? true : task.status === filterStatus;
      const matchesPriority =
        filterPriority === 'all' ? true : task.priority === filterPriority;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [tasks, searchQuery, filterStatus, filterPriority]);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-5 h-5 text-[#2E7D5B]" />;
      case 'in-progress':
        return <Clock className="w-5 h-5 text-[#C6A85E]" />;
      case 'pending':
        return <AlertTriangle className="w-5 h-5 text-[#0F3B2E]" />;
      default:
        return <ListTodo className="w-5 h-5 text-[#6F6F6F]" />;
    }
  };

  const viewToDbStatus: Record<string, string> = {
    'completed': 'COMPLETED',
    'in-progress': 'IN_PROGRESS',
    'delayed': 'DELAYED',
    'cancelled': 'CANCELLED',
    'pending': 'PENDING',
  };

  const getStatusLabel = (status: string) => {
    const dbKey = viewToDbStatus[status] || status.toUpperCase().replace(/-/g, '_');
    return enumLabel('taskStatus', dbKey);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return '#2E7D5B';
      case 'in-progress':
        return '#C6A85E';
      case 'delayed':
        return '#C04B4B';
      case 'cancelled':
        return '#6F6F6F';
      case 'pending':
        return '#0F3B2E';
      default:
        return '#6F6F6F';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return '#D4874C';
      case 'medium':
        return '#C6A85E';
      case 'low':
        return '#2E7D5B';
      default:
        return '#6F6F6F';
    }
  };

  const getPriorityLabel = (priority: string) => {
    return enumLabel('priority', priority.toUpperCase());
  };

  const isOverdue = (dueDate: string, status: string) => {
    return (
      new Date(dueDate) < new Date() &&
      status !== 'completed' &&
      status !== 'cancelled'
    );
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <Loader2 className="w-10 h-10 animate-spin text-[#C6A85E] mx-auto mb-3" />
        <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
          {isArabic ? 'جاري تحميل المهام...' : 'Loading tasks...'}
        </p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#C04B4B]/20">
        <AlertCircle className="w-10 h-10 text-[#C04B4B] mx-auto mb-3" />
        <p className="text-[#C04B4B]" style={{ fontSize: '16px' }}>
          {isArabic ? 'تعذر تحميل مهام الفريق' : 'Failed to load team tasks'}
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[#1C1C1C]">{isArabic ? 'مهام الفريق' : 'Team Tasks'}</h1>
          <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
            {isArabic ? 'عرض وإدارة جميع مهام الفريق' : 'View and manage all team tasks'}
          </p>
        </div>
        <button
          onClick={() => navigate('/manager/tasks/new')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#C6A85E] text-white rounded-xl hover:bg-[#D4B76A] transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{isArabic ? 'تعيين مهمة' : 'Assign Task'}</span>
        </button>
      </div>

      {/* Search and Filters */}
      <div className="space-y-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]" />
          <input
            type="text"
            placeholder={isArabic ? 'ابحث عن المهام...' : 'Search tasks...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-3 bg-white border border-[#DDD6CC]/50 rounded-xl focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E]/20 transition-colors"
            style={{ fontSize: '14px' }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Status Filter */}
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-3 bg-white border border-[#DDD6CC]/50 rounded-xl focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E]/20 transition-colors"
            style={{ fontSize: '14px' }}
          >
            <option value="all">{isArabic ? 'جميع الحالات' : 'All Status'}</option>
            <option value="pending">{isArabic ? 'قيد الانتظار' : 'Pending'}</option>
            <option value="in-progress">{isArabic ? 'قيد التنفيذ' : 'In Progress'}</option>
            <option value="completed">{isArabic ? 'مكتملة' : 'Completed'}</option>
            <option value="delayed">{isArabic ? 'متأخرة' : 'Delayed'}</option>
            <option value="cancelled">{isArabic ? 'ملغاة' : 'Cancelled'}</option>
          </select>

          {/* Priority Filter */}
          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="px-4 py-3 bg-white border border-[#DDD6CC]/50 rounded-xl focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E]/20 transition-colors"
            style={{ fontSize: '14px' }}
          >
            <option value="all">{isArabic ? 'جميع الأولويات' : 'All Priorities'}</option>
            <option value="high">{isArabic ? 'عالية' : 'High'}</option>
            <option value="medium">{isArabic ? 'متوسطة' : 'Medium'}</option>
            <option value="low">{isArabic ? 'منخفضة' : 'Low'}</option>
          </select>
        </div>
      </div>

      {/* Tasks Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
            {isArabic ? 'إجمالي المهام' : 'Total Tasks'}
          </p>
          <p className="text-[#1C1C1C] text-2xl font-bold mt-2">{tasks.length}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
            {isArabic ? 'مكتملة' : 'Completed'}
          </p>
          <p className="text-[#2E7D5B] text-2xl font-bold mt-2">
            {tasks.filter(t => t.status === 'completed').length}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
            {isArabic ? 'قيد التنفيذ' : 'In Progress'}
          </p>
          <p className="text-[#C6A85E] text-2xl font-bold mt-2">
            {tasks.filter(t => t.status === 'in-progress').length}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
            {isArabic ? 'متأخرة' : 'Overdue'}
          </p>
          <p className="text-[#C04B4B] text-2xl font-bold mt-2">
            {tasks.filter(t => isOverdue(t.dueDate, t.status)).length}
          </p>
        </div>
      </div>

      {messageFeedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            messageFeedback.type === 'success'
              ? 'bg-[#2E7D5B]/8 border-[#2E7D5B]/30 text-[#2E7D5B]'
              : 'bg-[#C04B4B]/8 border-[#C04B4B]/30 text-[#C04B4B]'
          }`}
        >
          {messageFeedback.text}
        </div>
      )}

      <div className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <div className="flex items-center justify-between mb-2">
          <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
            {isArabic ? 'متوسط إنجاز المهام' : 'Average Task Completion'}
          </p>
          <p className="text-[#0F3B2E] text-lg font-bold">{averageCompletion}%</p>
        </div>
        <div className="h-2 bg-[#F4EFE9] rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${averageCompletion}%`, backgroundColor: '#0F3B2E' }}
          />
        </div>
      </div>

      {/* Tasks List */}
      <div className="space-y-3">
        {filteredTasks.length > 0 ? (
          filteredTasks.map((task) => (
            <div
              key={task.id}
              className={`bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border transition-all duration-300 ${
                isOverdue(task.dueDate, task.status)
                  ? 'border-[#C04B4B] bg-[#C04B4B]/5'
                  : 'border-[#DDD6CC]/30 hover:shadow-[0px_12px_32px_rgba(0,0,0,0.08)]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                {/* Status and Title */}
                <div className="flex items-start gap-3 flex-1">
                  {getStatusIcon(task.status)}
                  <div className="flex-1 min-w-0">
                    <h4 className="text-[#1C1C1C] font-medium mb-1">{task.title}</h4>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[#6F6F6F]" style={{ fontSize: '12px' }}>
                        {task.taskRef} • {task.caseNumber || task.caseId || '-'}
                      </span>
                      {isOverdue(task.dueDate, task.status) && (
                        <span className="text-[#C04B4B] font-medium" style={{ fontSize: '12px' }}>
                          • {isArabic ? 'متأخرة' : 'OVERDUE'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Assigned To */}
                <div className="hidden sm:flex items-center gap-2 text-[#6F6F6F]" style={{ fontSize: '13px' }}>
                  <User className="w-4 h-4" />
                  {task.assignedTo}
                </div>

                {/* Priority Badge */}
                <div>
                  <span
                    className="inline-block px-3 py-1 rounded-full text-white text-xs font-medium"
                    style={{ backgroundColor: getPriorityColor(task.priority) }}
                  >
                    {getPriorityLabel(task.priority)}
                  </span>
                </div>

                {/* Status Badge */}
                <div>
                  <span
                    className="inline-block px-3 py-1 rounded-full text-white text-xs font-medium"
                    style={{ backgroundColor: getStatusColor(task.status) }}
                  >
                    {getStatusLabel(task.status)}
                  </span>
                </div>

                {/* Due Date */}
                <div className="text-right">
                  <p className="text-[#1C1C1C]" style={{ fontSize: '13px' }}>
                    {formatDate(task.dueDate)}
                  </p>
                  {task.completedDate && (
                    <p className="text-[#6F6F6F]" style={{ fontSize: '11px' }}>
                      {isArabic ? 'مكتملة:' : 'Completed:'} {formatDate(task.completedDate)}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-[#6F6F6F]" style={{ fontSize: '12px' }}>
                    {isArabic ? 'نسبة الإنجاز' : 'Completion'}
                  </p>
                  <p className="text-[#0F3B2E] font-semibold" style={{ fontSize: '12px' }}>
                    {task.completionPercentage}%
                  </p>
                </div>
                <div className="h-2 bg-[#F4EFE9] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${task.completionPercentage}%`,
                      backgroundColor:
                        task.completionPercentage >= 100
                          ? '#2E7D5B'
                          : task.status === 'delayed'
                            ? '#C04B4B'
                            : '#C6A85E',
                    }}
                  />
                </div>
              </div>

              {/* Mobile Assigned To */}
              <div className="sm:hidden mt-3 pt-3 border-t border-[#DDD6CC]/30 flex items-center gap-2 text-[#6F6F6F]" style={{ fontSize: '12px' }}>
                <User className="w-4 h-4" />
                {task.assignedTo}
              </div>

              <div className="mt-3 pt-3 border-t border-[#DDD6CC]/30 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[#6F6F6F]" style={{ fontSize: '12px' }}>
                  {isArabic
                    ? 'إرسال تنبيه مباشر للموظف المكلّف'
                    : 'Send a direct task-linked message to assignee'}
                </p>

                <button
                  type="button"
                  onClick={() => openTaskMessageComposer(task)}
                  disabled={isSendingTaskMessage && activeMessageTaskId === task.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0F3B2E] text-white hover:bg-[#0F3B2E]/90 disabled:opacity-60 transition-colors"
                  style={{ fontSize: '12px' }}
                >
                  <Send className="w-3.5 h-3.5" />
                  {isArabic ? 'مراسلة الموظف' : 'Message Assignee'}
                </button>
              </div>

              {activeMessageTaskId === task.id && (
                <div className="mt-3 rounded-xl border border-[#DDD6CC]/40 bg-[#F8F5F1] p-3 space-y-2">
                  <textarea
                    value={messageDraft}
                    onChange={(event) => setMessageDraft(event.target.value)}
                    rows={4}
                    placeholder={
                      isArabic
                        ? 'اكتب رسالة مرتبطة بهذه المهمة...'
                        : 'Write a task-linked message...'
                    }
                    className="w-full rounded-lg border border-[#DDD6CC] bg-white p-3 text-sm text-[#1C1C1C] outline-none focus:ring-2 focus:ring-[#C6A85E]/35"
                  />

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={closeTaskMessageComposer}
                      className="px-3 py-1.5 rounded-lg border border-[#DDD6CC] text-[#6F6F6F] hover:bg-white"
                      style={{ fontSize: '12px' }}
                    >
                      {isArabic ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={() => sendTaskMessageToAssignee(task)}
                      disabled={isSendingTaskMessage || !messageDraft.trim()}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#C6A85E] text-white hover:bg-[#D4B76A] disabled:opacity-60"
                      style={{ fontSize: '12px' }}
                    >
                      <Send className="w-3.5 h-3.5" />
                      {isSendingTaskMessage
                        ? isArabic
                          ? 'جاري الإرسال...'
                          : 'Sending...'
                        : isArabic
                          ? 'إرسال'
                          : 'Send'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
            <ListTodo className="w-12 h-12 text-[#DDD6CC] mx-auto mb-3" />
            <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
              {isArabic ? 'لم يتم العثور على مهام' : 'No tasks found'}
            </p>
            <p className="text-[#999] mt-1" style={{ fontSize: '13px' }}>
              {isArabic ? 'حاول تغيير معايير البحث' : 'Try adjusting your search criteria'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

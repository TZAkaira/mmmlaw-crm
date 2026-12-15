import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, Save, FileText, Timer, MessageSquare } from "lucide-react";
import { useApi } from "@/shared/lib/useApi";
import { toast } from "sonner";
import { getCurrentLanguage } from '@/shared/copy';
import {
  ApiTaskItem,
  TaskViewStatus,
  fetchEmployeeTaskDetailResponse,
  formatDate,
  getPriorityColor,
  getPriorityLabel,
  getStatusColor,
  getStatusLabel,
  mapApiTaskToView,
  normalizeTaskStatus,
  updateEmployeeTaskWithFallback,
} from './taskUtils';

function toBackendTaskStatus(status: TaskViewStatus): string {
  switch (status) {
    case 'in-progress':
      return 'IN_PROGRESS';
    case 'completed':
      return 'COMPLETED';
    case 'overdue':
      return 'DELAYED';
    case 'cancelled':
      return 'CANCELLED';
    case 'pending':
    default:
      return 'PENDING';
  }
}

export function TaskDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { get, put } = useApi();
  const isArabic = getCurrentLanguage() === 'ar';

  const { data, isLoading, error } = useQuery({
    queryKey: ['employee-task-detail', id],
    queryFn: async () => fetchEmployeeTaskDetailResponse(get, id || ''),
    enabled: !!id,
    staleTime: 30 * 1000,
  });

  const task = data?.data ? mapApiTaskToView(data.data) : null;

  const [status, setStatus] = useState<TaskViewStatus>('pending');
  const [notes, setNotes] = useState('');
  const [actualTime, setActualTime] = useState<string>('');

  useEffect(() => {
    if (!data?.data) return;
    setStatus(normalizeTaskStatus(data.data.status));
    setNotes(data.data.notes || '');
    setActualTime(
      data.data.actualTime !== null && data.data.actualTime !== undefined
        ? String(data.data.actualTime)
        : ''
    );
  }, [data]);

  const updateTaskMutation = useMutation({
    mutationFn: async () => {
      if (!id) return;

      const parsedActualTime = actualTime.trim() ? Number(actualTime) : undefined;
      return updateEmployeeTaskWithFallback(put, id, {
        status: toBackendTaskStatus(status),
        notes,
        actualTime:
          parsedActualTime !== undefined && !Number.isNaN(parsedActualTime)
            ? parsedActualTime
            : undefined,
      });
    },
    onSuccess: () => {
      toast.success(isArabic ? 'تم حفظ التحديث بنجاح' : 'Changes saved successfully');
    },
    onError: () => {
      toast.error(isArabic ? 'تعذر حفظ التحديث' : 'Failed to save changes');
    },
  });

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-8 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)]">
        <p className="text-[#6F6F6F]">{isArabic ? 'جاري تحميل المهمة...' : 'Loading task...'}</p>
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="text-center py-20">
        <FileText className="w-16 h-16 text-[#DDD6CC] mx-auto mb-4" />
        <h2 className="text-[#1C1C1C] mb-2">{isArabic ? 'المهمة غير موجودة' : 'Task not found'}</h2>
        <button
          onClick={() => navigate('/workspace/tasks')}
          className="px-6 py-2.5 bg-[#0F3B2E] text-white rounded-xl hover:bg-[#123F35] transition-all"
          style={{ fontSize: '14px' }}
        >
          {isArabic ? 'العودة للمهام' : 'Back to tasks'}
        </button>
      </div>
    );
  }

  const progress = task.progress;

  const canMessageManager = Boolean(task.caseId);

  const handleMessageManager = () => {
    if (!task.caseId) {
      toast.error(
        isArabic
          ? 'لا يمكن فتح الرسائل لأن المهمة غير مرتبطة بقضية.'
          : 'Cannot open task conversation because this task is not linked to a case.'
      );
      return;
    }

    const query = new URLSearchParams({
      caseId: task.caseId,
      taskId: task.id,
      taskRef: task.taskRef,
      taskTitle: task.title,
      from: 'employee-task-detail',
    }).toString();

    navigate(`/workspace/messages?${query}`);
  };

  return (
    <div className="space-y-6 max-w-[800px] mx-auto">
      {/* Back button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-[#6F6F6F] hover:text-[#1C1C1C] transition-colors"
          style={{ fontSize: '14px' }}
        >
          <ArrowRight className="w-4 h-4" />
          <span>{isArabic ? 'رجوع' : 'Back'}</span>
        </button>

        <button
          onClick={handleMessageManager}
          disabled={!canMessageManager}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F3B2E] hover:bg-[#123F35] disabled:bg-[#9A9A9A] disabled:cursor-not-allowed text-white transition-all"
          style={{ fontSize: '13px' }}
        >
          <MessageSquare className="w-4 h-4" />
          <span>{isArabic ? 'مراسلة المدير حول المهمة' : 'Message Manager About Task'}</span>
        </button>
      </div>

      {/* Main Task Card */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
          <div className="flex items-start gap-3">
            <div className={`w-3 h-3 rounded-full mt-2 flex-shrink-0 ${getPriorityColor(task.priority)}`} />
            <div>
              <h1 className="text-[#1C1C1C] mb-1" style={{ fontSize: '24px' }}>{task.title}</h1>
              <span className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
                {isArabic ? 'الأولوية' : 'Priority'}: {getPriorityLabel(task.priority, isArabic)}
              </span>
            </div>
          </div>
          <span
            className={`px-4 py-1.5 rounded-lg flex-shrink-0 ${getStatusColor(status)}`}
            style={{ fontSize: '13px', fontWeight: 600 }}
          >
            {getStatusLabel(status, isArabic)}
          </span>
        </div>

        <p className="text-[#6F6F6F] mb-8 leading-relaxed" style={{ fontSize: '15px' }}>
          {task.description || (isArabic ? 'لا يوجد وصف متاح لهذه المهمة.' : 'No description available for this task.')}
        </p>

        {/* Task Information */}
        <div className="bg-[#F4EFE9] rounded-xl p-5 mb-8">
          <h3 className="text-[#1C1C1C] mb-4">{isArabic ? 'معلومات المهمة' : 'Task Information'}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <p className="text-[#6F6F6F] mb-1" style={{ fontSize: '13px' }}>{isArabic ? 'تاريخ البدء' : 'Start Date'}</p>
              <p className="text-[#1C1C1C]" style={{ fontSize: '15px', fontWeight: 600 }}>
                {formatDate(task.assignedDate, isArabic ? 'ar-SA' : 'en-US')}
              </p>
            </div>
            <div>
              <p className="text-[#6F6F6F] mb-1" style={{ fontSize: '13px' }}>{isArabic ? 'الموعد النهائي' : 'Deadline'}</p>
              <p className="text-[#1C1C1C]" style={{ fontSize: '15px', fontWeight: 600 }}>
                {formatDate(task.deadline, isArabic ? 'ar-SA' : 'en-US')}
              </p>
            </div>
            <div>
              <p className="text-[#6F6F6F] mb-1" style={{ fontSize: '13px' }}>{isArabic ? 'الحالة' : 'Status'}</p>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskViewStatus)}
                className="w-full py-2 px-3 bg-white border border-[#DDD6CC] rounded-xl text-[#1C1C1C] focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all cursor-pointer"
                style={{ fontSize: '14px' }}
              >
                <option value="in-progress">{isArabic ? 'قيد التنفيذ' : 'In Progress'}</option>
                <option value="completed">{isArabic ? 'مكتملة' : 'Completed'}</option>
                <option value="pending">{isArabic ? 'قيد الانتظار' : 'Pending'}</option>
                <option value="overdue">{isArabic ? 'متأخرة' : 'Overdue'}</option>
                <option value="cancelled">{isArabic ? 'ملغاة' : 'Cancelled'}</option>
              </select>
            </div>
          </div>
        </div>

        <div className="mb-8 bg-[#F4EFE9] rounded-xl p-5">
          <h3 className="text-[#1C1C1C] mb-3 flex items-center gap-2">
            <Timer className="w-4 h-4" />
            {isArabic ? 'الوقت المسجل' : 'Logged Time'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-[#6F6F6F] mb-1" style={{ fontSize: '13px' }}>
                {isArabic ? 'الوقت المتوقع (دقيقة)' : 'Estimated Time (min)'}
              </p>
              <p className="text-[#1C1C1C]" style={{ fontSize: '15px', fontWeight: 600 }}>
                {task.estimatedTime ?? '-'}
              </p>
            </div>
            <div>
              <p className="text-[#6F6F6F] mb-1" style={{ fontSize: '13px' }}>
                {isArabic ? 'الوقت الفعلي (دقيقة)' : 'Actual Time (min)'}
              </p>
              <input
                type="number"
                min="0"
                value={actualTime}
                onChange={(e) => setActualTime(e.target.value)}
                className="w-full py-2 px-3 bg-white border border-[#DDD6CC] rounded-xl text-[#1C1C1C] focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                style={{ fontSize: '14px' }}
              />
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[#1C1C1C]">{isArabic ? 'نسبة الإنجاز' : 'Progress'}</h3>
            <span className="text-[#C6A85E]" style={{ fontSize: '18px', fontWeight: 700 }}>{progress}%</span>
          </div>
          <div className="h-3 bg-[#F4EFE9] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${progress}%`,
                backgroundColor: progress === 100 ? '#2E7D5B' : '#C6A85E',
              }}
            />
          </div>
        </div>

        {/* Notes */}
        <div className="mb-8">
          <h3 className="text-[#1C1C1C] mb-3">{isArabic ? 'ملاحظات' : 'Notes'}</h3>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            placeholder={isArabic ? 'أضف ملاحظاتك هنا...' : 'Add your notes here...'}
            className="w-full p-4 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] placeholder:text-[#6F6F6F]/50 focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all resize-none"
          />
        </div>

        {/* Save Button */}
        <button
          onClick={() => updateTaskMutation.mutate()}
          disabled={updateTaskMutation.isPending}
          className="w-full sm:w-auto px-8 py-3 bg-[#C6A85E] hover:bg-[#D4B76A] text-white rounded-xl transition-all duration-300 shadow-[0px_4px_12px_rgba(198,168,94,0.3)] flex items-center justify-center gap-2"
        >
          <Save className="w-4 h-4" />
          <span>
            {updateTaskMutation.isPending
              ? (isArabic ? 'جاري الحفظ...' : 'Saving...')
              : (isArabic ? 'حفظ التحديث' : 'Save Changes')}
          </span>
        </button>
      </div>
    </div>
  );
}

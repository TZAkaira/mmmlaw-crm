import { tr } from '@/shared/copy';
import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router";
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Calendar,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Loader2,
  AlertCircle,
  MessageSquare,
} from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getCurrentLanguage } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { enumLabel } from '@/shared/lib/enumLabel';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Textarea } from '@/shared/ui/textarea';

interface EmployeeProfile {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string | null;
  department: string;
  joinDate: string;
  isActive: boolean;
}

interface EmployeeMetrics {
  productivity: number;
  tasksCompleted: number;
  tasksPending: number;
  tasksOverdue: number;
  averageTimeToCompleteDays: number | null;
  qualityScore: number;
  attendanceRate: number;
  casesClosed: number;
}

interface EmployeeTask {
  id: string;
  title: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'DELAYED' | 'CANCELLED';
  dueDate: string;
  completedDate: string | null;
  createdDate: string;
}

interface EmployeePerformancePayload {
  employee: EmployeeProfile;
  metrics: EmployeeMetrics;
  recentTasks: EmployeeTask[];
}

interface ManagerCaseTeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface ManagerCaseListItem {
  id: string;
  caseNumber: string;
  description?: string | null;
  status: string;
  teamMembers: ManagerCaseTeamMember[];
}

type MessagePriority = 'HIGH' | 'NORMAL' | 'LOW';

export function EmployeePerformance() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isArabic = getCurrentLanguage() === 'ar';
  const { get, post } = useApi();
  const [isMessageDialogOpen, setIsMessageDialogOpen] = useState(false);
  const [messageContent, setMessageContent] = useState('');
  const [messagePriority, setMessagePriority] = useState<MessagePriority>('NORMAL');
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [sendMessageFeedback, setSendMessageFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const {
    data,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['manager-employee-performance', id],
    queryFn: async () => {
      const response = await get<{ data?: EmployeePerformancePayload }>(
        `/managers/me/employees/${id}/performance`
      );
      return response?.data || null;
    },
    enabled: Boolean(id),
    staleTime: 2 * 60 * 1000,
  });

  const { data: managerCasesResponse, isLoading: isLoadingManagerCases } = useQuery({
    queryKey: ['manager-cases-for-employee-message', id],
    queryFn: async () => {
      const response = await get<{ data?: ManagerCaseListItem[] }>('/manager/cases');
      return response?.data || [];
    },
    enabled: Boolean(id),
    staleTime: 60 * 1000,
  });

  const noDataLabel = isArabic ? 'غير متوفر' : 'Not available';

  const formatDate = (value?: string | null) => {
    if (!value) return noDataLabel;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return noDataLabel;

    if (isArabic) {
      return parsed.toLocaleDateString('ar-SA');
    }

    return parsed.toISOString().split('T')[0];
  };

  const normalizeTaskStatus = (status: EmployeeTask['status']) => {
    switch (status) {
      case 'COMPLETED':
        return 'completed';
      case 'IN_PROGRESS':
        return 'in-progress';
      case 'PENDING':
        return 'pending';
      case 'DELAYED':
        return 'delayed';
      case 'CANCELLED':
        return 'cancelled';
      default:
        return 'pending';
    }
  };

  const employee = data?.employee || null;
  const metrics = data?.metrics || null;
  const recentTasks = data?.recentTasks || [];

  const avatar = useMemo(() => {
    if (!employee?.name) return 'NA';
    const parts = employee.name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [employee?.name]);

  const averageTimeLabel =
    metrics?.averageTimeToCompleteDays !== null &&
    metrics?.averageTimeToCompleteDays !== undefined
      ? `${metrics.averageTimeToCompleteDays} ${isArabic ? 'يوم' : 'days'}`
      : noDataLabel;

  const employeeCaseOptions = useMemo(() => {
    const managerCases = managerCasesResponse || [];

    return managerCases.filter((item) =>
      item.teamMembers.some((member) => member.id === id)
    );
  }, [id, managerCasesResponse]);

  useEffect(() => {
    if (!isMessageDialogOpen) return;
    if (selectedCaseId) return;
    if (employeeCaseOptions.length === 0) return;

    setSelectedCaseId(employeeCaseOptions[0].id);
  }, [employeeCaseOptions, isMessageDialogOpen, selectedCaseId]);

  const sendEmployeeMessageMutation = useMutation({
    mutationFn: async () => {
      if (!id) {
        throw new Error(tr('Invalid employee ID', 'معرّف الموظف غير صالح'));
      }

      return post(`/managers/me/employees/${id}/messages`, {
        content: messageContent.trim(),
        priority: messagePriority,
        caseId: selectedCaseId,
        actionUrl: `/workspace/messages?caseId=${selectedCaseId}`,
      });
    },
    onSuccess: () => {
      setSendMessageFeedback({
        type: 'success',
        text: isArabic ? 'تم إرسال الرسالة بنجاح' : 'Message sent successfully',
      });
      setMessageContent('');
      setMessagePriority('NORMAL');
      setSelectedCaseId(employeeCaseOptions[0]?.id || '');
      setIsMessageDialogOpen(false);
    },
    onError: () => {
      setSendMessageFeedback({
        type: 'error',
        text: isArabic
          ? 'تعذر إرسال الرسالة، حاول مرة أخرى'
          : 'Failed to send message. Please try again.',
      });
    },
  });

  const handleSendMessage = () => {
    if (!messageContent.trim()) {
      setSendMessageFeedback({
        type: 'error',
        text: isArabic ? 'الرسالة مطلوبة' : 'Message content is required',
      });
      return;
    }

    if (!selectedCaseId) {
      setSendMessageFeedback({
        type: 'error',
        text: isArabic ? 'اختر قضية مرتبطة بالرسالة' : 'Please select a case reference for this message',
      });
      return;
    }

    sendEmployeeMessageMutation.mutate();
  };

  if (!id) {
    return (
      <div className="bg-white rounded-2xl p-10 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#C04B4B]/20">
        <AlertCircle className="w-10 h-10 text-[#C04B4B] mx-auto mb-3" />
        <p className="text-[#C04B4B]">{isArabic ? 'معرف الموظف غير صالح' : 'Invalid employee ID'}</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-10 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <Loader2 className="w-10 h-10 animate-spin text-[#C6A85E] mx-auto mb-3" />
        <p className="text-[#6F6F6F]">{isArabic ? 'جاري تحميل أداء الموظف...' : 'Loading employee performance...'}</p>
      </div>
    );
  }

  if (isError || !employee || !metrics) {
    return (
      <div className="bg-white rounded-2xl p-10 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#C04B4B]/20">
        <AlertCircle className="w-10 h-10 text-[#C04B4B] mx-auto mb-3" />
        <p className="text-[#C04B4B]">{isArabic ? 'تعذر تحميل بيانات الموظف' : 'Failed to load employee details'}</p>
        <button
          onClick={() => refetch()}
          className="mt-4 px-4 py-2 rounded-lg bg-[#C6A85E] text-white hover:bg-[#D4B76A] transition-colors"
        >
          {isArabic ? 'إعادة المحاولة' : 'Retry'}
        </button>
      </div>
    );
  }

  const performanceCards = [
    {
      label: isArabic ? 'إنتاجية' : 'Productivity',
      value: `${metrics.productivity || 0}%`,
      icon: TrendingUp,
      color: '#2E7D5B',
      bg: 'bg-[#2E7D5B]/10',
    },
    {
      label: isArabic ? 'المهام المكتملة' : 'Tasks Completed',
      value: metrics.tasksCompleted || 0,
      icon: CheckCircle2,
      color: '#C6A85E',
      bg: 'bg-[#C6A85E]/10',
    },
    {
      label: isArabic ? 'المهام المعلقة' : 'Pending Tasks',
      value: metrics.tasksPending || 0,
      icon: Clock,
      color: '#0F3B2E',
      bg: 'bg-[#0F3B2E]/10',
    },
    {
      label: isArabic ? 'المهام المتأخرة' : 'Overdue Tasks',
      value: metrics.tasksOverdue || 0,
      icon: AlertTriangle,
      color: '#C04B4B',
      bg: 'bg-[#C04B4B]/10',
    },
  ];

  const getTaskStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return '#2E7D5B';
      case 'in-progress':
        return '#C6A85E';
      case 'pending':
        return '#0F3B2E';
      case 'delayed':
        return '#C04B4B';
      case 'cancelled':
        return '#6F6F6F';
      default:
        return '#6F6F6F';
    }
  };

  const getTaskStatusLabel = (status: string) => {
    if (isArabic) {
      switch (status) {
        case 'completed':
          return 'مكتملة';
        case 'in-progress':
          return 'قيد التنفيذ';
        case 'pending':
          return 'معلقة';
        case 'delayed':
          return 'متأخرة';
        case 'cancelled':
          return 'ملغاة';
        default:
          return status;
      }
    }

    if (status === 'in-progress') return 'In-progress';
    if (status === 'delayed') return 'Delayed';
    if (status === 'cancelled') return 'Cancelled';
    return status.charAt(0).toUpperCase() + status.slice(1);
  };

  return (
    <div className="space-y-6">
      {/* Header with Back Button */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/manager/team')}
          className="p-2 hover:bg-[#F5F3F0] rounded-lg transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-[#C6A85E]" />
        </button>
        <div>
          <h1 className="text-[#1C1C1C]">{isArabic ? 'أداء الموظف' : 'Employee Performance'}</h1>
          <p className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>
            {isArabic ? 'عرض تفاصيل الأداء والمقاييس' : 'View performance details and metrics'}
          </p>
        </div>
      </div>

      {/* Employee Card */}
      <div className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
          <div className="w-16 h-16 bg-[#C6A85E]/15 rounded-full flex items-center justify-center flex-shrink-0">
            <span className="text-[#C6A85E] font-bold text-2xl">{avatar}</span>
          </div>
          <div className="flex-1">
            <h2 className="text-[#1C1C1C] text-xl font-bold mb-1">{employee.name}</h2>
            <p className="text-[#C6A85E] font-medium mb-3">{enumLabel('role', employee.role)}</p>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#C6A85E]" />
                <a href={`mailto:${employee.email}`} className="text-[#0066CC] hover:underline">
                  {employee.email || noDataLabel}
                </a>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#C6A85E]" />
                <span className="text-[#1C1C1C]">{employee.phone || noDataLabel}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#C6A85E]" />
                <span className="text-[#1C1C1C]">{employee.department || noDataLabel}</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#C6A85E]" />
                <span className="text-[#1C1C1C]">
                  {isArabic ? 'منذ' : 'Since'} {formatDate(employee.joinDate)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Performance Metrics - 4 columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {performanceCards.map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-2xl p-5 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30"
          >
            <div className={`w-10 h-10 ${card.bg} rounded-lg flex items-center justify-center mb-3`}>
              <card.icon className="w-5 h-5" style={{ color: card.color }} />
            </div>
            <p className="text-[#1C1C1C]" style={{ fontSize: '32px', fontWeight: 700 }}>
              {card.value}
            </p>
            <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
              {card.label}
            </p>
          </div>
        ))}
      </div>

      {/* Detailed Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <h3 className="text-[#1C1C1C] font-bold mb-4">{isArabic ? 'مقاييس الجودة' : 'Quality Metrics'}</h3>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>
                  {isArabic ? 'درجة الجودة' : 'Quality Score'}
                </span>
                <span className="text-[#1C1C1C] font-bold">{metrics.qualityScore || 0}%</span>
              </div>
              <div className="w-full h-2 bg-[#DDD6CC]/30 rounded-full overflow-hidden">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${metrics.qualityScore || 0}%`,
                    backgroundColor: '#2E7D5B',
                  }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>
                  {isArabic ? 'حضور' : 'Attendance'}
                </span>
                <span className="text-[10px] font-medium text-[#9A9A9A] bg-[#F4EFE9] px-2 py-0.5 rounded-full">
                  {isArabic ? 'قريباً' : 'Coming soon'}
                </span>
              </div>
              <p className="text-[12px] text-[#9A9A9A]">
                {isArabic
                  ? 'سيتم تفعيل مقياس الحضور بمجرد إطلاق وحدة الحضور.'
                  : 'The attendance metric will activate once the attendance module launches.'}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <h3 className="text-[#1C1C1C] font-bold mb-4">{isArabic ? 'الإحصائيات' : 'Statistics'}</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>
                {isArabic ? 'متوسط وقت الإنجاز' : 'Avg Time to Complete'}
              </span>
              <span className="text-[#1C1C1C] font-bold">{averageTimeLabel}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>
                {isArabic ? 'القضايا المقفولة' : 'Cases Closed'}
              </span>
              <span className="text-[#1C1C1C] font-bold">{metrics.casesClosed || 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Tasks */}
      <div>
        <h3 className="text-[#1C1C1C] font-bold mb-4">{isArabic ? 'المهام الأخيرة' : 'Recent Tasks'}</h3>
        <div className="space-y-3">
          {recentTasks.length > 0 ? (
            recentTasks.map((task) => {
              const normalizedStatus = normalizeTaskStatus(task.status);

              return (
                <div
                  key={task.id}
                  className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex-1">
                      <h4 className="text-[#1C1C1C] font-medium mb-1">{task.title}</h4>
                      <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
                        {isArabic ? 'تاريخ الاستحقاق:' : 'Due:'} {formatDate(task.dueDate)}
                        {task.completedDate && ` | ${isArabic ? 'مكتملة:' : 'Completed:'} ${formatDate(task.completedDate)}`}
                      </p>
                    </div>
                    <span
                      className="px-3 py-1 rounded-full text-white text-xs font-medium whitespace-nowrap"
                      style={{ backgroundColor: getTaskStatusColor(normalizedStatus) }}
                    >
                      {getTaskStatusLabel(normalizedStatus)}
                    </span>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="bg-white rounded-2xl p-6 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
              <p className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>
                {isArabic ? 'لا توجد مهام حديثة لهذا الموظف' : 'No recent tasks for this employee'}
              </p>
            </div>
          )}
        </div>
      </div>

      {sendMessageFeedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            sendMessageFeedback.type === 'success'
              ? 'border-[#2E7D5B]/30 bg-[#2E7D5B]/10 text-[#2E7D5B]'
              : 'border-[#C04B4B]/30 bg-[#C04B4B]/10 text-[#C04B4B]'
          }`}
        >
          {sendMessageFeedback.text}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-3">
        <button
          onClick={() => navigate(`/manager/team/${id}/assign`)}
          className="flex-1 px-4 py-3 bg-[#C6A85E] text-white rounded-xl font-medium hover:bg-[#D4B76A] transition-colors"
        >
          {isArabic ? 'تعيين مهمة' : 'Assign Task'}
        </button>
        <button
          type="button"
          onClick={() => {
            setSendMessageFeedback(null);
            if (employeeCaseOptions.length > 0) {
              setSelectedCaseId((previous) => previous || employeeCaseOptions[0].id);
            }
            setIsMessageDialogOpen(true);
          }}
          className="flex-1 px-4 py-3 bg-white border border-[#DDD6CC] text-[#1C1C1C] rounded-xl font-medium hover:bg-[#F5F3F0] transition-colors flex items-center justify-center gap-2"
        >
          <MessageSquare className="w-4 h-4" />
          {isArabic ? 'إرسال رسالة' : 'Send Message'}
        </button>
      </div>

      <Dialog open={isMessageDialogOpen} onOpenChange={setIsMessageDialogOpen}>
        <DialogContent className="max-w-lg rounded-2xl border border-[#E8E1D8]/40 bg-white shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-medium text-[#1C1C1C]">
              {isArabic ? 'إرسال رسالة للموظف' : 'Send Message to Employee'}
            </DialogTitle>
            <DialogDescription className="text-[13px] text-[#5A5A5A]">
              {isArabic
                ? `إرسال رسالة داخل سياق قضية إلى ${employee.name}`
                : `Send a case-linked internal message to ${employee.name}`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <label className="text-[13px] font-medium text-[#1C1C1C]">
                {isArabic ? 'مرجع القضية (إلزامي)' : 'Case reference (required)'}
              </label>
              {isLoadingManagerCases ? (
                <p className="mt-2 text-[12px] text-[#9A9A9A]">
                  {isArabic ? 'جاري تحميل القضايا...' : 'Loading cases...'}
                </p>
              ) : employeeCaseOptions.length === 0 ? (
                <p className="mt-2 text-[12px] text-[#C04B4B]">
                  {isArabic
                    ? 'لا توجد قضايا مسندة لهذا الموظف ضمن نطاقك الإداري.'
                    : 'No manager-scoped cases are currently assigned to this employee.'}
                </p>
              ) : (
                <select
                  value={selectedCaseId}
                  onChange={(event) => setSelectedCaseId(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#E8E1D8] px-3 py-2 text-[13px] bg-white text-[#1C1C1C]"
                >
                  {employeeCaseOptions.map((caseItem) => (
                    <option key={caseItem.id} value={caseItem.id}>
                      {caseItem.caseNumber} - {enumLabel('caseStatus', caseItem.status)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="text-[13px] font-medium text-[#1C1C1C]">
                {isArabic ? 'الأولوية' : 'Priority'}
              </label>
              <select
                value={messagePriority}
                onChange={(event) =>
                  setMessagePriority(event.target.value as MessagePriority)
                }
                className="mt-2 w-full rounded-lg border border-[#E8E1D8] px-3 py-2 text-[13px] bg-white text-[#1C1C1C]"
              >
                <option value="NORMAL">{isArabic ? 'عادية' : 'Normal'}</option>
                <option value="HIGH">{isArabic ? 'عالية' : 'High'}</option>
                <option value="LOW">{isArabic ? 'منخفضة' : 'Low'}</option>
              </select>
            </div>

            <div>
              <label className="text-[13px] font-medium text-[#1C1C1C]">
                {isArabic ? 'محتوى الرسالة' : 'Message content'}
              </label>
              <Textarea
                value={messageContent}
                onChange={(event) => setMessageContent(event.target.value)}
                placeholder={
                  isArabic
                    ? 'اكتب رسالة قصيرة للموظف...'
                    : 'Write a short message for the employee...'
                }
                className="mt-2 rounded-lg border border-[#E8E1D8] text-[13px] bg-white text-[#1C1C1C]"
                rows={5}
                maxLength={2000}
              />
              <p className="text-[12px] text-[#9A9A9A] mt-1">
                {messageContent.length} / 2000
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsMessageDialogOpen(false)}
              className="px-4 py-2 border border-[#DDD6CC] rounded-xl text-[#1C1C1C] hover:bg-[#F5F3F0] transition-colors"
              disabled={sendEmployeeMessageMutation.isPending}
            >
              {isArabic ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handleSendMessage}
              disabled={sendEmployeeMessageMutation.isPending || !selectedCaseId}
              className="px-4 py-2 bg-[#0F3B2E] text-white rounded-xl hover:bg-[#0F3B2E]/90 transition-colors disabled:opacity-60"
            >
              {sendEmployeeMessageMutation.isPending
                ? isArabic
                  ? 'جاري الإرسال...'
                  : 'Sending...'
                : isArabic
                  ? 'إرسال'
                  : 'Send'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

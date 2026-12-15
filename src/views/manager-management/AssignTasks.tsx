import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, AlertCircle, Loader2 } from "lucide-react";
import { getCurrentLanguage } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';

interface TeamMemberItem {
  id: string;
  name: string;
  jobTitle: string;
  isActive?: boolean;
}

interface CaseItem {
  id: string;
  caseNumber?: string | null;
  description?: string | null;
}

export function AssignTasks() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isArabic = getCurrentLanguage() === 'ar';
  const { get, post } = useApi();
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    assignedTo: id || '',
    priority: 'medium',
    dueDate: '',
    caseId: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const {
    data: teamMembersResponse,
    isLoading: isLoadingTeamMembers,
    isError: teamMembersError,
    refetch: refetchTeamMembers,
  } = useQuery({
    queryKey: ['manager-team-members-for-task'],
    queryFn: () => get<{ data?: TeamMemberItem[] }>('/managers/me/employees'),
    staleTime: 60 * 1000,
  });

  const {
    data: caseResponse,
    isLoading: isLoadingCases,
    isError: caseError,
    refetch: refetchCases,
  } = useQuery({
    queryKey: ['manager-cases-for-task'],
    queryFn: () => get<{ data?: CaseItem[] }>('/manager/cases'),
    staleTime: 60 * 1000,
  });

  const teamMembers = useMemo(() =>
    (teamMembersResponse?.data || []).filter(
      (member) => member.isActive !== false
    ),
    [teamMembersResponse?.data]
  );

  const caseList = caseResponse?.data || [];

  useEffect(() => {
    if (!id) return;

    const isValidEmployee = teamMembers.some((member) => member.id === id);
    if (!isValidEmployee) return;

    setFormData((prev) => ({
      ...prev,
      assignedTo: id,
    }));
  }, [id, teamMembers]);

  const createTaskMutation = useMutation({
    mutationFn: async () => {
      return post('/tasks', {
        title: formData.title.trim(),
        description: formData.description.trim(),
        assignedToId: formData.assignedTo,
        priority: formData.priority.toUpperCase(),
        dueDate: formData.dueDate,
        caseId: formData.caseId || undefined,
        status: 'PENDING',
        category: 'GENERAL',
      });
    },
    onSuccess: async () => {
      setSubmitted(true);
      setSubmitError('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manager-team-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      ]);

      setTimeout(() => {
        navigate('/manager/tasks');
      }, 1200);
    },
    onError: (error: Error) => {
      setSubmitError(
        error.message ||
          (isArabic
            ? 'تعذر إنشاء المهمة، حاول مرة أخرى'
            : 'Failed to create task, please try again')
      );
    },
  });

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.title.trim()) {
      newErrors.title = isArabic ? 'العنوان مطلوب' : 'Title is required';
    }
    if (!formData.description.trim()) {
      newErrors.description = isArabic ? 'الوصف مطلوب' : 'Description is required';
    }
    if (!formData.assignedTo) {
      newErrors.assignedTo = isArabic ? 'الموظف مطلوب' : 'Employee is required';
    }
    if (!formData.dueDate) {
      newErrors.dueDate = isArabic ? 'تاريخ الاستحقاق مطلوب' : 'Due date is required';
    } else {
      const selectedDate = new Date(formData.dueDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (selectedDate < today) {
        newErrors.dueDate = isArabic ? 'يجب أن يكون التاريخ في المستقبل' : 'Due date must be in the future';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
    // Clear error for this field when user starts typing
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: '',
      }));
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    if (validateForm()) {
      setSubmitError('');
      createTaskMutation.mutate();
    }
  };

  const getAssignedEmployeeName = () => {
    const employee = teamMembers.find(e => e.id === formData.assignedTo);
    return employee?.name || '';
  };

  if (isLoadingTeamMembers || isLoadingCases) {
    return (
      <div className="bg-white rounded-2xl p-10 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <Loader2 className="w-10 h-10 animate-spin text-[#C6A85E] mx-auto mb-3" />
        <p className="text-[#6F6F6F]">
          {isArabic ? 'جاري تحميل بيانات المهمة...' : 'Loading task setup data...'}
        </p>
      </div>
    );
  }

  if (teamMembersError || caseError) {
    return (
      <div className="bg-white rounded-2xl p-10 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#C04B4B]/20">
        <AlertCircle className="w-10 h-10 text-[#C04B4B] mx-auto mb-3" />
        <p className="text-[#C04B4B]">
          {isArabic ? 'تعذر تحميل بيانات النموذج' : 'Failed to load form data'}
        </p>
        <button
          onClick={() => {
            refetchTeamMembers();
            refetchCases();
          }}
          className="mt-4 px-4 py-2 rounded-lg bg-[#C6A85E] text-white hover:bg-[#D4B76A] transition-colors"
        >
          {isArabic ? 'إعادة المحاولة' : 'Retry'}
        </button>
      </div>
    );
  }

  if (!teamMembers.length) {
    return (
      <div className="bg-white rounded-2xl p-10 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <AlertCircle className="w-10 h-10 text-[#C6A85E] mx-auto mb-3" />
        <p className="text-[#6F6F6F]">
          {isArabic ? 'لا يوجد موظفون في فريقك حالياً' : 'No team members found for task assignment'}
        </p>
        <button
          onClick={() => navigate('/manager/team')}
          className="mt-4 px-4 py-2 rounded-lg bg-[#C6A85E] text-white hover:bg-[#D4B76A] transition-colors"
        >
          {isArabic ? 'الذهاب لإدارة الفريق' : 'Go to Team Management'}
        </button>
      </div>
    );
  }

  const isSubmitting = createTaskMutation.isPending;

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
          <h1 className="text-[#1C1C1C]">
            {isArabic ? 'تعيين المهمة' : 'Assign Task'}
            {getAssignedEmployeeName() && ` - ${getAssignedEmployeeName()}`}
          </h1>
          <p className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>
            {isArabic ? 'أنشئ وعيّن مهمة جديدة لموظفك' : 'Create and assign a new task to your team member'}
          </p>
        </div>
      </div>

      {/* Success Message */}
      {submitted && (
        <div className="bg-[#2E7D5B]/10 border border-[#2E7D5B]/30 rounded-xl p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-[#2E7D5B]" />
          <span className="text-[#2E7D5B] font-medium">
            {isArabic ? 'تم تعيين المهمة بنجاح!' : 'Task assigned successfully!'}
          </span>
        </div>
      )}

      {submitError && (
        <div className="bg-[#C04B4B]/10 border border-[#C04B4B]/30 rounded-xl p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-[#C04B4B]" />
          <span className="text-[#C04B4B] font-medium">{submitError}</span>
        </div>
      )}

      {/* Form Card */}
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 space-y-6">
        {/* Task Title */}
        <div>
          <label className="block text-[#1C1C1C] font-medium mb-2" style={{ fontSize: '14px' }}>
            {isArabic ? 'عنوان المهمة' : 'Task Title'} <span className="text-[#C04B4B]">*</span>
          </label>
          <input
            type="text"
            name="title"
            value={formData.title}
            onChange={handleChange}
            placeholder={isArabic ? 'مثال: مراجعة المستندات' : 'E.g., Review documents'}
            className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-1 transition-colors ${
              errors.title
                ? 'border-[#C04B4B] focus:border-[#C04B4B] focus:ring-[#C04B4B]/20'
                : 'border-[#DDD6CC]/50 focus:border-[#C6A85E] focus:ring-[#C6A85E]/20'
            }`}
            style={{ fontSize: '14px' }}
            disabled={submitted || isSubmitting}
          />
          {errors.title && (
            <p className="text-[#C04B4B] mt-1" style={{ fontSize: '12px' }}>
              {errors.title}
            </p>
          )}
        </div>

        {/* Employee Selection */}
        <div>
          <label className="block text-[#1C1C1C] font-medium mb-2" style={{ fontSize: '14px' }}>
            {isArabic ? 'تعيين إلى' : 'Assign To'} <span className="text-[#C04B4B]">*</span>
          </label>
          <select
            name="assignedTo"
            value={formData.assignedTo}
            onChange={handleChange}
            className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-1 transition-colors ${
              errors.assignedTo
                ? 'border-[#C04B4B] focus:border-[#C04B4B] focus:ring-[#C04B4B]/20'
                : 'border-[#DDD6CC]/50 focus:border-[#C6A85E] focus:ring-[#C6A85E]/20'
            }`}
            style={{ fontSize: '14px' }}
            disabled={submitted || isSubmitting}
          >
            <option value="">
              {isArabic ? '-- اختر موظف --' : '-- Select Employee --'}
            </option>
            {teamMembers.map(member => (
              <option key={member.id} value={member.id}>
                {member.name} - {member.jobTitle}
              </option>
            ))}
          </select>
          {errors.assignedTo && (
            <p className="text-[#C04B4B] mt-1" style={{ fontSize: '12px' }}>
              {errors.assignedTo}
            </p>
          )}
        </div>

        {/* Task Description */}
        <div>
          <label className="block text-[#1C1C1C] font-medium mb-2" style={{ fontSize: '14px' }}>
            {isArabic ? 'الوصف' : 'Description'} <span className="text-[#C04B4B]">*</span>
          </label>
          <textarea
            name="description"
            value={formData.description}
            onChange={handleChange}
            placeholder={isArabic ? 'أدخل تفاصيل المهمة...' : 'Enter task details...'}
            rows={4}
            className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-1 transition-colors resize-none ${
              errors.description
                ? 'border-[#C04B4B] focus:border-[#C04B4B] focus:ring-[#C04B4B]/20'
                : 'border-[#DDD6CC]/50 focus:border-[#C6A85E] focus:ring-[#C6A85E]/20'
            }`}
            style={{ fontSize: '14px' }}
            disabled={submitted || isSubmitting}
          />
          {errors.description && (
            <p className="text-[#C04B4B] mt-1" style={{ fontSize: '12px' }}>
              {errors.description}
            </p>
          )}
        </div>

        {/* Grid: Priority, Case, Due Date */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Priority */}
          <div>
            <label className="block text-[#1C1C1C] font-medium mb-2" style={{ fontSize: '14px' }}>
              {isArabic ? 'الأولوية' : 'Priority'}
            </label>
            <select
              name="priority"
              value={formData.priority}
              onChange={handleChange}
              className="w-full px-4 py-3 border border-[#DDD6CC]/50 rounded-xl focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E]/20 transition-colors"
              style={{ fontSize: '14px' }}
              disabled={submitted || isSubmitting}
            >
              <option value="low">{isArabic ? 'منخفضة' : 'Low'}</option>
              <option value="medium">{isArabic ? 'متوسطة' : 'Medium'}</option>
              <option value="high">{isArabic ? 'عالية' : 'High'}</option>
            </select>
          </div>

          {/* Case Selection */}
          <div>
            <label className="block text-[#1C1C1C] font-medium mb-2" style={{ fontSize: '14px' }}>
              {isArabic ? 'الملف' : 'Case'}
            </label>
            <select
              name="caseId"
              value={formData.caseId}
              onChange={handleChange}
              className="w-full px-4 py-3 border border-[#DDD6CC]/50 rounded-xl focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E]/20 transition-colors"
              style={{ fontSize: '14px' }}
              disabled={submitted || isSubmitting}
            >
              <option value="">{isArabic ? '-- اختياري --' : '-- Optional --'}</option>
              {caseList.map(caseItem => (
                <option key={caseItem.id} value={caseItem.id}>
                  {caseItem.caseNumber || caseItem.id}
                  {caseItem.description ? ` - ${caseItem.description}` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Due Date */}
          <div>
            <label className="block text-[#1C1C1C] font-medium mb-2" style={{ fontSize: '14px' }}>
              {isArabic ? 'تاريخ الاستحقاق' : 'Due Date'} <span className="text-[#C04B4B]">*</span>
            </label>
            <input
              type="date"
              name="dueDate"
              value={formData.dueDate}
              onChange={handleChange}
              className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-1 transition-colors ${
                errors.dueDate
                  ? 'border-[#C04B4B] focus:border-[#C04B4B] focus:ring-[#C04B4B]/20'
                  : 'border-[#DDD6CC]/50 focus:border-[#C6A85E] focus:ring-[#C6A85E]/20'
              }`}
              style={{ fontSize: '14px' }}
              disabled={submitted || isSubmitting}
            />
            {errors.dueDate && (
              <p className="text-[#C04B4B] mt-1" style={{ fontSize: '12px' }}>
                {errors.dueDate}
              </p>
            )}
          </div>
        </div>

        {/* Form Actions */}
        <div className="flex gap-3 pt-4 border-t border-[#DDD6CC]/30">
          <button
            type="button"
            onClick={() => navigate('/manager/team')}
            className="flex-1 px-4 py-3 bg-white border border-[#DDD6CC] text-[#1C1C1C] rounded-xl font-medium hover:bg-[#F5F3F0] transition-colors"
            disabled={submitted || isSubmitting}
          >
            {isArabic ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            className="flex-1 px-4 py-3 bg-[#C6A85E] text-white rounded-xl font-medium hover:bg-[#D4B76A] transition-colors disabled:opacity-50"
            disabled={submitted || isSubmitting}
          >
            {isSubmitting
              ? (isArabic ? 'جاري التعيين...' : 'Assigning...')
              : (isArabic ? 'تعيين المهمة' : 'Assign Task')}
          </button>
        </div>
      </form>

      {/* Info Box */}
      <div className="bg-[#0F3B2E]/5 border border-[#0F3B2E]/20 rounded-xl p-4 flex gap-3">
        <AlertCircle className="w-5 h-5 text-[#0F3B2E] flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-[#0F3B2E] font-medium" style={{ fontSize: '14px' }}>
            {isArabic ? 'ملاحظة' : 'Note'}
          </p>
          <p className="text-[#0F3B2E]/80" style={{ fontSize: '13px' }}>
            {isArabic
              ? 'سيتم إرسال إشعار للموظف عند تعيين المهمة. تأكد من توضيح جميع المتطلبات في الوصف.'
              : 'The employee will be notified when the task is assigned. Make sure to clarify all requirements in the description.'}
          </p>
        </div>
      </div>
    </div>
  );
}

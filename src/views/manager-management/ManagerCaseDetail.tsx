import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CalendarDays, Loader2, MessageSquare, Users } from 'lucide-react';
import { useApi } from '@/shared/lib/useApi';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { getCurrentLanguage } from '@/shared/copy';
import { enumLabel } from '@/shared/lib/enumLabel';
import { CaseDocumentsSection } from '@/views/common/documents/CaseDocumentsSection';
import { CaseLockBadge } from '@/shared/ui/CaseLockBadge';

const isArabic = getCurrentLanguage() === 'ar';
const BackArrow = isArabic ? ArrowRight : ArrowLeft;

interface ManagerEmployee {
  id: string;
  name: string;
  email: string;
  jobTitle?: string;
  isActive?: boolean;
}

function getPriorityClass(priority: string) {
  switch (priority) {
    case 'URGENT':
    case 'HIGH':
      return 'bg-[#C94D4D]/10 text-[#C94D4D] border-[#C94D4D]/20';
    case 'MEDIUM':
      return 'bg-[#C6A85E]/10 text-[#C6A85E] border-[#C6A85E]/20';
    default:
      return 'bg-[#2E7D5B]/10 text-[#2E7D5B] border-[#2E7D5B]/20';
  }
}

function getStatusClass(status: string) {
  switch (status) {
    case 'OPEN':
    case 'IN_PROGRESS':
      return 'bg-[#2E7D5B]/10 text-[#2E7D5B] border-[#2E7D5B]/20';
    case 'PENDING':
    case 'UNDER_REVIEW':
      return 'bg-[#C6A85E]/10 text-[#C6A85E] border-[#C6A85E]/20';
    case 'CLOSED':
    case 'COMPLETED':
      return 'bg-[#9A9A9A]/15 text-[#5A5A5A] border-[#9A9A9A]/20';
    default:
      return 'bg-[#0F3B2E]/8 text-[#0F3B2E] border-[#0F3B2E]/15';
  }
}

export function ManagerCaseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { get, patch } = useApi();
  const queryClient = useQueryClient();

  const [isManageAccessOpen, setIsManageAccessOpen] = useState(false);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [primaryEmployeeId, setPrimaryEmployeeId] = useState('');
  const [assignmentError, setAssignmentError] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['manager-case-detail', id],
    queryFn: async () => get<{ data: any }>(`/manager/cases/${id}`),
    enabled: !!id,
    staleTime: 60 * 1000,
  });

  const { data: managerEmployeesResponse, isLoading: isLoadingManagerEmployees } =
    useQuery({
      queryKey: ['manager-team-employees'],
      queryFn: async () => get<{ data: ManagerEmployee[] }>('/managers/me/employees'),
      staleTime: 2 * 60 * 1000,
    });

  const caseItem = data?.data;
  const managerEmployees = (managerEmployeesResponse?.data || []).filter(
    (employee) => employee.isActive !== false
  );

  const assignedMembers = useMemo(
    () => caseItem?.assignedEmployees || [],
    [caseItem]
  );

  const updateAssignmentsMutation = useMutation({
    mutationFn: async () => {
      if (!id) {
        throw new Error(isArabic ? 'معرّف القضية مفقود' : 'Case ID is missing');
      }

      if (selectedEmployeeIds.length === 0) {
        throw new Error(isArabic ? 'اختر عضو فريق واحد على الأقل' : 'Select at least one team member');
      }

      if (!primaryEmployeeId || !selectedEmployeeIds.includes(primaryEmployeeId)) {
        throw new Error(isArabic ? 'اختر مكلّفًا رئيسيًا من الأعضاء المحددين' : 'Select a primary assignee from selected members');
      }

      return patch(`/manager/cases/${id}/team-assignments`, {
        employeeIds: selectedEmployeeIds,
        primaryEmployeeId,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['manager-case-detail', id],
      });
      setIsManageAccessOpen(false);
      setAssignmentError(null);
    },
    onError: (error: Error) => {
      setAssignmentError(error.message || (isArabic ? 'فشل في تحديث صلاحيات القضية' : 'Failed to update case access'));
    },
  });

  const openManageAccessModal = () => {
    if (!caseItem) return;

    const currentAssignmentIds = (caseItem.assignedEmployees || [])
      .map((assignment: any) => assignment.employee?.id)
      .filter((employeeId: string | undefined): employeeId is string => Boolean(employeeId));

    const fallbackPrimaryId = caseItem.assignedEmployee?.id;
    const initialSelected = Array.from(
      new Set(
        currentAssignmentIds.length > 0
          ? currentAssignmentIds
          : fallbackPrimaryId
            ? [fallbackPrimaryId]
            : []
      )
    );

    setSelectedEmployeeIds(initialSelected);
    setPrimaryEmployeeId(
      initialSelected.includes(fallbackPrimaryId)
        ? fallbackPrimaryId
        : initialSelected[0] || ''
    );
    setAssignmentError(null);
    setIsManageAccessOpen(true);
  };

  const toggleEmployeeSelection = (employeeId: string) => {
    setAssignmentError(null);

    if (selectedEmployeeIds.includes(employeeId)) {
      const next = selectedEmployeeIds.filter((idValue) => idValue !== employeeId);
      setSelectedEmployeeIds(next);

      if (primaryEmployeeId === employeeId) {
        setPrimaryEmployeeId(next[0] || '');
      }
      return;
    }

    if (selectedEmployeeIds.length >= 3) {
      setAssignmentError(isArabic ? 'يمكن تعيين 3 أعضاء فريق كحد أقصى للقضية.' : 'A case can have up to 3 assigned team members.');
      return;
    }

    const next = [...selectedEmployeeIds, employeeId];
    setSelectedEmployeeIds(next);

    if (!primaryEmployeeId || !next.includes(primaryEmployeeId)) {
      setPrimaryEmployeeId(employeeId);
    }
  };

  const canSaveAssignments =
    selectedEmployeeIds.length > 0 &&
    !!primaryEmployeeId &&
    selectedEmployeeIds.includes(primaryEmployeeId) &&
    !updateAssignmentsMutation.isPending;

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-8 text-[#9A9A9A]">
        {isArabic ? 'جاري تحميل تفاصيل القضية...' : 'Loading case details...'}
      </div>
    );
  }

  if (error || !caseItem) {
    return (
      <div className="space-y-4">
        <Button
          onClick={() => navigate('/manager/cases')}
          variant="outline"
          className="border border-[#DDD6CC]"
        >
          <BackArrow className="w-4 h-4 me-1" />
          {isArabic ? 'العودة للقضايا' : 'Back to cases'}
        </Button>
        <div className="rounded-2xl border border-[#C94D4D]/30 bg-[#C94D4D]/5 p-6 text-[#C94D4D]">
          {isArabic ? 'تعذّر تحميل تفاصيل هذه القضية.' : 'Unable to load this case detail.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button
          onClick={() => navigate('/manager/cases')}
          variant="outline"
          className="border border-[#DDD6CC]"
        >
          <BackArrow className="w-4 h-4 me-1" />
          {isArabic ? 'العودة للقضايا' : 'Back to cases'}
        </Button>

        <div className="flex items-center gap-2">
          <Button
            onClick={openManageAccessModal}
            variant="outline"
            className="border border-[#DDD6CC]"
          >
            <Users className="w-4 h-4 me-1" />
            {isArabic ? 'إدارة صلاحيات القضية' : 'Manage Case Access'}
          </Button>

          <Button
            onClick={() => navigate(`/manager/messages?caseId=${id}`)}
            variant="outline"
            className="border border-[#DDD6CC]"
          >
            <MessageSquare className="w-4 h-4 me-1" />
            {isArabic ? 'محادثة القضية' : 'Open case chat'}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-6 shadow-[0_2px_16px_rgba(0,0,0,0.04)] space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[24px] font-semibold text-[#1C1C1C]">
            {caseItem.caseNumber}
          </h1>
          <Badge className={`border ${getStatusClass(caseItem.status)}`}>
            {enumLabel('caseStatus', caseItem.status)}
          </Badge>
          <Badge className={`border ${getPriorityClass(caseItem.priority)}`}>
            {enumLabel('priority', caseItem.priority)}
          </Badge>
          <CaseLockBadge unlocked={caseItem.unlocked} />
        </div>

        <p className="text-[18px] text-[#1C1C1C]">{caseItem.title}</p>
        <p className="text-[14px] text-[#6F6F6F]">{caseItem.description || (isArabic ? 'لا يوجد وصف.' : 'No description provided.')}</p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-[13px] text-[#5A5A5A]">
          <div>{isArabic ? 'العميل' : 'Client'}: {caseItem.client?.user?.fullName || '-'}</div>
          <div>{isArabic ? 'المكلّف الرئيسي' : 'Primary Assignee'}: {caseItem.assignedEmployee?.user?.fullName || '-'}</div>
          <div>{isArabic ? 'الفريق' : 'Team'}: {caseItem.team?.name || '-'}</div>
          <div>{isArabic ? 'المحكمة' : 'Court'}: {caseItem.court || '-'}</div>
          <div>
            <CalendarDays className="inline w-4 h-4 me-1" />
            {isArabic ? 'تاريخ الإنشاء' : 'Created'}: {new Date(caseItem.createdAt).toLocaleDateString()}
          </div>
          <div>
            <CalendarDays className="inline w-4 h-4 me-1" />
            {isArabic ? 'آخر تحديث' : 'Updated'}: {new Date(caseItem.updatedAt).toLocaleDateString()}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-5">
          <h2 className="text-[16px] font-semibold text-[#1C1C1C] mb-3 flex items-center gap-2">
            <Users className="w-4 h-4" />
            {isArabic ? 'أعضاء الفريق المكلّفين' : 'Assigned Team Members'}
          </h2>
          <div className="space-y-2">
            {assignedMembers.length === 0 ? (
              <p className="text-[13px] text-[#9A9A9A]">{isArabic ? 'لا يوجد أعضاء مكلّفين.' : 'No members assigned.'}</p>
            ) : (
              assignedMembers.map((assignment: any) => (
                <div
                  key={assignment.id}
                  className="rounded-lg border border-[#E8E1D8] px-3 py-2 text-[13px]"
                >
                  <p className="text-[#1C1C1C] font-medium">{assignment.employee?.fullName || '-'}</p>
                  <p className="text-[#6F6F6F] text-[12px]">{enumLabel('caseRole', assignment.role)}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-5">
          <h2 className="text-[16px] font-semibold text-[#1C1C1C] mb-3 flex items-center gap-2">
            <MessageSquare className="w-4 h-4" />
            {isArabic ? 'آخر الرسائل' : 'Latest Messages'}
          </h2>
          <div className="space-y-2">
            {(caseItem.messages || []).slice(-6).map((message: any) => (
              <div key={message.id} className="rounded-lg border border-[#E8E1D8] p-3">
                <p className="text-[12px] text-[#6F6F6F]">
                  {message.author?.fullName || (isArabic ? 'غير معروف' : 'Unknown')}
                </p>
                <p className="text-[13px] text-[#1C1C1C]">{message.content}</p>
              </div>
            ))}
            {(!caseItem.messages || caseItem.messages.length === 0) && (
              <p className="text-[13px] text-[#9A9A9A]">{isArabic ? 'لا توجد رسائل بعد.' : 'No messages yet.'}</p>
            )}
          </div>
          {(caseItem.messages || []).length > 6 && (
            <button
              onClick={() => navigate(`/manager/messages?caseId=${id}`)}
              className="mt-3 text-[12px] font-medium text-[#0F3B2E] hover:underline"
            >
              {isArabic
                ? `عرض كل الرسائل (${caseItem.messages.length})`
                : `View all messages (${caseItem.messages.length})`}
            </button>
          )}
        </div>
      </div>

      {/* Documents, Requests & POA */}
      {id && <CaseDocumentsSection caseId={id} role="MANAGER" caseClosed={caseItem?.status === 'CLOSED'} />}

      <Dialog
        open={isManageAccessOpen}
        onOpenChange={(open) => {
          setIsManageAccessOpen(open);
          if (!open) {
            setAssignmentError(null);
          }
        }}
      >
        <DialogContent className="max-w-2xl rounded-2xl border border-[#E8E1D8]/50 bg-white shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-medium text-[#1C1C1C]">
              {isArabic ? 'إدارة صلاحيات القضية' : 'Manage Case Access'}
            </DialogTitle>
            <DialogDescription className="text-[13px] text-[#5A5A5A]">
              {isArabic
                ? 'أضف أو أزل أو غيّر أعضاء الفريق الذين يمكنهم الوصول إلى هذه القضية. اختر مكلّفًا رئيسيًا واحدًا.'
                : 'Add, remove, or switch team members who can access this case. Select one primary assignee.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="rounded-lg border border-[#E8E1D8] bg-[#F7F3EE]/50 px-3 py-2 text-[12px] text-[#5A5A5A]">
              {isArabic ? `تم اختيار ${selectedEmployeeIds.length} / 3 أعضاء فريق` : `Selected ${selectedEmployeeIds.length} / 3 team members`}
            </div>

            {isLoadingManagerEmployees ? (
              <div className="text-[13px] text-[#9A9A9A]">{isArabic ? 'جاري تحميل أعضاء الفريق...' : 'Loading team members...'}</div>
            ) : managerEmployees.length === 0 ? (
              <div className="rounded-lg border border-[#E8E1D8] bg-[#F7F3EE]/40 p-4 text-[13px] text-[#6F6F6F]">
                {isArabic ? 'لا يوجد أعضاء فريق نشطين متاحين للتكليف.' : 'No active team members are available for assignment.'}
              </div>
            ) : (
              <div className="max-h-[380px] overflow-auto space-y-2 pe-1">
                {managerEmployees.map((employee) => {
                  const isSelected = selectedEmployeeIds.includes(employee.id);
                  const isPrimary = primaryEmployeeId === employee.id;

                  return (
                    <div
                      key={employee.id}
                      className={`rounded-lg border px-3 py-3 ${
                        isSelected
                          ? 'border-[#2E7D5B]/40 bg-[#2E7D5B]/5'
                          : 'border-[#E8E1D8] bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <label className="flex items-start gap-3 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleEmployeeSelection(employee.id)}
                            className="mt-1 h-4 w-4 accent-[#2E7D5B]"
                          />
                          <div>
                            <p className="text-[13px] font-medium text-[#1C1C1C]">
                              {employee.name}
                            </p>
                            <p className="text-[12px] text-[#6F6F6F]">{employee.email}</p>
                            {employee.jobTitle && (
                              <p className="text-[12px] text-[#9A9A9A] mt-1">
                                {employee.jobTitle}
                              </p>
                            )}
                          </div>
                        </label>

                        <label className="flex items-center gap-2 text-[12px] text-[#1C1C1C] whitespace-nowrap">
                          <input
                            type="radio"
                            name="primaryAssignee"
                            checked={isPrimary}
                            disabled={!isSelected}
                            onChange={() => setPrimaryEmployeeId(employee.id)}
                            className="h-4 w-4 accent-[#2E7D5B]"
                          />
                          {isArabic ? 'رئيسي' : 'Primary'}
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {assignmentError && (
              <div className="rounded-lg border border-[#C94D4D]/30 bg-[#C94D4D]/5 px-3 py-2 text-[12px] text-[#C94D4D]">
                {assignmentError}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              className="border border-[#DDD6CC]"
              onClick={() => setIsManageAccessOpen(false)}
              disabled={updateAssignmentsMutation.isPending}
            >
              {isArabic ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              className="bg-[#2E7D5B] hover:bg-[#2E7D5B]/90 text-white"
              onClick={() => {
                updateAssignmentsMutation.mutate();
              }}
              disabled={!canSaveAssignments}
            >
              {updateAssignmentsMutation.isPending && (
                <Loader2 className="w-4 h-4 me-2 animate-spin" />
              )}
              {isArabic ? 'حفظ الصلاحيات' : 'Save Access'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default ManagerCaseDetail;

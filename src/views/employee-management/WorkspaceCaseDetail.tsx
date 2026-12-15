import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, MessageSquare, Send, Users } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { useApi } from '@/shared/lib/useApi';
import { getCurrentLanguage } from '@/shared/copy';
import { enumLabel } from '@/shared/lib/enumLabel';
import { useAuth } from '@/hooks/useAuth';
import { CaseDocumentsSection } from '@/views/common/documents/CaseDocumentsSection';
import { CaseLockBadge } from '@/shared/ui/CaseLockBadge';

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

export function WorkspaceCaseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { get, post } = useApi();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isArabic = getCurrentLanguage() === 'ar';
  const [messageText, setMessageText] = useState('');
  const [isInternal, setIsInternal] = useState(true);

  const { data, isLoading, error } = useQuery({
    queryKey: ['employee-case-detail', id],
    queryFn: async () => get<{ data: any }>(`/employee/cases/${id}`),
    enabled: !!id,
    staleTime: 60 * 1000,
  });

  const caseItem = data?.data;
  const messages = useMemo(() => caseItem?.messages || [], [caseItem]);
  const teamMembers = useMemo(() => caseItem?.assignedEmployees || [], [caseItem]);

  const postMessageMutation = useMutation({
    mutationFn: async (content: string) => {
      return post(`/cases/${id}/messages`, {
        content,
        isInternal,
      });
    },
    onSuccess: async () => {
      setMessageText('');
      await queryClient.invalidateQueries({ queryKey: ['employee-case-detail', id] });
    },
  });

  const handleSendMessage = async () => {
    const content = messageText.trim();
    if (!content || !id) return;

    try {
      await postMessageMutation.mutateAsync(content);
    } catch (err) {
      console.error('Failed to send case message:', err);
    }
  };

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
          onClick={() => navigate('/workspace/cases')}
          variant="outline"
          className="border border-[#DDD6CC]"
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          {isArabic ? 'العودة للقضايا' : 'Back to cases'}
        </Button>
        <div className="rounded-2xl border border-[#C94D4D]/30 bg-[#C94D4D]/5 p-6 text-[#C94D4D]">
          {isArabic ? 'تعذر تحميل تفاصيل القضية.' : 'Unable to load this case detail.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button
          onClick={() => navigate('/workspace/cases')}
          variant="outline"
          className="border border-[#DDD6CC]"
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          {isArabic ? 'العودة للقضايا' : 'Back to cases'}
        </Button>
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
        <p className="text-[14px] text-[#6F6F6F]">
          {caseItem.description || (isArabic ? 'لا يوجد وصف متاح.' : 'No description provided.')}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-[13px] text-[#5A5A5A]">
          <div>{isArabic ? 'العميل' : 'Client'}: {caseItem.client?.user?.fullName || '-'}</div>
          <div>
            {isArabic ? 'المكلّف الرئيسي' : 'Primary Assignee'}:{' '}
            {caseItem.assignedEmployee?.user?.fullName || '-'}
          </div>
          <div>{isArabic ? 'الفريق' : 'Team'}: {caseItem.team?.name || '-'}</div>
          <div>{isArabic ? 'المحكمة' : 'Court'}: {caseItem.court || '-'}</div>
          <div>
            <CalendarDays className="inline w-4 h-4 mr-1" />
            {isArabic ? 'تاريخ الإنشاء' : 'Created'}:{' '}
            {new Date(caseItem.createdAt).toLocaleDateString()}
          </div>
          <div>
            <CalendarDays className="inline w-4 h-4 mr-1" />
            {isArabic ? 'آخر تحديث' : 'Updated'}:{' '}
            {new Date(caseItem.updatedAt).toLocaleDateString()}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-5">
          <h2 className="text-[16px] font-semibold text-[#1C1C1C] mb-3 flex items-center gap-2">
            <Users className="w-4 h-4" />
            {isArabic ? 'أعضاء الفريق المكلّفون' : 'Assigned Team Members'}
          </h2>
          <div className="space-y-2">
            {teamMembers.length === 0 ? (
              <p className="text-[13px] text-[#9A9A9A]">
                {isArabic ? 'لا يوجد أعضاء مكلّفين.' : 'No members assigned.'}
              </p>
            ) : (
              teamMembers.map((assignment: any) => (
                <div
                  key={assignment.id}
                  className="rounded-lg border border-[#E8E1D8] px-3 py-2 text-[13px]"
                >
                  <p className="text-[#1C1C1C] font-medium">
                    {assignment.employee?.fullName || '-'}
                    {assignment.employee?.id === user?.id && (
                      <span className="ml-1 text-[#0F3B2E] font-semibold">
                        {isArabic ? '(أنت)' : '(You)'}
                      </span>
                    )}
                  </p>
                  <p className="text-[#6F6F6F] text-[12px]">{enumLabel('caseRole', assignment.role)}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-5">
          <h2 className="text-[16px] font-semibold text-[#1C1C1C] mb-3 flex items-center gap-2">
            <MessageSquare className="w-4 h-4" />
            {isArabic ? 'رسائل القضية' : 'Case Messages'}
          </h2>

          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {messages.map((message: any) => {
              const isOwn = message.authorId === user?.id;
              return (
                <div
                  key={message.id}
                  className={`rounded-lg border p-3 ${
                    isOwn
                      ? 'bg-[#0F3B2E]/5 border-[#0F3B2E]/20'
                      : 'bg-white border-[#E8E1D8]'
                  }`}
                >
                  <p className="text-[12px] text-[#6F6F6F]">
                    {message.author?.fullName || 'Unknown'}
                    {message.isInternal ? ` • ${isArabic ? 'داخلي' : 'Internal'}` : ''}
                  </p>
                  <p className="text-[13px] text-[#1C1C1C]">{message.content}</p>
                </div>
              );
            })}

            {messages.length === 0 && (
              <p className="text-[13px] text-[#9A9A9A]">
                {isArabic ? 'لا توجد رسائل بعد.' : 'No messages yet.'}
              </p>
            )}
          </div>

          <div className="mt-3 space-y-2">
            <textarea
              value={messageText}
              onChange={(event) => setMessageText(event.target.value)}
              rows={3}
              placeholder={isArabic ? 'اكتب رسالة...' : 'Write a message...'}
              className="w-full rounded-xl border border-[#DDD6CC] bg-white p-3 text-sm text-[#1C1C1C] outline-none focus:ring-2 focus:ring-[#C6A85E]/40"
            />

            <label className="flex items-center gap-2 text-[12px] text-[#6F6F6F]">
              <input
                type="checkbox"
                checked={isInternal}
                onChange={(event) => setIsInternal(event.target.checked)}
              />
              {isArabic ? 'إرسال كملاحظة داخلية' : 'Send as internal note'}
            </label>

            <Button
              onClick={handleSendMessage}
              disabled={!messageText.trim() || postMessageMutation.isPending}
              className="bg-[#0F3B2E] hover:bg-[#0F3B2E]/90 text-white"
            >
              <Send className="w-4 h-4 mr-2" />
              {isArabic ? 'إرسال الرسالة' : 'Send message'}
            </Button>
          </div>
        </div>
      </div>

      {/* Documents, Requests & POA */}
      {id && <CaseDocumentsSection caseId={id} role="EMPLOYEE" caseClosed={caseItem?.status === 'CLOSED'} />}
    </div>
  );
}

export default WorkspaceCaseDetail;

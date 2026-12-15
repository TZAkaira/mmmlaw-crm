import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Send } from 'lucide-react';
import { useLocation } from 'react-router';
import { useApi } from '@/shared/lib/useApi';
import { getCurrentLanguage } from '@/shared/copy';
import { enumLabel } from '@/shared/lib/enumLabel';
import { useAuth } from '@/hooks/useAuth';

interface EmployeeCaseListItem {
  id: string;
  caseNumber: string;
  title?: string;
  description?: string | null;
  status: string;
  clientName?: string | null;
}

interface CaseMessage {
  id: string;
  authorId: string;
  content: string;
  isInternal: boolean;
  timestamp: string;
  author?: {
    id: string;
    fullName: string;
    role: string;
  };
}

export function WorkspaceMessages() {
  const { get, post } = useApi();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const location = useLocation();
  const isArabic = getCurrentLanguage() === 'ar';
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [messageText, setMessageText] = useState('');
  const [isInternal, setIsInternal] = useState(true);
  const taskPrefillAppliedRef = useRef<string | null>(null);

  const taskContext = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const caseId = params.get('caseId')?.trim() || '';
    const taskId = params.get('taskId')?.trim() || '';
    const taskRef = params.get('taskRef')?.trim() || '';
    const taskTitle = params.get('taskTitle')?.trim() || '';

    return {
      caseId: caseId || null,
      taskId: taskId || null,
      taskRef: taskRef || null,
      taskTitle: taskTitle || null,
    };
  }, [location.search]);

  const requestedCaseId = taskContext.caseId;
  const taskReferenceTag = taskContext.taskId
    ? `[TASK_REF:${taskContext.taskId}]`
    : '';
  const taskContextKey = `${taskContext.caseId || ''}:${taskContext.taskId || ''}:${taskContext.taskRef || ''}`;
  const isTaskContextActive =
    Boolean(taskContext.taskId) &&
    (!taskContext.caseId || taskContext.caseId === activeCaseId);

  const { data: caseResponse, isLoading: isLoadingCases } = useQuery({
    queryKey: ['employee-message-cases'],
    queryFn: async () => get<{ data: EmployeeCaseListItem[] }>('/employee/cases'),
    staleTime: 60 * 1000,
  });

  const cases = caseResponse?.data || [];

  useEffect(() => {
    if (cases.length === 0) return;

    if (requestedCaseId && cases.some((item) => item.id === requestedCaseId)) {
      if (activeCaseId !== requestedCaseId) {
        setActiveCaseId(requestedCaseId);
      }
      return;
    }

    if (!activeCaseId) {
      setActiveCaseId(cases[0].id);
    }
  }, [activeCaseId, cases, requestedCaseId]);

  const activeCase = useMemo(
    () => cases.find((item) => item.id === activeCaseId) || null,
    [cases, activeCaseId]
  );

  useEffect(() => {
    if (!taskContext.taskId || !activeCaseId) return;
    if (taskContext.caseId && taskContext.caseId !== activeCaseId) return;
    if (taskPrefillAppliedRef.current === taskContextKey) return;

    const taskLabel = taskContext.taskRef || taskContext.taskId;
    const taskTitleSuffix = taskContext.taskTitle ? ` (${taskContext.taskTitle})` : '';

    const prefill = isArabic
      ? `${taskReferenceTag}\nمتابعة المهمة ${taskLabel}${taskTitleSuffix}:\n`
      : `${taskReferenceTag}\nFollowing up on task ${taskLabel}${taskTitleSuffix}:\n`;

    setMessageText((previous) => (previous.trim() ? previous : prefill));
    taskPrefillAppliedRef.current = taskContextKey;
  }, [
    activeCaseId,
    isArabic,
    taskContext.caseId,
    taskContext.taskId,
    taskContext.taskRef,
    taskContext.taskTitle,
    taskContextKey,
    taskReferenceTag,
  ]);

  const {
    data: messagesResponse,
    isLoading: isLoadingMessages,
    error: messagesError,
  } = useQuery({
    queryKey: ['employee-case-messages', activeCaseId],
    queryFn: async () => get<{ data: CaseMessage[] }>(`/cases/${activeCaseId}/messages`),
    enabled: !!activeCaseId,
    staleTime: 15 * 1000,
  });

  const messages = messagesResponse?.data || [];

  const postMessageMutation = useMutation({
    mutationFn: async (content: string) => {
      return post(`/cases/${activeCaseId}/messages`, {
        content,
        isInternal,
      });
    },
    onSuccess: async () => {
      setMessageText('');
      await queryClient.invalidateQueries({
        queryKey: ['employee-case-messages', activeCaseId],
      });
    },
  });

  const handleSendMessage = async () => {
    const content = messageText.trim();
    if (!content || !activeCaseId) return;

    const normalizedContent =
      taskReferenceTag && !content.includes(taskReferenceTag)
        ? `${taskReferenceTag}\n${content}`
        : content;

    try {
      await postMessageMutation.mutateAsync(normalizedContent);
    } catch (err) {
      console.error('Failed to send message:', err);
    }
  };

  if (isLoadingCases) {
    return (
      <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-8 text-[#9A9A9A]">
        {isArabic ? 'جاري تحميل مركز الرسائل...' : 'Loading message center...'}
      </div>
    );
  }

  if (cases.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-12 text-center text-[#9A9A9A]">
        <MessageSquare className="w-10 h-10 mx-auto mb-3 text-[#DDD6CC]" />
        {isArabic
          ? 'لا توجد قضايا متاحة للمراسلة حاليًا.'
          : 'No assigned cases available for messaging right now.'}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 min-h-[600px]">
      <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-3">
        <h2 className="text-[15px] font-semibold text-[#1C1C1C] px-2 pb-2">
          {isArabic ? 'قضايا الرسائل' : 'Case Threads'}
        </h2>
        <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
          {cases.map((caseItem) => {
            const isActive = caseItem.id === activeCaseId;
            return (
              <button
                key={caseItem.id}
                onClick={() => setActiveCaseId(caseItem.id)}
                className={`w-full rounded-xl border px-3 py-2 text-left transition-colors ${
                  isActive
                    ? 'bg-[#0F3B2E]/8 border-[#0F3B2E]/20'
                    : 'bg-white border-[#E8E1D8] hover:border-[#C6A85E]/40'
                }`}
              >
                <p className="text-[13px] font-medium text-[#1C1C1C]">
                  {caseItem.caseNumber}
                </p>
                <p className="text-[11px] text-[#6F6F6F] line-clamp-1">
                  {caseItem.clientName || caseItem.description || '-'}
                </p>
                <p className="text-[10px] text-[#9A9A9A] mt-1">{enumLabel('caseStatus', caseItem.status)}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-4 flex flex-col min-h-[600px]">
        <div className="pb-3 border-b border-[#E8E1D8]">
          <p className="text-[16px] font-semibold text-[#1C1C1C]">
            {activeCase?.caseNumber || '-'}
          </p>
          <p className="text-[12px] text-[#6F6F6F]">
            {activeCase?.title || activeCase?.description ||
              (isArabic ? 'محادثة القضية' : 'Case conversation')}
          </p>

          {isTaskContextActive && (
            <div className="mt-2 rounded-lg border border-[#C6A85E]/40 bg-[#FFF8EA] px-3 py-2 text-[12px] text-[#7A622A]">
              {isArabic
                ? `سياق المهمة نشط: ${taskContext.taskRef || taskContext.taskId}`
                : `Task context active: ${taskContext.taskRef || taskContext.taskId}`}
            </div>
          )}
        </div>

        <div className="flex-1 py-3 space-y-2 overflow-y-auto min-h-0">
          {isLoadingMessages && (
            <p className="text-[13px] text-[#9A9A9A]">
              {isArabic ? 'جاري تحميل الرسائل...' : 'Loading messages...'}
            </p>
          )}

          {messagesError && (
            <p className="text-[13px] text-[#C94D4D]">
              {isArabic ? 'تعذر تحميل الرسائل.' : 'Failed to load messages.'}
            </p>
          )}

          {!isLoadingMessages && !messagesError && messages.length === 0 && (
            <p className="text-[13px] text-[#9A9A9A]">
              {isArabic ? 'لا توجد رسائل بعد.' : 'No messages yet.'}
            </p>
          )}

          {messages.map((message) => {
            const isOwn = message.authorId === user?.id;
            const isTaskMessage =
              isTaskContextActive &&
              Boolean(taskReferenceTag) &&
              message.content.includes(taskReferenceTag);

            return (
              <div
                key={message.id}
                className={`rounded-xl border p-3 ${
                  isTaskMessage
                    ? 'bg-[#FFF8EA] border-[#C6A85E]/35'
                    : isOwn
                      ? 'bg-[#0F3B2E]/6 border-[#0F3B2E]/20'
                      : 'bg-white border-[#E8E1D8]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <p className="text-[12px] text-[#6F6F6F]">
                    {message.author?.fullName || 'Unknown'}
                    {message.isInternal ? ` • ${isArabic ? 'داخلي' : 'Internal'}` : ''}
                  </p>
                  <p className="text-[11px] text-[#9A9A9A]">
                    {new Date(message.timestamp).toLocaleString()}
                  </p>
                </div>
                <p className="text-[13px] text-[#1C1C1C] whitespace-pre-wrap">
                  {message.content}
                </p>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-[#E8E1D8] space-y-2">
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

          <button
            onClick={handleSendMessage}
            disabled={!messageText.trim() || postMessageMutation.isPending || !activeCaseId}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F3B2E] px-4 py-2 text-[13px] text-white hover:bg-[#0F3B2E]/90 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {isArabic ? 'إرسال' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default WorkspaceMessages;

import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, MessageSquare, Search, Send } from 'lucide-react';
import { useApi } from '@/shared/lib/useApi';
import { getCurrentLanguage } from '@/shared/copy';
import { enumLabel } from '@/shared/lib/enumLabel';
import { useAuth } from '@/hooks/useAuth';

interface TeamMember {
  id: string;
  name?: string;
}

interface ManagerCaseListItem {
  id: string;
  caseNumber: string;
  title?: string;
  description?: string | null;
  status: string;
  clientName?: string | null;
  teamName?: string | null;
  teamMembers?: TeamMember[];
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

export function ManagerMessages() {
  const { get, post } = useApi();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isArabic = getCurrentLanguage() === 'ar';

  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [messageText, setMessageText] = useState('');
  const [isInternal, setIsInternal] = useState(true);
  const [caseSearch, setCaseSearch] = useState('');

  const requestedCaseId = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get('caseId');
  }, [location.search]);

  const { data: caseResponse, isLoading: isLoadingCases, error: caseError } = useQuery({
    queryKey: ['manager-message-cases'],
    queryFn: async () => get<{ data: ManagerCaseListItem[] }>('/manager/cases'),
    staleTime: 60 * 1000,
  });

  const cases = caseResponse?.data || [];

  const filteredCases = useMemo(() => {
    const term = caseSearch.trim().toLowerCase();
    if (!term) return cases;

    return cases.filter((caseItem) => {
      const haystack = [
        caseItem.caseNumber,
        caseItem.title,
        caseItem.clientName,
        caseItem.description,
        caseItem.status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(term);
    });
  }, [cases, caseSearch]);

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

  useEffect(() => {
    if (filteredCases.length === 0) return;
    if (activeCaseId && filteredCases.some((caseItem) => caseItem.id === activeCaseId)) return;

    setActiveCaseId(filteredCases[0].id);
  }, [activeCaseId, filteredCases]);

  const activeCase = useMemo(
    () => cases.find((item) => item.id === activeCaseId) || null,
    [cases, activeCaseId]
  );

  const {
    data: messagesResponse,
    isLoading: isLoadingMessages,
    error: messagesError,
  } = useQuery({
    queryKey: ['manager-case-messages', activeCaseId],
    queryFn: async () => get<{ data: CaseMessage[] }>(`/cases/${activeCaseId}/messages`),
    enabled: !!activeCaseId,
    staleTime: 10 * 1000,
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
        queryKey: ['manager-case-messages', activeCaseId],
      });
    },
  });

  const handleSendMessage = async () => {
    const content = messageText.trim();
    if (!content || !activeCaseId) return;

    try {
      await postMessageMutation.mutateAsync(content);
    } catch (error) {
      console.error('Failed to send manager case message:', error);
    }
  };

  if (isLoadingCases) {
    return (
      <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-8 text-[#9A9A9A]">
        {isArabic ? 'جاري تحميل رسائل القضايا...' : 'Loading case messages...'}
      </div>
    );
  }

  if (caseError) {
    return (
      <div className="rounded-2xl border border-[#C94D4D]/30 bg-[#C94D4D]/5 p-6 text-[#C94D4D]">
        {isArabic ? 'تعذر تحميل قضايا المدير.' : 'Failed to load manager cases.'}
      </div>
    );
  }

  if (cases.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-10 text-center text-[#9A9A9A]">
        <MessageSquare className="w-10 h-10 mx-auto mb-3 text-[#DDD6CC]" />
        {isArabic
          ? 'لا توجد قضايا ضمن نطاق إدارتك حالياً.'
          : 'No cases available in your management scope yet.'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[30px] font-medium text-[#1C1C1C]">
          {isArabic ? 'رسائل القضايا' : 'Case Messages'}
        </h1>
        <p className="text-[14px] text-[#9A9A9A]">
          {isArabic
            ? 'محادثة جماعية مرتبطة بكل قضية بين المدير والإدارة والفريق المعين.'
            : 'Case-linked group chat between manager, admins, and assigned team members.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4 min-h-[620px]">
        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-3">
          <h2 className="text-[15px] font-semibold text-[#1C1C1C] px-2 pb-2">
            {isArabic ? 'سلاسل القضايا' : 'Case Threads'}
          </h2>

          <div className="relative px-2 pb-2">
            <Search className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9A9A9A]" />
            <input
              value={caseSearch}
              onChange={(event) => setCaseSearch(event.target.value)}
              placeholder={isArabic ? 'ابحث برقم أو عنوان القضية...' : 'Search by case number or title...'}
              className="h-9 w-full rounded-lg border border-[#DDD6CC] bg-white pl-9 pr-3 text-[12px] text-[#1C1C1C] outline-none focus:ring-2 focus:ring-[#C6A85E]/35"
            />
          </div>

          <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
            {filteredCases.map((caseItem) => {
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
                  <p className="text-[13px] font-medium text-[#1C1C1C]">{caseItem.caseNumber}</p>
                  <p className="text-[11px] text-[#6F6F6F] line-clamp-1">
                    {caseItem.clientName || caseItem.description || '-'}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[#9A9A9A]">
                    <span>{enumLabel('caseStatus', caseItem.status)}</span>
                    <span>
                      {(caseItem.teamMembers?.length || 0)}{' '}
                      {isArabic ? 'أعضاء' : 'members'}
                    </span>
                  </div>
                </button>
              );
            })}

            {filteredCases.length === 0 && (
              <div className="rounded-xl border border-dashed border-[#DDD6CC] bg-[#FAF8F4] px-3 py-4 text-[12px] text-[#9A9A9A]">
                {isArabic ? 'لا توجد نتائج مطابقة للبحث.' : 'No matching case threads found.'}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-4 flex flex-col min-h-[620px]">
          <div className="pb-3 border-b border-[#E8E1D8] flex items-start justify-between gap-3">
            <div>
              <p className="text-[16px] font-semibold text-[#1C1C1C]">
                {activeCase?.caseNumber || '-'}
              </p>
              <p className="text-[12px] text-[#6F6F6F]">
                {activeCase?.title || activeCase?.description ||
                  (isArabic ? 'محادثة القضية' : 'Case conversation')}
              </p>
            </div>

            {activeCaseId && (
              <button
                onClick={() => navigate(`/manager/cases/${activeCaseId}`)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6CC] px-3 py-1.5 text-[12px] text-[#1C1C1C] hover:bg-[#F8F5F1]"
              >
                {isArabic ? 'فتح القضية' : 'Open case'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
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
              return (
                <div
                  key={message.id}
                  className={`rounded-xl border p-3 ${
                    isOwn
                      ? 'bg-[#0F3B2E]/6 border-[#0F3B2E]/20'
                      : 'bg-white border-[#E8E1D8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-[12px] text-[#6F6F6F]">
                      {message.author?.fullName || 'Unknown'}
                      {message.author?.role ? ` (${enumLabel('role', message.author.role)})` : ''}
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
              placeholder={isArabic ? 'اكتب رسالة مرتبطة بالقضية...' : 'Write a case-linked message...'}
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
              {postMessageMutation.isPending
                ? isArabic
                  ? 'جاري الإرسال...'
                  : 'Sending...'
                : isArabic
                  ? 'إرسال'
                  : 'Send'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ManagerMessages;
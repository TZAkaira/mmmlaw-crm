import { tr } from '@/shared/copy';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Paperclip, Check, CheckCheck, Search } from 'lucide-react';
import { cn } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { useAuth } from '@/hooks/useAuth';

interface CaseListItem {
  id: string;
  caseNumber: string;
  status: string;
  managerName?: string | null;
  assignedToName?: string | null;
  description?: string | null;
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

export const PortalMessages = () => {
  const { get, post } = useApi();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const page = copy.portal.messages;
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [caseSearch, setCaseSearch] = useState('');
  const [input, setInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const isLtr = copy.direction === 'ltr';
  const isArabic = copy.direction === 'rtl';

  const { data: casesResponse, isLoading: isLoadingCases } = useQuery({
    queryKey: ['portal-cases-for-messages'],
    queryFn: async () => get<{ data: CaseListItem[] }>('/cases'),
    staleTime: 60 * 1000,
  });

  const cases = casesResponse?.data || [];

  const filteredCases = useMemo(() => {
    const term = caseSearch.trim().toLowerCase();
    if (!term) return cases;

    return cases.filter((caseItem) => {
      const haystack = [
        caseItem.caseNumber,
        caseItem.managerName,
        caseItem.assignedToName,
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
    if (!activeCaseId && cases.length > 0) {
      setActiveCaseId(cases[0].id);
    }
  }, [activeCaseId, cases]);

  useEffect(() => {
    if (filteredCases.length === 0) return;
    if (activeCaseId && filteredCases.some((item) => item.id === activeCaseId)) return;

    setActiveCaseId(filteredCases[0].id);
  }, [activeCaseId, filteredCases]);

  const activeCase = useMemo(
    () => cases.find((item) => item.id === activeCaseId) || null,
    [cases, activeCaseId]
  );

  const { data: messagesResponse } = useQuery({
    queryKey: ['portal-case-messages', activeCaseId],
    queryFn: async () => get<{ data: CaseMessage[] }>(`/cases/${activeCaseId}/messages`),
    enabled: !!activeCaseId,
    staleTime: 15 * 1000,
  });

  const currentMessages = messagesResponse?.data || [];

  const sendMessageMutation = useMutation({
    mutationFn: async (content: string) => {
      if (!activeCaseId) return;

      return post(`/cases/${activeCaseId}/messages`, {
        content,
        isInternal: false,
      });
    },
    onSuccess: async () => {
      setInput('');
      await queryClient.invalidateQueries({
        queryKey: ['portal-case-messages', activeCaseId],
      });
    },
  });

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentMessages.length, activeCaseId]);

  const sendMessage = async () => {
    if (!input.trim()) return;

    try {
      await sendMessageMutation.mutateAsync(input.trim());
    } catch (error) {
      console.error('Failed to send portal message:', error);
    }
  };

  if (isLoadingCases) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="max-w-[900px] mx-auto px-6 pt-10 pb-8"
      >
        <div className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-8 text-center text-[#9A9A9A]">
          Loading messages...
        </div>
      </motion.div>
    );
  }

  if (cases.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="max-w-[900px] mx-auto px-6 pt-10 pb-8"
      >
        <div className="mb-6">
          <h1 className="text-[24px] text-[#1C1C1C] mb-1">{page.title}</h1>
          <p className="text-[14px] text-[#9A9A9A]">{page.subtitle}</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-10 text-center text-[#9A9A9A]">
          You have no active case conversations yet.
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="max-w-[900px] mx-auto px-6 pt-10 pb-8">
      <div className="mb-6">
        <h1 className="text-[24px] text-[#1C1C1C] mb-1">{page.title}</h1>
        <p className="text-[14px] text-[#9A9A9A]">{page.subtitle}</p>
      </div>

      <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 overflow-hidden" style={{ height: 'calc(100vh - 260px)', minHeight: '500px' }}>
        <div className="flex h-full">
          <div className={`w-[280px] ${isLtr ? 'border-r' : 'border-l'} border-[#F4EFE9] flex flex-col shrink-0 hidden sm:flex`}>
            <div className="p-4 border-b border-[#F4EFE9]">
              <p className="text-[12px] text-[#C4BDB3]">{page.conversationsTitle}</p>
              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9A9A9A]" />
                <input
                  type="text"
                  value={caseSearch}
                  onChange={(event) => setCaseSearch(event.target.value)}
                  placeholder={
                    isArabic
                      ? 'ابحث برقم أو حالة القضية...'
                      : 'Search by case number or status...'
                  }
                  className="h-9 w-full rounded-lg border border-[#DDD6CC] bg-white pl-9 pr-3 text-[12px] text-[#1C1C1C] outline-none focus:ring-2 focus:ring-[#C6A85E]/35"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              {filteredCases.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActiveCaseId(item.id)}
                  className={cn(
                    `w-full ${isLtr ? 'text-left' : 'text-right'} p-4 border-b border-[#F4EFE9]/60 transition-all duration-150 hover:bg-[#F7F3EE]/50`,
                    activeCaseId === item.id && 'bg-[#F7F3EE]/70',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="relative shrink-0">
                      <div className="w-9 h-9 rounded-lg bg-[#0F3B2E] text-[#C6A85E] flex items-center justify-center text-[12px]">
                        #{item.caseNumber?.slice(-2)}
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-0.5 gap-3">
                        <span className="text-[13px] text-[#1C1C1C]">{item.managerName || item.assignedToName || 'Legal Team'}</span>
                        <span className="text-[10px] text-[#C4BDB3]">{item.status}</span>
                      </div>
                      <p className="text-[11px] text-[#C6A85E] mb-0.5">#{item.caseNumber}</p>
                      <p className="text-[11px] text-[#9A9A9A] truncate">{item.description || tr('Case conversation thread', 'محادثة القضية')}</p>
                    </div>
                  </div>
                </button>
              ))}

              {filteredCases.length === 0 && (
                <div className="p-4 text-[12px] text-[#9A9A9A]">
                  {isArabic ? 'لا توجد نتائج مطابقة للبحث.' : 'No matching case threads found.'}
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 flex flex-col min-w-0">
            <div className="h-[56px] px-5 border-b border-[#F4EFE9] flex items-center gap-3 bg-white shrink-0">
              <div className="w-8 h-8 rounded-lg bg-[#0F3B2E] text-[#C6A85E] flex items-center justify-center text-[11px]">
                #{activeCase?.caseNumber?.slice(-2)}
              </div>
              <div>
                <p className="text-[13px] text-[#1C1C1C]">{activeCase?.managerName || activeCase?.assignedToName || 'Legal Team'}</p>
                <p className="text-[10px] text-[#C4BDB3]">
                  #{activeCase?.caseNumber} · <span className="text-[#2E7D5B]">{page.online}</span>
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4 bg-[#F7F3EE]/40">
              {currentMessages.map((message) => {
                const ownMessage = message.authorId === user?.id;
                return (
                  <div key={message.id} className={cn('flex', ownMessage ? (isLtr ? 'justify-end' : 'justify-start') : (isLtr ? 'justify-start' : 'justify-end'))}>
                    <div
                      className={cn(
                        'max-w-[70%] px-5 py-3.5 text-[14px] leading-[1.8]',
                        ownMessage
                          ? cn('bg-[#0F3B2E] text-white rounded-2xl', isLtr ? 'rounded-br-md' : 'rounded-bl-md')
                          : cn('bg-white text-[#1C1C1C] rounded-2xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/30', isLtr ? 'rounded-bl-md' : 'rounded-br-md'),
                      )}
                    >
                      <p>{message.content}</p>
                      <div className={cn('flex items-center gap-1 mt-2', ownMessage ? (isLtr ? 'justify-end' : 'justify-start') : (isLtr ? 'justify-start' : 'justify-end'))}>
                        <span className={cn('text-[10px]', ownMessage ? 'text-white/30' : 'text-[#C4BDB3]')}>
                          {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {ownMessage && (
                          message.isInternal
                            ? <CheckCheck className="w-3 h-3 text-[#C6A85E]" />
                            : <Check className="w-3 h-3 text-white/30" />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>

            <div className="p-4 border-t border-[#F4EFE9] bg-white shrink-0">
              <div className="flex items-center gap-2.5">
                <button className="w-10 h-10 rounded-xl bg-[#F7F3EE] flex items-center justify-center text-[#C4BDB3] hover:text-[#C6A85E] transition-colors shrink-0">
                  <Paperclip className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => event.key === 'Enter' && sendMessage()}
                  placeholder={page.placeholder}
                  className="flex-1 h-[44px] px-4 bg-[#F7F3EE] rounded-xl border-none text-[14px] text-[#1C1C1C] placeholder:text-[#C4BDB3] focus:ring-1 focus:ring-[#C6A85E]/20"
                />
                <button
                  onClick={sendMessage}
                  disabled={!input.trim() || sendMessageMutation.isPending}
                  className="w-10 h-10 rounded-xl bg-[#C6A85E] hover:bg-[#D4B76A] disabled:opacity-30 flex items-center justify-center text-white transition-all active:scale-95 shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

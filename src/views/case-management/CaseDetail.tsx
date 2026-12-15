import { tr } from '@/shared/copy';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Briefcase, User, Building2, Calendar, FileText, Send, MessageSquare } from 'lucide-react';
import { Card, Button, Badge } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { enumLabel } from '@/shared/lib/enumLabel';
import { CaseDocumentsSection } from '@/views/common/documents/CaseDocumentsSection';
import { CaseLockBadge } from '@/shared/ui/CaseLockBadge';

const statusVariants: Record<string, 'success' | 'warning' | 'neutral' | 'error'> = {
  OPEN: 'success',
  IN_PROGRESS: 'success',
  PENDING: 'warning',
  UNDER_REVIEW: 'warning',
  CLOSED: 'neutral',
  COMPLETED: 'neutral',
  REJECTED: 'error',
};

function formatBytes(bytes?: number | null) {
  if (!bytes || bytes <= 0) return '-';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

export const CaseDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { get, post } = useApi();
  const queryClient = useQueryClient();
  const page = copy.admin.caseDetailPage;
  const [newMessage, setNewMessage] = useState('');
  const BackIcon = copy.direction === 'ltr' ? ArrowLeft : ArrowRight;
  const openChatLabel = copy.direction === 'rtl' ? 'رسائل القضية' : 'Case Chat';

  const { data: response, isLoading, error } = useQuery({
    queryKey: ['admin-case-detail', id],
    queryFn: async () => get<{ data: any }>(`/admin/cases/${id}`),
    enabled: !!id,
    staleTime: 60 * 1000,
  });

  const caseData = response?.data;

  const timeline = useMemo(() => caseData?.timeline || [], [caseData]);
  const documents = useMemo(() => caseData?.documents || [], [caseData]);
  const messages = useMemo(() => caseData?.messages || [], [caseData]);

  const postMessageMutation = useMutation({
    mutationFn: async (content: string) => {
      return post(`/cases/${id}/messages`, {
        content,
        isInternal: false,
      });
    },
    onSuccess: async () => {
      setNewMessage('');
      await queryClient.invalidateQueries({ queryKey: ['admin-case-detail', id] });
    },
  });

  const handleSendMessage = async () => {
    const content = newMessage.trim();
    if (!content || !id) return;

    try {
      await postMessageMutation.mutateAsync(content);
    } catch (err) {
      console.error('Failed to post case message:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#6F6F6F]">{tr('Loading case details...', 'جارٍ تحميل تفاصيل القضية...')}</Card>
      </div>
    );
  }

  if (error || !caseData) {
    return (
      <div className="p-8 space-y-4">
        <Button
          onClick={() => navigate('/dashboard/cases')}
          variant="ghost"
          className="h-10 border border-[#DDD6CC]"
        >
          <BackIcon className="w-4 h-4 mr-2" />
          Back to cases
        </Button>
        <Card className="p-8 text-center text-[#C94D4D]">{tr('Unable to load case details.', 'تعذّر تحميل تفاصيل القضية.')}</Card>
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8">
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate('/dashboard/cases')}
          className="w-10 h-10 rounded-xl bg-white border border-[#DDD6CC] flex items-center justify-center hover:bg-[#F4EFE9] transition-colors"
        >
          <BackIcon className="w-5 h-5 text-[#6F6F6F]" />
        </button>
        <div className="flex items-center gap-4 flex-1">
          <div className="w-14 h-14 rounded-2xl bg-[#0F3B2E] text-[#C6A85E] flex items-center justify-center">
            <Briefcase className="w-7 h-7" strokeWidth={1.5} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#1C1C1C]">
              {page.headerPrefix} {caseData.caseNumber}
            </h1>
            <p className="text-[#6F6F6F] text-sm">
              {enumLabel('caseType', caseData.type)} · {caseData.court}
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          className="h-10 border border-[#DDD6CC]"
          onClick={() => navigate(`/dashboard/messages?caseId=${caseData.id}`)}
        >
          <MessageSquare className="w-4 h-4 mr-2" />
          {openChatLabel}
        </Button>
        <Badge variant={statusVariants[caseData.status] || 'warning'} className="text-sm px-4 py-1.5">
          {enumLabel('caseStatus', caseData.status)}
        </Badge>
        <CaseLockBadge unlocked={caseData.unlocked} />
      </div>

      <Card className="p-6">
        <h3 className="text-lg font-bold text-[#1C1C1C] mb-5">{page.sections.caseInformation}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-5">
          {[
            { icon: Briefcase, label: page.infoLabels.caseNumber, value: caseData.caseNumber },
            { icon: Building2, label: page.infoLabels.court, value: caseData.court },
            {
              icon: User,
              label: page.infoLabels.assignedEmployee,
              value: caseData.assignedEmployee?.user?.fullName || '-',
            },
            {
              icon: User,
              label: page.infoLabels.generalManager,
              value: caseData.supervisorManager?.user?.fullName || '-',
            },
            {
              icon: Calendar,
              label: page.infoLabels.openDate,
              value: caseData.openDate
                ? new Date(caseData.openDate).toLocaleDateString()
                : '-',
            },
          ].map((info) => (
            <div key={info.label} className="flex items-center gap-3 p-3 rounded-xl bg-[#F4EFE9]/50">
              <div className="w-9 h-9 rounded-lg bg-[#0F3B2E]/10 flex items-center justify-center shrink-0">
                <info.icon className="w-4 h-4 text-[#0F3B2E]" strokeWidth={1.5} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-[#6F6F6F]">{info.label}</p>
                <p className="text-sm font-medium text-[#1C1C1C] truncate">{info.value}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="text-sm text-[#6F6F6F] bg-[#F4EFE9]/30 p-4 rounded-xl border border-[#F4EFE9]">
          {caseData.description || tr('No description provided.', 'لا يوجد وصف.')}
        </p>
      </Card>

      {/* Origin Intake Card */}
      {caseData.intakeRequest && (
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#C6A85E]/10 flex items-center justify-center">
                <FileText className="w-5 h-5 text-[#C6A85E]" strokeWidth={1.5} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#1C1C1C]">{tr('Origin Intake', 'الطلب الأصلي')}</h3>
                <p className="text-xs text-[#6F6F6F]">
                  {caseData.intakeRequest.caseType} · {caseData.intakeRequest.client?.fullName} · Submitted {new Date(caseData.intakeRequest.createdAt).toLocaleDateString()}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              className="h-9 border border-[#DDD6CC] text-xs"
              onClick={() => navigate('/dashboard/intakes')}
            >
              View Intake
            </Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h3 className="text-lg font-bold text-[#1C1C1C] mb-5">{page.sections.caseUpdates}</h3>
          <div className="space-y-0">
            {timeline.map((item: any, index: number) => (
              <div key={item.id || `${item.timestamp}-${index}`} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div className={`w-3 h-3 rounded-full shrink-0 ${index === 0 ? 'bg-[#C6A85E]' : 'bg-[#DDD6CC]'}`} />
                  {index < timeline.length - 1 && <div className="w-px flex-1 bg-[#DDD6CC]" />}
                </div>
                <div className="pb-6">
                  <p className="text-sm font-medium text-[#1C1C1C]">{item.description}</p>
                  <p className="text-xs text-[#6F6F6F] mt-1">
                    {new Date(item.timestamp).toLocaleString()} · {item.author?.fullName || tr('System', 'النظام')}
                  </p>
                </div>
              </div>
            ))}
            {timeline.length === 0 && (
              <p className="text-sm text-[#9A9A9A]">{tr('No timeline events yet.', 'لا توجد أحداث بعد.')}</p>
            )}
          </div>
        </Card>

        {id && <CaseDocumentsSection caseId={id} role="ADMIN" caseClosed={caseData?.status === 'CLOSED'} />}
      </div>

      <Card className="p-6">
        <h3 className="text-lg font-bold text-[#1C1C1C] mb-5">{page.sections.caseMessages}</h3>
        <div className="space-y-3 mb-5">
          {messages.map((message: any, index: number) => (
            <div key={message.id || index} className="flex items-start gap-3 p-4 rounded-xl bg-[#F4EFE9]/30 border border-[#F4EFE9]">
              <div className="w-8 h-8 rounded-lg bg-[#0F3B2E] text-white flex items-center justify-center text-xs font-bold shrink-0">
                {(message.author?.fullName || 'S').charAt(0)}
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-medium text-[#1C1C1C]">{message.author?.fullName || 'System'}</span>
                  <span className="text-xs text-[#6F6F6F]">{new Date(message.timestamp).toLocaleString()}</span>
                </div>
                <p className="text-sm text-[#6F6F6F]">{message.content}</p>
              </div>
            </div>
          ))}
          {messages.length === 0 && (
            <p className="text-sm text-[#9A9A9A]">{tr('No messages yet.', 'لا توجد رسائل بعد.')}</p>
          )}
        </div>
        <div className="flex gap-3">
          <input
            type="text"
            value={newMessage}
            onChange={(event) => setNewMessage(event.target.value)}
            placeholder={page.messagePlaceholder}
            className="flex-1 h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm"
          />
          <Button
            icon={Send}
            className="shrink-0"
            disabled={!newMessage.trim() || postMessageMutation.isPending}
            onClick={handleSendMessage}
          >
            {page.sendButton}
          </Button>
        </div>
      </Card>
    </div>
  );
};

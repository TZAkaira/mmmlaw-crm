import { tr } from '@/shared/copy';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { FileText, AlertCircle, ChevronRight, ChevronLeft, Loader2 } from 'lucide-react';
import { copy } from '@/shared/copy';
import { useDocuments } from '@/controllers/documentController';
import { useDocumentRequests } from '@/controllers/documentRequestController';

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } },
};

function formatDate(dateStr?: string): string {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

type CaseCard = {
  id: string;
  label: string;
  docCount: number;
  pendingCount: number;
  lastActivity: number;
};

export const PortalDocuments = () => {
  const page = copy.portal.documents;
  const navigate = useNavigate();
  const isRTL = copy.direction === 'rtl';
  const Chevron = isRTL ? ChevronLeft : ChevronRight;

  const { data: docsResponse, isLoading: docsLoading } = useDocuments();
  const { data: reqsResponse, isLoading: reqsLoading } = useDocumentRequests();

  const documents = docsResponse?.data?.documents || [];
  const requests = reqsResponse?.data || [];
  const loading = docsLoading || reqsLoading;

  // Build one card per case — no flat document list. Each card links into the
  // case's document conversation (plan Epic 3). Documents/requests not linked to
  // a case are ignored here (they always belong to a case in practice).
  const cards = useMemo<CaseCard[]>(() => {
    const byId: Record<string, CaseCard> = {};
    const ensure = (c: any) => {
      if (!c?.id) return null;
      if (!byId[c.id]) {
        byId[c.id] = {
          id: c.id,
          label: `#${c.caseNumber}${c.title ? ` · ${c.title}` : ''}`,
          docCount: 0,
          pendingCount: 0,
          lastActivity: 0,
        };
      }
      return byId[c.id];
    };

    for (const doc of documents) {
      const card = ensure(doc.case);
      if (!card) continue;
      card.docCount += 1;
      card.lastActivity = Math.max(card.lastActivity, new Date(doc.createdAt).getTime());
    }
    for (const req of requests) {
      const card = ensure(req.case);
      if (!card) continue;
      if (req.status === 'PENDING' || req.status === 'OVERDUE') card.pendingCount += 1;
      const ts = new Date(req.fulfilledAt || req.createdAt || req.dueDate).getTime();
      if (!Number.isNaN(ts)) card.lastActivity = Math.max(card.lastActivity, ts);
    }

    return Object.values(byId).sort(
      (a, b) => b.pendingCount - a.pendingCount || b.lastActivity - a.lastActivity
    );
  }, [documents, requests]);

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="max-w-[900px] mx-auto px-6 pt-10 pb-8">
      <motion.div variants={itemVariants} className="mb-10">
        <h1 className="text-[24px] text-[#1C1C1C] mb-1">{page.title}</h1>
        <p className="text-[14px] text-[#9A9A9A]">{page.subtitle}</p>
      </motion.div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-5 h-5 animate-spin text-[#C6A85E]" />
        </div>
      ) : cards.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-[#9A9A9A]">
          <FileText className="w-8 h-8 mb-2 text-[#C4BDB3]" />
          <p className="text-[14px]">{copy.portal.documentRequests?.empty || tr('No documents yet', 'لا توجد مستندات بعد')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {cards.map((card) => (
            <motion.button
              key={card.id}
              variants={itemVariants}
              onClick={() => navigate(`/portal/cases/${card.id}`)}
              className="w-full flex items-center justify-between gap-4 py-5 px-6 rounded-2xl bg-white shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 hover:border-[#C6A85E]/30 transition-colors text-start"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#F7F3EE] border border-[#E8E1D8]/40 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5 text-[#C6A85E]" strokeWidth={1.5} />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] text-[#1C1C1C] truncate">{card.label}</p>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-[11px] text-[#C4BDB3]">
                      {card.docCount} {isRTL ? 'مستند' : `document${card.docCount === 1 ? '' : 's'}`}
                    </span>
                    {card.lastActivity > 0 && (
                      <span className="text-[11px] text-[#C4BDB3]">
                        · {isRTL ? 'آخر نشاط' : 'last activity'} {formatDate(new Date(card.lastActivity).toISOString())}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {card.pendingCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full text-amber-700 bg-amber-50">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {card.pendingCount} {isRTL ? 'مطلوب' : 'requested'}
                  </span>
                )}
                <Chevron className="w-4 h-4 text-[#C4BDB3]" />
              </div>
            </motion.button>
          ))}
        </div>
      )}
    </motion.div>
  );
};

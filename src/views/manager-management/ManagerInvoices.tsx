import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Search, ShieldCheck, ExternalLink } from 'lucide-react';
import { Badge, Card } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { enumLabel } from '@/shared/lib/enumLabel';

type InvoiceStatus =
  | 'DRAFT'
  | 'SENT'
  | 'PENDING'
  | 'PAID'
  | 'OVERDUE'
  | 'PARTIALLY_PAID'
  | 'CANCELLED'
  | 'REFUNDED';

interface ManagerInvoice {
  id: string;
  invoiceNumber: string;
  dueDate: string;
  total: number;
  currency: string;
  status: InvoiceStatus;
  caseId?: string | null;
  caseNumber?: string | null;
  caseTitle?: string | null;
  clientName?: string | null;
  paidDate?: string | null;
  paymentMethod?: string | null;
}

interface InvoiceListResponse {
  data: ManagerInvoice[];
}

const statusVariantMap: Record<InvoiceStatus, 'success' | 'warning' | 'error' | 'neutral' | 'default'> = {
  DRAFT: 'neutral',
  SENT: 'default',
  PENDING: 'warning',
  PAID: 'success',
  OVERDUE: 'error',
  PARTIALLY_PAID: 'warning',
  CANCELLED: 'neutral',
  REFUNDED: 'neutral',
};

function getInvoiceLabel(status: InvoiceStatus): string {
  return enumLabel('invoiceStatus', status);
}

const statusFilters: Array<'all' | InvoiceStatus> = [
  'all',
  'SENT',
  'PENDING',
  'OVERDUE',
  'PAID',
];

function formatDate(value: string | null | undefined, isArabic: boolean): string {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleDateString(isArabic ? 'ar-SA' : undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function ManagerInvoices() {
  const navigate = useNavigate();
  const { get } = useApi();
  const isArabic = copy.direction === 'rtl';
  const invoiceLabel = (s: InvoiceStatus) => getInvoiceLabel(s);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');

  const { data, isLoading, error } = useQuery({
    queryKey: ['manager-invoices', statusFilter],
    queryFn: async () => {
      const query =
        statusFilter === 'all'
          ? ''
          : `?${new URLSearchParams({ status: statusFilter }).toString()}`;
      return get<InvoiceListResponse>(`/invoices${query}`);
    },
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const invoices = data?.data || [];

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return invoices;
    return invoices.filter((invoice) => {
      return (
        invoice.invoiceNumber.toLowerCase().includes(term) ||
        (invoice.caseNumber || '').toLowerCase().includes(term) ||
        (invoice.caseTitle || '').toLowerCase().includes(term) ||
        (invoice.clientName || '').toLowerCase().includes(term)
      );
    });
  }, [invoices, search]);

  const outstandingTotal = useMemo(() => {
    return filtered
      .filter((invoice) => !['PAID', 'CANCELLED', 'REFUNDED'].includes(invoice.status))
      .reduce((sum, invoice) => sum + invoice.total, 0);
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-medium text-[#1C1C1C]">
            {isArabic ? 'فواتير القضايا' : 'Case Invoices'}
          </h1>
          <p className="text-[14px] text-[#9A9A9A]">
            {isArabic
              ? 'فواتير القضايا الواقعة ضمن نطاق إدارتك فقط.'
              : 'Invoices linked to cases within your management scope only.'}
          </p>
        </div>

        <div className="text-[13px] text-[#0F3B2E] bg-[#0F3B2E]/8 border border-[#0F3B2E]/15 rounded-xl px-4 py-2.5">
          {isArabic ? 'إجمالي مستحقات حالية:' : 'Outstanding total:'}{' '}
          <span className="font-semibold">
            {outstandingTotal.toLocaleString(isArabic ? 'ar-SA' : undefined)}
          </span>
        </div>
      </div>

      <Card className="p-5 border border-[#C6A85E]/25 bg-[#FFFCF6] shadow-none">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 mt-0.5 text-[#0F3B2E]" />
          <p className="text-[13px] text-[#5A5A5A]">
            {isArabic
              ? 'الأمان: هذه القائمة لا تعرض إلا الفواتير المرتبطة بقضاياك كمدير. لا يمكنك الوصول إلى فواتير القضايا خارج نطاقك.'
              : 'Security: This list only includes invoices tied to your manager-scoped cases. Invoices outside your scope are never returned by the API.'}
          </p>
        </div>
      </Card>

      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-[420px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9A9A9A]" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={
              isArabic
                ? 'بحث برقم الفاتورة أو القضية أو العميل'
                : 'Search by invoice, case, or client'
            }
            className="h-11 w-full rounded-xl border border-[#DDD6CC] bg-white pl-10 pr-3 text-sm text-[#1C1C1C] outline-none focus:ring-2 focus:ring-[#C6A85E]/40"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {statusFilters.map((value) => (
            <button
              key={value}
              onClick={() => setStatusFilter(value)}
              className={`rounded-lg px-3 py-1.5 text-[12px] transition-colors ${
                statusFilter === value
                  ? 'bg-[#0F3B2E] text-white'
                  : 'bg-white border border-[#E8E1D8] text-[#6F6F6F] hover:border-[#C6A85E]/40'
              }`}
            >
              {value === 'all' ? (isArabic ? 'الكل' : 'All') : invoiceLabel(value)}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-8 text-[#9A9A9A]">
          {isArabic ? 'جاري تحميل الفواتير...' : 'Loading invoices...'}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-[#C94D4D]/30 bg-[#C94D4D]/5 p-6 text-[#C94D4D]">
          {isArabic
            ? 'تعذر تحميل الفواتير. تأكد من صلاحيات المدير أو حاول مجددا.'
            : 'Failed to load invoices. Please verify manager access and try again.'}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-10 text-center text-[#9A9A9A]">
          {isArabic ? 'لا توجد فواتير لهذه الفلاتر.' : 'No invoices found for current filters.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((invoice) => (
            <div
              key={invoice.id}
              className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.04)]"
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-[16px] font-semibold text-[#1C1C1C]">
                      {invoice.invoiceNumber}
                    </h2>
                    <Badge variant={statusVariantMap[invoice.status]}>{invoiceLabel(invoice.status)}</Badge>
                  </div>

                  <p className="text-[13px] text-[#6F6F6F]">
                    #{invoice.caseNumber || '-'}
                    {invoice.caseTitle ? ` · ${invoice.caseTitle}` : ''}
                  </p>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-[#5A5A5A]">
                    <span>
                      {isArabic ? 'العميل:' : 'Client:'} {invoice.clientName || '-'}
                    </span>
                    <span>
                      {isArabic ? 'تاريخ الاستحقاق:' : 'Due:'} {formatDate(invoice.dueDate, isArabic)}
                    </span>
                    {invoice.paidDate && (
                      <span>
                        {isArabic ? 'تاريخ السداد:' : 'Paid:'} {formatDate(invoice.paidDate, isArabic)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-wrap lg:justify-end">
                  <span className="text-[15px] font-semibold text-[#0F3B2E]">
                    {invoice.total.toLocaleString(isArabic ? 'ar-SA' : undefined)} {invoice.currency}
                  </span>

                  {invoice.caseId && (
                    <button
                      onClick={() => navigate(`/manager/cases/${invoice.caseId}`)}
                      className="h-9 px-3 rounded-lg border border-[#0F3B2E]/25 text-[#0F3B2E] hover:bg-[#0F3B2E]/10 text-[12px] flex items-center gap-1.5"
                    >
                      {isArabic ? 'فتح القضية' : 'Open Case'}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default ManagerInvoices;

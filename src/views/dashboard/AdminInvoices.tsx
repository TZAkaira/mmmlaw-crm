import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, Button } from '@/shared/ui/Primitives';
import { useApi } from '@/shared/lib/useApi';
import { copy } from '@/shared/copy';
import { FileSpreadsheet, ShieldCheck, CircleDollarSign } from 'lucide-react';

interface AdminCaseOption {
  id: string;
  caseNumber: string;
  title?: string | null;
  clientName?: string | null;
  managerName?: string | null;
}

interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  date: string;
  dueDate: string;
  amount: number;
  tax: number;
  total: number;
  currency: string;
  status:
    | 'DRAFT'
    | 'SENT'
    | 'PENDING'
    | 'PAID'
    | 'OVERDUE'
    | 'PARTIALLY_PAID'
    | 'CANCELLED'
    | 'REFUNDED';
  description?: string | null;
  caseId?: string | null;
  caseNumber?: string | null;
  clientName?: string | null;
  managerName?: string | null;
}

interface InvoiceListResponse {
  data: InvoiceRecord[];
}

interface CaseListResponse {
  data: AdminCaseOption[];
}

const statusVariantMap: Record<InvoiceRecord['status'], 'success' | 'warning' | 'error' | 'neutral' | 'default'> = {
  DRAFT: 'neutral',
  SENT: 'default',
  PENDING: 'warning',
  PAID: 'success',
  OVERDUE: 'error',
  PARTIALLY_PAID: 'warning',
  CANCELLED: 'neutral',
  REFUNDED: 'neutral',
};

const statusLabelMapEn: Record<InvoiceRecord['status'], string> = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  PENDING: 'Pending',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  PARTIALLY_PAID: 'Partially Paid',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
};

const statusLabelMapAr: Record<InvoiceRecord['status'], string> = {
  DRAFT: 'مسودة',
  SENT: 'مرسلة',
  PENDING: 'قيد الانتظار',
  PAID: 'مدفوعة',
  OVERDUE: 'متأخرة',
  PARTIALLY_PAID: 'مدفوعة جزئيا',
  CANCELLED: 'ملغاة',
  REFUNDED: 'مستردة',
};

export const AdminInvoices = () => {
  const { get, post, patch } = useApi();
  const queryClient = useQueryClient();
  const isArabic = copy.direction === 'rtl';

  const [formState, setFormState] = useState({
    caseId: '',
    dueDate: '',
    amount: '',
    tax: '0',
    currency: 'SAR',
    status: 'SENT',
    description: '',
    notes: '',
  });

  const [formError, setFormError] = useState<string | null>(null);

  const { data: casesResponse, isLoading: isLoadingCases } = useQuery({
    queryKey: ['admin-invoice-cases'],
    queryFn: async () => get<CaseListResponse>('/admin/cases'),
    staleTime: 60 * 1000,
  });

  const { data: invoicesResponse, isLoading: isLoadingInvoices } = useQuery({
    queryKey: ['admin-invoices'],
    queryFn: async () => get<InvoiceListResponse>('/invoices'),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const cases = casesResponse?.data || [];
  const invoices = invoicesResponse?.data || [];

  const selectedCase = useMemo(
    () => cases.find((item) => item.id === formState.caseId) || null,
    [cases, formState.caseId]
  );

  const createInvoiceMutation = useMutation({
    mutationFn: async () => {
      return post('/invoices', {
        caseId: formState.caseId,
        dueDate: formState.dueDate,
        amount: Number(formState.amount),
        tax: Number(formState.tax || '0'),
        currency: formState.currency,
        status: formState.status,
        description: formState.description.trim() || undefined,
        notes: formState.notes.trim() || undefined,
      });
    },
    onSuccess: async () => {
      setFormState((previous) => ({
        ...previous,
        dueDate: '',
        amount: '',
        tax: '0',
        description: '',
        notes: '',
      }));
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-invoices'] });
    },
    onError: (error: Error) => {
      setFormError(error.message || (isArabic ? 'تعذر إنشاء الفاتورة.' : 'Failed to create invoice.'));
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async (payload: {
      invoiceId: string;
      status: 'SENT' | 'PENDING' | 'PAID' | 'OVERDUE';
    }) => {
      return patch(`/invoices/${payload.invoiceId}/status`, {
        status: payload.status,
        paymentMethod: payload.status === 'PAID' ? 'ONLINE_PAYMENT' : undefined,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-invoices'] });
    },
  });

  const submitForm = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!formState.caseId) {
      setFormError(isArabic ? 'يرجى اختيار قضية.' : 'Please select a case.');
      return;
    }

    if (!formState.dueDate) {
      setFormError(isArabic ? 'يرجى تحديد تاريخ الاستحقاق.' : 'Please set a due date.');
      return;
    }

    const amount = Number(formState.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError(isArabic ? 'المبلغ يجب أن يكون أكبر من صفر.' : 'Amount must be greater than zero.');
      return;
    }

    await createInvoiceMutation.mutateAsync();
  };

  const statusLabels = isArabic ? statusLabelMapAr : statusLabelMapEn;

  return (
    <div className="p-8 space-y-8">
      <Card className="p-6 border border-[#C6A85E]/20 bg-[#FFFDF8]">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#0F3B2E] mt-0.5" />
          <div>
            <h2 className="text-[16px] font-semibold text-[#0F3B2E]">
              {isArabic ? 'ضوابط أمن الفواتير' : 'Invoice Security Controls'}
            </h2>
            <p className="text-[13px] text-[#6F6F6F] mt-1">
              {isArabic
                ? 'إنشاء الفواتير وتحديث حالة الدفع متاح فقط للإدارة. الفاتورة ترتبط بقضية محددة ويتم تحديد المدير والعميل تلقائيا من بيانات القضية.'
                : 'Invoice creation and payment-state updates are admin-only. Every invoice is bound to a specific case, and manager/client visibility is derived automatically from that case relation.'}
            </p>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-center gap-2 mb-5">
          <CircleDollarSign className="w-5 h-5 text-[#0F3B2E]" />
          <h2 className="text-[18px] font-semibold text-[#1C1C1C]">
            {isArabic ? 'إنشاء فاتورة جديدة' : 'Create New Invoice'}
          </h2>
        </div>

        <form onSubmit={submitForm} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] text-[#6F6F6F] mb-1.5">
                {isArabic ? 'القضية' : 'Case'}
              </label>
              <select
                value={formState.caseId}
                onChange={(event) => setFormState((prev) => ({ ...prev, caseId: event.target.value }))}
                className="w-full h-11 rounded-xl border border-[#DDD6CC] px-3 bg-white text-sm"
                disabled={isLoadingCases}
              >
                <option value="">
                  {isArabic ? 'اختر قضية' : 'Select case'}
                </option>
                {cases.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.caseNumber} - {item.title || (isArabic ? 'قضية' : 'Case')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] text-[#6F6F6F] mb-1.5">
                {isArabic ? 'تاريخ الاستحقاق' : 'Due Date'}
              </label>
              <input
                type="date"
                value={formState.dueDate}
                onChange={(event) => setFormState((prev) => ({ ...prev, dueDate: event.target.value }))}
                className="w-full h-11 rounded-xl border border-[#DDD6CC] px-3 bg-white text-sm"
              />
            </div>

            <div>
              <label className="block text-[12px] text-[#6F6F6F] mb-1.5">
                {isArabic ? 'المبلغ الأساسي' : 'Base Amount'}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={formState.amount}
                onChange={(event) => setFormState((prev) => ({ ...prev, amount: event.target.value }))}
                placeholder={isArabic ? 'مثال: 15000' : 'e.g. 15000'}
                className="w-full h-11 rounded-xl border border-[#DDD6CC] px-3 bg-white text-sm"
              />
            </div>

            <div>
              <label className="block text-[12px] text-[#6F6F6F] mb-1.5">
                {isArabic ? 'الضريبة' : 'Tax'}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={formState.tax}
                onChange={(event) => setFormState((prev) => ({ ...prev, tax: event.target.value }))}
                className="w-full h-11 rounded-xl border border-[#DDD6CC] px-3 bg-white text-sm"
              />
            </div>

            <div>
              <label className="block text-[12px] text-[#6F6F6F] mb-1.5">
                {isArabic ? 'العملة' : 'Currency'}
              </label>
              <select
                value={formState.currency}
                onChange={(event) => setFormState((prev) => ({ ...prev, currency: event.target.value }))}
                className="w-full h-11 rounded-xl border border-[#DDD6CC] px-3 bg-white text-sm"
              >
                <option value="SAR">SAR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="AED">AED</option>
                <option value="KWD">KWD</option>
              </select>
            </div>

            <div>
              <label className="block text-[12px] text-[#6F6F6F] mb-1.5">
                {isArabic ? 'حالة الإصدار' : 'Initial Status'}
              </label>
              <select
                value={formState.status}
                onChange={(event) => setFormState((prev) => ({ ...prev, status: event.target.value }))}
                className="w-full h-11 rounded-xl border border-[#DDD6CC] px-3 bg-white text-sm"
              >
                <option value="DRAFT">{statusLabels.DRAFT}</option>
                <option value="SENT">{statusLabels.SENT}</option>
                <option value="PENDING">{statusLabels.PENDING}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] text-[#6F6F6F] mb-1.5">
                {isArabic ? 'وصف الفاتورة' : 'Invoice Description'}
              </label>
              <textarea
                value={formState.description}
                onChange={(event) => setFormState((prev) => ({ ...prev, description: event.target.value }))}
                rows={3}
                className="w-full rounded-xl border border-[#DDD6CC] px-3 py-2 bg-white text-sm"
                placeholder={isArabic ? 'وصف مختصر لبنود الفاتورة' : 'Short description for this invoice'}
              />
            </div>

            <div>
              <label className="block text-[12px] text-[#6F6F6F] mb-1.5">
                {isArabic ? 'ملاحظات داخلية' : 'Internal Notes'}
              </label>
              <textarea
                value={formState.notes}
                onChange={(event) => setFormState((prev) => ({ ...prev, notes: event.target.value }))}
                rows={3}
                className="w-full rounded-xl border border-[#DDD6CC] px-3 py-2 bg-white text-sm"
                placeholder={isArabic ? 'ملاحظات داخلية للإدارة' : 'Internal admin notes'}
              />
            </div>
          </div>

          {selectedCase && (
            <div className="rounded-xl bg-[#F4EFE9] border border-[#E8E1D8] px-4 py-3 text-[12px] text-[#5A5A5A]">
              <span className="font-medium">{isArabic ? 'العميل:' : 'Client:'}</span> {selectedCase.clientName || '-'}
              <span className="mx-2 text-[#C4BDB3]">|</span>
              <span className="font-medium">{isArabic ? 'المدير المسؤول:' : 'Responsible Manager:'}</span> {selectedCase.managerName || '-'}
            </div>
          )}

          {formError && (
            <div className="rounded-xl border border-[#C04B4B]/30 bg-[#C04B4B]/8 px-4 py-2 text-[13px] text-[#C04B4B]">
              {formError}
            </div>
          )}

          <Button
            type="submit"
            variant="secondary"
            className="h-11 px-5"
            disabled={createInvoiceMutation.isPending}
          >
            {createInvoiceMutation.isPending
              ? isArabic
                ? 'جاري الإنشاء...'
                : 'Creating...'
              : isArabic
                ? 'إنشاء الفاتورة'
                : 'Create Invoice'}
          </Button>
        </form>
      </Card>

      <Card className="p-6">
        <div className="flex items-center gap-2 mb-5">
          <FileSpreadsheet className="w-5 h-5 text-[#0F3B2E]" />
          <h2 className="text-[18px] font-semibold text-[#1C1C1C]">
            {isArabic ? 'فواتير النظام' : 'System Invoices'}
          </h2>
        </div>

        {isLoadingInvoices ? (
          <p className="text-[14px] text-[#9A9A9A]">{isArabic ? 'جاري تحميل الفواتير...' : 'Loading invoices...'}</p>
        ) : invoices.length === 0 ? (
          <p className="text-[14px] text-[#9A9A9A]">{isArabic ? 'لا توجد فواتير حتى الآن.' : 'No invoices yet.'}</p>
        ) : (
          <div className="space-y-3">
            {invoices.map((invoice) => (
              <div
                key={invoice.id}
                className="rounded-xl border border-[#E8E1D8] bg-white px-4 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14px] font-semibold text-[#1C1C1C]">{invoice.invoiceNumber}</span>
                    <Badge variant={statusVariantMap[invoice.status]}>{statusLabels[invoice.status]}</Badge>
                  </div>
                  <p className="text-[12px] text-[#6F6F6F]">
                    #{invoice.caseNumber || '-'} · {invoice.clientName || '-'} · {invoice.managerName || '-'}
                  </p>
                  <p className="text-[12px] text-[#9A9A9A]">
                    {isArabic ? 'الاستحقاق:' : 'Due:'}{' '}
                    {new Date(invoice.dueDate).toLocaleDateString(isArabic ? 'ar-SA' : undefined)}
                  </p>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 flex-wrap lg:justify-end">
                  <span className="text-[15px] font-semibold text-[#0F3B2E]">
                    {invoice.total.toLocaleString(isArabic ? 'ar-SA' : undefined)} {invoice.currency}
                  </span>

                  {invoice.status === 'DRAFT' && (
                    <button
                      onClick={() =>
                        updateStatusMutation.mutate({
                          invoiceId: invoice.id,
                          status: 'SENT',
                        })
                      }
                      className="h-9 px-3 rounded-lg border border-[#C6A85E]/40 text-[#C6A85E] hover:bg-[#C6A85E]/10 text-[12px]"
                    >
                      {isArabic ? 'إرسال' : 'Send'}
                    </button>
                  )}

                  {(invoice.status === 'SENT' ||
                    invoice.status === 'PENDING' ||
                    invoice.status === 'OVERDUE' ||
                    invoice.status === 'PARTIALLY_PAID') && (
                    <button
                      onClick={() =>
                        updateStatusMutation.mutate({
                          invoiceId: invoice.id,
                          status: 'PAID',
                        })
                      }
                      className="h-9 px-3 rounded-lg bg-[#2E7D5B] hover:bg-[#2E7D5B]/90 text-white text-[12px]"
                    >
                      {isArabic ? 'تسجيل كمدفوعة' : 'Mark Paid'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default AdminInvoices;

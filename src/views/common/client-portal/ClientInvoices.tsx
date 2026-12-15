import { tr } from '@/shared/copy';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { Download, CreditCard } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';

type InvoiceStatus =
  | 'DRAFT'
  | 'SENT'
  | 'PENDING'
  | 'PAID'
  | 'OVERDUE'
  | 'PARTIALLY_PAID'
  | 'CANCELLED'
  | 'REFUNDED';

interface ClientInvoiceRecord {
  id: string;
  invoiceNumber: string;
  dueDate: string;
  total: number;
  currency: string;
  status: InvoiceStatus;
  caseNumber?: string | null;
  description?: string | null;
}

interface InvoiceListResponse {
  data: ClientInvoiceRecord[];
}

interface CreateStripeCheckoutSessionResponse {
  data: {
    paymentId: string;
    sessionId: string;
    checkoutUrl: string;
  };
}

interface ConfirmStripePaymentResponse {
  data: {
    payment: {
      id: string;
      status: string;
      receiptUrl?: string | null;
    };
    invoice: {
      id: string;
      status: InvoiceStatus;
      paidDate: string | null;
    };
  };
}

const statusVariants: Record<
  InvoiceStatus,
  'success' | 'warning' | 'error' | 'neutral' | 'default'
> = {
  DRAFT: 'neutral',
  SENT: 'warning',
  PENDING: 'warning',
  PAID: 'success',
  OVERDUE: 'error',
  PARTIALLY_PAID: 'neutral',
  CANCELLED: 'neutral',
  REFUNDED: 'neutral',
};

const statusLabelsEn: Record<InvoiceStatus, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  PENDING: 'Pending',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  PARTIALLY_PAID: 'Partially Paid',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
};

const statusLabelsAr: Record<InvoiceStatus, string> = {
  DRAFT: 'مسودة',
  SENT: 'مرسلة',
  PENDING: 'قيد الانتظار',
  PAID: 'مدفوعة',
  OVERDUE: 'متأخرة',
  PARTIALLY_PAID: 'مدفوعة جزئيا',
  CANCELLED: 'ملغاة',
  REFUNDED: 'مستردة',
};

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
};

function formatDate(value: string, isArabic: boolean): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleDateString(isArabic ? 'ar-SA' : undefined, {
    year: 'numeric',
    month: 'long',
    day: '2-digit',
  });
}

export const ClientInvoices = () => {
  const { get, post } = useApi();
  const [searchParams, setSearchParams] = useSearchParams();
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);
  const confirmedSessionRef = useRef<string | null>(null);
  const page = copy.portal.invoices;
  const isArabic = copy.direction === 'rtl';

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['portal-invoices'],
    queryFn: async () => get<InvoiceListResponse>('/invoices'),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const invoices = data?.data || [];
  const statusLabels = isArabic ? statusLabelsAr : statusLabelsEn;

  const sortedInvoices = useMemo(() => {
    return [...invoices].sort((a, b) => {
      const left = new Date(a.dueDate).getTime();
      const right = new Date(b.dueDate).getTime();
      return right - left;
    });
  }, [invoices]);

  useEffect(() => {
    const paymentResult = searchParams.get('payment_result');
    const stripeSessionId = searchParams.get('stripe_session_id');

    const clearStripeParams = () => {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('payment_result');
      nextParams.delete('stripe_session_id');
      setSearchParams(nextParams, { replace: true });
    };

    if (paymentResult === 'cancel') {
      toast.info(isArabic ? 'تم إلغاء عملية الدفع.' : 'Payment was cancelled.');
      clearStripeParams();
      return;
    }

    if (paymentResult !== 'success' || !stripeSessionId) {
      return;
    }

    if (confirmedSessionRef.current === stripeSessionId) {
      return;
    }

    confirmedSessionRef.current = stripeSessionId;
    setIsConfirmingPayment(true);

    post<ConfirmStripePaymentResponse>('/payments/stripe/confirm-session', {
      sessionId: stripeSessionId,
    })
      .then(async () => {
        toast.success(
          isArabic
            ? 'تم تأكيد الدفع بنجاح وتحديث حالة الفاتورة.'
            : 'Payment confirmed and invoice updated successfully.'
        );
        await refetch();
      })
      .catch(() => {
        toast.error(
          isArabic
            ? 'تعذر تأكيد الدفع. يرجى التواصل مع الدعم.'
            : 'Unable to confirm payment. Please contact support.'
        );
      })
      .finally(() => {
        setIsConfirmingPayment(false);
        clearStripeParams();
      });
  }, [isArabic, post, refetch, searchParams, setSearchParams]);

  const handlePayNow = async (invoiceId: string) => {
    try {
      setPayingInvoiceId(invoiceId);

      const response = await post<CreateStripeCheckoutSessionResponse>(
        `/payments/invoices/${invoiceId}/checkout-session`
      );

      const checkoutUrl = response?.data?.checkoutUrl;

      if (!checkoutUrl) {
        throw new Error(tr('Could not open the payment page.', 'تعذّر فتح صفحة الدفع.'));
      }

      window.location.assign(checkoutUrl);
    } catch (err) {
      console.error('Failed to initiate Stripe payment:', err);
      toast.error(
        isArabic
          ? 'تعذر بدء عملية الدفع الآن. حاول مرة أخرى.'
          : 'Unable to start payment right now. Please try again.'
      );
      setPayingInvoiceId(null);
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="max-w-[900px] mx-auto px-6 pt-10 pb-8"
    >
      <motion.div variants={itemVariants} className="mb-10">
        <h1 className="text-[24px] text-[#1C1C1C] mb-1">{page.title}</h1>
        <p className="text-[14px] text-[#9A9A9A]">{page.subtitle}</p>
      </motion.div>

      {isConfirmingPayment && (
        <motion.div
          variants={itemVariants}
          className="mb-4 rounded-2xl border border-[#C6A85E]/35 bg-white/75 px-4 py-3 text-[13px] text-[#6D5A2B]"
        >
          {isArabic
            ? 'جار التحقق من عملية الدفع مع Stripe...'
            : 'Verifying your payment with Stripe...'}
        </motion.div>
      )}

      {isLoading ? (
        <motion.div
          variants={itemVariants}
          className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-8 text-center text-[#9A9A9A]"
        >
          {isArabic ? 'جاري تحميل الفواتير...' : 'Loading your invoices...'}
        </motion.div>
      ) : error ? (
        <motion.div
          variants={itemVariants}
          className="bg-[#FEE8E8] border border-[#FCCAC7] rounded-2xl p-6 text-[#C94D4D] text-[14px]"
        >
          {isArabic ? 'تعذر تحميل الفواتير.' : 'Unable to load invoices.'}
        </motion.div>
      ) : sortedInvoices.length === 0 ? (
        <motion.div
          variants={itemVariants}
          className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-10 text-center text-[#9A9A9A] text-[14px]"
        >
          {isArabic
            ? 'لا توجد فواتير مرتبطة بحسابك حالياً.'
            : 'No invoices are linked to your account yet.'}
        </motion.div>
      ) : (
        <div className="space-y-4">
          {sortedInvoices.map((invoice) => {
            const canPay =
              invoice.status === 'SENT' ||
              invoice.status === 'PENDING' ||
              invoice.status === 'OVERDUE' ||
              invoice.status === 'PARTIALLY_PAID';
            const isPayingThisInvoice = payingInvoiceId === invoice.id;

            const amountLabel = `${invoice.total.toLocaleString(
              isArabic ? 'ar-SA' : undefined
            )} ${invoice.currency}`;

            return (
              <motion.div
                key={invoice.id}
                variants={itemVariants}
                className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6 hover:border-[#C6A85E]/15 transition-all duration-300"
              >
                <div className="flex items-start justify-between mb-4 gap-4">
                  <div>
                    <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
                      <span className="text-[13px] text-[#6F6F6F]">{invoice.invoiceNumber}</span>
                      <Badge variant={statusVariants[invoice.status]}>
                        {statusLabels[invoice.status]}
                      </Badge>
                    </div>
                    <p className="text-[12px] text-[#C6A85E]">#{invoice.caseNumber || '-'}</p>
                    {invoice.description && (
                      <p className="text-[12px] text-[#9A9A9A] mt-1.5">{invoice.description}</p>
                    )}
                  </div>
                  <div className="text-left shrink-0">
                    <p className="text-[22px] text-[#1C1C1C] leading-tight">{amountLabel}</p>
                    <p className="text-[11px] text-[#C4BDB3] mt-0.5">{page.labels.currency}</p>
                  </div>
                </div>

                <div className="h-px bg-[#F4EFE9] mb-4" />

                <div className="flex items-center justify-between gap-4">
                  <div className="text-[12px] text-[#9A9A9A]">
                    {page.labels.dueDate}: {formatDate(invoice.dueDate, isArabic)}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled
                      className="w-9 h-9 rounded-lg bg-[#F7F3EE] border border-[#E8E1D8]/50 flex items-center justify-center text-[#C4BDB3] opacity-60"
                      title={page.labels.download}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    {canPay && (
                      <button
                        type="button"
                        onClick={() => void handlePayNow(invoice.id)}
                        disabled={isPayingThisInvoice || isConfirmingPayment}
                        className="h-9 px-5 rounded-lg bg-[#C6A85E]/90 hover:bg-[#C6A85E] disabled:bg-[#C6A85E]/60 disabled:cursor-not-allowed text-white text-[12px] transition-all duration-200 flex items-center gap-1.5"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        {isPayingThisInvoice
                          ? isArabic
                            ? 'جار التحويل...'
                            : 'Redirecting...'
                          : page.labels.payNow}
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};

export default ClientInvoices;

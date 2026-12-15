import express, { Request, Response } from 'express';
import Stripe from 'stripe';
import {
  Currency,
  InvoiceStatus,
  PaymentRecordStatus,
  Prisma,
} from '@prisma/client';
import { authMiddleware } from './authRoutes';
import { prisma } from '../lib/prisma';
import { withAuditDisabled } from '../lib/requestContext';

const router = express.Router();

type AuthUser = {
  userId: string;
  email: string;
  role: string;
};

type PaymentRecord = {
  id: string;
  invoiceId: string;
  clientId: string;
  amount: Prisma.Decimal;
  currency: Currency;
  status: PaymentRecordStatus;
  gateway: 'STRIPE';
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  stripeChargeId: string | null;
  receiptUrl: string | null;
  paidAt: Date | null;
  failedAt: Date | null;
  failureReason: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type StripeError = InstanceType<typeof Stripe.errors.StripeError>;

const PAYABLE_STATUSES: InvoiceStatus[] = [
  'SENT',
  'PENDING',
  'OVERDUE',
  'PARTIALLY_PAID',
];

const STRIPE_MINOR_UNITS: Record<Currency, number> = {
  SAR: 100,
  USD: 100,
  EUR: 100,
  AED: 100,
  KWD: 1000,
};

let stripeClient: Stripe | null = null;

function getStripeClient(): Stripe {
  const secretKey = (process.env.STRIPE_SECRET_KEY || '').trim();

  if (!secretKey) {
    throw new Error('Stripe is not configured. Missing STRIPE_SECRET_KEY.');
  }

  if (!stripeClient) {
    stripeClient = new Stripe(secretKey);
  }

  return stripeClient;
}

function resolvePortalBaseUrl(req: Request): string {
  const configuredBase = [
    process.env.CLIENT_PORTAL_URL,
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
    process.env.CORS_ORIGIN,
  ].find((value): value is string => typeof value === 'string' && value.trim().length > 0);

  if (configuredBase) {
    return configuredBase.split(',')[0].trim().replace(/\/+$/, '');
  }

  const origin = req.headers.origin;
  if (typeof origin === 'string' && /^https?:\/\//i.test(origin)) {
    return origin.replace(/\/+$/, '');
  }

  return 'http://localhost:5173';
}

function toMinorUnits(amount: Prisma.Decimal, currency: Currency): number {
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error('Invoice amount must be greater than zero');
  }

  const factor = STRIPE_MINOR_UNITS[currency] || 100;
  return Math.round(numericAmount * factor);
}

function mapPayment(payment: PaymentRecord) {
  return {
    id: payment.id,
    invoiceId: payment.invoiceId,
    clientId: payment.clientId,
    amount: Number(payment.amount),
    currency: payment.currency,
    status: payment.status,
    gateway: payment.gateway,
    stripeSessionId: payment.stripeSessionId,
    stripePaymentIntentId: payment.stripePaymentIntentId,
    stripeChargeId: payment.stripeChargeId,
    receiptUrl: payment.receiptUrl,
    paidAt: payment.paidAt,
    failedAt: payment.failedAt,
    failureReason: payment.failureReason,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

function isStripeError(error: unknown): error is StripeError {
  return error instanceof Stripe.errors.StripeError;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Unexpected error occurred';
}

// ============================================================================
// POST /api/payments/invoices/:invoiceId/checkout-session
// CLIENT ONLY - create Stripe Checkout session for an unpaid invoice
// ============================================================================
router.post('/invoices/:invoiceId/checkout-session', authMiddleware, async (req: Request, res: Response) => {
  try {
    const user = req.user as AuthUser | undefined;
    const { invoiceId } = req.params;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (user.role !== 'CLIENT') {
      return res.status(403).json({
        success: false,
        message: 'Only clients can initiate invoice payments',
      });
    }

    if (!invoiceId || typeof invoiceId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing invoice ID',
      });
    }

    const invoice = await prisma.invoice.findFirst({
      where: {
        id: invoiceId,
        clientId: user.userId,
        deletedAt: null,
        OR: [{ relatedCaseId: null }, { relatedCase: { deletedAt: null } }],
      },
      select: {
        id: true,
        invoiceNumber: true,
        total: true,
        currency: true,
        status: true,
        description: true,
        clientId: true,
        client: {
          select: {
            user: {
              select: {
                email: true,
              },
            },
          },
        },
        relatedCase: {
          select: {
            caseNumber: true,
          },
        },
      },
    });

    if (!invoice) {
      const invoiceExists = await prisma.invoice.findUnique({
        where: { id: invoiceId },
        select: { id: true },
      });

      if (invoiceExists) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to pay this invoice',
        });
      }

      return res.status(404).json({
        success: false,
        message: 'Invoice not found',
      });
    }

    if (!PAYABLE_STATUSES.includes(invoice.status)) {
      return res.status(400).json({
        success: false,
        message: `Invoice in ${invoice.status} status cannot be paid online`,
      });
    }

    const stripe = getStripeClient();
    const amountInMinorUnits = toMinorUnits(invoice.total, invoice.currency);
    const portalBaseUrl = resolvePortalBaseUrl(req);

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      success_url: `${portalBaseUrl}/portal/invoices?payment_result=success&stripe_session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${portalBaseUrl}/portal/invoices?payment_result=cancel`,
      customer_email: invoice.client?.user?.email || user.email,
      client_reference_id: invoice.id,
      metadata: {
        invoiceId: invoice.id,
        clientId: user.userId,
        invoiceNumber: invoice.invoiceNumber,
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: invoice.currency.toLowerCase(),
            unit_amount: amountInMinorUnits,
            product_data: {
              name: `Invoice ${invoice.invoiceNumber}`,
              description: invoice.relatedCase?.caseNumber
                ? `Payment for case ${invoice.relatedCase.caseNumber}`
                : invoice.description || 'Legal service invoice payment',
            },
          },
        },
      ],
    });

    if (!session.url) {
      throw new Error('Failed to generate Stripe checkout URL');
    }

    const payment = await withAuditDisabled(async () => {
      return prisma.payment.create({
        data: {
          invoiceId: invoice.id,
          clientId: invoice.clientId,
          amount: invoice.total,
          currency: invoice.currency,
          gateway: 'STRIPE',
          status: 'PENDING',
          stripeSessionId: session.id,
          metadata: {
            source: 'client_portal_checkout',
            stripeStatus: session.status,
          },
        },
      });
    });

    return res.status(201).json({
      success: true,
      message: 'Stripe checkout session created successfully',
      data: {
        paymentId: payment.id,
        sessionId: session.id,
        checkoutUrl: session.url,
      },
    });
  } catch (error: unknown) {
    console.error('Error creating Stripe checkout session:', error);

    if (isStripeError(error)) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: getErrorMessage(error),
    });
  }
});

// ============================================================================
// POST /api/payments/stripe/confirm-session
// CLIENT ONLY - verify Stripe session payment status and persist final payment
// ============================================================================
router.post('/stripe/confirm-session', authMiddleware, async (req: Request, res: Response) => {
  try {
    const user = req.user as AuthUser | undefined;
    const { sessionId } = req.body as { sessionId?: string };

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (user.role !== 'CLIENT') {
      return res.status(403).json({
        success: false,
        message: 'Only clients can confirm invoice payments',
      });
    }

    if (!sessionId || typeof sessionId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'sessionId is required',
      });
    }

    const stripe = getStripeClient();
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ['payment_intent.latest_charge'],
    });

    const invoiceId = session.metadata?.invoiceId;
    const clientId = session.metadata?.clientId;

    if (!invoiceId || !clientId) {
      return res.status(400).json({
        success: false,
        message: 'Invalid checkout session metadata',
      });
    }

    if (clientId !== user.userId) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to confirm this payment session',
      });
    }

    const invoice = await prisma.invoice.findFirst({
      where: {
        id: invoiceId,
        clientId: user.userId,
        deletedAt: null,
        OR: [{ relatedCaseId: null }, { relatedCase: { deletedAt: null } }],
      },
      select: {
        id: true,
        invoiceNumber: true,
        total: true,
        currency: true,
        status: true,
        paidDate: true,
        clientId: true,
        relatedCase: {
          select: {
            supervisorManagerId: true,
          },
        },
      },
    });

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found',
      });
    }

    if (session.payment_status !== 'paid') {
      await prisma.payment.updateMany({
        where: {
          stripeSessionId: session.id,
          status: 'PENDING',
        },
        data: {
          status: session.status === 'expired' ? 'CANCELLED' : 'FAILED',
          failedAt: new Date(),
          failureReason: `Stripe session not paid (status: ${session.payment_status})`,
        },
      });

      return res.status(400).json({
        success: false,
        message: 'Payment has not been completed yet',
      });
    }

    let stripePaymentIntentId: string | null = null;
    let stripeChargeId: string | null = null;
    let receiptUrl: string | null = null;

    if (session.payment_intent) {
      if (typeof session.payment_intent === 'string') {
        stripePaymentIntentId = session.payment_intent;

        const intent = await stripe.paymentIntents.retrieve(session.payment_intent, {
          expand: ['latest_charge'],
        });

        if (intent.latest_charge && typeof intent.latest_charge !== 'string') {
          stripeChargeId = intent.latest_charge.id;
          receiptUrl = intent.latest_charge.receipt_url || null;
        }
      } else {
        stripePaymentIntentId = session.payment_intent.id;
        const latestCharge = session.payment_intent.latest_charge;

        if (latestCharge && typeof latestCharge !== 'string') {
          stripeChargeId = latestCharge.id;
          receiptUrl = latestCharge.receipt_url || null;
        }
      }
    }

    const paidAt = new Date();

    const paymentOutcome = await withAuditDisabled(async () => {
      return prisma.$transaction(async (tx) => {
        const existingPayment = await tx.payment.findUnique({
          where: {
            stripeSessionId: session.id,
          },
        });

        const paymentData: Prisma.PaymentUncheckedUpdateInput = {
          status: 'SUCCEEDED',
          paidAt,
          failedAt: null,
          failureReason: null,
          stripePaymentIntentId,
          stripeChargeId,
          receiptUrl,
          metadata: {
            source: 'client_portal_confirm_session',
            stripeStatus: session.status,
            stripePaymentStatus: session.payment_status,
          },
        };

        const payment = existingPayment
          ? await tx.payment.update({
              where: { id: existingPayment.id },
              data: paymentData,
            })
          : await tx.payment.create({
              data: {
                invoiceId: invoice.id,
                clientId: invoice.clientId,
                amount: invoice.total,
                currency: invoice.currency,
                gateway: 'STRIPE',
                status: 'SUCCEEDED',
                stripeSessionId: session.id,
                stripePaymentIntentId,
                stripeChargeId,
                receiptUrl,
                paidAt,
                metadata: {
                  source: 'client_portal_confirm_session',
                  stripeStatus: session.status,
                  stripePaymentStatus: session.payment_status,
                },
              },
            });

        const currentInvoice = await tx.invoice.findUnique({
          where: { id: invoice.id },
          select: {
            id: true,
            status: true,
            paidDate: true,
            invoiceNumber: true,
            clientId: true,
            relatedCase: {
              select: {
                supervisorManagerId: true,
              },
            },
          },
        });

        if (!currentInvoice) {
          throw new Error('Invoice not found while finalizing payment');
        }

        const shouldNotifyPaymentSuccess = currentInvoice.status !== 'PAID';

        const updatedInvoice =
          currentInvoice.status === 'PAID' && currentInvoice.paidDate
            ? currentInvoice
            : await tx.invoice.update({
                where: { id: currentInvoice.id },
                data: {
                  status: 'PAID',
                  paidDate: currentInvoice.paidDate || paidAt,
                  paymentMethod: 'ONLINE_PAYMENT',
                },
                select: {
                  id: true,
                  status: true,
                  paidDate: true,
                  invoiceNumber: true,
                  clientId: true,
                  relatedCase: {
                    select: {
                      supervisorManagerId: true,
                    },
                  },
                },
              });

        if (shouldNotifyPaymentSuccess) {
          const recipients = [
            updatedInvoice.clientId,
            updatedInvoice.relatedCase?.supervisorManagerId,
          ].filter((value): value is string => typeof value === 'string' && value.length > 0);

          if (recipients.length > 0) {
            await tx.notification.createMany({
              data: recipients.map((recipientId) => ({
                userId: recipientId,
                type: 'SYSTEM_ALERT',
                title: `Payment received for ${updatedInvoice.invoiceNumber}`,
                description:
                  'Your online payment was verified through Stripe and this invoice is now marked as PAID.',
                relatedEntityType: 'INVOICE',
                relatedEntityId: updatedInvoice.id,
                actionUrl: recipientId === updatedInvoice.clientId ? '/portal/invoices' : '/manager/invoices',
              })),
            });
          }
        }

        return {
          payment,
          invoice: updatedInvoice,
        };
      });
    });

    return res.status(200).json({
      success: true,
      message: 'Payment verified and recorded successfully',
      data: {
        payment: mapPayment(paymentOutcome.payment as PaymentRecord),
        invoice: {
          id: paymentOutcome.invoice.id,
          status: paymentOutcome.invoice.status,
          paidDate: paymentOutcome.invoice.paidDate,
        },
      },
    });
  } catch (error: unknown) {
    console.error('Error confirming Stripe payment session:', error);

    if (isStripeError(error)) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: getErrorMessage(error),
    });
  }
});

export { router as paymentRoutes };

import express, { Request, Response } from 'express';
import { Currency, InvoiceStatus, PaymentMethod, Prisma } from '@prisma/client';
import { authMiddleware, adminMiddleware } from './authRoutes';
import { prisma } from '../lib/prisma';
import { withAuditDisabled } from '../lib/requestContext';
import { bgSync } from '../services/calendarSync';

const router = express.Router();

type AuthUser = {
  userId: string;
  email: string;
  role: string;
};

type InvoiceListItem = {
  id: string;
  invoiceNumber: string;
  date: Date;
  dueDate: Date;
  amount: Prisma.Decimal;
  tax: Prisma.Decimal | null;
  total: Prisma.Decimal;
  currency: Currency;
  status: InvoiceStatus;
  description: string | null;
  paidDate: Date | null;
  paymentMethod: PaymentMethod | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  clientId: string;
  relatedCaseId: string | null;
  client: {
    id: string;
    user: {
      fullName: string;
      email: string;
    };
  };
  relatedCase: {
    id: string;
    caseNumber: string;
    title: string;
    supervisorManager: {
      id: string;
      user: {
        fullName: string;
        email: string;
      };
    };
  } | null;
  createdBy: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  };
  items: Array<{
    id: string;
    description: string;
    quantity: number;
    rate: Prisma.Decimal;
    total: Prisma.Decimal;
  }>;
};

function toNumber(value: Prisma.Decimal | null | undefined): number {
  if (!value) return 0;
  return Number(value);
}

function parseDecimalInput(
  value: unknown,
  fieldName: string,
  options?: { allowZero?: boolean }
): Prisma.Decimal {
  const allowZero = options?.allowZero === true;

  if (value === undefined || value === null || value === '') {
    throw new Error(`${fieldName} is required`);
  }

  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    throw new Error(`${fieldName} must be a valid number`);
  }

  if (allowZero ? numeric < 0 : numeric <= 0) {
    throw new Error(
      allowZero
        ? `${fieldName} must be zero or greater`
        : `${fieldName} must be greater than zero`
    );
  }

  return new Prisma.Decimal(numeric.toFixed(2));
}

function parseDueDate(value: unknown): Date {
  if (!value || typeof value !== 'string') {
    throw new Error('dueDate is required');
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    throw new Error('dueDate must be a valid date');
  }

  return parsed;
}

function buildInvoiceVisibilityWhere(user?: AuthUser): Prisma.InvoiceWhereInput {
  if (!user) {
    return { id: '__NO_ACCESS__' };
  }

  switch (user.role) {
    case 'ADMIN':
      return {};
    case 'MANAGER':
      return {
        relatedCase: {
          deletedAt: null,
          OR: [
            { supervisorManagerId: user.userId },
            { createdByManagerId: user.userId },
          ],
        },
      };
    case 'CLIENT':
      return {
        AND: [
          { clientId: user.userId },
          {
            OR: [{ relatedCaseId: null }, { relatedCase: { deletedAt: null } }],
          },
        ],
      };
    default:
      return { id: '__NO_ACCESS__' };
  }
}

async function generateInvoiceNumber(tx: Prisma.TransactionClient): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;

  const latest = await tx.invoice.findFirst({
    where: {
      invoiceNumber: {
        startsWith: prefix,
      },
    },
    select: {
      invoiceNumber: true,
    },
    orderBy: {
      invoiceNumber: 'desc',
    },
  });

  const nextSequence = latest
    ? Number(latest.invoiceNumber.split('-').pop() || '0') + 1
    : 1;

  return `${prefix}${String(nextSequence).padStart(4, '0')}`;
}

function mapInvoiceForResponse(invoice: InvoiceListItem) {
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    date: invoice.date,
    dueDate: invoice.dueDate,
    amount: toNumber(invoice.amount),
    tax: toNumber(invoice.tax),
    total: toNumber(invoice.total),
    currency: invoice.currency,
    status: invoice.status,
    description: invoice.description,
    paidDate: invoice.paidDate,
    paymentMethod: invoice.paymentMethod,
    notes: invoice.notes,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
    caseId: invoice.relatedCaseId,
    caseNumber: invoice.relatedCase?.caseNumber || null,
    caseTitle: invoice.relatedCase?.title || null,
    clientId: invoice.clientId,
    clientName: invoice.client?.user?.fullName || null,
    clientEmail: invoice.client?.user?.email || null,
    managerId: invoice.relatedCase?.supervisorManager?.id || null,
    managerName: invoice.relatedCase?.supervisorManager?.user?.fullName || null,
    managerEmail: invoice.relatedCase?.supervisorManager?.user?.email || null,
    createdBy: {
      id: invoice.createdBy.id,
      fullName: invoice.createdBy.fullName,
      email: invoice.createdBy.email,
      role: invoice.createdBy.role,
    },
    items: invoice.items.map((item) => ({
      id: item.id,
      description: item.description,
      quantity: item.quantity,
      rate: toNumber(item.rate),
      total: toNumber(item.total),
    })),
  };
}

const invoiceInclude = {
  client: {
    select: {
      id: true,
      user: {
        select: {
          fullName: true,
          email: true,
        },
      },
    },
  },
  relatedCase: {
    select: {
      id: true,
      caseNumber: true,
      title: true,
      supervisorManager: {
        select: {
          id: true,
          user: {
            select: {
              fullName: true,
              email: true,
            },
          },
        },
      },
    },
  },
  createdBy: {
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
    },
  },
  items: {
    select: {
      id: true,
      description: true,
      quantity: true,
      rate: true,
      total: true,
    },
    orderBy: {
      createdAt: 'asc' as const,
    },
  },
};

// ============================================================================
// GET /api/invoices
// Role scope:
// - ADMIN   -> all invoices
// - MANAGER -> invoices for cases under that manager scope
// - CLIENT  -> own invoices only
// ============================================================================
router.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const user = req.user as AuthUser | undefined;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (user.role === 'EMPLOYEE') {
      return res.status(403).json({
        success: false,
        message: 'Employees are not allowed to access invoices',
      });
    }

    const { status, caseId, clientId, managerId } = req.query;

    const where: Prisma.InvoiceWhereInput = {
      AND: [
        buildInvoiceVisibilityWhere(user),
        { deletedAt: null },
      ],
    };

    const filters: Prisma.InvoiceWhereInput = {};

    if (typeof status === 'string' && status) {
      if (!Object.values(InvoiceStatus).includes(status as InvoiceStatus)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status filter: ${status}`,
        });
      }
      filters.status = status as InvoiceStatus;
    }

    if (typeof caseId === 'string' && caseId) {
      filters.relatedCaseId = caseId;
    }

    if (user.role === 'ADMIN' && typeof clientId === 'string' && clientId) {
      filters.clientId = clientId;
    }

    if (user.role === 'ADMIN' && typeof managerId === 'string' && managerId) {
      filters.relatedCase = {
        supervisorManagerId: managerId,
      };
    }

    if (Object.keys(filters).length > 0) {
      (where.AND as Prisma.InvoiceWhereInput[]).push(filters);
    }

    const invoices = await prisma.invoice.findMany({
      where,
      include: invoiceInclude,
      orderBy: [
        { createdAt: 'desc' },
        { invoiceNumber: 'desc' },
      ],
    });

    return res.status(200).json({
      success: true,
      message: 'Invoices fetched successfully',
      data: invoices.map((invoice) => mapInvoiceForResponse(invoice as unknown as InvoiceListItem)),
      count: invoices.length,
    });
  } catch (error: any) {
    console.error('Error fetching invoices:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch invoices',
    });
  }
});

// ============================================================================
// GET /api/invoices/:id
// Role scope follows list rules
// ============================================================================
router.get('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const user = req.user as AuthUser | undefined;
    const { id } = req.params;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing invoice ID',
      });
    }

    if (user.role === 'EMPLOYEE') {
      return res.status(403).json({
        success: false,
        message: 'Employees are not allowed to access invoices',
      });
    }

    const invoice = await prisma.invoice.findFirst({
      where: {
        AND: [
          { id },
          { deletedAt: null },
          buildInvoiceVisibilityWhere(user),
        ],
      },
      include: invoiceInclude,
    });

    if (!invoice) {
      const invoiceExists = await prisma.invoice.findUnique({
        where: { id },
        select: { id: true },
      });

      if (invoiceExists) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to view this invoice',
        });
      }

      return res.status(404).json({
        success: false,
        message: 'Invoice not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Invoice fetched successfully',
      data: mapInvoiceForResponse(invoice as unknown as InvoiceListItem),
    });
  } catch (error: any) {
    console.error('Error fetching invoice detail:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch invoice',
    });
  }
});

// ============================================================================
// POST /api/invoices
// ADMIN ONLY - create invoice against case (case is source of client/manager scope)
// ============================================================================
router.post('/', authMiddleware, adminMiddleware, async (req: Request, res: Response) => {
  try {
    const user = req.user as AuthUser | undefined;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const {
      caseId,
      dueDate,
      amount,
      tax,
      currency,
      status,
      description,
      notes,
      items,
    } = req.body as {
      caseId?: string;
      dueDate?: string;
      amount?: number | string;
      tax?: number | string;
      currency?: Currency;
      status?: InvoiceStatus;
      description?: string;
      notes?: string;
      items?: Array<{
        description: string;
        quantity: number;
        rate: number | string;
      }>;
    };

    if (!caseId || typeof caseId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'caseId is required',
      });
    }

    const parsedDueDate = parseDueDate(dueDate);

    if (!Object.values(Currency).includes((currency || 'SAR') as Currency)) {
      return res.status(400).json({
        success: false,
        message: `Invalid currency: ${currency}`,
      });
    }

    const createStatus = (status || 'SENT') as InvoiceStatus;
    const allowedCreationStatuses: InvoiceStatus[] = ['DRAFT', 'SENT', 'PENDING'];

    if (!allowedCreationStatuses.includes(createStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Invoices can only be created with DRAFT, SENT, or PENDING status',
      });
    }

    const caseRecord = await prisma.case.findFirst({
      where: {
        id: caseId,
        deletedAt: null,
      },
      select: {
        id: true,
        caseNumber: true,
        title: true,
        clientId: true,
        supervisorManagerId: true,
      },
    });

    if (!caseRecord) {
      return res.status(404).json({
        success: false,
        message: 'Case not found',
      });
    }

    if (!caseRecord.clientId) {
      return res.status(400).json({
        success: false,
        message: 'Cannot create invoice: selected case has no linked client',
      });
    }

    const hasLineItems = Array.isArray(items) && items.length > 0;

    const parsedItems = hasLineItems
      ? items!.map((item, index) => {
          if (!item.description || typeof item.description !== 'string') {
            throw new Error(`items[${index}].description is required`);
          }

          const quantity = Number(item.quantity);
          if (!Number.isInteger(quantity) || quantity <= 0) {
            throw new Error(`items[${index}].quantity must be a positive integer`);
          }

          const rate = parseDecimalInput(item.rate, `items[${index}].rate`);
          const lineTotal = rate.mul(quantity);

          return {
            description: item.description.trim(),
            quantity,
            rate,
            total: lineTotal,
          };
        })
      : [];

    const subtotal = hasLineItems
      ? parsedItems.reduce(
          (acc, item) => acc.plus(item.total),
          new Prisma.Decimal(0)
        )
      : parseDecimalInput(amount, 'amount');

    const parsedTax =
      tax === undefined || tax === null || tax === ''
        ? new Prisma.Decimal(0)
        : parseDecimalInput(tax, 'tax', { allowZero: true });

    const total = subtotal.plus(parsedTax);

    const createdInvoiceId = await withAuditDisabled(async () => {
      return prisma.$transaction(async (tx) => {
        const invoiceNumber = await generateInvoiceNumber(tx);

        const invoice = await tx.invoice.create({
          data: {
            invoiceNumber,
            dueDate: parsedDueDate,
            amount: subtotal,
            tax: parsedTax,
            total,
            currency: (currency || 'SAR') as Currency,
            status: createStatus,
            description: description?.trim() || null,
            notes: notes?.trim() || null,
            clientId: caseRecord.clientId!,
            relatedCaseId: caseRecord.id,
            createdById: user.userId,
          },
          include: invoiceInclude,
        });

        if (parsedItems.length > 0) {
          await tx.invoiceItem.createMany({
            data: parsedItems.map((item) => ({
              invoiceId: invoice.id,
              description: item.description,
              quantity: item.quantity,
              rate: item.rate,
              total: item.total,
            })),
          });
        }

        const recipientTargets = [
          {
            userId: caseRecord.clientId!,
            actionUrl: '/portal/invoices',
          },
          {
            userId: caseRecord.supervisorManagerId,
            actionUrl: '/manager/invoices',
          },
        ].filter(
          (item): item is { userId: string; actionUrl: string } =>
            typeof item.userId === 'string' && item.userId.length > 0
        );

        if (recipientTargets.length > 0) {
          await tx.notification.createMany({
            data: recipientTargets.map((recipient) => ({
              userId: recipient.userId,
              type: 'INVOICE_DUE',
              title: `Invoice ${invoice.invoiceNumber} created`,
              description: `A new invoice has been created for case ${caseRecord.caseNumber}.`,
              relatedEntityType: 'INVOICE',
              relatedEntityId: invoice.id,
              actionUrl: recipient.actionUrl,
            })),
          });
        }

        return invoice.id;
      });
    });

    const createdInvoice = await prisma.invoice.findUnique({
      where: { id: createdInvoiceId },
      include: invoiceInclude,
    });

    if (!createdInvoice) {
      throw new Error('Invoice creation failed unexpectedly');
    }

    bgSync.invoice(createdInvoice.id); // invoice-due calendar event (client + admin)

    return res.status(201).json({
      success: true,
      message: 'Invoice created successfully',
      data: mapInvoiceForResponse(createdInvoice as unknown as InvoiceListItem),
    });
  } catch (error: any) {
    console.error('Error creating invoice:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to create invoice',
    });
  }
});

// ============================================================================
// PATCH /api/invoices/:id/status
// ADMIN ONLY - controlled payment state transitions
// ============================================================================
router.patch(
  '/:id/status',
  authMiddleware,
  adminMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { status, paymentMethod } = req.body as {
        status?: InvoiceStatus;
        paymentMethod?: PaymentMethod;
      };

      if (!id || typeof id !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Invalid or missing invoice ID',
        });
      }

      if (!status || !Object.values(InvoiceStatus).includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status value: ${status}`,
        });
      }

      if (
        paymentMethod !== undefined &&
        paymentMethod !== null &&
        !Object.values(PaymentMethod).includes(paymentMethod)
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid paymentMethod value: ${paymentMethod}`,
        });
      }

      const current = await prisma.invoice.findFirst({
        where: {
          id,
          deletedAt: null,
        },
        select: {
          id: true,
          status: true,
          invoiceNumber: true,
          clientId: true,
          relatedCase: {
            select: {
              supervisorManagerId: true,
            },
          },
        },
      });

      if (!current) {
        return res.status(404).json({
          success: false,
          message: 'Invoice not found',
        });
      }

      if (
        (current.status === 'CANCELLED' || current.status === 'REFUNDED') &&
        status !== current.status
      ) {
        return res.status(400).json({
          success: false,
          message: `Invoice in ${current.status} state cannot transition to ${status}`,
        });
      }

      const updateData: Prisma.InvoiceUpdateInput = {
        status,
      };

      if (status === 'PAID') {
        updateData.paidDate = new Date();
        updateData.paymentMethod = paymentMethod || 'ONLINE_PAYMENT';
      }

      const updated = await prisma.invoice.update({
        where: { id },
        data: updateData,
        include: invoiceInclude,
      });

      bgSync.invoice(updated.id); // resync/complete invoice-due calendar event on status change

      if (status === 'PAID') {
        const recipients = [
          current.clientId,
          current.relatedCase?.supervisorManagerId,
        ].filter((userId): userId is string => Boolean(userId));

        if (recipients.length > 0) {
          await prisma.notification.createMany({
            data: recipients.map((userId) => ({
              userId,
              type: 'SYSTEM_ALERT',
              title: `Invoice ${current.invoiceNumber} marked as paid`,
              description:
                'Payment has been recorded by administration. The invoice is now in PAID state.',
              relatedEntityType: 'INVOICE',
              relatedEntityId: current.id,
              actionUrl: userId === current.clientId ? '/portal/invoices' : '/manager/invoices',
            })),
          });
        }
      }

      return res.status(200).json({
        success: true,
        message: 'Invoice status updated successfully',
        data: mapInvoiceForResponse(updated as unknown as InvoiceListItem),
      });
    } catch (error: any) {
      console.error('Error updating invoice status:', error);
      return res.status(400).json({
        success: false,
        message: error.message || 'Failed to update invoice status',
      });
    }
  }
);

export { router as invoiceRoutes };

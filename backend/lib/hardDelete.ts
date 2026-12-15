import { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

function uniqueIds(ids: string[]): string[] {
  return Array.from(new Set(ids.filter(Boolean)));
}

async function hardDeleteInvoicesByIds(tx: Tx, invoiceIds: string[]) {
  const normalizedIds = uniqueIds(invoiceIds);

  if (normalizedIds.length === 0) {
    return;
  }

  await tx.payment.deleteMany({
    where: {
      invoiceId: {
        in: normalizedIds,
      },
    },
  });

  await tx.invoiceItem.deleteMany({
    where: {
      invoiceId: {
        in: normalizedIds,
      },
    },
  });

  await tx.invoice.deleteMany({
    where: {
      id: {
        in: normalizedIds,
      },
    },
  });
}

async function hardDeleteCasesCascade(tx: Tx, caseIds: string[]) {
  const normalizedCaseIds = uniqueIds(caseIds);

  if (normalizedCaseIds.length === 0) {
    return;
  }

  const linkedInvoices = await tx.invoice.findMany({
    where: {
      relatedCaseId: {
        in: normalizedCaseIds,
      },
    },
    select: {
      id: true,
    },
  });

  await hardDeleteInvoicesByIds(
    tx,
    linkedInvoices.map((invoice) => invoice.id)
  );

  await tx.task.deleteMany({
    where: {
      OR: [
        {
          caseFromIntakeId: {
            in: normalizedCaseIds,
          },
        },
        {
          relatedCaseId: {
            in: normalizedCaseIds,
          },
        },
      ],
    },
  });

  await tx.case.deleteMany({
    where: {
      id: {
        in: normalizedCaseIds,
      },
    },
  });
}

async function hardDeleteEmployeesCascade(tx: Tx, employeeIds: string[]) {
  const normalizedEmployeeIds = uniqueIds(employeeIds);

  if (normalizedEmployeeIds.length === 0) {
    return;
  }

  const assignedCases = await tx.case.findMany({
    where: {
      assignedEmployeeId: {
        in: normalizedEmployeeIds,
      },
    },
    select: {
      id: true,
    },
  });

  await hardDeleteCasesCascade(
    tx,
    assignedCases.map((assignedCase) => assignedCase.id)
  );

  await tx.task.deleteMany({
    where: {
      OR: [
        {
          assigneeId: {
            in: normalizedEmployeeIds,
          },
        },
        {
          createdById: {
            in: normalizedEmployeeIds,
          },
        },
        {
          assignedToUserId: {
            in: normalizedEmployeeIds,
          },
        },
      ],
    },
  });

  const createdInvoices = await tx.invoice.findMany({
    where: {
      createdById: {
        in: normalizedEmployeeIds,
      },
    },
    select: {
      id: true,
    },
  });

  await hardDeleteInvoicesByIds(
    tx,
    createdInvoices.map((invoice) => invoice.id)
  );

  await tx.caseMessage.deleteMany({
    where: {
      authorId: {
        in: normalizedEmployeeIds,
      },
    },
  });

  await tx.caseDocument.deleteMany({
    where: {
      uploadedById: {
        in: normalizedEmployeeIds,
      },
    },
  });

  await tx.caseTimeline.deleteMany({
    where: {
      authorId: {
        in: normalizedEmployeeIds,
      },
    },
  });

  await tx.auditLog.deleteMany({
    where: {
      performedById: {
        in: normalizedEmployeeIds,
      },
    },
  });

  await tx.employee.deleteMany({
    where: {
      id: {
        in: normalizedEmployeeIds,
      },
    },
  });

  await tx.user.deleteMany({
    where: {
      id: {
        in: normalizedEmployeeIds,
      },
    },
  });
}

export async function hardDeleteCaseCascade(tx: Tx, caseId: string) {
  await hardDeleteCasesCascade(tx, [caseId]);
}

export async function hardDeleteEmployeeCascade(tx: Tx, employeeId: string) {
  await hardDeleteEmployeesCascade(tx, [employeeId]);
}

export async function hardDeleteManagerCascade(tx: Tx, managerId: string) {
  const managedEmployees = await tx.employee.findMany({
    where: {
      managerId,
    },
    select: {
      id: true,
    },
  });

  await hardDeleteEmployeesCascade(
    tx,
    managedEmployees.map((employee) => employee.id)
  );

  const supervisedCases = await tx.case.findMany({
    where: {
      supervisorManagerId: managerId,
    },
    select: {
      id: true,
    },
  });

  await hardDeleteCasesCascade(
    tx,
    supervisedCases.map((supervisedCase) => supervisedCase.id)
  );

  await tx.manager.updateMany({
    where: {
      parentManagerId: managerId,
    },
    data: {
      parentManagerId: null,
    },
  });

  await tx.attendance.updateMany({
    where: {
      approvedById: managerId,
    },
    data: {
      approvedById: null,
    },
  });

  await tx.task.deleteMany({
    where: {
      OR: [{ createdById: managerId }, { assignedToUserId: managerId }],
    },
  });

  const createdInvoices = await tx.invoice.findMany({
    where: {
      createdById: managerId,
    },
    select: {
      id: true,
    },
  });

  await hardDeleteInvoicesByIds(
    tx,
    createdInvoices.map((invoice) => invoice.id)
  );

  await tx.caseMessage.deleteMany({
    where: {
      authorId: managerId,
    },
  });

  await tx.caseDocument.deleteMany({
    where: {
      uploadedById: managerId,
    },
  });

  await tx.caseTimeline.deleteMany({
    where: {
      authorId: managerId,
    },
  });

  await tx.auditLog.deleteMany({
    where: {
      performedById: managerId,
    },
  });

  await tx.manager.deleteMany({
    where: {
      id: managerId,
    },
  });

  await tx.user.delete({
    where: {
      id: managerId,
    },
  });
}

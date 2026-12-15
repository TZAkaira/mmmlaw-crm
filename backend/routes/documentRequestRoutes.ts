import express, { NextFunction, Request, Response } from 'express';
import { authMiddleware } from './authRoutes';
import { uploadSingle } from '../middleware/upload';
import {
  createDocumentRequest,
  listDocumentRequests,
  getDocumentRequestDetail,
  updateDocumentRequest,
  fulfillDocumentRequest,
  cancelDocumentRequest,
  waiveDocumentRequest,
} from '../services/documentRequestService';
import { assertCaseAccess } from '../lib/documentAccess';
import { assertCaseOpen } from '../lib/caseStatusGuard';
import { prisma } from '../lib/prisma';
import { emitNotification } from '../services/notificationService';
import { bgSync } from '../services/calendarSync';
import { createNotificationMessage } from '../lib/notificationCategory';

export const documentRequestRoutes = express.Router();

const managerOrAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || (req.user.role !== 'ADMIN' && req.user.role !== 'MANAGER')) {
    return res.status(403).json({ success: false, message: 'Manager or Admin access required' });
  }
  next();
};

const adminOnly = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || req.user.role !== 'ADMIN') {
    return res.status(403).json({ success: false, message: 'Admin access required' });
  }
  next();
};

// Create document request.
// Managers/Admins request documents from staff or clients (they pick the assignee).
// Clients may ALSO request documents from the case's assigned employee — the
// bidirectional flow (plan F7). Everyone is constrained to cases they can access.
documentRequestRoutes.post(
  '/',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const role = req.user!.role;
      if (role !== 'ADMIN' && role !== 'MANAGER' && role !== 'EMPLOYEE' && role !== 'CLIENT') {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to create document requests',
        });
      }

      const { caseId, title, description, category, assignedToId, dueDate } = req.body;
      if (!caseId || !title) {
        return res.status(400).json({ success: false, message: 'caseId and title are required' });
      }

      // Access boundary: you can only request documents on a case you can see.
      await assertCaseAccess(caseId, req.user!);
      // Business rule (BUG-2): a closed case is read-only for new work.
      await assertCaseOpen(caseId, 'request a document');

      let resolvedAssignedToId = assignedToId;
      let resolvedDueDate = dueDate ? new Date(dueDate) : null;

      if (role === 'CLIENT') {
        // A client requests a document FROM the case's assigned employee — the
        // assignee is resolved server-side, never trusted from the client.
        const caseInfo = await prisma.case.findUnique({
          where: { id: caseId },
          select: { assignedEmployeeId: true },
        });
        if (!caseInfo?.assignedEmployeeId) {
          return res.status(400).json({
            success: false,
            message: 'This case has no assigned staff to receive the request yet.',
          });
        }
        resolvedAssignedToId = caseInfo.assignedEmployeeId;
        // Default a two-week response window when the client doesn't set one.
        if (!resolvedDueDate) resolvedDueDate = new Date(Date.now() + 14 * 864e5);
      } else if (!resolvedAssignedToId) {
        // Staff (employee/manager/admin) requesting a document default to asking
        // the case's CLIENT to provide it — the assignee is resolved server-side
        // so the UI needs no recipient picker. An explicit assignedToId still
        // wins (e.g. requesting from another staff member).
        const caseInfo = await prisma.case.findUnique({
          where: { id: caseId },
          select: { clientId: true },
        });
        if (!caseInfo?.clientId) {
          return res.status(400).json({
            success: false,
            message: 'This case has no client to receive the request.',
          });
        }
        resolvedAssignedToId = caseInfo.clientId;
        if (!resolvedDueDate) resolvedDueDate = new Date(Date.now() + 14 * 864e5);
      } else if (!resolvedDueDate) {
        resolvedDueDate = new Date(Date.now() + 14 * 864e5);
      }

      const request = await createDocumentRequest({
        caseId,
        title,
        description,
        category,
        assignedToId: resolvedAssignedToId,
        dueDate: resolvedDueDate!,
        requestedById: req.user!.userId,
      });

      bgSync.request(request.id); // calendar event for the request due date

      // Let the assignee know a document was requested from them (plan F4 emitter),
      // deep-linking to where they can respond: a client lands on their documents
      // page; staff land on the case.
      const requester = await prisma.user.findUnique({
        where: { id: req.user!.userId },
        select: { fullName: true },
      });
      const requesterName = requester?.fullName || 'Someone';
      await emitNotification({
        userId: resolvedAssignedToId,
        type: 'APPROVAL_NEEDED',
        title: createNotificationMessage({ actor: requesterName, action: 'requested', target: title }),
        description: 'Please upload the requested document.',
        priority: 'HIGH',
        relatedEntityType: 'CASE',
        relatedEntityId: caseId,
        actionUrl: role === 'CLIENT' ? `/workspace/cases/${caseId}` : '/portal/documents',
      });

      res.status(201).json({ success: true, data: request });
    } catch (error: any) {
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// List document requests
documentRequestRoutes.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { caseId, status, overdueOnly } = req.query;

    const requests = await listDocumentRequests({
      caseId: caseId as string,
      status: status as any,
      overdueOnly: overdueOnly === 'true',
      user: req.user!,
    });

    res.json({ success: true, data: requests });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

// List requests for a case
documentRequestRoutes.get('/case/:caseId', authMiddleware, async (req: Request, res: Response) => {
  try {
    await assertCaseAccess(req.params.caseId, req.user!);
    const requests = await listDocumentRequests({ caseId: req.params.caseId, user: req.user! });
    res.json({ success: true, data: requests });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

// List overdue requests
documentRequestRoutes.get(
  '/overdue',
  authMiddleware,
  managerOrAdmin,
  async (req: Request, res: Response) => {
    try {
      const requests = await listDocumentRequests({ overdueOnly: true, user: req.user! });
      res.json({ success: true, data: requests });
    } catch (error: any) {
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// Get request detail
documentRequestRoutes.get('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const request = await getDocumentRequestDetail(req.params.id, req.user!);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Document request not found' });
    }
    res.json({ success: true, data: request });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

// Update request
documentRequestRoutes.put(
  '/:id',
  authMiddleware,
  managerOrAdmin,
  async (req: Request, res: Response) => {
    try {
      const { title, description, dueDate, category } = req.body;
      const request = await updateDocumentRequest(req.params.id, {
        title,
        description,
        dueDate: dueDate ? new Date(dueDate) : undefined,
        category,
      });
      res.json({ success: true, data: request });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Fulfill request (upload document)
documentRequestRoutes.post(
  '/:id/fulfill',
  authMiddleware,
  (req: Request, res: Response, next: NextFunction) => {
    uploadSingle(req, res, (err) => {
      if (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'No file provided' });
      }

      const result = await fulfillDocumentRequest({
        requestId: req.params.id,
        file: req.file.buffer,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        user: req.user!,
        ipAddress: req.ip,
      });

      bgSync.request(req.params.id); // fulfilled → mark calendar event completed
      res.json({ success: true, data: result });
    } catch (error: any) {
      res.status(error.status || 400).json({ success: false, message: error.message });
    }
  }
);

// Cancel request
documentRequestRoutes.post(
  '/:id/cancel',
  authMiddleware,
  managerOrAdmin,
  async (req: Request, res: Response) => {
    try {
      const { reason } = req.body;
      if (!reason) {
        return res.status(400).json({ success: false, message: 'Cancellation reason is required' });
      }
      const result = await cancelDocumentRequest(req.params.id, reason, req.user!.userId);
      bgSync.request(req.params.id);
      res.json({ success: true, data: result });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Waive request
documentRequestRoutes.post(
  '/:id/waive',
  authMiddleware,
  adminOnly,
  async (req: Request, res: Response) => {
    try {
      const { reason } = req.body;
      if (!reason) {
        return res.status(400).json({ success: false, message: 'Waiver reason is required' });
      }
      const result = await waiveDocumentRequest(req.params.id, reason, req.user!.userId);
      bgSync.request(req.params.id);
      res.json({ success: true, data: result });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

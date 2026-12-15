import express, { NextFunction, Request, Response } from 'express';
import { authMiddleware } from './authRoutes';
import { uploadSingle } from '../middleware/upload';
import {
  uploadDocument,
  listDocuments,
  getDocumentDetail,
  updateDocumentMetadata,
  changeDocumentStatus,
  changeDocumentVisibility,
  addDocumentVersion,
  addLabelToDocument,
  removeLabelFromDocument,
  softDeleteDocument,
  downloadDocument,
  downloadVersion,
  linkIntakeDocumentsToCase,
} from '../services/documentService';
import { assertIntakeUploadAccess } from '../lib/documentAccess';
import { assertCaseOpen } from '../lib/caseStatusGuard';
import { prisma } from '../lib/prisma';
import { emitNotification } from '../services/notificationService';
import { createNotificationMessage } from '../lib/notificationCategory';

export const documentRoutes = express.Router();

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

// Upload document
documentRoutes.post(
  '/upload',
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

      const { title, description, category, visibility, intakeRequestId, caseId } = req.body;

      // Business rule (BUG-2): a closed case is read-only — reject new case documents.
      await assertCaseOpen(caseId, 'upload a document');

      const doc = await uploadDocument({
        file: req.file.buffer,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        title: title || req.file.originalname,
        description,
        category,
        visibility,
        intakeRequestId,
        caseId,
        uploadedById: req.user!.userId,
        ipAddress: req.ip,
      });

      // Notify the internal case team that a new document arrived (plan F4).
      if (doc.caseId) {
        const caseInfo = await prisma.case.findUnique({
          where: { id: doc.caseId },
          select: {
            caseNumber: true,
            clientId: true,
            supervisorManagerId: true,
            assignedEmployeeId: true,
            assignedEmployees: { select: { employeeId: true } },
          },
        });
        if (caseInfo) {
          const uploader = await prisma.user.findUnique({
            where: { id: req.user!.userId },
            select: { fullName: true },
          });
          const actor = uploader?.fullName || 'Someone';
          const recipients = [
            caseInfo.supervisorManagerId,
            caseInfo.assignedEmployeeId,
            ...caseInfo.assignedEmployees.map((a) => a.employeeId),
          ].filter((uid) => uid && uid !== req.user!.userId);
          await emitNotification({
            userId: recipients,
            type: 'CASE_UPDATE',
            title: createNotificationMessage({ actor, action: 'uploaded', target: doc.title }),
            description: `Added to case #${caseInfo.caseNumber}.`,
            relatedEntityType: 'DOCUMENT',
            relatedEntityId: doc.id,
            actionUrl: `/dashboard/cases/${doc.caseId}`,
          });

          // When staff share a CLIENT-visible document (e.g. a Court Decision),
          // notify the client too, with a deep link into their portal case.
          if (
            doc.visibility === 'CLIENT' &&
            caseInfo.clientId &&
            caseInfo.clientId !== req.user!.userId
          ) {
            await emitNotification({
              userId: caseInfo.clientId,
              type: 'CASE_UPDATE',
              title: createNotificationMessage({ actor, action: 'shared', target: doc.title }),
              description: `Shared with you on case #${caseInfo.caseNumber}.`,
              relatedEntityType: 'CASE',
              relatedEntityId: doc.caseId,
              actionUrl: `/portal/cases/${doc.caseId}`,
            });
          }
        }
      }

      res.status(201).json({ success: true, data: doc });
    } catch (error: any) {
      console.error('[Documents] Upload error:', error);
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// Upload document during intake (client)
documentRoutes.post(
  '/intake/:intakeId',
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

      await assertIntakeUploadAccess(req.params.intakeId, req.user!);

      const doc = await uploadDocument({
        file: req.file.buffer,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        title: req.body.title || req.file.originalname,
        description: req.body.description,
        category: 'INTAKE_ATTACHMENT',
        visibility: 'CLIENT',
        intakeRequestId: req.params.intakeId,
        uploadedById: req.user!.userId,
        ipAddress: req.ip,
      });

      res.status(201).json({ success: true, data: doc });
    } catch (error: any) {
      console.error('[Documents] Intake upload error:', error);
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// List documents
documentRoutes.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { caseId, intakeRequestId, category, status, visibility, page, limit } = req.query;

    const result = await listDocuments({
      role: req.user!.role as any,
      userId: req.user!.userId,
      caseId: caseId as string,
      intakeRequestId: intakeRequestId as string,
      category: category as any,
      status: status as any,
      visibility: visibility as any,
      page: page ? parseInt(page as string) : undefined,
      limit: limit ? parseInt(limit as string) : undefined,
    });

    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error('[Documents] List error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get document detail
documentRoutes.get('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const doc = await getDocumentDetail(req.params.id, req.user!);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }
    res.json({ success: true, data: doc });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

// Download document
documentRoutes.get('/:id/download', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { buffer, fileName, mimeType } = await downloadDocument(
      req.params.id,
      req.user!,
      req.ip
    );
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
    res.setHeader('Content-Type', mimeType);
    res.send(buffer);
  } catch (error: any) {
    res.status(error.status || 404).json({ success: false, message: error.message });
  }
});

// Download specific version
documentRoutes.get(
  '/:id/versions/:versionId/download',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { buffer, fileName, mimeType } = await downloadVersion(
        req.params.id,
        req.params.versionId,
        req.user!
      );
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
      res.setHeader('Content-Type', mimeType);
      res.send(buffer);
    } catch (error: any) {
      res.status(error.status || 404).json({ success: false, message: error.message });
    }
  }
);

// Update metadata
documentRoutes.put(
  '/:id',
  authMiddleware,
  managerOrAdmin,
  async (req: Request, res: Response) => {
    try {
      const { title, description, category } = req.body;
      const doc = await updateDocumentMetadata(
        req.params.id,
        { title, description, category },
        req.user!,
        req.ip
      );
      res.json({ success: true, data: doc });
    } catch (error: any) {
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// Change status (verify/reject). Authorization is enforced in changeDocumentStatus:
// admin, the supervising manager, or an employee assigned to the case — never a client.
documentRoutes.put(
  '/:id/status',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { status } = req.body;
      if (!status) {
        return res.status(400).json({ success: false, message: 'Status is required' });
      }
      const doc = await changeDocumentStatus(req.params.id, status, req.user!, req.ip);
      res.json({ success: true, data: doc });
    } catch (error: any) {
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// Change visibility
documentRoutes.put(
  '/:id/visibility',
  authMiddleware,
  managerOrAdmin,
  async (req: Request, res: Response) => {
    try {
      const { visibility } = req.body;
      if (!visibility) {
        return res.status(400).json({ success: false, message: 'Visibility is required' });
      }
      const doc = await changeDocumentVisibility(req.params.id, visibility, req.user!, req.ip);
      res.json({ success: true, data: doc });
    } catch (error: any) {
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// Add label
documentRoutes.post(
  '/:id/labels',
  authMiddleware,
  managerOrAdmin,
  async (req: Request, res: Response) => {
    try {
      const { labelId } = req.body;
      if (!labelId) {
        return res.status(400).json({ success: false, message: 'labelId is required' });
      }
      const assignment = await addLabelToDocument(req.params.id, labelId, req.user!, req.ip);
      res.status(201).json({ success: true, data: assignment });
    } catch (error: any) {
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// Remove label
documentRoutes.delete(
  '/:id/labels/:labelId',
  authMiddleware,
  managerOrAdmin,
  async (req: Request, res: Response) => {
    try {
      await removeLabelFromDocument(req.params.id, req.params.labelId, req.user!);
      res.json({ success: true, message: 'Label removed' });
    } catch (error: any) {
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// Upload new version
documentRoutes.post(
  '/:id/versions',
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

      const version = await addDocumentVersion({
        documentId: req.params.id,
        file: req.file.buffer,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        changeNote: req.body.changeNote,
        user: req.user!,
        ipAddress: req.ip,
      });

      res.status(201).json({ success: true, data: version });
    } catch (error: any) {
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// Soft delete
documentRoutes.delete(
  '/:id',
  authMiddleware,
  adminOnly,
  async (req: Request, res: Response) => {
    try {
      await softDeleteDocument(req.params.id, req.user!, req.ip);
      res.json({ success: true, message: 'Document deleted' });
    } catch (error: any) {
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// Link intake documents to case
documentRoutes.post(
  '/link-to-case',
  authMiddleware,
  managerOrAdmin,
  async (req: Request, res: Response) => {
    try {
      const { intakeRequestId, caseId } = req.body;
      if (!intakeRequestId || !caseId) {
        return res.status(400).json({ success: false, message: 'intakeRequestId and caseId required' });
      }
      await linkIntakeDocumentsToCase(intakeRequestId, caseId);
      res.json({ success: true, message: 'Documents linked to case' });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

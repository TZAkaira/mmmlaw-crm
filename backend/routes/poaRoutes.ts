import express, { NextFunction, Request, Response } from 'express';
import { authMiddleware } from './authRoutes';
import { uploadSingle } from '../middleware/upload';
import { prisma } from '../lib/prisma';
import { assertCaseAccess } from '../lib/documentAccess';
import {
  createPOA,
  listPOAs,
  getPOADetail,
  updatePOA,
  sendPOAToClient,
  clientUploadSignedPOA,
  approvePOA,
  revokePOA,
  simulateSignature,
} from '../services/poaService';

export const poaRoutes = express.Router();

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

// Create POA (employee/manager/admin). Optional unsigned-POA file upload; the
// principal (client) and agent (employee) are resolved from the case server-side.
poaRoutes.post(
  '/',
  authMiddleware,
  (req: Request, res: Response, next: NextFunction) => {
    uploadSingle(req, res, (err) => {
      if (err) return res.status(400).json({ success: false, message: err.message });
      next();
    });
  },
  async (req: Request, res: Response) => {
    try {
      const role = req.user!.role;
      if (role !== 'EMPLOYEE' && role !== 'MANAGER' && role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Not authorized to create POA' });
      }

      const { caseId, poaType, poaTypeAr, scope, principalId, agentId, expiresAt } = req.body;
      if (!caseId || !poaType || !scope) {
        return res.status(400).json({ success: false, message: 'caseId, poaType and scope are required' });
      }

      await assertCaseAccess(caseId, req.user!);

      let resolvedPrincipalId = principalId;
      let resolvedAgentId = agentId;
      if (!resolvedPrincipalId || !resolvedAgentId) {
        const caseInfo = await prisma.case.findUnique({
          where: { id: caseId },
          select: { clientId: true, assignedEmployeeId: true },
        });
        resolvedPrincipalId = resolvedPrincipalId || caseInfo?.clientId;
        resolvedAgentId =
          resolvedAgentId || (role === 'EMPLOYEE' ? req.user!.userId : caseInfo?.assignedEmployeeId);
      }
      if (!resolvedPrincipalId || !resolvedAgentId) {
        return res.status(400).json({
          success: false,
          message: 'Could not resolve the POA principal/agent for this case.',
        });
      }

      const poa = await createPOA({
        caseId,
        poaType,
        poaTypeAr,
        scope,
        principalId: resolvedPrincipalId,
        agentId: resolvedAgentId,
        requestedById: req.user!.userId,
        expiresAt: expiresAt ? new Date(expiresAt) : undefined,
        file: req.file?.buffer,
        fileName: req.file?.originalname,
        mimeType: req.file?.mimetype,
        ipAddress: req.ip,
      });

      res.status(201).json({ success: true, data: poa });
    } catch (error: any) {
      res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }
);

// List POAs
poaRoutes.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { caseId, status } = req.query;
    const poas = await listPOAs({
      caseId: caseId as string,
      status: status as any,
      role: req.user!.role,
      userId: req.user!.userId,
    });
    res.json({ success: true, data: poas });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POA tracker stats — status counts within the caller's role scope (reuses the
// listPOAs access boundary). Management-only (tracker dashboard). Declared before
// '/:id' so it isn't captured.
poaRoutes.get('/stats', authMiddleware, managerOrAdmin, async (req: Request, res: Response) => {
  try {
    const { caseId } = req.query;
    const poas = await listPOAs({
      caseId: caseId as string,
      role: req.user!.role,
      userId: req.user!.userId,
    });
    const counts: Record<string, number> = { ALL: poas.length };
    for (const p of poas) counts[p.status] = (counts[p.status] || 0) + 1;
    res.json({ success: true, data: counts });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get POA detail
poaRoutes.get('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const poa = await getPOADetail(req.params.id, req.user!);
    if (!poa) {
      return res.status(404).json({ success: false, message: 'POA not found' });
    }
    res.json({ success: true, data: poa });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

// Update POA details / Najiz refs
poaRoutes.put('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    if (role !== 'EMPLOYEE' && role !== 'MANAGER' && role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const poa = await updatePOA(req.params.id, req.body);
    res.json({ success: true, data: poa });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Send POA to client
poaRoutes.post('/:id/send-to-client', authMiddleware, async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    if (role !== 'EMPLOYEE' && role !== 'MANAGER' && role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    const poa = await sendPOAToClient(req.params.id, req.user!.userId);
    res.json({ success: true, data: poa });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// Client uploads signed POA
poaRoutes.post(
  '/:id/client-upload',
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

      const poa = await clientUploadSignedPOA({
        poaId: req.params.id,
        file: req.file.buffer,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        uploadedById: req.user!.userId,
        ipAddress: req.ip,
      });

      res.json({ success: true, data: poa });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message });
    }
  }
);

// Simulated e-sign (demo): staff triggers a PENDING_CLIENT -> CLIENT_UPLOADED
// transition with a generated placeholder signed PDF. Does NOT unlock the case —
// the employee must still verify (/approve). Webhook-ready for a real provider.
poaRoutes.post('/:id/simulate-signature', authMiddleware, async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    if (role !== 'EMPLOYEE' && role !== 'MANAGER' && role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    const poa = await simulateSignature(req.params.id, req.user!.userId, req.ip);
    res.json({ success: true, data: poa });
  } catch (error: any) {
    res.status(error.status || 400).json({ success: false, message: error.message });
  }
});

// Approve/verify POA — the assigned employee (agent) verifies; admin may audit.
// Managers supervise (and are notified) but do not verify, per the verification
// authority model.
poaRoutes.post(
  '/:id/approve',
  authMiddleware,
  (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || (req.user.role !== 'EMPLOYEE' && req.user.role !== 'ADMIN')) {
      return res.status(403).json({ success: false, message: 'Only the assigned employee can verify a POA' });
    }
    next();
  },
  async (req: Request, res: Response) => {
    try {
      const { najizReferenceNumber, najizCaseNumber } = req.body;
      const poa = await approvePOA(
        req.params.id,
        req.user!.userId,
        najizReferenceNumber,
        najizCaseNumber,
        req.ip
      );
      res.json({ success: true, data: poa });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message });
    }
  }
);

// Revoke POA
poaRoutes.post(
  '/:id/revoke',
  authMiddleware,
  adminOnly,
  async (req: Request, res: Response) => {
    try {
      const { reason } = req.body;
      if (!reason) {
        return res.status(400).json({ success: false, message: 'Revocation reason is required' });
      }
      const poa = await revokePOA(req.params.id, reason, req.user!.userId, req.ip);
      res.json({ success: true, data: poa });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message });
    }
  }
);

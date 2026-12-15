import express, { NextFunction, Request, Response } from 'express';
import { authMiddleware } from './authRoutes';
import {
  listLabels,
  createLabel,
  updateLabel,
  deleteLabel,
} from '../services/documentService';

export const documentLabelRoutes = express.Router();

const adminOnly = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || req.user.role !== 'ADMIN') {
    return res.status(403).json({ success: false, message: 'Admin access required' });
  }
  next();
};

// List all labels
documentLabelRoutes.get('/', authMiddleware, async (_req: Request, res: Response) => {
  try {
    const labels = await listLabels();
    res.json({ success: true, data: labels });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Create label
documentLabelRoutes.post('/', authMiddleware, adminOnly, async (req: Request, res: Response) => {
  try {
    const { name, nameAr, color } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }
    const label = await createLabel(name, nameAr, color);
    res.status(201).json({ success: true, data: label });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Update label
documentLabelRoutes.put('/:id', authMiddleware, adminOnly, async (req: Request, res: Response) => {
  try {
    const { name, nameAr, color } = req.body;
    const label = await updateLabel(req.params.id, { name, nameAr, color });
    res.json({ success: true, data: label });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Delete label
documentLabelRoutes.delete('/:id', authMiddleware, adminOnly, async (req: Request, res: Response) => {
  try {
    await deleteLabel(req.params.id);
    res.json({ success: true, message: 'Label deleted' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

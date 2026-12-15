import express, { Request, Response } from 'express';
import { authMiddleware } from './authRoutes';
import {
  listEvents,
  createManualEvent,
  updateManualEvent,
  deleteManualEvent,
  setEventCompletion,
} from '../services/calendarService';

export const calendarRoutes = express.Router();

// List the current user's calendar events (optionally within a date range).
calendarRoutes.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { from, to } = req.query;
    const events = await listEvents(
      req.user!.userId,
      from ? new Date(from as string) : undefined,
      to ? new Date(to as string) : undefined,
    );
    res.json({ success: true, data: events });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

// Create a manual event. Only staff may share (audience); clients are forced to JUST_ME.
calendarRoutes.post('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { title, description, startAt, allDay, priority, reminderMinutesBefore, relatedCaseId, audience } = req.body;
    if (!title || !startAt) {
      return res.status(400).json({ success: false, message: 'title and startAt are required' });
    }
    const isStaff = req.user!.role !== 'CLIENT';
    const event = await createManualEvent(req.user!.userId, {
      title,
      description,
      startAt: new Date(startAt),
      allDay,
      priority,
      reminderMinutesBefore: reminderMinutesBefore ?? null,
      relatedCaseId: relatedCaseId || null,
      audience: isStaff ? audience : 'JUST_ME',
    });
    res.status(201).json({ success: true, data: event });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

calendarRoutes.put('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { title, description, startAt, allDay, priority, reminderMinutesBefore, relatedCaseId, audience } = req.body;
    const isStaff = req.user!.role !== 'CLIENT';
    const event = await updateManualEvent(req.user!.userId, req.params.id, {
      title, description, allDay, priority,
      ...(startAt !== undefined ? { startAt: new Date(startAt) } : {}),
      ...(reminderMinutesBefore !== undefined ? { reminderMinutesBefore } : {}),
      ...(relatedCaseId !== undefined ? { relatedCaseId } : {}),
      ...(audience !== undefined ? { audience: isStaff ? audience : 'JUST_ME' } : {}),
    });
    res.json({ success: true, data: event });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

calendarRoutes.patch('/:id/complete', authMiddleware, async (req: Request, res: Response) => {
  try {
    const event = await setEventCompletion(req.user!.userId, req.params.id, req.body?.completed !== false);
    res.json({ success: true, data: event });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

calendarRoutes.delete('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    await deleteManualEvent(req.user!.userId, req.params.id);
    res.json({ success: true, message: 'Event deleted' });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

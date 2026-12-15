import express, { Request, Response } from 'express';
import { authMiddleware, adminMiddleware } from './authRoutes';
import { prisma } from '../lib/prisma';

export const attendanceRoutes = express.Router();

// Middleware for protecting routes
const protectedRoute = (req: Request, res: Response, next: Function) => {
  authMiddleware(req, res, () => {
    adminMiddleware(req, res, next);
  });
};

// ============================================================================
// Get All Attendance Records
// ============================================================================
attendanceRoutes.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query;

    const where: any = {};
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = new Date(startDate as string);
      if (endDate) where.date.lte = new Date(endDate as string);
    }

    const attendanceRecords = await prisma.attendance.findMany({
      where,
      include: {
        employee: {
          select: {
            user: {
              select: {
                fullName: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: {
        date: 'desc',
      },
    });

    res.status(200).json({
      success: true,
      message: 'Attendance records fetched successfully',
      data: attendanceRecords,
    });
  } catch (error: any) {
    console.error('Error fetching attendance:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch attendance',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Create Attendance Record
// ============================================================================
attendanceRoutes.post('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { employeeId, date, status, checkInTime, checkOutTime } = req.body;

    if (!employeeId || !date || !status) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: employeeId, date, status',
      });
    }

    const attendance = await prisma.attendance.create({
      data: {
        employeeId,
        date: new Date(date),
        status,
        checkInTime: checkInTime ? new Date(checkInTime) : null,
        checkOutTime: checkOutTime ? new Date(checkOutTime) : null,
      },
      include: {
        employee: true,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Attendance record created successfully',
      data: attendance,
    });
  } catch (error: any) {
    console.error('Error creating attendance:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create attendance record',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

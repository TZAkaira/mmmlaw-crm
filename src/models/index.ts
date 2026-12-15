/**
 * Domain Models & Types
 * 
 * Core data types and interfaces for the CRM application.
 * These represent the structure of data across features.
 */

// ============================================================================
// AUTH MODELS
// ============================================================================

export interface AuthUser {
  sub: string;
  orgId: string;
  email: string;
  role: 'SUPER_ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';
  iat: number;
  exp: number;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken?: string;
  user?: AuthUser;
}

// ============================================================================
// USER MODELS
// ============================================================================

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';
  status: 'active' | 'inactive' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface Manager extends User {
  role: 'MANAGER';
  departmentId?: string;
  teamSize?: number;
}

export interface Employee extends User {
  role: 'EMPLOYEE';
  managerId: string;
  departmentId: string;
  position?: string;
  startDate?: string;
}

export interface Client extends User {
  role: 'CLIENT';
  organizationName?: string;
  contactPerson?: string;
}

// ============================================================================
// CASE MODELS
// ============================================================================

export interface Case {
  id: string;
  caseNumber: string;
  title: string;
  description?: string;
  clientId: string;
  status: 'open' | 'in-progress' | 'review' | 'completed' | 'closed';
  type: 'civil' | 'criminal' | 'corporate' | 'other';
  priority: 'low' | 'medium' | 'high' | 'critical';
  assignedToId?: string;
  createdAt: string;
  updatedAt: string;
  dueDate?: string;
}

// ============================================================================
// TASK MODELS
// ============================================================================

export interface Task {
  id: string;
  title: string;
  description?: string;
  caseId?: string;
  assignedToId: string;
  createdById: string;
  status: 'pending' | 'in-progress' | 'in-review' | 'completed' | 'overdue';
  priority: 'low' | 'medium' | 'high' | 'critical';
  dueDate: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// ATTENDANCE MODELS
// ============================================================================

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  checkInTime?: string;
  checkOutTime?: string;
  status: 'present' | 'absent' | 'late' | 'half-day' | 'leave';
  notes?: string;
}

// ============================================================================
// NOTIFICATION MODELS
// ============================================================================

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  isRead: boolean;
  link?: string;
  createdAt: string;
}

// ============================================================================
// SYSTEM LOG MODELS
// ============================================================================

export interface SystemLog {
  id: string;
  userId: string;
  action: string;
  resource: string;
  resourceId: string;
  details?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
}

// ============================================================================
// PRODUCTIVITY MODELS
// ============================================================================

export interface ProductivityMetric {
  id: string;
  employeeId: string;
  date: string;
  tasksCompleted: number;
  casesWorkedOn: number;
  hoursLogged: number;
  score: number; // 0-100
  createdAt: string;
}

// ============================================================================
// PAGINATION & FILTERING
// ============================================================================

export interface PaginationMeta {
  total: number;
  skip: number;
  take: number;
  hasMore: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

// ============================================================================
// API RESPONSE MODELS
// ============================================================================

export interface ApiError {
  statusCode: number;
  message: string;
  error: string;
}

export interface ApiSuccess<T> {
  data: T;
  message?: string;
}

/**
 * IntakeStatusBadge Component
 *
 * Displays intake status with color-coded badges and icons
 * Supports 8 status types with consistent visual styling
 */

import { copy } from '@/shared/copy';

interface IntakeStatusBadgeProps {
  status:
    | 'SUBMITTED'
    | 'ASSIGNED'
    | 'ACCEPTED'
    | 'REJECTED'
    | 'DEFERRED'
    | 'ESCALATED_TO_ADMIN'
    | 'IN_PROGRESS'
    | 'COMPLETED';
  size?: 'sm' | 'md' | 'lg';
}

const statusConfig: Record<string, { icon: string; bgColor: string; textColor: string; borderColor: string }> = {
  SUBMITTED: {
    icon: '📥',
    bgColor: 'bg-blue-50',
    textColor: 'text-blue-700',
    borderColor: 'border-blue-200',
  },
  ASSIGNED: {
    icon: '👤',
    bgColor: 'bg-purple-50',
    textColor: 'text-purple-700',
    borderColor: 'border-purple-200',
  },
  ACCEPTED: {
    icon: '✓',
    bgColor: 'bg-green-50',
    textColor: 'text-green-700',
    borderColor: 'border-green-200',
  },
  REJECTED: {
    icon: '✗',
    bgColor: 'bg-red-50',
    textColor: 'text-red-700',
    borderColor: 'border-red-200',
  },
  DEFERRED: {
    icon: '⏩',
    bgColor: 'bg-yellow-50',
    textColor: 'text-yellow-700',
    borderColor: 'border-yellow-200',
  },
  ESCALATED_TO_ADMIN: {
    icon: '⚠️',
    bgColor: 'bg-orange-50',
    textColor: 'text-orange-700',
    borderColor: 'border-orange-200',
  },
  IN_PROGRESS: {
    icon: '⚡',
    bgColor: 'bg-indigo-50',
    textColor: 'text-indigo-700',
    borderColor: 'border-indigo-200',
  },
  COMPLETED: {
    icon: '✓',
    bgColor: 'bg-emerald-50',
    textColor: 'text-emerald-700',
    borderColor: 'border-emerald-200',
  },
};

const labels = copy.admin.intakeStatusLabels;

export function IntakeStatusBadge({ status, size = 'md' }: IntakeStatusBadgeProps) {
  const config = statusConfig[status];
  const label = labels[status as keyof typeof labels] || status;

  const sizeClasses = {
    sm: 'text-xs px-2 py-1',
    md: 'text-sm px-3 py-1.5',
    lg: 'text-base px-4 py-2',
  };

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-md border ${config.bgColor} ${config.textColor} ${config.borderColor} ${sizeClasses[size]}`}
    >
      <span>{config.icon}</span>
      <span className="font-medium">{label}</span>
    </div>
  );
}

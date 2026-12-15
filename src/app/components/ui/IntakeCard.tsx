/**
 * IntakeCard Component
 * 
 * Reusable card component for displaying intake in lists
 * Shows case type, client, description, status, and deadline
 * Supports custom action buttons
 */

import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/app/components/ui/card';
import { IntakeStatusBadge } from './IntakeStatusBadge';
import { IntakeRequest } from '@/shared/hooks/useIntakeQueries';
import { Badge } from '@/app/components/ui/badge';

interface IntakeCardProps {
  intake: IntakeRequest;
  onSelect?: (intake: IntakeRequest) => void;
  showActions?: boolean;
  actionButtons?: React.ReactNode;
  className?: string;
}

const priorityConfig = {
  LOW: { label: 'Low', color: 'bg-gray-100 text-gray-800' },
  MEDIUM: { label: 'Medium', color: 'bg-blue-100 text-blue-800' },
  HIGH: { label: 'High', color: 'bg-orange-100 text-orange-800' },
  URGENT: { label: 'Urgent', color: 'bg-red-100 text-red-800' },
};

export function IntakeCard({
  intake,
  onSelect,
  showActions = false,
  actionButtons,
  className = '',
}: IntakeCardProps) {
  const priorityInfo = priorityConfig[intake.priority];
  const isOverdue = new Date(intake.reviewDeadline) < new Date();

  return (
    <Card
      className={`cursor-pointer transition-all hover:shadow-lg ${
        isOverdue ? 'border-orange-300 border-l-4' : ''
      } ${className}`}
      onClick={() => onSelect?.(intake)}
    >
      <CardHeader className="pb-3">
        <div className="flex justify-between items-start gap-4">
          <div className="flex-1">
            <CardTitle className="text-lg text-gray-800">{intake.caseType}</CardTitle>
            <p className="text-sm text-gray-600 mt-1">{intake.client.fullName}</p>
          </div>
          <IntakeStatusBadge status={intake.status} size="sm" />
        </div>
      </CardHeader>

      <CardContent className="pb-3">
        <p className="text-sm text-gray-700 line-clamp-2 mb-3">{intake.description}</p>

        <div className="flex flex-wrap gap-2 items-center">
          <Badge className={`${priorityInfo.color} border-0`}>{priorityInfo.label}</Badge>

          {isOverdue && (
            <Badge className="bg-orange-100 text-orange-800 border-0">⚠️ Overdue</Badge>
          )}

          {intake.assignedToManager && (
            <span className="text-xs text-gray-500">
              Assigned to: {intake.assignedToManager.fullName}
            </span>
          )}
        </div>
      </CardContent>

      <CardFooter className="text-xs text-gray-500 pb-3 border-t pt-3 flex justify-between">
        <span>Created: {new Date(intake.createdAt).toLocaleDateString()}</span>
        <span>Deadline: {new Date(intake.reviewDeadline).toLocaleDateString()}</span>
      </CardFooter>

      {showActions && actionButtons && (
        <CardFooter className="flex gap-2 pt-0">
          {actionButtons}
        </CardFooter>
      )}
    </Card>
  );
}

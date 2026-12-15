/**
 * IntakeDetailModal Component
 * 
 * Modal dialog displaying full intake details
 * Shows all information including client, case type, description, audit trail
 * Supports custom action buttons for manager decisions
 */

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { Button } from '@/app/components/ui/button';
import { Label } from '@/app/components/ui/label';
import { IntakeStatusBadge } from './IntakeStatusBadge';
import { IntakeRequest } from '@/shared/hooks/useIntakeQueries';
import { Badge } from '@/app/components/ui/badge';

interface IntakeDetailModalProps {
  intake: IntakeRequest | null;
  isOpen: boolean;
  onClose: () => void;
  actionButtons?: React.ReactNode;
  isLoading?: boolean;
}

const priorityConfig = {
  LOW: { label: 'Low (48h review)', color: 'bg-gray-100 text-gray-800' },
  MEDIUM: { label: 'Medium (24h review)', color: 'bg-blue-100 text-blue-800' },
  HIGH: { label: 'High (24h review)', color: 'bg-orange-100 text-orange-800' },
  URGENT: { label: 'Urgent (4h review)', color: 'bg-red-100 text-red-800' },
};

export function IntakeDetailModal({
  intake,
  isOpen,
  onClose,
  actionButtons,
  isLoading = false,
}: IntakeDetailModalProps) {
  if (!intake) return null;

  const priorityInfo = priorityConfig[intake.priority];
  const isOverdue = new Date(intake.reviewDeadline) < new Date();

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">
            {intake.caseType} - {intake.client.fullName}
          </DialogTitle>
          <DialogDescription className="text-sm text-gray-600">
            Intake Request #{intake.id.substring(0, 8)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Status and Priority Row */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-xs font-semibold text-gray-500 uppercase">Status</Label>
              <div className="mt-2">
                <IntakeStatusBadge status={intake.status} size="md" />
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold text-gray-500 uppercase">Priority</Label>
              <div className="mt-2">
                <Badge className={`${priorityInfo.color} border-0`}>
                  {priorityInfo.label}
                </Badge>
              </div>
            </div>
          </div>

          {/* Client Information */}
          <div className="border-t pt-4">
            <Label className="text-xs font-semibold text-gray-500 uppercase">Client</Label>
            <div className="mt-2 space-y-1">
              <p className="text-sm font-medium">{intake.client.fullName}</p>
              <p className="text-sm text-gray-600">{intake.client.email}</p>
              {intake.client.phone && (
                <p className="text-sm text-gray-600">{intake.client.phone}</p>
              )}
            </div>
          </div>

          {/* Case Details */}
          <div>
            <Label className="text-xs font-semibold text-gray-500 uppercase">Case Details</Label>
            <div className="mt-2 space-y-2">
              <div>
                <span className="text-xs text-gray-600">Type:</span>
                <p className="text-sm font-medium">{intake.caseType}</p>
              </div>
              {intake.preferredArea && (
                <div>
                  <span className="text-xs text-gray-600">Preferred Area:</span>
                  <p className="text-sm">{intake.preferredArea}</p>
                </div>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <Label className="text-xs font-semibold text-gray-500 uppercase">Description</Label>
            <p className="text-sm text-gray-700 mt-2 p-3 bg-gray-50 rounded border border-gray-200">
              {intake.description}
            </p>
          </div>

          {/* Timeline */}
          <div className="border-t pt-4">
            <Label className="text-xs font-semibold text-gray-500 uppercase">Timeline</Label>
            <div className="mt-2 grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-xs text-gray-600">Submitted:</span>
                <p className="font-medium">
                  {new Date(intake.createdAt).toLocaleString()}
                </p>
              </div>

              <div>
                <span className="text-xs text-gray-600">Deadline:</span>
                <p className={`font-medium ${isOverdue ? 'text-orange-600' : ''}`}>
                  {new Date(intake.reviewDeadline).toLocaleString()}
                  {isOverdue && ' ⚠️'}
                </p>
              </div>

              {intake.assignedToManager && (
                <div>
                  <span className="text-xs text-gray-600">Assigned To:</span>
                  <p className="font-medium">{intake.assignedToManager.fullName}</p>
                </div>
              )}

              {intake.acceptedAt && (
                <div>
                  <span className="text-xs text-gray-600">Accepted:</span>
                  <p className="font-medium">{new Date(intake.acceptedAt).toLocaleString()}</p>
                </div>
              )}
            </div>
          </div>

          {/* Rejection Reason (if rejected) */}
          {intake.rejectionReason && (
            <div className="bg-red-50 border border-red-200 rounded p-3">
              <Label className="text-xs font-semibold text-red-700">Rejection Reason</Label>
              <p className="text-sm text-red-700 mt-1">{intake.rejectionReason}</p>
            </div>
          )}

          {/* Deferral Reason (if deferred) */}
          {intake.deferralReason && (
            <div className="bg-yellow-50 border border-yellow-200 rounded p-3">
              <Label className="text-xs font-semibold text-yellow-700">Deferral Reason</Label>
              <p className="text-sm text-yellow-700 mt-1">{intake.deferralReason}</p>
            </div>
          )}

          {/* Created Case (if accepted) */}
          {intake.createdCase && (
            <div className="bg-green-50 border border-green-200 rounded p-3">
              <Label className="text-xs font-semibold text-green-700">✓ Case Created</Label>
              <p className="text-sm text-green-700 mt-1">
                Case #{intake.createdCase.caseNumber} - {intake.createdCase.status}
              </p>
            </div>
          )}

          {/* Audit Trail */}
          {intake.auditLog && intake.auditLog.length > 0 && (
            <div className="border-t pt-4">
              <Label className="text-xs font-semibold text-gray-500 uppercase">
                Audit Trail
              </Label>
              <div className="mt-2 space-y-2 max-h-40 overflow-y-auto">
                {intake.auditLog.map((log) => (
                  <div key={log.id} className="text-xs bg-gray-50 p-2 rounded border border-gray-200">
                    <div className="font-medium text-gray-700">{log.action}</div>
                    <div className="text-gray-600">
                      By: {log.performedBy?.fullName || 'System'} •{' '}
                      {new Date(log.timestamp).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex gap-2 pt-4 border-t">
          {actionButtons}
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * RejectIntakeModal Component
 * 
 * Modal for MANAGER to reject an intake with mandatory reason
 * Validation: Reason must be at least 10 characters
 */

import { useState } from 'react';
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
import { Textarea } from '@/app/components/ui/textarea';
import { IntakeRequest } from '@/shared/hooks/useIntakeQueries';

interface RejectIntakeModalProps {
  intake: IntakeRequest | null;
  isOpen: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onReject: (reason: string) => void;
}

export function RejectIntakeModal({
  intake,
  isOpen,
  isLoading = false,
  onClose,
  onReject,
}: RejectIntakeModalProps) {
  const [reason, setReason] = useState<string>('');
  const [error, setError] = useState<string>('');

  if (!intake) return null;

  const handleReject = () => {
    if (!reason.trim() || reason.trim().length < 10) {
      setError('Rejection reason must be at least 10 characters');
      return;
    }
    onReject(reason);
    setReason('');
    setError('');
  };

  const handleClose = () => {
    setReason('');
    setError('');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reject Intake Request</DialogTitle>
          <DialogDescription>
            <strong>{intake.caseType}</strong> from <strong>{intake.client.fullName}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Warning Box */}
          <div className="bg-orange-50 border border-orange-200 rounded p-3">
            <p className="text-xs text-orange-700">
              ⚠️ Please provide a professional rejection reason. This will be logged in the audit
              trail.
            </p>
          </div>

          {/* Reason Input */}
          <div>
            <Label htmlFor="rejection-reason" className="text-sm font-medium">
              Rejection Reason * (minimum 10 characters)
            </Label>
            <Textarea
              id="rejection-reason"
              placeholder="e.g., This case is outside our area of expertise. I recommend referring to a commercial law specialist..."
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError('');
              }}
              rows={5}
              className="mt-2"
            />
            <div className="flex justify-between mt-2">
              <div className="text-xs text-gray-500">{reason.length}/500 characters</div>
              {error && <div className="text-xs text-red-600">{error}</div>}
            </div>
          </div>

          {/* Info Box */}
          <div className="bg-gray-50 border border-gray-200 rounded p-3">
            <p className="text-xs text-gray-700">
              💡 The client will be notified that their intake was not accepted. The admin may
              reassign this to another manager.
            </p>
          </div>
        </div>

        <DialogFooter className="flex gap-2">
          <Button variant="outline" onClick={handleClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            onClick={handleReject}
            disabled={reason.trim().length < 10 || isLoading}
            className="bg-red-600 hover:bg-red-700"
          >
            {isLoading ? 'Rejecting...' : 'Reject Request'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

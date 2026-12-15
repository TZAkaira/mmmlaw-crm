/**
 * DeferIntakeModal Component
 * 
 * Modal for MANAGER to defer an intake to another manager
 * Allows selecting a colleague and optional deferral reason
 * Same intake is reassigned (not creating new intake)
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import { IntakeRequest } from '@/shared/hooks/useIntakeQueries';

interface Manager {
  id: string;
  email: string;
  fullName: string;
}

interface DeferIntakeModalProps {
  intake: IntakeRequest | null;
  managers: Manager[];
  currentManagerId?: string;
  isOpen: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onDefer: (managerId: string, reason?: string) => void;
}

export function DeferIntakeModal({
  intake,
  managers,
  currentManagerId,
  isOpen,
  isLoading = false,
  onClose,
  onDefer,
}: DeferIntakeModalProps) {
  const [selectedManagerId, setSelectedManagerId] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [error, setError] = useState<string>('');

  if (!intake) return null;

  const availableManagers = managers.filter((m) => m.id !== currentManagerId);

  const handleDefer = () => {
    if (!selectedManagerId) {
      setError('Please select a manager');
      return;
    }
    onDefer(selectedManagerId, reason || undefined);
    setSelectedManagerId('');
    setReason('');
    setError('');
  };

  const handleClose = () => {
    setSelectedManagerId('');
    setReason('');
    setError('');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Defer Intake to Colleague</DialogTitle>
          <DialogDescription>
            <strong>{intake.caseType}</strong> from <strong>{intake.client.fullName}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Info Box */}
          <div className="bg-blue-50 border border-blue-200 rounded p-3">
            <p className="text-xs text-blue-700">
              💡 This intake will be reassigned to your colleague. They will have 24 hours to
              review and decide.
            </p>
          </div>

          {/* Manager Selection */}
          <div>
            <Label htmlFor="defer-manager" className="text-sm font-medium">
              Defer To * (select a colleague)
            </Label>
            <Select value={selectedManagerId} onValueChange={setSelectedManagerId}>
              <SelectTrigger id="defer-manager" className="mt-2">
                <SelectValue placeholder="Choose a manager..." />
              </SelectTrigger>
              <SelectContent>
                {availableManagers && availableManagers.length > 0 ? (
                  availableManagers.map((manager) => (
                    <SelectItem key={manager.id} value={manager.id}>
                      <div>
                        <span className="font-medium">{manager.fullName}</span>
                        <span className="text-xs text-gray-600 ml-2">({manager.email})</span>
                      </div>
                    </SelectItem>
                  ))
                ) : (
                  <div className="p-2 text-sm text-gray-500">No other managers available</div>
                )}
              </SelectContent>
            </Select>
          </div>

          {/* Reason Input (Optional) */}
          <div>
            <Label htmlFor="deferral-reason" className="text-sm font-medium">
              Reason (Optional)
            </Label>
            <Textarea
              id="deferral-reason"
              placeholder="e.g., This case requires commercial expertise that my colleague has..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              className="mt-2"
            />
            <div className="text-xs text-gray-500 mt-1">{reason.length}/500 characters</div>
          </div>

          {error && <div className="text-xs text-red-600 bg-red-50 p-2 rounded">{error}</div>}
        </div>

        <DialogFooter className="flex gap-2">
          <Button variant="outline" onClick={handleClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            onClick={handleDefer}
            disabled={!selectedManagerId || isLoading}
            className="bg-yellow-600 hover:bg-yellow-700"
          >
            {isLoading ? 'Deferring...' : 'Defer Intake'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

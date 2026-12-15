/**
 * AssignIntakeModal Component
 * 
 * Modal for INTERNAL ADMIN to assign unassigned intakes to managers
 * Allows selecting a manager and optional assignment note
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
import { AlertCircle } from 'lucide-react';

interface Manager {
  id: string;
  email: string;
  fullName: string;
  currentLoadCount?: number;
  maxCapacity?: number;
}

interface AssignIntakeModalProps {
  intake: IntakeRequest | null;
  managers: Manager[];
  isOpen: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onAssign: (managerId: string, note?: string) => void;
}

export function AssignIntakeModal({
  intake,
  managers,
  isOpen,
  isLoading = false,
  onClose,
  onAssign,
}: AssignIntakeModalProps) {
  const [selectedManagerId, setSelectedManagerId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string>('');

  if (!intake) return null;

  const handleAssign = () => {
    if (!selectedManagerId) {
      setError('Please select a manager');
      return;
    }
    onAssign(selectedManagerId, note || undefined);
    setSelectedManagerId('');
    setNote('');
    setError('');
  };

  const handleClose = () => {
    setSelectedManagerId('');
    setNote('');
    setError('');
    onClose();
  };

  const selectedManager = managers.find((m) => m.id === selectedManagerId);
  const isOverCapacity =
    selectedManager &&
    selectedManager.maxCapacity &&
    selectedManager.currentLoadCount &&
    selectedManager.currentLoadCount >= selectedManager.maxCapacity;

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Assign Intake to Manager</DialogTitle>
          <DialogDescription>
            <strong>{intake.caseType}</strong> from <strong>{intake.client.fullName}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Info Box */}
          <div className="bg-blue-50 border border-blue-200 rounded p-3">
            <p className="text-xs text-blue-700">
              💼 Select a manager to assign this intake for review and processing.
            </p>
          </div>

          {/* Manager Selection */}
          <div>
            <Label htmlFor="assign-manager" className="text-sm font-medium">
              Assign To * (select a manager)
            </Label>
            <Select value={selectedManagerId} onValueChange={setSelectedManagerId}>
              <SelectTrigger id="assign-manager" className="mt-2">
                <SelectValue placeholder="Choose a manager..." />
              </SelectTrigger>
              <SelectContent>
                {managers && managers.length > 0 ? (
                  managers.map((manager) => {
                    const capacity =
                      manager.maxCapacity && manager.currentLoadCount
                        ? `${manager.currentLoadCount}/${manager.maxCapacity}`
                        : 'N/A';
                    const isAtCapacity =
                      manager.maxCapacity &&
                      manager.currentLoadCount &&
                      manager.currentLoadCount >= manager.maxCapacity;

                    return (
                      <SelectItem key={manager.id} value={manager.id}>
                        <div>
                          <span className="font-medium">{manager.fullName}</span>
                          <span className="text-xs text-gray-600 ml-2">({manager.email})</span>
                          {capacity !== 'N/A' && (
                            <span className={`text-xs ml-2 ${isAtCapacity ? 'text-red-600 font-semibold' : 'text-gray-600'}`}>
                              Load: {capacity}
                            </span>
                          )}
                        </div>
                      </SelectItem>
                    );
                  })
                ) : (
                  <div className="p-2 text-sm text-gray-500">No managers available</div>
                )}
              </SelectContent>
            </Select>
          </div>

          {/* Capacity Warning */}
          {isOverCapacity && (
            <div className="bg-red-50 border border-red-200 rounded p-3 flex gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-red-700">
                <p className="font-semibold">Over Capacity</p>
                <p>This manager has reached their maximum capacity. Assign with caution.</p>
              </div>
            </div>
          )}

          {/* Assignment Note (Optional) */}
          <div>
            <Label htmlFor="assignment-note" className="text-sm font-medium">
              Assignment Note (Optional)
            </Label>
            <Textarea
              id="assignment-note"
              placeholder="e.g., This client mentioned preference for this manager during intake call..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={4}
              className="mt-2"
            />
            <div className="text-xs text-gray-500 mt-1">{note.length}/500 characters</div>
          </div>

          {error && <div className="text-xs text-red-600 bg-red-50 p-2 rounded">{error}</div>}
        </div>

        <DialogFooter className="flex gap-2">
          <Button variant="outline" onClick={handleClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            onClick={handleAssign}
            disabled={!selectedManagerId || isLoading}
            className="bg-blue-600 hover:bg-blue-700"
          >
            {isLoading ? 'Assigning...' : 'Assign Intake'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

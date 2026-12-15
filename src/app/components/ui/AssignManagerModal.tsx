/**
 * AssignManagerModal Component
 * 
 * Modal for ADMIN to select and assign intake to a manager
 * Displays list of available managers with selection dropdown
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

interface AssignManagerModalProps {
  intake: IntakeRequest | null;
  managers: Manager[];
  isOpen: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onAssign: (managerId: string) => void;
}

export function AssignManagerModal({
  intake,
  managers,
  isOpen,
  isLoading = false,
  onClose,
  onAssign,
}: AssignManagerModalProps) {
  const [selectedManagerId, setSelectedManagerId] = useState<string>('');

  if (!intake) return null;

  const handleAssign = () => {
    if (!selectedManagerId) {
      return;
    }
    onAssign(selectedManagerId);
    setSelectedManagerId('');
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md bg-white shadow-xl">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-medium text-[#1C1C1C]">Assign Intake to Manager</DialogTitle>
          <DialogDescription className="text-[13px] text-[#5A5A5A]">
            Select a manager to review: <strong className="text-[#0F3B2E]">{intake.caseType}</strong> from{' '}
            <strong className="text-[#0F3B2E]">{intake.client.fullName}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Manager Selection */}
          <div>
            <Label htmlFor="manager-select" className="text-[13px] font-medium text-[#1C1C1C]">
              Select Manager *
            </Label>
            <Select value={selectedManagerId} onValueChange={setSelectedManagerId}>
              <SelectTrigger id="manager-select" className="mt-2 rounded-lg border border-[#E8E1D8] text-[13px] bg-white text-[#1C1C1C]">
                <SelectValue placeholder="Choose a manager..." />
              </SelectTrigger>
              <SelectContent className="bg-white">
                {managers && managers.length > 0 ? (
                  managers.map((manager) => (
                    <SelectItem key={manager.id} value={manager.id}>
                      <div className="flex flex-col">
                        <span className="font-medium text-[#1C1C1C]">{manager.fullName}</span>
                        <span className="text-xs text-[#5A5A5A]">{manager.email}</span>
                      </div>
                    </SelectItem>
                  ))
                ) : (
                  <div className="p-2 text-sm text-[#5A5A5A]">No managers available</div>
                )}
              </SelectContent>
            </Select>
          </div>

          {/* Info Box */}
          <div className="bg-[#0F3B2E]/5 border border-[#0F3B2E]/20 rounded p-3">
            <p className="text-xs text-[#0F3B2E]">
              💡 The selected manager will receive this intake in their pending queue and have
              24 hours to review and decide.
            </p>
          </div>
        </div>

        <DialogFooter className="flex gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isLoading} className="border border-[#E8E1D8] text-[#1C1C1C] hover:bg-gray-50">
            Cancel
          </Button>
          <Button
            onClick={handleAssign}
            disabled={!selectedManagerId || isLoading}
            className="bg-[#2E7D5B] hover:bg-[#2E7D5B]/90 text-white font-medium disabled:bg-[#2E7D5B]/50"
          >
            {isLoading ? 'Assigning...' : 'Assign'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import { copy } from '@/shared/copy';

interface IntakeWithFormatting {
  id: string;
  clientId: string;
  caseType: string;
  description: string;
  priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
  status: string;
  createdAt: string;
  reviewDeadline: string;
  client: {
    id: string;
    email: string;
    fullName: string;
    phone?: string;
  };
  isOverdue: boolean;
  timeRemaining: string;
  priorityColor: string;
}

interface Manager {
  id: string;
  fullName: string;
  email: string;
}

interface AssignIntakeModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedIntake: IntakeWithFormatting | null;
  selectedManager: string;
  setSelectedManager: (id: string) => void;
  managers: Manager[];
  onConfirm: () => Promise<void>;
  error?: string;
  isLoading?: boolean;
}

const t = copy.admin.intakeModals.assign;

export default function AssignIntakeModal({
  isOpen,
  onClose,
  selectedIntake,
  selectedManager,
  setSelectedManager,
  managers,
  onConfirm,
  error,
  isLoading = false,
}: AssignIntakeModalProps) {
  const handleConfirm = async () => {
    await onConfirm();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md rounded-2xl border border-[#E8E1D8]/40 bg-white shadow-xl">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-medium text-[#1C1C1C]">{t.title}</DialogTitle>
          <DialogDescription className="text-[13px] text-[#5A5A5A]">
            {t.description.replace('{clientName}', selectedIntake?.client.fullName || '')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-6">
          <div>
            <label className="text-[13px] font-medium text-[#1C1C1C]">{t.selectManager}</label>
            <Select value={selectedManager} onValueChange={setSelectedManager}>
              <SelectTrigger className="mt-2 rounded-lg border border-[#E8E1D8] text-[13px] bg-white text-[#1C1C1C]">
                <SelectValue placeholder={t.placeholder} />
              </SelectTrigger>
              <SelectContent className="bg-white">
                {managers.map((mgr) => (
                  <SelectItem key={mgr.id} value={mgr.id}>
                    {mgr.fullName} ({mgr.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div
            className="rounded-lg bg-[#0F3B2E]/5 border border-[#0F3B2E]/20 p-4 text-[13px] text-[#0F3B2E]"
            dangerouslySetInnerHTML={{ __html: t.infoText }}
          />

          {error && (
            <div className="rounded-lg bg-[#C94D4D]/5 border border-[#C94D4D]/30 p-4 text-[13px] text-[#C94D4D]">
              <strong>{t.errorLabel}:</strong> {error}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button
            onClick={onClose}
            variant="outline"
            className="border border-[#E8E1D8] text-[13px] text-[#1C1C1C] hover:bg-gray-50"
          >
            {t.cancelButton}
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!selectedManager || isLoading}
            className="bg-[#2E7D5B] hover:bg-[#2E7D5B]/90 text-white font-medium disabled:bg-[#2E7D5B]/50 text-[13px]"
          >
            {t.confirmButton}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

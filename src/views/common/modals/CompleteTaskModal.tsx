import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';
import { Textarea } from '@/shared/ui/textarea';
import { copy } from '@/shared/copy';

const t = copy.admin.intakeModals.completeTask;

interface EmployeeTask {
  id: string;
  title: string;
  description: string;
  caseId: string;
  caseNumber: string;
  caseName: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
  dueDate: string;
  assignedAt: string;
  completedAt?: string;
}

interface CompleteTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedTask: EmployeeTask | null;
  completionNotes: string;
  setCompletionNotes: (notes: string) => void;
  onConfirm: () => Promise<void>;
  isLoading?: boolean;
}

export default function CompleteTaskModal({
  isOpen,
  onClose,
  selectedTask,
  completionNotes,
  setCompletionNotes,
  onConfirm,
  isLoading = false,
}: CompleteTaskModalProps) {
  const handleConfirm = async () => {
    await onConfirm();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg rounded-2xl border border-[#E8E1D8]/40 bg-white shadow-xl">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-medium text-[#1C1C1C]">{t.title}</DialogTitle>
          <DialogDescription className="text-[13px] text-[#9A9A9A]">
            {t.markComplete.replace('{taskTitle}', selectedTask?.title || '')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-6">
          <div className="rounded-lg bg-[#0F3B2E]/5 border border-[#0F3B2E]/20 p-4">
            <p className="text-[13px] font-medium text-[#0F3B2E]">{selectedTask?.caseNumber}</p>
            <p className="text-[13px] text-[#9A9A9A]">{selectedTask?.caseName}</p>
          </div>

          <div>
            <label className="text-[13px] font-medium text-[#1C1C1C]">{t.notesLabel}</label>
            <Textarea
              placeholder={t.notesPlaceholder}
              value={completionNotes}
              onChange={(e) => setCompletionNotes(e.target.value)}
              maxLength={500}
              rows={4}
              className="mt-2 rounded-lg border border-[#E8E1D8] text-[13px] bg-white text-[#1C1C1C]"
            />
            <p className="text-xs text-[#9A9A9A] mt-1">
              {completionNotes.length} / 500 {t.characters}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Button
            onClick={onClose}
            variant="outline"
            className="border border-[#E8E1D8] text-[13px] text-[#1C1C1C] hover:bg-gray-50"
          >
            {t.cancelButton}
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={isLoading}
            className="bg-[#2E7D5B] hover:bg-[#2E7D5B]/90 text-white font-medium disabled:bg-[#2E7D5B]/50 text-[13px]"
          >
            {t.confirmButton}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

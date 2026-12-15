import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';
import { CheckCircle } from 'lucide-react';
import { copy } from '@/shared/copy';

const t = copy.admin.intakeModals.success;

interface SuccessSubmissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  submittedId?: string;
  steps?: string[];
  buttonText?: string;
}

export default function SuccessSubmissionModal({
  isOpen,
  onClose,
  title = t.title,
  description = t.description,
  submittedId,
  steps = t.steps as unknown as string[],
  buttonText = t.buttonText,
}: SuccessSubmissionModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md rounded-2xl border border-[#E8E1D8]/40 bg-white shadow-xl">
        <DialogHeader>
          <div className="flex justify-center mb-4">
            <div className="w-12 h-12 bg-[#2E7D5B]/10 rounded-full flex items-center justify-center">
              <CheckCircle className="w-6 h-6 text-[#2E7D5B]" />
            </div>
          </div>

          <DialogTitle className="text-center text-[18px] font-medium text-[#1C1C1C]">{title}</DialogTitle>
          <DialogDescription className="text-center text-[13px] text-[#9A9A9A]">{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="rounded-lg bg-[#2E7D5B]/[0.05] border border-[#2E7D5B]/[0.1] p-4">
            <p className="text-[12px] font-medium text-[#0F3B2E] mb-3">{t.whatNext}</p>
            <ul className="text-[12px] text-[#9A9A9A] space-y-2">
              {steps.map((step, index) => (
                <li key={index}>• {step}</li>
              ))}
              {submittedId && (
                <li className="text-[#0F3B2E]">
                  • {t.referenceId}: <strong>{submittedId.slice(0, 8)}</strong>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="flex justify-center">
          <Button
            onClick={onClose}
            className="w-full bg-[#0F3B2E] hover:bg-[#0F3B2E]/90 text-white text-[13px] font-medium"
          >
            {buttonText}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

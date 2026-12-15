import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';
import { Textarea } from '@/shared/ui/textarea';
import { Loader2 } from 'lucide-react';
import { copy } from '@/shared/copy';

interface IntakeForManager {
  id: string;
  clientId: string;
  client: { fullName: string; email: string };
  caseType: string;
  description: string;
  priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
  isOverdue: boolean;
  timeRemaining: string;
  createdAt: string;
}

interface Manager {
  id: string;
  fullName?: string;
  name?: string;
  email?: string;
}

interface IntakeActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedIntake: IntakeForManager | null;
  actionType: 'accept' | 'reject' | 'defer' | null;
  actionReason: string;
  setActionReason: (reason: string) => void;
  deferManagerId: string;
  setDeferManagerId: (id: string) => void;
  otherManagers: Manager[];
  canConfirm: boolean;
  onConfirm: () => void;
  isLoading?: boolean;
}

const t = copy.admin.intakeModals.action;

export default function IntakeActionModal({
  isOpen,
  onClose,
  selectedIntake,
  actionType,
  actionReason,
  setActionReason,
  deferManagerId,
  setDeferManagerId,
  otherManagers,
  canConfirm,
  onConfirm,
  isLoading = false,
}: IntakeActionModalProps) {
  const handleConfirm = async () => {
    await onConfirm();
  };

  const title = actionType === 'accept' ? t.acceptTitle
    : actionType === 'reject' ? t.rejectTitle
    : actionType === 'defer' ? t.deferTitle
    : '';

  const desc = actionType === 'accept' ? t.acceptDesc.replace('{clientName}', selectedIntake?.client.fullName || '')
    : actionType === 'reject' ? t.rejectDesc
    : actionType === 'defer' ? t.deferDesc
    : '';

  const infoText = actionType === 'accept' ? t.acceptInfo
    : actionType === 'reject' ? t.rejectInfo
    : actionType === 'defer' ? t.deferInfo
    : '';

  const confirmLabel = actionType === 'accept' ? t.acceptButton
    : actionType === 'reject' ? t.rejectButton
    : actionType === 'defer' ? t.deferButton
    : '';

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md rounded-2xl border border-[#E8E1D8]/40 bg-white shadow-xl">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-medium text-[#1C1C1C]">{title}</DialogTitle>
          <DialogDescription className="text-[13px] text-[#5A5A5A]">{desc}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-6">
          {actionType === 'reject' && (
            <div>
              <label className="text-[13px] font-medium text-[#1C1C1C]">
                {t.rejectionReasonLabel}
              </label>
              <Textarea
                placeholder={t.rejectionPlaceholder}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                className="mt-2 rounded-lg border border-[#E8E1D8] text-[13px] bg-white text-[#1C1C1C]"
                rows={4}
              />
              <p className="text-[12px] text-[#5A5A5A] mt-1">
                {actionReason.length} / 10 {t.characters}
              </p>
            </div>
          )}

          {actionType === 'defer' && (
            <div>
              <label className="text-[13px] font-medium text-[#1C1C1C]">{t.deferManagerLabel}</label>
              <select
                value={deferManagerId}
                onChange={(e) => setDeferManagerId(e.target.value)}
                className="w-full mt-2 rounded-lg border border-[#E8E1D8] px-3 py-2 text-[13px] bg-white text-[#1C1C1C]"
              >
                <option value="">{copy.admin.intakeModals.assign.placeholder}</option>
                {otherManagers.map((mgr) => (
                  <option key={mgr.id} value={mgr.id}>
                    {mgr.fullName || mgr.name} {mgr.email ? `(${mgr.email})` : ''}
                  </option>
                ))}
              </select>

              <label className="text-[13px] font-medium text-[#1C1C1C] mt-4 block">
                {t.deferReasonLabel}
              </label>
              <Textarea
                placeholder={t.deferPlaceholder}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                className="mt-2 rounded-lg border border-[#E8E1D8] text-[13px] bg-white text-[#1C1C1C]"
                rows={4}
              />
              <p className="text-[12px] text-[#5A5A5A] mt-1">
                {actionReason.length} / 10 {t.characters}
              </p>
            </div>
          )}

          <div className="rounded-lg bg-[#0F3B2E]/5 border border-[#0F3B2E]/20 p-4 text-[13px] text-[#0F3B2E]">
            {infoText}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button
            onClick={onClose}
            className="border border-[#E8E1D8] bg-white text-[13px] text-[#1C1C1C] hover:bg-gray-50"
            disabled={isLoading}
          >
            {t.cancelButton}
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!canConfirm || isLoading}
            className={`text-[13px] text-white font-medium ${
              actionType === 'reject'
                ? 'bg-[#C94D4D] hover:bg-[#C94D4D]/90 disabled:bg-[#C94D4D]/50'
                : actionType === 'defer'
                  ? 'bg-[#C6A85E] hover:bg-[#C6A85E]/90 disabled:bg-[#C6A85E]/50'
                  : 'bg-[#2E7D5B] hover:bg-[#2E7D5B]/90 disabled:bg-[#2E7D5B]/50'
            }`}
          >
            {isLoading && <Loader2 className="w-4 h-4 me-2 animate-spin inline" />}
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

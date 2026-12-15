/**
 * ConfirmActionModal Component
 * 
 * Generic modal for confirming potentially destructive or important actions
 * Reusable across the application for delete, archive, reject, etc operations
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
import { AlertCircle, Trash2, Archive, RotateCcw } from 'lucide-react';

export type ConfirmActionType = 'delete' | 'archive' | 'reject' | 'deactivate' | 'custom';

interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  message: string;
  actionType?: ConfirmActionType;
  confirmButtonText?: string;
  confirmButtonVariant?: 'default' | 'destructive';
  isLoading?: boolean;
  isDangerous?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmActionModal({
  isOpen,
  title,
  description,
  message,
  actionType = 'custom',
  confirmButtonText,
  confirmButtonVariant = 'default',
  isLoading = false,
  isDangerous = false,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  const getActionIcon = () => {
    switch (actionType) {
      case 'delete':
        return <Trash2 className="w-12 h-12 text-red-600" />;
      case 'archive':
        return <Archive className="w-12 h-12 text-orange-600" />;
      case 'reject':
        return <RotateCcw className="w-12 h-12 text-red-600" />;
      case 'deactivate':
        return <AlertCircle className="w-12 h-12 text-yellow-600" />;
      default:
        return <AlertCircle className="w-12 h-12 text-blue-600" />;
    }
  };

  const getConfirmButtonText = () => {
    if (confirmButtonText) return confirmButtonText;
    switch (actionType) {
      case 'delete':
        return 'Delete';
      case 'archive':
        return 'Archive';
      case 'reject':
        return 'Reject';
      case 'deactivate':
        return 'Deactivate';
      default:
        return 'Confirm';
    }
  };

  const getConfirmButtonClass = () => {
    if (isDangerous || actionType === 'delete' || actionType === 'reject') {
      return 'bg-red-600 hover:bg-red-700';
    }
    if (actionType === 'archive' || actionType === 'deactivate') {
      return 'bg-orange-600 hover:bg-orange-700';
    }
    return 'bg-blue-600 hover:bg-blue-700';
  };

  return (
    <Dialog open={isOpen} onOpenChange={onCancel}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex justify-center mb-4">{getActionIcon()}</div>
          <DialogTitle className="text-center text-lg">{title}</DialogTitle>
          <DialogDescription className="text-center">{description}</DialogDescription>
        </DialogHeader>

        <div className="py-4 space-y-4">
          {/* Main Message */}
          <div className={`rounded-lg p-4 ${isDangerous ? 'bg-red-50 border border-red-200' : 'bg-gray-50 border border-gray-200'}`}>
            <p className={`text-sm ${isDangerous ? 'text-red-900' : 'text-gray-900'}`}>{message}</p>
          </div>

          {/* Danger Warning */}
          {isDangerous && (
            <div className="bg-red-100 border border-red-300 rounded p-3 flex gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-red-800">
                <p className="font-semibold">This action cannot be undone.</p>
                <p>Please make sure you're certain before proceeding.</p>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex gap-2">
          <Button variant="outline" onClick={onCancel} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            onClick={onConfirm}
            disabled={isLoading}
            className={getConfirmButtonClass()}
          >
            {isLoading ? 'Processing...' : getConfirmButtonText()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

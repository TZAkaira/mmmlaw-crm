import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Badge } from '@/shared/ui/badge';
import { AlertCircle, Loader2 } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import { copy } from '@/shared/copy';

const t = copy.admin.intakeModals.accept;

interface Employee {
  id: string;
  name: string;
  email: string;
  jobTitle: string;
  department: string;
  isAutoCreated: boolean;
  teamId?: string | null;
}

interface TeamOption {
  id: string;
  name: string;
  slogan?: string | null;
}

interface IntakeAcceptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (employeeIds: string[], teamId?: string) => Promise<void>;
  onAutoCreateEmployee?: (teamId?: string) => Promise<void>;
  availableEmployees: Employee[];
  availableTeams: TeamOption[];
  isLoading?: boolean;
  isLoadingEmployees?: boolean;
  isLoadingTeams?: boolean;
}

export default function IntakeAcceptModal({
  isOpen,
  onClose,
  onConfirm,
  onAutoCreateEmployee,
  availableEmployees,
  availableTeams,
  isLoading = false,
  isLoadingEmployees = false,
  isLoadingTeams = false,
}: IntakeAcceptModalProps) {
  const [selectedEmployees, setSelectedEmployees] = useState<Set<string>>(new Set());
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');

  useEffect(() => {
    const autoEmployee = availableEmployees.find(
      (emp) =>
        emp.isAutoCreated &&
        (!selectedTeamId || !emp.teamId || emp.teamId === selectedTeamId)
    );
    if (autoEmployee && selectedEmployees.size === 0) {
      setSelectedEmployees(new Set([autoEmployee.id]));
    }
  }, [availableEmployees, selectedEmployees.size, selectedTeamId]);

  useEffect(() => {
    if (!isOpen) return;
    if (selectedTeamId) return;

    if (availableTeams.length > 0) {
      setSelectedTeamId(availableTeams[0].id);
    }
  }, [isOpen, selectedTeamId, availableTeams]);

  const handleEmployeeToggle = (employeeId: string) => {
    const newSelected = new Set(selectedEmployees);
    if (newSelected.has(employeeId)) {
      newSelected.delete(employeeId);
    } else {
      if (newSelected.size < 3) {
        newSelected.add(employeeId);
      }
    }
    setSelectedEmployees(newSelected);
  };

  const handleConfirm = async () => {
    if (selectedEmployees.size === 0) {
      alert(t.selectEmployee);
      return;
    }

    if (availableTeams.length > 0 && !selectedTeamId) {
      alert(t.selectTeam);
      return;
    }

    await onConfirm(
      Array.from(selectedEmployees),
      selectedTeamId || undefined
    );
    setSelectedEmployees(new Set());
    setSelectedTeamId('');
  };

  const handleAutoCreate = async () => {
    if (!onAutoCreateEmployee) return;
    await onAutoCreateEmployee(selectedTeamId || undefined);
  };

  const canAddMore = selectedEmployees.size < 3;
  const teamScopedEmployees = selectedTeamId
    ? availableEmployees.filter(
        (emp) => !emp.teamId || emp.teamId === selectedTeamId
      )
    : availableEmployees;

  const selectedScopedCount = Array.from(selectedEmployees).filter((id) =>
    teamScopedEmployees.some((emp) => emp.id === id)
  ).length;

  useEffect(() => {
    setSelectedEmployees((previous) => {
      const allowedIds = new Set(teamScopedEmployees.map((emp) => emp.id));
      const next = new Set(
        Array.from(previous).filter((id) => allowedIds.has(id))
      );
      return next;
    });
  }, [selectedTeamId, availableEmployees]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg rounded-2xl border border-[#E8E1D8]/40 bg-white shadow-xl">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-medium text-[#1C1C1C]">{t.title}</DialogTitle>
          <DialogDescription className="text-[13px] text-[#5A5A5A]">
            {t.description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-6">
          <div>
            <label className="text-[13px] font-medium text-[#1C1C1C]">{t.teamLabel}</label>
            {isLoadingTeams ? (
              <div className="mt-2 flex items-center text-[13px] text-[#9A9A9A]">
                <Loader2 className="w-4 h-4 me-2 text-[#0F3B2E] animate-spin" />
                {t.loadingTeams}
              </div>
            ) : availableTeams.length === 0 ? (
              <div className="mt-2 rounded-lg bg-[#C6A85E]/10 border border-[#C6A85E]/20 p-3 text-[12px] text-[#5A5A5A]">
                {t.noTeam}
              </div>
            ) : (
              <Select value={selectedTeamId} onValueChange={setSelectedTeamId}>
                <SelectTrigger className="mt-2 rounded-lg border border-[#E8E1D8] text-[13px] bg-white text-[#1C1C1C]">
                  <SelectValue placeholder={t.teamPlaceholder} />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  {availableTeams.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                      {team.slogan ? ` - ${team.slogan}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {isLoadingEmployees ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 text-[#0F3B2E] animate-spin" />
              <p className="ms-2 text-[13px] text-[#9A9A9A]">{t.loadingMembers}</p>
            </div>
          ) : teamScopedEmployees.length === 0 ? (
            <div className="rounded-lg bg-[#2E7D5B]/5 border border-[#2E7D5B]/20 p-6 text-center">
              <AlertCircle className="w-8 h-8 text-[#0F3B2E] mx-auto mb-2" />
              <p className="text-[13px] font-medium text-[#0F3B2E] mb-1">{t.noMembers}</p>
              <p className="text-[12px] text-[#9A9A9A]">
                {t.noMembersDesc}
              </p>
              {onAutoCreateEmployee && (
                <Button
                  onClick={handleAutoCreate}
                  className="mt-4 bg-[#0F3B2E] hover:bg-[#0F3B2E]/90 text-white text-[12px]"
                >
                  {t.autoCreateButton}
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {teamScopedEmployees.map((employee) => (
                <div
                  key={employee.id}
                  className="flex items-start gap-3 p-3 rounded-lg border border-[#E8E1D8] hover:bg-[#F7F3EE] transition-colors cursor-pointer"
                  onClick={() => {
                    if (canAddMore || selectedEmployees.has(employee.id)) {
                      handleEmployeeToggle(employee.id);
                    }
                  }}
                >
                  <Checkbox
                    checked={selectedEmployees.has(employee.id)}
                    onCheckedChange={() => handleEmployeeToggle(employee.id)}
                    disabled={!canAddMore && !selectedEmployees.has(employee.id)}
                    className="mt-1"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-[13px] font-medium text-[#1C1C1C]">{employee.name}</p>
                      {employee.isAutoCreated && (
                        <Badge className="text-[10px] bg-[#C6A85E]/10 text-[#C6A85E] px-2 py-0.5">
                          {t.autoCreatedBadge}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[12px] text-[#9A9A9A] mb-1">{employee.email}</p>
                    <div className="flex gap-2 text-[11px] text-[#5A5A5A]">
                      <span>{employee.jobTitle}</span>
                      <span>•</span>
                      <span>{employee.department}</span>
                    </div>
                  </div>
                  {selectedEmployees.has(employee.id) && (
                    <div className="text-[#2E7D5B]">✓</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Selection Counter */}
          <div className="flex justify-between items-center text-[12px] text-[#9A9A9A]">
            <span>{t.selectedCount}: {selectedScopedCount} / 3</span>
            {!canAddMore && <span className="text-[#C94D4D]">{t.maxReached}</span>}
          </div>

          {/* Info Box */}
          <div className="rounded-lg bg-[#0F3B2E]/5 border border-[#0F3B2E]/20 p-4 text-[12px] text-[#0F3B2E]">
            <p className="font-medium mb-2">{t.primaryVsAssociate}</p>
            <ul className="text-[11px] space-y-1 text-[#5A5A5A]">
              <li>• {t.primaryDesc}</li>
              <li>• {t.associateDesc}</li>
            </ul>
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
            disabled={selectedScopedCount === 0 || isLoading}
            className="bg-[#2E7D5B] hover:bg-[#2E7D5B]/90 text-white font-medium disabled:bg-[#2E7D5B]/50 text-[13px]"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 me-2 animate-spin" />
                {t.creatingCase}
              </>
            ) : (
              t.createCaseButton
                .replace('{count}', String(selectedScopedCount))
                .replace('{label}', selectedScopedCount === 1 ? t.attorneyLabel : t.attorneysLabel)
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

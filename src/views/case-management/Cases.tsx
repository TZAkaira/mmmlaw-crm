import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { Card, Badge } from '@/shared/ui/Primitives';
import { ListPageHeader } from '@/shared/ui/ListPageHeader';
import { useApi } from '@/shared/lib/useApi';
import { copy } from '@/shared/copy';
import { enumLabel } from '@/shared/lib/enumLabel';

const isRTL = copy.direction === 'rtl';

interface AdminCaseListItem {
  id: string;
  caseNumber: string;
  title?: string | null;
  description?: string | null;
  status: string;
  priority: string;
  clientName?: string | null;
  assignedToName?: string | null;
  managerName?: string | null;
  deletedAt?: string | null;
  isDeleted?: boolean;
  updatedAt: string;
}

const statusVariants: Record<string, 'success' | 'warning' | 'neutral' | 'error'> = {
  OPEN: 'success',
  IN_PROGRESS: 'success',
  PENDING: 'warning',
  UNDER_REVIEW: 'warning',
  CLOSED: 'neutral',
  COMPLETED: 'neutral',
  REJECTED: 'error',
};

export const CasesPage = () => {
  const navigate = useNavigate();
  const { get, delete: del, patch } = useApi();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deletingCaseId, setDeletingCaseId] = useState<string | null>(null);
  const [recoveringCaseId, setRecoveringCaseId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionStage, setActionStage] = useState<string | null>(null);
  const page = copy.admin.casesPage;
  const crud = copy.admin.crudLabels;

  const { data: response, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-cases'],
    queryFn: async () => get<{ data: AdminCaseListItem[] }>('/admin/cases'),
    staleTime: 60 * 1000,
  });

  const cases = response?.data || [];

  const isSoftDeleted = (item: AdminCaseListItem) =>
    Boolean(item.deletedAt || item.isDeleted);

  const formatStageLabel = (stage: string | null) => {
    if (!stage) return null;
    return stage.toUpperCase().replace(/_/g, '-');
  };

  const handleDelete = async (caseItem: AdminCaseListItem) => {
    const softDeleted = isSoftDeleted(caseItem);

    const confirmed = window.confirm(
      softDeleted
        ? crud.confirmHardDelete(caseItem.caseNumber)
        : crud.confirmSoftDelete(caseItem.caseNumber)
    );

    if (!confirmed) {
      return;
    }

    try {
      setActionError(null);
      setSuccessMessage(null);
      setActionStage(null);
      setDeletingCaseId(caseItem.id);
      const result = await del<{ success: boolean; message: string; stage?: string }>(
        `/cases/${caseItem.id}`
      );
      setSuccessMessage(result.message || (isRTL ? 'تم تنفيذ إجراء حذف القضية' : 'Case delete action completed'));
      setActionStage(result.stage || null);
      await refetch();
    } catch (deleteError: any) {
      setActionError(deleteError.message || (isRTL ? 'فشل في حذف القضية' : 'Failed to delete case'));
    } finally {
      setDeletingCaseId(null);
    }
  };

  const handleRecover = async (caseItem: AdminCaseListItem) => {
    const confirmed = window.confirm(
      crud.confirmRecoverCase(caseItem.caseNumber)
    );

    if (!confirmed) {
      return;
    }

    try {
      setActionError(null);
      setSuccessMessage(null);
      setActionStage(null);
      setRecoveringCaseId(caseItem.id);
      const result = await patch<{ success: boolean; message: string; stage?: string }>(
        `/cases/${caseItem.id}/recover`
      );
      setSuccessMessage(result.message || (isRTL ? 'تم استعادة القضية بنجاح' : 'Case recovered successfully'));
      setActionStage(result.stage || 'recover');
      await refetch();
    } catch (recoverError: any) {
      setActionError(recoverError.message || (isRTL ? 'فشل في استعادة القضية' : 'Failed to recover case'));
    } finally {
      setRecoveringCaseId(null);
    }
  };

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return cases.filter((item) => {
      const matchesSearch =
        !term ||
        item.caseNumber.toLowerCase().includes(term) ||
        (item.clientName || '').toLowerCase().includes(term) ||
        (item.assignedToName || '').toLowerCase().includes(term) ||
        (item.managerName || '').toLowerCase().includes(term) ||
        (item.description || '').toLowerCase().includes(term);

      const matchesFilter =
        statusFilter === 'all'
          ? !isSoftDeleted(item)
          : statusFilter === 'SOFT_DELETED'
            ? isSoftDeleted(item)
            : !isSoftDeleted(item) && item.status === statusFilter;

      return matchesSearch && matchesFilter;
    });
  }, [cases, search, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0, SOFT_DELETED: 0 };

    for (const item of cases) {
      if (isSoftDeleted(item)) {
        counts.SOFT_DELETED += 1;
        continue;
      }

      counts.all += 1;
      counts[item.status] = (counts[item.status] || 0) + 1;
    }

    return counts;
  }, [cases]);

  const filterItems = [
    { value: 'all', label: page.filters.all, count: statusCounts.all || 0 },
    ...Object.keys(statusCounts)
      .filter((key) => key !== 'all' && key !== 'SOFT_DELETED')
      .sort()
      .map((status) => ({
        value: status,
        label: enumLabel('caseStatus', status),
        count: statusCounts[status],
      })),
    {
      value: 'SOFT_DELETED',
      label: crud.softDeleted,
      count: statusCounts.SOFT_DELETED || 0,
    },
  ];

  if (isLoading) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#6F6F6F]">{crud.loadingCases}</Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#C94D4D]">{crud.errorLoadingCases}</Card>
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8">
      <ListPageHeader
        filters={filterItems}
        activeFilter={statusFilter}
        onFilterChange={setStatusFilter}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={page.searchPlaceholder}
      />

      {actionError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          {actionError}
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm space-y-2">
          {actionStage && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[#0F3B2E] text-white">
              STAGE: {formatStageLabel(actionStage)}
            </span>
          )}
          <p>{successMessage}</p>
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#F4EFE9] text-[#6F6F6F] text-xs font-medium">
              <tr>
                {page.tableHeaders.map((header) => (
                  <th key={header} className="px-6 py-4">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody className="text-sm">
              {filtered.map((c) => (
                <tr key={c.id} className={`border-b border-[#F4EFE9] transition-colors ${isSoftDeleted(c) ? 'bg-[#FDF2F2]/50 hover:bg-[#FDF2F2]' : 'hover:bg-[#F4EFE9]/30'}`}>
                  <td className="px-6 py-4">
                    <span className="block font-bold text-[#0F3B2E]">{c.caseNumber}</span>
                    <span className={`block text-xs ${isSoftDeleted(c) ? 'italic text-[#C04B4B]' : 'text-[#6F6F6F]'}`}>
                      {isSoftDeleted(c) ? crud.deleted : c.title || '-'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-[#6F6F6F]">{c.clientName || '-'}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-[#0F3B2E] text-white flex items-center justify-center text-xs font-bold">
                        {(c.assignedToName || '?').charAt(0)}
                      </div>
                      <span>{c.assignedToName || '-'}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-[#6F6F6F]">{c.managerName || '-'}</td>
                  <td className="px-6 py-4">
                    <Badge variant={isSoftDeleted(c) ? 'error' : statusVariants[c.status] || 'warning'}>
                      {isSoftDeleted(c) ? crud.deleted : enumLabel('caseStatus', c.status)}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-[#6F6F6F]">
                    {new Date(c.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <button onClick={() => navigate(`/dashboard/cases/${c.id}`)} className="flex items-center gap-1.5 text-[#C6A85E] hover:text-[#D4B76A] transition-colors text-sm font-medium">
                        {page.openLabel} <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      {isSoftDeleted(c) && (
                        <button
                          onClick={() => handleRecover(c)}
                          disabled={recoveringCaseId === c.id || deletingCaseId === c.id}
                          className="text-sm font-medium text-[#2E7D5B] hover:text-[#25664B] transition-colors"
                        >
                          {recoveringCaseId === c.id ? crud.recovering : crud.recover}
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(c)}
                        disabled={deletingCaseId === c.id || recoveringCaseId === c.id}
                        className={`text-sm font-medium transition-colors ${isSoftDeleted(c) ? 'text-[#C04B4B] hover:text-[#A03A3A]' : 'text-[#C47E1B] hover:text-[#A86612]'}`}
                      >
                        {deletingCaseId === c.id
                          ? crud.deleting
                          : isSoftDeleted(c)
                            ? crud.deletePermanently
                            : crud.delete}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td className="px-6 py-8 text-center text-[#9A9A9A]" colSpan={7}>
                    {crud.noCasesFound}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

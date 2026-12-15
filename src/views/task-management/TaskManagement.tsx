import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, X, Clock } from 'lucide-react';
import { Card, Button, Badge } from '@/shared/ui/Primitives';
import { ListPageHeader } from '@/shared/ui/ListPageHeader';
import { copy, getCurrentLanguage } from '@/shared/copy';

const isArabic = getCurrentLanguage() === 'ar';
import { formatDisplayId } from '@/shared/lib/idHelpers';
import { useApi } from '@/shared/lib/useApi';
import { enumLabel } from '@/shared/lib/enumLabel';

const isRTL = copy.direction === 'rtl';

interface AdminTaskListItem {
  id: string;
  taskId?: string | null;
  title: string;
  category: string;
  priority: string;
  status: string;
  deadline: string;
  completionPercentage?: number;
  estimatedTime?: number | null;
  actualTime?: number | null;
  assignedToName?: string | null;
  deletedAt?: string | null;
  isDeleted?: boolean;
}

const statusVariants: Record<string, 'warning' | 'success' | 'error' | 'neutral'> = {
  PENDING: 'neutral',
  IN_PROGRESS: 'warning',
  COMPLETED: 'success',
  DELAYED: 'error',
  CANCELLED: 'neutral',
};

const humanize = (value: string) =>
  value
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const fallbackCompletionFromStatus = (status: string) => {
  const normalized = (status || '').toUpperCase();
  if (normalized === 'COMPLETED') return 100;
  if (normalized === 'IN_PROGRESS') return 60;
  if (normalized === 'DELAYED') return 35;
  if (normalized === 'CANCELLED') return 0;
  return 15;
};

export const TaskManagementPage = () => {
  const { get, post, delete: del } = useApi();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showSoftDeletedOnly, setShowSoftDeletedOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    title: '', description: '', assignee: '', priority: 'medium', deadline: '', category: 'general'
  });
  const page = copy.admin.taskManagementPage;
  const crud = copy.admin.crudLabels;

  const { data: response, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-tasks'],
    queryFn: async () => get<{ data: AdminTaskListItem[] }>('/tasks'),
    staleTime: 60 * 1000,
    refetchInterval: 15 * 1000,
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
  });

  // Real employees for the assignee picker (BUG-5: no more hardcoded dummy names).
  const { data: employeesResp } = useQuery({
    queryKey: ['task-assignee-employees'],
    queryFn: async () => get<{ data: Array<{ id: string; fullName: string; jobTitle?: string; isActive?: boolean }> }>('/employees'),
    staleTime: 60 * 1000,
  });
  const assigneeOptions = (employeesResp?.data || []).filter((e) => e.isActive !== false);
  const [saving, setSaving] = useState(false);

  const tasks = response?.data || [];
  const categoryLabels = useMemo(
    () =>
      Object.fromEntries(
        page.categories.map((category) => [
          category.value.toUpperCase().replace(/-/g, '_'),
          category.label,
        ])
      ) as Record<string, string>,
    [page.categories]
  );

  const filtered = useMemo(() => {
    const normalizedSearch = search.toLowerCase();

    return tasks.filter((task) => {
      const taskLabel = task.taskId || formatDisplayId(task.id, { prefix: 'TASK' });
      const matchesSearch =
        task.title.toLowerCase().includes(normalizedSearch) ||
        (task.assignedToName || '').toLowerCase().includes(normalizedSearch) ||
        taskLabel.toLowerCase().includes(normalizedSearch);

      const matchesStatus =
        statusFilter === 'all' || task.status.toUpperCase() === statusFilter;

      const matchesSoftDelete = !showSoftDeletedOnly || Boolean(task.isDeleted);

      return matchesSearch && matchesStatus && matchesSoftDelete;
    });
  }, [search, showSoftDeletedOnly, statusFilter, tasks]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: tasks.length };

    for (const task of tasks) {
      const status = task.status.toUpperCase();
      counts[status] = (counts[status] || 0) + 1;
    }

    return counts;
  }, [tasks]);

  const softDeletedCount = useMemo(
    () => tasks.filter((task) => Boolean(task.isDeleted)).length,
    [tasks]
  );

  const filterItems = useMemo(
    () => [
      { value: 'all', label: page.filters.all, count: statusCounts.all || 0 },
      ...Object.keys(statusCounts)
        .filter((key) => key !== 'all')
        .sort()
        .map((status) => {
          const label = enumLabel('taskStatus', status);
          return {
            value: status,
            label,
            count: statusCounts[status],
          };
        }),
    ],
    [page.filters, statusCounts]
  );

  const handleDelete = async (task: AdminTaskListItem) => {
    const taskLabel = task.taskId || formatDisplayId(task.id, { prefix: 'TASK' });
    const confirmed = window.confirm(
      task.isDeleted
        ? crud.confirmHardDelete(taskLabel)
        : crud.confirmSoftDelete(taskLabel)
    );

    if (!confirmed) {
      return;
    }

    try {
      setActionError(null);
      setSuccessMessage(null);
      setDeletingTaskId(task.id);
      const result = await del<{ success: boolean; message: string }>(`/tasks/${task.id}`);
      setSuccessMessage(result.message || (isRTL ? 'تم تنفيذ إجراء حذف المهمة' : 'Task delete action completed'));
      await refetch();
    } catch (deleteError: any) {
      setActionError(deleteError.message || (isRTL ? 'فشل في حذف المهمة' : 'Failed to delete task'));
    } finally {
      setDeletingTaskId(null);
    }
  };

  const handleSave = async () => {
    setActionError(null);
    if (!formData.title.trim() || !formData.assignee || !formData.deadline) {
      setActionError(isArabic ? 'العنوان والمكلَّف وتاريخ الاستحقاق مطلوبة.' : 'Title, assignee and deadline are required.');
      return;
    }
    setSaving(true);
    try {
      // assignee holds a real Employee id; Employee.id === User.id (shared PK).
      await post('/tasks', {
        title: formData.title.trim(),
        description: formData.description.trim() || undefined,
        assigneeId: formData.assignee,
        assignedToUserId: formData.assignee,
        deadline: formData.deadline,
        priority: formData.priority.toUpperCase(),
        category: formData.category.toUpperCase().replace(/-/g, '_'),
      });
      setSuccessMessage(isArabic ? 'تم إنشاء المهمة.' : 'Task created.');
      setShowForm(false);
      setFormData({ title: '', description: '', assignee: '', priority: 'medium', deadline: '', category: 'general' });
      refetch();
    } catch (e: any) {
      setActionError(e?.message || (isArabic ? 'فشل إنشاء المهمة' : 'Failed to create task'));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#6F6F6F]">{crud.loadingTasks}</Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#C94D4D]">{crud.errorLoadingTasks}</Card>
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
        actions={<Button icon={Plus} onClick={() => setShowForm(true)}>{page.createButton}</Button>}
        secondary={
          <div className="flex flex-wrap gap-2">
            {[
              { value: 'all', label: crud.allRecords, count: tasks.length },
              { value: 'deleted', label: crud.softDeleted, count: softDeletedCount },
            ].map((filter) => {
              const isActive = filter.value === 'deleted' ? showSoftDeletedOnly : !showSoftDeletedOnly;

              return (
                <button
                  key={filter.value}
                  onClick={() => setShowSoftDeletedOnly(filter.value === 'deleted')}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-[#0F3B2E] text-white'
                      : 'bg-white text-[#6F6F6F] border border-[#DDD6CC] hover:border-[#C6A85E]/50'
                  }`}
                >
                  {filter.label} <span className="ms-1 opacity-70">({filter.count})</span>
                </button>
              );
            })}
          </div>
        }
      />

      {actionError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          {actionError}
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm">
          {successMessage}
        </div>
      )}

      {/* Tasks Table */}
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
              {filtered.map((task) => (
                <tr key={task.id} className={`border-b border-[#F4EFE9] transition-colors ${task.isDeleted ? 'bg-[#FDF2F2]/50 hover:bg-[#FDF2F2]' : 'hover:bg-[#F4EFE9]/30'}`}>
                  <td className="px-6 py-4">
                    <div>
                      <span className={`font-medium ${task.isDeleted ? 'italic text-[#C04B4B]' : 'text-[#1C1C1C]'}`}>{task.title}</span>
                      <span className="block text-xs text-[#6F6F6F]">{task.taskId || formatDisplayId(task.id, { prefix: 'TASK' })}</span>
                      <div className="mt-2 max-w-[180px]">
                        {(() => {
                          const completion =
                            typeof task.completionPercentage === 'number'
                              ? task.completionPercentage
                              : fallbackCompletionFromStatus(task.status);

                          return (
                            <>
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-[11px] text-[#6F6F6F]">{crud.completion}</span>
                                <span className="text-[11px] font-semibold text-[#0F3B2E]">
                                  {completion}%
                                </span>
                              </div>
                              <div className="h-1.5 bg-[#F4EFE9] rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-500"
                                  style={{
                                    width: `${completion}%`,
                                    backgroundColor:
                                      completion >= 100
                                        ? '#2E7D5B'
                                        : task.status === 'DELAYED'
                                          ? '#C04B4B'
                                          : '#C6A85E',
                                  }}
                                />
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${task.isDeleted ? 'bg-[#F9D7D7] text-[#C04B4B]' : 'bg-[#0F3B2E] text-white'}`}>
                        {(task.assignedToName || '?').charAt(0)}
                      </div>
                      <span className="text-[#6F6F6F]">{task.assignedToName || '-'}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <Badge variant="neutral">{enumLabel('taskCategory', task.category)}</Badge>
                  </td>
                  <td className="px-6 py-4">
                    <Badge variant={task.priority === 'HIGH' ? 'error' : task.priority === 'MEDIUM' ? 'warning' : 'neutral'}>
                      {enumLabel('priority', task.priority)}
                    </Badge>
                  </td>
                  <td className="px-6 py-4">
                    <Badge variant={task.isDeleted ? 'error' : statusVariants[task.status] || 'neutral'}>
                      {task.isDeleted
                        ? crud.deleted
                        : enumLabel('taskStatus', task.status)}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-[#6F6F6F]">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {(() => {
                        if (!task.deadline) return '-';
                        const parsed = new Date(task.deadline);
                        return Number.isNaN(parsed.getTime())
                          ? '-'
                          : parsed.toLocaleDateString();
                      })()}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <button
                      className={`text-sm font-medium transition-colors ${task.isDeleted ? 'text-[#C04B4B] hover:text-[#A03A3A]' : 'text-[#C47E1B] hover:text-[#A86612]'}`}
                      onClick={() => handleDelete(task)}
                      disabled={deletingTaskId === task.id}
                    >
                      {deletingTaskId === task.id
                        ? crud.deleting
                        : task.isDeleted
                          ? crud.deletePermanently
                          : crud.delete}
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={page.tableHeaders.length} className="px-6 py-8 text-center text-[#9A9A9A]">
                    {crud.noTasksFound}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create Task Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <Card className="w-full max-w-2xl mx-4 p-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-[#1C1C1C]">{page.createDialog.title}</h2>
              <button onClick={() => setShowForm(false)} className="text-[#6F6F6F] hover:text-[#C04B4B] transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.createDialog.fields.title}</label>
                <input type="text" value={formData.title} onChange={(e) => setFormData({...formData, title: e.target.value})}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm" placeholder={page.createDialog.placeholders.title} />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.createDialog.fields.description}</label>
                <textarea rows={3} value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})}
                  className="w-full px-4 py-3 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm resize-none" placeholder={page.createDialog.placeholders.description} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.createDialog.fields.assignee}</label>
                  <select value={formData.assignee} onChange={(e) => setFormData({...formData, assignee: e.target.value})}
                    className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm appearance-none">
                    <option value="">{page.createDialog.placeholders.assignee}</option>
                    {assigneeOptions.map(emp => (
                      <option key={emp.id} value={emp.id}>{emp.fullName}{emp.jobTitle ? ` — ${emp.jobTitle}` : ''}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.createDialog.fields.priority}</label>
                  <select value={formData.priority} onChange={(e) => setFormData({...formData, priority: e.target.value})}
                    className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm appearance-none">
                    <option value="high">{page.priorityLabels.high}</option>
                    <option value="medium">{page.priorityLabels.medium}</option>
                    <option value="low">{page.priorityLabels.low}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.createDialog.fields.deadline}</label>
                  <input type="date" value={formData.deadline} onChange={(e) => setFormData({...formData, deadline: e.target.value})}
                    className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.createDialog.fields.category}</label>
                  <select value={formData.category} onChange={(e) => setFormData({...formData, category: e.target.value})}
                    className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm appearance-none">
                    {page.categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-8">
              <Button variant="ghost" onClick={() => setShowForm(false)} className="border border-[#DDD6CC]">{page.createDialog.cancel}</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? (isArabic ? 'جارٍ الحفظ…' : 'Saving…') : page.createDialog.save}</Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

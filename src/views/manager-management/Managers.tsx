import { tr } from '@/shared/copy';
import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus, X } from 'lucide-react';
import { Card, Button, Badge } from '@/shared/ui/Primitives';
import { ListPageHeader } from '@/shared/ui/ListPageHeader';
import { copy } from '@/shared/copy';
import { useManagersList } from '@/controllers';
import { managerAPI } from '@/services/api';
import { formatDisplayId } from '@/shared/lib/idHelpers';

const isRTL = copy.direction === 'rtl';

export const ManagersPage = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [showSoftDeletedOnly, setShowSoftDeletedOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [recoveringId, setRecoveringId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionStage, setActionStage] = useState<
    'soft-delete' | 'hard-delete' | 'recover' | null
  >(null);
  const [formData, setFormData] = useState({ fullName: '', department: '', phone: '', email: '' });
  const page = copy.admin.managersPage;
  const crud = copy.admin.crudLabels;

  // Fetch managers from API
  const { data, isLoading, error, refetch } = useManagersList();
  const managers = data?.data || [];

  // DEBUG: Log the data flow
  React.useEffect(() => {
    console.log('[Managers.tsx] Data flow:', {
      isLoading,
      error: error?.message,
      managersCount: managers.length,
      dataFromHook: data,
    });
  }, [data, isLoading, error, managers.length]);

  // Transform API data to match UI expectations
  const transformed = managers.map((mgr: any, idx: number) => ({
    id: mgr.id, // Use actual ID from API
    displayId: formatDisplayId(mgr.id, { prefix: 'MGR' }),
    name: mgr.fullName,
    department: mgr.department || tr('Legal', 'القانونية'),
    mobile: mgr.phone || '+966 55 123 4567',
    email: mgr.email,
    employeesCount: mgr.teamSize || 0,
    status: mgr.isActive ? 'active' : 'inactive',
    isDeleted: Boolean(mgr.deletedAt),
  }));

  const normalizedSearch = search.toLowerCase();
  const filtered = transformed.filter((m) =>
    (m.name.toLowerCase().includes(normalizedSearch) ||
      m.id.toLowerCase().includes(normalizedSearch) ||
      m.displayId.toLowerCase().includes(normalizedSearch) ||
      m.department.toLowerCase().includes(normalizedSearch)) &&
    (!showSoftDeletedOnly || m.isDeleted)
  );

  const softDeletedCount = transformed.filter((manager) => manager.isDeleted).length;

  const handleSave = async () => {
    try {
      setFormError(null);
      setSuccessMessage(null);
      setActionStage(null);
      setIsSubmitting(true);

      // Validate form
      if (!formData.fullName || !formData.email || !formData.department) {
        setFormError(isRTL ? 'يرجى ملء جميع الحقول المطلوبة (الاسم، البريد، القسم)' : 'Please fill in all required fields (Full Name, Email, Department)');
        setIsSubmitting(false);
        return;
      }

      // Get token from localStorage
      const token = localStorage.getItem('auth_token');
      if (!token) {
        setFormError(isRTL ? 'لم يتم العثور على رمز المصادقة. يرجى تسجيل الدخول مرة أخرى.' : 'Authentication token not found. Please login again.');
        setIsSubmitting(false);
        return;
      }

      // Call API to create manager
      await managerAPI.create({
        fullName: formData.fullName,
        email: formData.email,
        phone: formData.phone,
        department: formData.department,
      }, token);

      // ✅ Show success message with email info
      setSuccessMessage(isRTL
        ? `تم إنشاء المدير "${formData.fullName}" بنجاح! تم إرسال بيانات الدخول إلى ${formData.email}`
        : `Manager "${formData.fullName}" created successfully! Login credentials have been sent to ${formData.email}`);

      // Close form and reset after 2 seconds
      setTimeout(() => {
        setShowForm(false);
        setFormData({ fullName: '', department: '', phone: '', email: '' });
        setSuccessMessage(null);
      }, 2000);

      // Refresh manager list
      if (refetch) {
        await refetch();
      }
    } catch (err: any) {
      setFormError(err.message || (isRTL ? 'فشل في إنشاء المدير' : 'Failed to create manager'));
      console.error('Error creating manager:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (manager: { id: string; name: string; isDeleted: boolean }) => {
    const token = localStorage.getItem('auth_token');
    if (!token) {
      setActionError(isRTL ? 'لم يتم العثور على رمز المصادقة. يرجى تسجيل الدخول مرة أخرى.' : 'Authentication token not found. Please login again.');
      return;
    }

    const confirmed = window.confirm(
      manager.isDeleted
        ? crud.confirmHardDelete(`"${manager.name}"`)
        : crud.confirmSoftDelete(`"${manager.name}"`)
    );

    if (!confirmed) {
      return;
    }

    try {
      setActionError(null);
      setSuccessMessage(null);
      setActionStage(null);
      setDeletingId(manager.id);

      const result = await managerAPI.delete(manager.id, token);
      const stage =
        result?.stage === 'soft-delete' ||
        result?.stage === 'hard-delete' ||
        result?.stage === 'recover'
          ? result.stage
          : null;

      setActionStage(stage);
      setSuccessMessage(result.message || (isRTL ? 'تم تنفيذ إجراء الحذف' : 'Manager delete action completed'));

      if (refetch) {
        await refetch();
      }
    } catch (err: any) {
      setActionStage(null);
      setActionError(err.message || (isRTL ? 'فشل في حذف المدير' : 'Failed to delete manager'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleRecover = async (manager: {
    id: string;
    name: string;
    isDeleted: boolean;
    status: string;
  }) => {
    const token = localStorage.getItem('auth_token');
    if (!token) {
      setActionError(isRTL ? 'لم يتم العثور على رمز المصادقة. يرجى تسجيل الدخول مرة أخرى.' : 'Authentication token not found. Please login again.');
      return;
    }

    const confirmMessage = manager.isDeleted
      ? crud.confirmRecover(`"${manager.name}"`)
      : crud.confirmEnable(`"${manager.name}"`);

    if (!window.confirm(confirmMessage)) {
      return;
    }

    try {
      setActionError(null);
      setSuccessMessage(null);
      setActionStage(null);
      setRecoveringId(manager.id);

      const result = manager.isDeleted
        ? await managerAPI.recover(manager.id, token)
        : await managerAPI.enable(manager.id, token);

      setActionStage(result?.stage === 'recover' ? 'recover' : null);
      setSuccessMessage(result.message || (isRTL ? 'تم استعادة حساب المدير وتفعيله بنجاح' : 'Manager account recovered and enabled successfully'));

      if (refetch) {
        await refetch();
      }
    } catch (err: any) {
      setActionStage(null);
      setActionError(err.message || (isRTL ? 'فشل في استعادة/تفعيل حساب المدير' : 'Failed to recover/enable manager account'));
    } finally {
      setRecoveringId(null);
    }
  };

  if (isLoading) {
    return <div className="p-8">{crud.loadingManagers}</div>;
  }

  if (error) {
    return <div className="p-8 text-red-600">{crud.errorLoadingManagers}: {(error as Error).message}</div>;
  }

  return (
    <div className="p-8 space-y-8">
      <ListPageHeader
        filters={[
          { value: 'all', label: crud.allRecords, count: transformed.length },
          { value: 'deleted', label: crud.softDeleted, count: softDeletedCount },
        ]}
        activeFilter={showSoftDeletedOnly ? 'deleted' : 'all'}
        onFilterChange={(value) => setShowSoftDeletedOnly(value === 'deleted')}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={page.searchPlaceholder}
        actions={<Button icon={Plus} onClick={() => setShowForm(true)}>{page.addButton}</Button>}
      />

      {actionError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          {actionError}
        </div>
      )}

      {successMessage && !showForm && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm">
          {actionStage && (
            <span className="inline-flex items-center px-2 py-0.5 mr-2 rounded-full text-[10px] font-semibold tracking-wide bg-green-100 text-green-800 border border-green-200 align-middle">
              STAGE: {actionStage.toUpperCase()}
            </span>
          )}
          {successMessage}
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
              {filtered.map((mgr) => (
                <tr key={mgr.id} className={`border-b border-[#F4EFE9] transition-colors cursor-pointer ${mgr.isDeleted ? 'bg-[#FDF2F2]/50 hover:bg-[#FDF2F2]' : 'hover:bg-[#F4EFE9]/30'}`}
                  onClick={() => navigate(`/dashboard/managers/${mgr.id}`)}>
                  <td className="px-6 py-4 font-bold text-[#0F3B2E]">{mgr.displayId}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold ${mgr.isDeleted ? 'bg-[#F9D7D7] text-[#C04B4B]' : 'bg-[#C6A85E] text-[#0F3B2E]'}`}>{mgr.name.charAt(0)}</div>
                      <span className={`font-medium ${mgr.isDeleted ? 'italic text-[#C04B4B]' : ''}`}>{mgr.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-[#6F6F6F]">{mgr.department}</td>
                  <td className="px-6 py-4 text-[#6F6F6F]" dir="ltr">{mgr.mobile}</td>
                  <td className="px-6 py-4 text-[#6F6F6F]" dir="ltr">{mgr.email}</td>
                  <td className="px-6 py-4">
                    <span className="px-3 py-1 bg-[#0F3B2E]/10 text-[#0F3B2E] rounded-full text-xs font-medium">{mgr.employeesCount} {page.employeesCountSuffix}</span>
                  </td>
                  <td className="px-6 py-4">
                    <Badge variant={mgr.isDeleted ? 'error' : mgr.status === 'active' ? 'success' : 'warning'}>
                      {mgr.isDeleted ? crud.deleted : page.statusLabels[mgr.status as keyof typeof page.statusLabels]}
                    </Badge>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      {(mgr.isDeleted || mgr.status !== 'active') && (
                        <button
                          className="text-sm font-medium text-[#2E7D5B] hover:text-[#25664B] transition-colors"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRecover(mgr);
                          }}
                          disabled={recoveringId === mgr.id || deletingId === mgr.id}
                        >
                          {recoveringId === mgr.id
                            ? crud.recovering
                            : mgr.isDeleted
                              ? crud.recover
                              : crud.enable}
                        </button>
                      )}
                      <button
                        className={`text-sm font-medium transition-colors ${mgr.isDeleted ? 'text-[#C04B4B] hover:text-[#A03A3A]' : 'text-[#C47E1B] hover:text-[#A86612]'}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(mgr);
                        }}
                        disabled={deletingId === mgr.id || recoveringId === mgr.id}
                      >
                        {deletingId === mgr.id
                          ? crud.deleting
                          : mgr.isDeleted
                            ? crud.deletePermanently
                            : crud.delete}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {showForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <Card className="w-full max-w-lg mx-4 p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-[#1C1C1C]">{page.addDialog.title}</h2>
              <button onClick={() => setShowForm(false)} disabled={isSubmitting} className="text-[#6F6F6F] hover:text-[#C04B4B] disabled:opacity-50"><X className="w-5 h-5" /></button>
            </div>

            {formError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {formError}
              </div>
            )}

            {successMessage && (
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
                ✅ {successMessage}
              </div>
            )}

            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.fullName} *</label>
                <input type="text" value={formData.fullName} onChange={(e) => setFormData({...formData, fullName: e.target.value})}
                  disabled={isSubmitting}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm disabled:opacity-50" placeholder={page.addDialog.fullNamePlaceholder} />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.email} *</label>
                <input type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})}
                  disabled={isSubmitting}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm disabled:opacity-50" placeholder="manager@mmmlegal.com" dir="ltr" />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.department} *</label>
                <select value={formData.department} onChange={(e) => setFormData({...formData, department: e.target.value})}
                  disabled={isSubmitting}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm appearance-none disabled:opacity-50">
                  <option value="">{page.addDialog.departmentPlaceholder}</option>
                  {page.departments.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.mobile}</label>
                <input type="tel" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  disabled={isSubmitting}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm disabled:opacity-50" placeholder="+966" dir="ltr" />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-8">
              <Button variant="ghost" onClick={() => setShowForm(false)} disabled={isSubmitting} className="border border-[#DDD6CC]">{page.addDialog.cancel}</Button>
              <Button onClick={handleSave} disabled={isSubmitting}>{isSubmitting ? crud.creating : page.addDialog.save}</Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

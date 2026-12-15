import { tr } from '@/shared/copy';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Plus, X } from 'lucide-react';
import { Card, Button, Badge } from '@/shared/ui/Primitives';
import { ListPageHeader } from '@/shared/ui/ListPageHeader';
import { copy } from '@/shared/copy';
import { useAuth } from '@/hooks/useAuth';
import { employeeAPI, managerAPI } from '@/services/api';
import { formatDisplayId } from '@/shared/lib/idHelpers';

const isRTL = copy.direction === 'rtl';

const statusVariants: Record<string, 'success' | 'warning' | 'error'> = { 
  active: 'success', 
  'on-leave': 'warning', 
  suspended: 'error' 
};

const DEPARTMENTS = [
  'Commercial Litigation',
  'Corporate Law',
  'Family Law',
  'Labor Law',
  'Real Estate',
  'Criminal Law',
  'Intellectual Property',
  'Administrative Law',
];

const STATUS_OPTIONS = [
  { value: 'active', label: tr('Active', 'نشط') },
  { value: 'on-leave', label: tr('On Leave', 'في إجازة') },
  { value: 'suspended', label: tr('Suspended', 'موقوف') },
];

// Department values are stored in English; only the visible label is translated.
const DEPARTMENT_LABELS_AR: Record<string, string> = {
  'Commercial Litigation': 'التقاضي التجاري',
  'Corporate Law': 'قانون الشركات',
  'Family Law': 'قانون الأسرة',
  'Labor Law': 'قانون العمل',
  'Real Estate': 'العقارات',
  'Criminal Law': 'القانون الجنائي',
  'Intellectual Property': 'الملكية الفكرية',
  'Administrative Law': 'القانون الإداري',
};
const departmentLabel = (d: string) => tr(d, DEPARTMENT_LABELS_AR[d] || d);

export const EmployeesPage = () => {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [search, setSearch] = useState('');
  const [showSoftDeletedOnly, setShowSoftDeletedOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [employees, setEmployees] = useState<any[]>([]);
  const [managers, setManagers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [recoveringId, setRecoveringId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionStage, setActionStage] = useState<
    'soft-delete' | 'hard-delete' | 'recover' | null
  >(null);
  
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    employeeId: '',
    jobTitle: '',
    department: '',
    managerId: '',
    status: 'active',
  });

  const page = copy.admin.employeesPage;
  const crud = copy.admin.crudLabels;

  const fetchData = React.useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setError(null);

    try {
      const employeesData = await employeeAPI.fetchAll(token);

      const transformedEmployees = employeesData.map((emp: any) => ({
        id: emp.id,
        displayId: formatDisplayId(emp.id, { prefix: 'EMP' }),
        name: emp.fullName,
        jobTitle: emp.jobTitle,
        department: emp.department,
        mobile: emp.phone,
        email: emp.email,
        manager: emp.managerName,
        status: emp.deletedAt ? 'suspended' : emp.isActive ? 'active' : 'suspended',
        isActive: emp.isActive,
        isDeleted: Boolean(emp.deletedAt),
      }));

      setEmployees(transformedEmployees);

      const managersData = await managerAPI.fetchAll(token);
      setManagers(managersData.filter((manager: any) => !manager.deletedAt));
    } catch (err: any) {
      console.error('Failed to fetch data:', err);
      setError(err.message || (isRTL ? 'فشل في تحميل الموظفين والمدراء' : 'Failed to load employees and managers'));
    } finally {
      setLoading(false);
    }
  }, [token]);

  // Fetch employees and managers on component mount
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const normalizedSearch = search.toLowerCase();
  const filtered = employees.filter((emp) =>
    ((emp.name || '').toLowerCase().includes(normalizedSearch) ||
      (emp.id || '').toLowerCase().includes(normalizedSearch) ||
      (emp.displayId || '').toLowerCase().includes(normalizedSearch) ||
      (emp.department || '').toLowerCase().includes(normalizedSearch)) &&
    (!showSoftDeletedOnly || emp.isDeleted)
  );

  const softDeletedCount = employees.filter((employee) => employee.isDeleted).length;

  const handleSave = async () => {
    // Validate required fields
    if (!formData.fullName || !formData.email || !formData.jobTitle || !formData.department || !formData.managerId) {
      setError(isRTL ? 'يرجى ملء جميع الحقول المطلوبة' : 'Please fill in all required fields');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    setActionStage(null);

    try {
      // Call the API to create employee
      const newEmployee = await employeeAPI.create({
        fullName: formData.fullName,
        email: formData.email,
        phone: formData.phone,
        jobTitle: formData.jobTitle,
        department: formData.department,
        managerId: formData.managerId,
      }, token!);

      // Add new employee to list
      const transformedEmployee = {
        id: newEmployee.id,
        displayId: formatDisplayId(newEmployee.id, { prefix: 'EMP' }),
        name: newEmployee.user.fullName,
        jobTitle: newEmployee.jobTitle,
        department: newEmployee.department,
        mobile: newEmployee.user.phone,
        email: newEmployee.user.email,
        manager: newEmployee.manager?.user?.fullName || tr('Unassigned', 'غير معيّن'),
        status: 'active',
        isActive: newEmployee.user.isActive,
        isDeleted: false,
      };

      setEmployees([...employees, transformedEmployee]);
      
      // ✅ Show success message with email info
      setSuccessMessage(isRTL
        ? `تم إنشاء الموظف "${formData.fullName}" بنجاح! تم إرسال بيانات الدخول إلى ${formData.email}`
        : `Employee "${formData.fullName}" created successfully! Login credentials have been sent to ${formData.email}`);

      // Close form and reset after 2 seconds
      setTimeout(() => {
        setShowForm(false);
        setFormData({
          fullName: '',
          email: '',
          phone: '',
          employeeId: '',
          jobTitle: '',
          department: '',
          managerId: '',
          status: 'active',
        });
        setSuccessMessage(null);
      }, 2000);

      // Show success message (optional toast)
      console.log('Employee created successfully');
    } catch (err: any) {
      console.error('Error creating employee:', err);
      setError(err.message || (isRTL ? 'فشل في إنشاء الموظف' : 'Failed to create employee'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (employee: { id: string; name: string; isDeleted: boolean }) => {
    if (!token) {
      setError(isRTL ? 'لم يتم العثور على رمز المصادقة. يرجى تسجيل الدخول مرة أخرى.' : 'Authentication token not found. Please login again.');
      return;
    }

    const confirmed = window.confirm(
      employee.isDeleted
        ? crud.confirmHardDelete(`"${employee.name}"`)
        : crud.confirmSoftDelete(`"${employee.name}"`)
    );

    if (!confirmed) {
      return;
    }

    try {
      setError(null);
      setSuccessMessage(null);
      setActionStage(null);
      setDeletingId(employee.id);
      const result = await employeeAPI.delete(employee.id, token);
      const stage =
        result?.stage === 'soft-delete' ||
        result?.stage === 'hard-delete' ||
        result?.stage === 'recover'
          ? result.stage
          : null;

      setActionStage(stage);
      setSuccessMessage(result.message || (isRTL ? 'تم تنفيذ إجراء حذف الموظف' : 'Employee delete action completed'));
      await fetchData();
    } catch (err: any) {
      setActionStage(null);
      setError(err.message || (isRTL ? 'فشل في حذف الموظف' : 'Failed to delete employee'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleRecover = async (employee: {
    id: string;
    name: string;
    isDeleted: boolean;
    isActive: boolean;
  }) => {
    if (!token) {
      setError(isRTL ? 'لم يتم العثور على رمز المصادقة. يرجى تسجيل الدخول مرة أخرى.' : 'Authentication token not found. Please login again.');
      return;
    }

    const confirmMessage = employee.isDeleted
      ? crud.confirmRecover(`"${employee.name}"`)
      : crud.confirmEnable(`"${employee.name}"`);

    if (!window.confirm(confirmMessage)) {
      return;
    }

    try {
      setError(null);
      setSuccessMessage(null);
      setActionStage(null);
      setRecoveringId(employee.id);

      const result = employee.isDeleted
        ? await employeeAPI.recover(employee.id, token)
        : await employeeAPI.enable(employee.id, token);

      setActionStage(result?.stage === 'recover' ? 'recover' : null);
      setSuccessMessage(result.message || (isRTL ? 'تم استعادة حساب الموظف وتفعيله بنجاح' : 'Employee account recovered and enabled successfully'));
      await fetchData();
    } catch (err: any) {
      setActionStage(null);
      setError(err.message || (isRTL ? 'فشل في استعادة/تفعيل حساب الموظف' : 'Failed to recover/enable employee account'));
    } finally {
      setRecoveringId(null);
    }
  };

  return (
    <div className="p-8 space-y-8">
      <ListPageHeader
        filters={[
          { value: 'all', label: crud.allRecords, count: employees.length },
          { value: 'deleted', label: crud.softDeleted, count: softDeletedCount },
        ]}
        activeFilter={showSoftDeletedOnly ? 'deleted' : 'all'}
        onFilterChange={(value) => setShowSoftDeletedOnly(value === 'deleted')}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={page.searchPlaceholder}
        actions={<Button icon={Plus} onClick={() => setShowForm(true)}>{page.addButton}</Button>}
      />

      {/* Error Message */}
      {error && !showForm && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
          {error}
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

      {/* Employee Table */}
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
              {loading ? (
                <tr>
                  <td colSpan={page.tableHeaders.length} className="px-6 py-8 text-center text-[#6F6F6F]">
                    {crud.loadingEmployees}
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={page.tableHeaders.length} className="px-6 py-8 text-center text-[#6F6F6F]">
                    {crud.noEmployeesFound}
                  </td>
                </tr>
              ) : (
                filtered.map((emp) => (
                  <tr
                    key={emp.id}
                    className={`border-b border-[#F4EFE9] transition-colors cursor-pointer ${emp.isDeleted ? 'bg-[#FDF2F2]/50 hover:bg-[#FDF2F2]' : 'hover:bg-[#F4EFE9]/30'}`}
                    onClick={() => navigate(`/dashboard/employees/${emp.id}`)}
                  >
                    <td className="px-6 py-4 font-bold text-[#0F3B2E]">{emp.displayId || formatDisplayId(emp.id, { prefix: 'EMP' })}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold ${emp.isDeleted ? 'bg-[#F9D7D7] text-[#C04B4B]' : 'bg-[#0F3B2E] text-white'}`}>
                          {emp.name.charAt(0)}
                        </div>
                        <span className={`font-medium ${emp.isDeleted ? 'italic text-[#C04B4B]' : ''}`}>{emp.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-[#6F6F6F]">{emp.jobTitle}</td>
                    <td className="px-6 py-4 text-[#6F6F6F]">{emp.department}</td>
                    <td className="px-6 py-4 text-[#6F6F6F]" dir="ltr">{emp.mobile}</td>
                    <td className="px-6 py-4 text-[#6F6F6F]" dir="ltr">{emp.email}</td>
                    <td className="px-6 py-4 text-[#6F6F6F]">{emp.manager}</td>
                    <td className="px-6 py-4">
                      <Badge variant={emp.isDeleted ? 'error' : statusVariants[emp.status]}>
                        {emp.isDeleted ? crud.deleted : page.statusLabels[emp.status as keyof typeof page.statusLabels]}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {(emp.isDeleted || !emp.isActive) && (
                          <button
                            className="text-sm font-medium text-[#2E7D5B] hover:text-[#25664B] transition-colors"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRecover(emp);
                            }}
                            disabled={recoveringId === emp.id || deletingId === emp.id}
                          >
                            {recoveringId === emp.id
                              ? crud.recovering
                              : emp.isDeleted
                                ? crud.recover
                                : crud.enable}
                          </button>
                        )}
                        <button
                          className={`text-sm font-medium transition-colors ${emp.isDeleted ? 'text-[#C04B4B] hover:text-[#A03A3A]' : 'text-[#C47E1B] hover:text-[#A86612]'}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(emp);
                          }}
                          disabled={deletingId === emp.id || recoveringId === emp.id}
                        >
                          {deletingId === emp.id
                            ? crud.deleting
                            : emp.isDeleted
                              ? crud.deletePermanently
                              : crud.delete}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add Employee Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <Card className="w-full max-w-2xl mx-4 p-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-[#1C1C1C]">{page.addDialog.title}</h2>
              <button onClick={() => { setShowForm(false); setError(null); }} className="text-[#6F6F6F] hover:text-[#C04B4B] transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Error in form */}
            {error && showForm && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
                {error}
              </div>
            )}

            {/* Success in form */}
            {successMessage && showForm && (
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
                ✅ {successMessage}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.fields.fullName}</label>
                <input 
                  type="text" 
                  value={formData.fullName} 
                  onChange={(e) => setFormData({...formData, fullName: e.target.value})}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm" 
                  placeholder={page.addDialog.placeholders.fullName} 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.fields.employeeId}</label>
                <input 
                  type="text" 
                  value={formData.employeeId} 
                  onChange={(e) => setFormData({...formData, employeeId: e.target.value})}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm" 
                  placeholder="EMP-009" 
                  dir="ltr"
                  disabled
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.fields.jobTitle}</label>
                <input 
                  type="text" 
                  value={formData.jobTitle} 
                  onChange={(e) => setFormData({...formData, jobTitle: e.target.value})}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm" 
                  placeholder={page.addDialog.placeholders.jobTitle} 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.fields.department}</label>
                <select 
                  value={formData.department} 
                  onChange={(e) => setFormData({...formData, department: e.target.value})}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm appearance-none"
                >
                  <option value="">{page.addDialog.placeholders.department}</option>
                  {DEPARTMENTS.map(d => <option key={d} value={d}>{departmentLabel(d)}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.fields.mobile}</label>
                <input 
                  type="tel" 
                  value={formData.phone} 
                  onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm" 
                  placeholder={page.addDialog.placeholders.mobile} 
                  dir="ltr" 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.fields.email}</label>
                <input 
                  type="email" 
                  value={formData.email} 
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm" 
                  placeholder={page.addDialog.placeholders.email} 
                  dir="ltr" 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.fields.manager}</label>
                <select 
                  value={formData.managerId} 
                  onChange={(e) => setFormData({...formData, managerId: e.target.value})}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm appearance-none"
                >
                  <option value="">{page.addDialog.placeholders.manager}</option>
                  {managers.map(m => (
                    <option key={m.id} value={m.id}>{m.fullName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.addDialog.fields.status}</label>
                <select 
                  value={formData.status} 
                  onChange={(e) => setFormData({...formData, status: e.target.value})}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm appearance-none"
                >
                  {STATUS_OPTIONS.map(s => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-8">
              <Button 
                variant="ghost" 
                onClick={() => { setShowForm(false); setError(null); }} 
                className="border border-[#DDD6CC]"
                disabled={submitting}
              >
                {page.addDialog.cancel}
              </Button>
              <Button 
                onClick={handleSave}
                disabled={submitting}
              >
                {submitting ? crud.saving : page.addDialog.save}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

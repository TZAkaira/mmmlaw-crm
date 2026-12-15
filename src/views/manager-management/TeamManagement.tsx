import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {
  Search,
  Users,
  Mail,
  Phone,
  MapPin,
  ChevronRight,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getCurrentLanguage } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';

interface TeamEmployee {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  jobTitle: string;
  department: string;
  isActive: boolean;
  status: 'active' | 'inactive';
  joinDate: string;
  productivity: number;
  tasksCompleted: number;
  tasksTotal: number;
  isAutoCreated: boolean;
  teamId: string | null;
}

export function TeamManagement() {
  const navigate = useNavigate();
  const isArabic = getCurrentLanguage() === 'ar';
  const { get } = useApi();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRole, setFilterRole] = useState("all");

  const {
    data: allEmployees,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['manager-team-employees-page'],
    queryFn: async () => {
      const response = await get<{ data?: TeamEmployee[] }>('/managers/me/employees');
      return response?.data || [];
    },
    staleTime: 2 * 60 * 1000,
  });

  const employees = allEmployees || [];

  // Filter employees
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const roleLabel = emp.jobTitle || (isArabic ? 'غير محدد' : 'Unassigned');
      const normalizedQuery = searchQuery.toLowerCase();
      const matchesSearch =
        emp.name.toLowerCase().includes(normalizedQuery) ||
        emp.email.toLowerCase().includes(normalizedQuery) ||
        roleLabel.toLowerCase().includes(normalizedQuery) ||
        (emp.department || '').toLowerCase().includes(normalizedQuery);

      const matchesRole = filterRole === 'all' ? true : roleLabel === filterRole;
      return matchesSearch && matchesRole;
    });
  }, [employees, filterRole, isArabic, searchQuery]);

  const uniqueRoles = useMemo(() => {
    const roleSet = new Set(
      employees.map((emp) => emp.jobTitle || (isArabic ? 'غير محدد' : 'Unassigned'))
    );
    return ['all', ...Array.from(roleSet)];
  }, [employees, isArabic]);

  const totalEmployees = employees.length;
  const activeEmployees = employees.filter((emp) => emp.isActive).length;
  const avgProductivity =
    totalEmployees > 0
      ? Math.round(
          employees.reduce((sum, emp) => sum + (Number.isFinite(emp.productivity) ? emp.productivity : 0), 0) /
            totalEmployees
        )
      : 0;

  const getStatusColor = (status: string) => {
    return status === 'active' ? '#2E7D5B' : '#6F6F6F';
  };

  const getProductivityColor = (productivity: number) => {
    if (productivity >= 90) return '#2E7D5B';
    if (productivity >= 70) return '#C6A85E';
    return '#C04B4B';
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <Loader2 className="w-10 h-10 animate-spin text-[#C6A85E] mx-auto mb-4" />
        <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
          {isArabic ? 'جاري تحميل أعضاء الفريق...' : 'Loading team members...'}
        </p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#C04B4B]/20">
        <AlertCircle className="w-10 h-10 text-[#C04B4B] mx-auto mb-4" />
        <p className="text-[#C04B4B]" style={{ fontSize: '16px' }}>
          {isArabic ? 'تعذر تحميل بيانات الفريق' : 'Failed to load team data'}
        </p>
        <button
          onClick={() => refetch()}
          className="mt-4 px-4 py-2 rounded-lg bg-[#C6A85E] text-white hover:bg-[#D4B76A] transition-colors"
        >
          {isArabic ? 'إعادة المحاولة' : 'Retry'}
        </button>
      </div>
    );
  }

  const hasTeamMembers = employees.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-[#1C1C1C] mb-1">{isArabic ? 'إدارة الفريق' : 'Team Management'}</h1>
        <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
          {isArabic ? 'عرض وإدارة جميع أعضاء فريقك' : 'View and manage all your team members'}
        </p>
      </div>

      {/* Search and Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]" />
          <input
            type="text"
            placeholder={isArabic ? 'ابحث عن الموظفين...' : 'Search employees...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-3 bg-white border border-[#DDD6CC]/50 rounded-xl focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E]/20 transition-colors"
            style={{ fontSize: '14px' }}
          />
        </div>
        
        <select
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value)}
          className="px-4 py-3 bg-white border border-[#DDD6CC]/50 rounded-xl focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E]/20 transition-colors flex items-center gap-2"
          style={{ fontSize: '14px' }}
        >
          {uniqueRoles.map((role) => (
            <option key={role} value={role}>
              {role === 'all' ? (isArabic ? 'جميع الأدوار' : 'All Roles') : role}
            </option>
          ))}
        </select>
      </div>

      {/* Employee List */}
      <div className="space-y-3">
        {hasTeamMembers && filteredEmployees.length > 0 ? (
          filteredEmployees.map((employee) => (
            <div
              key={employee.id}
              className="bg-white rounded-2xl p-5 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 hover:shadow-[0px_12px_32px_rgba(0,0,0,0.08)] transition-all duration-300 cursor-pointer"
              onClick={() => navigate(`/manager/team/${employee.id}`)}
            >
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {/* Avatar and Basic Info */}
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-12 h-12 bg-[#C6A85E]/15 rounded-full flex items-center justify-center flex-shrink-0">
                    <span className="text-[#C6A85E] font-bold">{employee.name.charAt(0)}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[#1C1C1C] font-semibold">{employee.name}</h3>
                      <span
                        className="px-2 py-1 rounded-full text-white text-xs font-medium"
                        style={{
                          backgroundColor: getStatusColor(employee.status),
                          opacity: 0.8,
                        }}
                      >
                        {employee.status === 'active' ? (isArabic ? 'نشط' : 'Active') : (isArabic ? 'غير نشط' : 'Inactive')}
                      </span>
                    </div>
                    <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
                      {employee.jobTitle || (isArabic ? 'غير محدد' : 'Unassigned')}
                    </p>
                  </div>
                </div>

                {/* Contact Info */}
                <div className="hidden lg:grid grid-cols-3 gap-4 flex-shrink-0">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#C6A85E] flex-shrink-0" />
                    <p className="text-[#6F6F6F] truncate" style={{ fontSize: '13px' }}>
                      {employee.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-[#C6A85E] flex-shrink-0" />
                    <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
                      {employee.phone || (isArabic ? 'غير متوفر' : 'Not provided')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#C6A85E] flex-shrink-0" />
                    <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
                      {employee.department || (isArabic ? 'غير محدد' : 'Unassigned')}
                    </p>
                  </div>
                </div>

                {/* Productivity */}
                <div className="flex items-center gap-6 flex-shrink-0">
                  <div className="text-center">
                    <p
                      className="font-bold"
                      style={{ fontSize: '18px', color: getProductivityColor(employee.productivity) }}
                    >
                      {employee.productivity}%
                    </p>
                    <p className="text-[#6F6F6F]" style={{ fontSize: '12px' }}>
                      {isArabic ? 'إنتاجية' : 'Productivity'}
                    </p>
                    <p className="text-[#9A9A9A]" style={{ fontSize: '11px' }}>
                      {employee.tasksCompleted}/{employee.tasksTotal} {isArabic ? 'مهام' : 'tasks'}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#C6A85E] flex-shrink-0" />
                </div>
              </div>

              {/* Mobile Contact Info */}
              <div className="lg:hidden mt-4 pt-4 border-t border-[#DDD6CC]/30 grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#C6A85E] flex-shrink-0" />
                  <p className="text-[#6F6F6F] truncate" style={{ fontSize: '12px' }}>
                    {employee.email}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#C6A85E] flex-shrink-0" />
                  <p className="text-[#6F6F6F]" style={{ fontSize: '12px' }}>
                    {employee.phone || (isArabic ? 'غير متوفر' : 'Not provided')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#C6A85E] flex-shrink-0" />
                  <p className="text-[#6F6F6F]" style={{ fontSize: '12px' }}>
                    {employee.department || (isArabic ? 'غير محدد' : 'Unassigned')}
                  </p>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
            <Users className="w-12 h-12 text-[#DDD6CC] mx-auto mb-3" />
            <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
              {hasTeamMembers
                ? (isArabic ? 'لم يتم العثور على موظفين' : 'No employees found')
                : (isArabic ? 'لا يوجد أعضاء فريق حتى الآن' : 'No team members yet')}
            </p>
            <p className="text-[#999] mt-1" style={{ fontSize: '13px' }}>
              {hasTeamMembers
                ? (isArabic ? 'حاول تغيير معايير البحث' : 'Try adjusting your search criteria')
                : (isArabic ? 'قم بإضافة موظفين لفريقك لعرضهم هنا' : 'Add employees to your team to see them here')}
            </p>
          </div>
        )}
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
            {isArabic ? 'إجمالي الموظفين' : 'Total Employees'}
          </p>
          <p className="text-[#1C1C1C] mt-2" style={{ fontSize: '24px', fontWeight: 700 }}>
            {totalEmployees}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
            {isArabic ? 'الموظفون النشطون' : 'Active Employees'}
          </p>
          <p className="text-[#1C1C1C] mt-2" style={{ fontSize: '24px', fontWeight: 700 }}>
            {activeEmployees}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
            {isArabic ? 'متوسط الإنتاجية' : 'Avg Productivity'}
          </p>
          <p className="text-[#1C1C1C] mt-2" style={{ fontSize: '24px', fontWeight: 700 }}>
            {avgProductivity}%
          </p>
        </div>
      </div>
    </div>
  );
}

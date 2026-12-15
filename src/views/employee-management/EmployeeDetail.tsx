import { tr } from '@/shared/copy';
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Mail, Phone, Calendar, User, Clock } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Card, Button, Badge } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { useAuth } from '@/hooks/useAuth';
import { employeeAPI, type EmployeeProfileResponse } from '@/services/api';
import { formatDisplayId } from '@/shared/lib/idHelpers';
import { enumLabel } from '@/shared/lib/enumLabel';

export const EmployeeDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const page = copy.admin.employeeDetailPage;
  // Neutral scaffold shown only while the live profile is loading — no fabricated identities.
  const emptyProfile = { name: '—', jobTitle: '—', department: '—', email: '—', phone: '—', manager: '—', status: 'active' as const, joinDate: '—' };
  const [employeeProfile, setEmployeeProfile] = useState<EmployeeProfileResponse | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const { get } = useApi();

  // Real productivity (server-side computed) + real assigned tasks — replaces the
  // old hardcoded 24/18/75% and static demo lists.
  const { data: prodResp } = useQuery({
    queryKey: ['employee-productivity', id],
    queryFn: () => get<{ data: { total: number; completed: number; inProgress: number; overdue: number; completionRate: number; weekly: Array<{ name: string; created: number; completed: number }> } }>(`/employees/${id}/productivity`),
    enabled: !!id,
  });
  const prod = prodResp?.data;
  const { data: tasksResp } = useQuery({
    queryKey: ['employee-tasks', id],
    queryFn: () => get<{ data: any[] }>(`/tasks?assigneeId=${id}`),
    enabled: !!id,
  });
  const assignedTasks = (tasksResp?.data || []).slice(0, 6);
  const totalTasks = prod?.total ?? 0;
  const completedTasks = prod?.completed ?? 0;
  const completionRate = prod?.completionRate ?? 0;
  const BackIcon = copy.direction === 'ltr' ? ArrowLeft : ArrowRight;
  const locale = copy.direction === 'rtl' ? 'ar-SA' : 'en-US';

  useEffect(() => {
    if (!id || !token) {
      return;
    }

    let isActive = true;

    const loadEmployeeProfile = async () => {
      setIsProfileLoading(true);
      setProfileError(null);

      try {
        const liveEmployee = await employeeAPI.fetchById(id, token);

        if (isActive) {
          setEmployeeProfile(liveEmployee);
        }
      } catch (error) {
        if (isActive) {
          setProfileError(error instanceof Error ? error.message : tr('Failed to load live employee profile.', 'تعذّر تحميل ملف الموظف.'));
        }
      } finally {
        if (isActive) {
          setIsProfileLoading(false);
        }
      }
    };

    void loadEmployeeProfile();

    return () => {
      isActive = false;
    };
  }, [id, token]);

  const formatJoinDate = (value?: string) => {
    if (!value) {
      return emptyProfile.joinDate;
    }

    const parsedDate = new Date(value);
    if (Number.isNaN(parsedDate.getTime())) {
      return emptyProfile.joinDate;
    }

    return parsedDate.toLocaleDateString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const employeeStatus = employeeProfile
    ? (employeeProfile.isActive ? 'active' : 'suspended')
    : emptyProfile.status;

  const employee = {
    ...emptyProfile,
    name: employeeProfile?.fullName ?? emptyProfile.name,
    jobTitle: employeeProfile?.jobTitle ?? emptyProfile.jobTitle,
    department: employeeProfile?.department ?? emptyProfile.department,
    email: employeeProfile?.email ?? emptyProfile.email,
    phone: employeeProfile?.phone || emptyProfile.phone,
    manager: employeeProfile?.managerName || emptyProfile.manager || tr('Unassigned', 'غير معيّن'),
    status: employeeStatus,
    joinDate: formatJoinDate(employeeProfile?.createdAt),
  };
  const employeeIdLabel = formatDisplayId(employeeProfile?.id ?? id ?? "", {
    prefix: 'EMP',
  });

  return (
    <div className="p-8 space-y-8">
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate('/dashboard/employees')}
          className="w-10 h-10 rounded-xl bg-white border border-[#DDD6CC] flex items-center justify-center hover:bg-[#F4EFE9] transition-colors"
        >
          <BackIcon className="w-5 h-5 text-[#6F6F6F]" />
        </button>
        <div className="flex items-center gap-4 flex-1">
          <div className="w-14 h-14 rounded-2xl bg-[#0F3B2E] text-white flex items-center justify-center text-xl font-bold">
            {employee.name.charAt(0)}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#1C1C1C]">{employee.name}</h1>
            <p className="text-[#6F6F6F] text-sm">
              {employee.jobTitle} · {employee.department}
            </p>
          </div>
        </div>
        <Badge variant={employeeStatus === 'active' ? 'success' : employeeStatus === 'on-leave' ? 'warning' : 'error'}>
          {page.statusLabels[employeeStatus]}
        </Badge>
      </div>

      {(isProfileLoading || profileError) && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            profileError
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-[#DDD6CC] bg-white text-[#6F6F6F]'
          }`}
        >
          {profileError
            ? `${profileError} Showing the last known profile fields until the live profile is available.`
            : 'Live profile data is loading…'}
        </div>
      )}

      <Card className="p-6">
        <h3 className="text-lg font-bold text-[#1C1C1C] mb-6">{page.sections.personalInformation}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex items-center gap-3 p-4 rounded-xl bg-[#F4EFE9]/50">
            <div className="w-10 h-10 rounded-xl bg-[#0F3B2E]/10 flex items-center justify-center">
              <Mail className="w-5 h-5 text-[#0F3B2E]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[#6F6F6F]">{page.personalInfoLabels.email}</p>
              <p className="text-sm font-medium text-[#1C1C1C] truncate" dir="ltr">{employee.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 rounded-xl bg-[#F4EFE9]/50">
            <div className="w-10 h-10 rounded-xl bg-[#0F3B2E]/10 flex items-center justify-center">
              <Phone className="w-5 h-5 text-[#0F3B2E]" />
            </div>
            <div>
              <p className="text-xs text-[#6F6F6F]">{page.personalInfoLabels.mobile}</p>
              <p className="text-sm font-medium text-[#1C1C1C]" dir="ltr">{employee.phone}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 rounded-xl bg-[#F4EFE9]/50">
            <div className="w-10 h-10 rounded-xl bg-[#0F3B2E]/10 flex items-center justify-center">
              <Calendar className="w-5 h-5 text-[#0F3B2E]" />
            </div>
            <div>
              <p className="text-xs text-[#6F6F6F]">{page.personalInfoLabels.joinDate}</p>
              <p className="text-sm font-medium text-[#1C1C1C]">{employee.joinDate}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 rounded-xl bg-[#F4EFE9]/50">
            <div className="w-10 h-10 rounded-xl bg-[#0F3B2E]/10 flex items-center justify-center">
              <User className="w-5 h-5 text-[#0F3B2E]" />
            </div>
            <div>
              <p className="text-xs text-[#6F6F6F]">{page.personalInfoLabels.directManager}</p>
              <p className="text-sm font-medium text-[#1C1C1C]">{employee.manager}</p>
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="text-lg font-bold text-[#1C1C1C] mb-6">{page.sections.jobInformation}</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 bg-[#0F3B2E] rounded-2xl text-white">
            <p className="text-white/70 text-sm mb-2">{page.jobInfoLabels.jobTitle}</p>
            <p className="text-xl font-bold">{employee.jobTitle}</p>
          </div>
          <div className="p-5 bg-[#F4EFE9] rounded-2xl">
            <p className="text-[#6F6F6F] text-sm mb-2">{page.jobInfoLabels.department}</p>
            <p className="text-xl font-bold text-[#1C1C1C]">{employee.department}</p>
          </div>
          <div className="p-5 bg-[#F4EFE9] rounded-2xl">
            <p className="text-[#6F6F6F] text-sm mb-2">{page.jobInfoLabels.employeeId}</p>
            <p className="text-xl font-bold text-[#C6A85E]">{employeeIdLabel}</p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-[#1C1C1C]">{page.sections.assignedTasks}</h3>
            <Button variant="ghost" className="h-8 text-sm" onClick={() => navigate('/dashboard/tasks')}>
              {page.viewAll}
            </Button>
          </div>
          <div className="space-y-3">
            {assignedTasks.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#9A9A9A]">
                {copy.direction === 'rtl' ? 'لا توجد مهام مسندة بعد.' : 'No tasks assigned yet.'}
              </div>
            ) : (
              assignedTasks.map((task: any) => {
                const pr = String(task.priority || '').toUpperCase();
                const st = String(task.status || '').toUpperCase();
                return (
                  <div key={task.id} className="flex items-center justify-between p-4 rounded-xl bg-[#F4EFE9]/30 border border-[#F4EFE9] hover:border-[#C6A85E]/30 transition-colors">
                    <div>
                      <p className="text-sm font-medium text-[#1C1C1C]">{task.title}</p>
                      <p className="text-xs text-[#6F6F6F] mt-1">
                        {formatDisplayId(task.id, { prefix: 'TASK' })} · {page.taskDeadlinePrefix}: {task.dueDate ? new Date(task.dueDate).toLocaleDateString(locale) : '-'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={pr === 'HIGH' || pr === 'URGENT' ? 'error' : pr === 'MEDIUM' ? 'warning' : 'neutral'}>
                        {enumLabel('priority', pr)}
                      </Badge>
                      <Badge variant={st === 'COMPLETED' ? 'success' : st === 'IN_PROGRESS' ? 'warning' : 'neutral'}>
                        {enumLabel('taskStatus', st)}
                      </Badge>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-bold text-[#1C1C1C] mb-6">{page.sections.productivityOverview}</h3>
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="text-center p-4 bg-[#F4EFE9] rounded-xl">
              <p className="text-2xl font-bold text-[#0F3B2E]">{totalTasks}</p>
              <p className="text-xs text-[#6F6F6F] mt-1">{page.productivitySummary.assigned}</p>
            </div>
            <div className="text-center p-4 bg-[#F4EFE9] rounded-xl">
              <p className="text-2xl font-bold text-[#2E7D5B]">{completedTasks}</p>
              <p className="text-xs text-[#6F6F6F] mt-1">{page.productivitySummary.completed}</p>
            </div>
            <div className="text-center p-4 bg-[#F4EFE9] rounded-xl">
              <p className="text-2xl font-bold text-[#C6A85E]">{completionRate}%</p>
              <p className="text-xs text-[#6F6F6F] mt-1">{page.productivitySummary.rate}</p>
            </div>
          </div>
          <div className="h-[200px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={prod?.weekly ?? []} barSize={32}>
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                <Bar dataKey="completed" radius={[6, 6, 0, 0]} fill="#0F3B2E" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="p-6 border-b border-[#F4EFE9] flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#1C1C1C]">{page.sections.attendanceRecord}</h3>
          <Badge variant="neutral">{copy.direction === 'rtl' ? 'قريباً' : 'Coming soon'}</Badge>
        </div>
        <div className="p-10 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#F4EFE9] flex items-center justify-center">
            <Clock className="w-6 h-6 text-[#6F6F6F]" />
          </div>
          <p className="text-sm font-medium text-[#1C1C1C]">
            {copy.direction === 'rtl' ? 'وحدة الحضور قيد التطوير' : 'Attendance module is under development'}
          </p>
          <p className="text-xs text-[#9A9A9A] max-w-sm">
            {copy.direction === 'rtl'
              ? 'سيتم عرض سجلات تسجيل الدخول والخروج هنا بمجرد تفعيل وحدة الحضور.'
              : 'Check-in / check-out records will appear here once the attendance module is enabled.'}
          </p>
        </div>
      </Card>
    </div>
  );
};

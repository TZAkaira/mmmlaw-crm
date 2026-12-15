import { tr } from '@/shared/copy';
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Mail, Phone, Building2, Users, Briefcase } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Card, Badge } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { useAuth } from '@/hooks/useAuth';
import { managerAPI, type ManagerProfileResponse } from '@/services/api';
import { formatDisplayId } from '@/shared/lib/idHelpers';
import { enumLabel } from '@/shared/lib/enumLabel';

type ManagerOverview = {
  team: Array<{ id: string; name: string; jobTitle: string; status: 'active' | 'inactive' }>;
  performance: { assigned: number; completed: number; completionRate: number; weekly: Array<{ name: string; tasks: number }> };
  tasks: Array<{ id: string; title: string; assigneeName: string; status: string }>;
  cases: Array<{ id: string; caseNumber: string; title: string; court: string; status: string; employeeName: string }>;
};

export const ManagerDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const page = copy.admin.managerDetailPage;
  // Neutral scaffold shown only while the live profile is loading — no fabricated identities.
  const emptyProfile = { name: '—', department: '—', email: '—', phone: '—', status: 'active' as const };
  const [managerProfile, setManagerProfile] = useState<ManagerProfileResponse | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const BackIcon = copy.direction === 'ltr' ? ArrowLeft : ArrowRight;
  const isRtl = copy.direction === 'rtl';
  const { get } = useApi();

  // Server-side computed overview — team, performance, tasks, supervised cases.
  const { data: overviewResp } = useQuery({
    queryKey: ['manager-overview', id],
    queryFn: () => get<{ data: ManagerOverview }>(`/managers/${id}/overview`),
    enabled: !!id,
  });
  const overview = overviewResp?.data;
  const team = overview?.team ?? [];
  const tasksAssigned = overview?.tasks ?? [];
  const casesSupervised = overview?.cases ?? [];
  const perf = overview?.performance;

  useEffect(() => {
    if (!id || !token) {
      return;
    }

    let isActive = true;

    const loadManagerProfile = async () => {
      setIsProfileLoading(true);
      setProfileError(null);

      try {
        const liveManager = await managerAPI.fetchById(id, token);

        if (isActive) {
          setManagerProfile(liveManager);
        }
      } catch (error) {
        if (isActive) {
          setProfileError(error instanceof Error ? error.message : tr('Failed to load live manager profile.', 'تعذّر تحميل ملف المدير.'));
        }
      } finally {
        if (isActive) {
          setIsProfileLoading(false);
        }
      }
    };

    void loadManagerProfile();

    return () => {
      isActive = false;
    };
  }, [id, token]);

  const managerStatus = managerProfile
    ? (managerProfile.isActive ? 'active' : 'inactive')
    : emptyProfile.status;
  const manager = {
    ...emptyProfile,
    name: managerProfile?.fullName ?? emptyProfile.name,
    department: managerProfile?.department ?? emptyProfile.department,
    email: managerProfile?.email ?? emptyProfile.email,
    phone: managerProfile?.phone || emptyProfile.phone,
    status: managerStatus,
  };
  const managerIdLabel = formatDisplayId(managerProfile?.id ?? id ?? "", {
    prefix: 'MGR',
  });
  const teamSize = overview?.team.length ?? managerProfile?.teamSize ?? 0;

  return (
    <div className="p-8 space-y-8">
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate('/dashboard/managers')}
          className="w-10 h-10 rounded-xl bg-white border border-[#DDD6CC] flex items-center justify-center hover:bg-[#F4EFE9] transition-colors"
        >
          <BackIcon className="w-5 h-5 text-[#6F6F6F]" />
        </button>
        <div className="flex items-center gap-4 flex-1">
          <div className="w-14 h-14 rounded-2xl bg-[#C6A85E] text-[#0F3B2E] flex items-center justify-center text-xl font-bold">
            {manager.name.charAt(0)}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#1C1C1C]">{manager.name}</h1>
            <p className="text-[#6F6F6F] text-sm">
              {manager.department} · {managerIdLabel}
            </p>
          </div>
        </div>
        <Badge variant={managerStatus === 'active' ? 'success' : 'warning'}>
          {page.statusLabels[managerStatus]}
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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { icon: Mail, label: page.infoCards.email, value: manager.email, dir: 'ltr' },
          { icon: Phone, label: page.infoCards.mobile, value: manager.phone, dir: 'ltr' },
          { icon: Building2, label: page.infoCards.department, value: manager.department },
          {
            icon: Users,
            label: page.infoCards.employeeCount,
            value: `${teamSize} ${page.infoCards.employeeCountSuffix}`,
          },
        ].map((info) => (
          <Card key={info.label} className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F3B2E]/10 flex items-center justify-center">
              <info.icon className="w-5 h-5 text-[#0F3B2E]" strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[#6F6F6F]">{info.label}</p>
              <p className="text-sm font-medium text-[#1C1C1C] truncate" dir={info.dir as React.HTMLAttributes<HTMLParagraphElement>['dir']}>
                {info.value}
              </p>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h3 className="text-lg font-bold text-[#1C1C1C] mb-5">{page.sections.employeesUnder}</h3>
          <div className="space-y-3">
            {team.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#9A9A9A]">
                {isRtl ? 'لا يوجد موظفون في هذا الفريق بعد.' : 'No employees in this team yet.'}
              </div>
            ) : (
              team.map((employee) => (
                <div
                  key={employee.id}
                  className="flex items-center justify-between p-4 rounded-xl bg-[#F4EFE9]/30 border border-[#F4EFE9] hover:border-[#C6A85E]/30 transition-colors cursor-pointer"
                  onClick={() => navigate(`/dashboard/employees/${employee.id}`)}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#0F3B2E] text-white flex items-center justify-center text-xs font-bold">
                      {employee.name.charAt(0)}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[#1C1C1C]">{employee.name}</p>
                      <p className="text-xs text-[#6F6F6F]">{employee.jobTitle}</p>
                    </div>
                  </div>
                  <Badge variant={employee.status === 'active' ? 'success' : 'warning'}>
                    {page.statusLabels[employee.status]}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-bold text-[#1C1C1C] mb-5">{page.sections.performance}</h3>
          <div className="grid grid-cols-3 gap-3 mb-5">
            <div className="text-center p-3 bg-[#F4EFE9] rounded-xl">
              <p className="text-xl font-bold text-[#0F3B2E]">{perf?.assigned ?? 0}</p>
              <p className="text-[10px] text-[#6F6F6F] mt-1">{page.performanceStats.assigned}</p>
            </div>
            <div className="text-center p-3 bg-[#F4EFE9] rounded-xl">
              <p className="text-xl font-bold text-[#2E7D5B]">{perf?.completed ?? 0}</p>
              <p className="text-[10px] text-[#6F6F6F] mt-1">{page.performanceStats.completed}</p>
            </div>
            <div className="text-center p-3 bg-[#F4EFE9] rounded-xl">
              <p className="text-xl font-bold text-[#C6A85E]">{perf?.completionRate ?? 0}%</p>
              <p className="text-[10px] text-[#6F6F6F] mt-1">{page.performanceStats.rate}</p>
            </div>
          </div>
          <div className="h-[180px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={perf?.weekly ?? []} barSize={28}>
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 10 }} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                <Bar dataKey="tasks" radius={[6, 6, 0, 0]} fill="#0F3B2E" name={page.chartSeriesLabel} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h3 className="text-lg font-bold text-[#1C1C1C] mb-5">{page.sections.tasksAssigned}</h3>
          <div className="space-y-3">
            {tasksAssigned.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#9A9A9A]">
                {isRtl ? 'لا توجد مهام مسندة للفريق بعد.' : 'No tasks assigned to this team yet.'}
              </div>
            ) : (
              tasksAssigned.map((task) => {
                const st = String(task.status || '').toUpperCase();
                return (
                  <div key={task.id} className="flex items-center justify-between p-4 rounded-xl bg-[#F4EFE9]/30 border border-[#F4EFE9]">
                    <div>
                      <p className="text-sm font-medium text-[#1C1C1C]">{task.title}</p>
                      <p className="text-xs text-[#6F6F6F]">
                        {formatDisplayId(task.id, { prefix: 'TASK' })} · {task.assigneeName}
                      </p>
                    </div>
                    <Badge variant={st === 'COMPLETED' ? 'success' : st === 'IN_PROGRESS' ? 'warning' : 'neutral'}>
                      {enumLabel('taskStatus', st)}
                    </Badge>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-bold text-[#1C1C1C] mb-5">{page.sections.casesSupervised}</h3>
          <div className="space-y-3">
            {casesSupervised.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#9A9A9A]">
                {isRtl ? 'لا توجد قضايا خاضعة للإشراف بعد.' : 'No supervised cases yet.'}
              </div>
            ) : (
              casesSupervised.map((caseItem) => {
                const st = String(caseItem.status || '').toUpperCase();
                return (
                  <div
                    key={caseItem.id}
                    className="flex items-center justify-between p-4 rounded-xl bg-[#F4EFE9]/30 border border-[#F4EFE9] hover:border-[#C6A85E]/30 transition-colors cursor-pointer"
                    onClick={() => navigate(`/dashboard/cases/${caseItem.id}`)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#C6A85E]/10 flex items-center justify-center">
                        <Briefcase className="w-4 h-4 text-[#C6A85E]" strokeWidth={1.5} />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-[#0F3B2E]">
                          {page.casePrefix} {caseItem.caseNumber || formatDisplayId(caseItem.id, { prefix: 'CASE' })}
                        </p>
                        <p className="text-xs text-[#6F6F6F]">
                          {caseItem.court}{caseItem.employeeName ? ` · ${caseItem.employeeName}` : ''}
                        </p>
                      </div>
                    </div>
                    <Badge variant={st === 'ACTIVE' || st === 'OPEN' ? 'success' : st === 'UNDER_REVIEW' || st === 'IN_PROGRESS' ? 'warning' : 'neutral'}>
                      {enumLabel('caseStatus', st)}
                    </Badge>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

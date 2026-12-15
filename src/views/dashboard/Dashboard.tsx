import { useMemo, type ElementType } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, BarChart, Bar,
} from 'recharts';
import {
  ArrowUpRight, ArrowDownRight, UserCog, Users, Briefcase, ClipboardList, CheckCircle2, Wifi,
  Clock, AlertTriangle, LogIn, FileUp, RefreshCw, FileText, Eye, XCircle, Loader2,
} from 'lucide-react';
import { Card, Button } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { useDocuments, useChangeDocumentStatusMutation } from '@/controllers/documentController';
import { enumLabel } from '@/shared/lib/enumLabel';

const activityColors: Record<string, string> = {
  login: '#0F3B2E',
  task: '#C6A85E',
  case: '#2E7D5B',
  document: '#123F35',
  overdue: '#C04B4B',
};

interface DashboardApiPayload {
  kpis: {
    totalManagers: number;
    totalEmployees: number;
    activeCases: number;
    activeTasks: number;
    tasksCompletedToday: number;
    employeesOnline: number;
    trends: {
      totalManagers: number;
      totalEmployees: number;
      activeCases: number;
      activeTasks: number;
      tasksCompletedToday: number;
      employeesOnline: number;
    };
  };
  dailyTasks: Array<{ name: string; created: number; completed: number }>;
  weeklyProductivity: Array<{ name: string; rate: number }>;
  casesDistribution: {
    active: number;
    underReview: number;
    closed: number;
    delayed: number;
  };
  recentActivity: Array<{
    text: string;
    time: string;
    type: 'login' | 'task' | 'case' | 'document' | 'overdue';
  }>;
}

interface DashboardApiResponse {
  data: DashboardApiPayload;
}

function formatSignedTrend(delta: number): string {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `${delta}`;
  return '0';
}

export const Dashboard = () => {
  const navigate = useNavigate();
  const dashboard = copy.admin.dashboard;
  const isArabic = copy.direction === 'rtl';
  const { get } = useApi();
  const kpiIcons = [UserCog, Users, Briefcase, ClipboardList, CheckCircle2, Wifi];
  const activityIcons: Record<string, ElementType> = {
    login: LogIn,
    task: ClipboardList,
    case: RefreshCw,
    document: FileUp,
    overdue: AlertTriangle,
  };

  const { data: response, isLoading, error } = useQuery({
    queryKey: ['admin-dashboard-overview'],
    queryFn: async () => get<DashboardApiResponse>('/admin/dashboard'),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const { data: pendingDocsResponse } = useDocuments({ status: 'PENDING_REVIEW', limit: 5 });
  const statusMutation = useChangeDocumentStatusMutation();
  const pendingDocs = pendingDocsResponse?.data?.documents || [];

  const apiDashboard = response?.data;

  const kpis = useMemo(() => {
    if (!apiDashboard) return [];

    const values = [
      apiDashboard.kpis.totalManagers,
      apiDashboard.kpis.totalEmployees,
      apiDashboard.kpis.activeCases,
      apiDashboard.kpis.activeTasks,
      apiDashboard.kpis.tasksCompletedToday,
      apiDashboard.kpis.employeesOnline,
    ];

    const trends = [
      apiDashboard.kpis.trends.totalManagers,
      apiDashboard.kpis.trends.totalEmployees,
      apiDashboard.kpis.trends.activeCases,
      apiDashboard.kpis.trends.activeTasks,
      apiDashboard.kpis.trends.tasksCompletedToday,
      apiDashboard.kpis.trends.employeesOnline,
    ];

    return dashboard.kpis.map((kpi, index) => {
      const trend = trends[index] ?? 0;

      return {
        ...kpi,
        value: String(values[index] ?? 0),
        trend: formatSignedTrend(trend),
        isPositive: trend >= 0,
      };
    });
  }, [apiDashboard, dashboard.kpis]);

  const dailyTasks = apiDashboard?.dailyTasks ?? [];

  const weeklyProductivity = apiDashboard?.weeklyProductivity ?? [];

  const casesDistribution = useMemo(() => {
    if (!apiDashboard) return [];

    const values = apiDashboard.casesDistribution;

    return [
      {
        ...dashboard.casesDistribution[0],
        value: values.active,
      },
      {
        ...dashboard.casesDistribution[1],
        value: values.underReview,
      },
      {
        ...dashboard.casesDistribution[2],
        value: values.closed,
      },
      {
        ...dashboard.casesDistribution[3],
        value: values.delayed,
      },
    ];
  }, [apiDashboard, dashboard.casesDistribution]);

  const totalCases = casesDistribution.reduce(
    (sum, item) => sum + (item.value || 0),
    0
  );

  const recentActivity = apiDashboard?.recentActivity ?? [];

  return (
    <div className="p-8 space-y-8">
      {isLoading && (
        <Card className="p-4 text-sm text-[#6F6F6F]">
          {isArabic ? 'جاري تحميل بيانات لوحة التحكم...' : 'Loading dashboard data...'}
        </Card>
      )}

      {error && (
        <Card className="p-4 text-sm text-[#C04B4B]">
          {isArabic
            ? 'تعذر تحميل بيانات لوحة التحكم من قاعدة البيانات.'
            : 'Failed to load dashboard data from the database.'}
        </Card>
      )}

      {!isLoading && !error && !apiDashboard && (
        <Card className="p-4 text-sm text-[#6F6F6F]">
          {isArabic ? 'لا توجد بيانات متاحة للوحة التحكم.' : 'No dashboard data available.'}
        </Card>
      )}

      {/* KPI Section — 6 cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-5">
        {kpis.map((kpi, index) => {
          const Icon = kpiIcons[index];
          return (
          <Card key={index} className="p-5 hover:shadow-lg transition-shadow duration-300">
            <div className="flex justify-between items-start mb-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${kpi.color}10` }}>
                <Icon className="w-5 h-5" style={{ color: kpi.color }} strokeWidth={1.5} />
              </div>
              <div className={`flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full ${kpi.isPositive ? 'bg-[#2E7D5B]/10 text-[#2E7D5B]' : 'bg-[#C04B4B]/10 text-[#C04B4B]'}`}>
                <span>{kpi.trend}</span>
                {kpi.isPositive ? <ArrowUpRight className="w-2.5 h-2.5" /> : <ArrowDownRight className="w-2.5 h-2.5" />}
              </div>
            </div>
            <h3 className="text-[#6F6F6F] text-xs mb-1">{kpi.label}</h3>
            <p className="text-2xl font-bold text-[#1C1C1C]">{kpi.value}</p>
          </Card>
        )})}
      </div>

      {/* Charts Row 1: Daily Tasks + Weekly Productivity + Cases Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Daily Tasks Activity */}
        <Card className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-[#1C1C1C]">{dashboard.cards.dailyTasksTitle}</h3>
            <button onClick={() => navigate('/dashboard/tasks')} className="text-xs text-[#C6A85E] hover:text-[#D4B76A] transition-colors flex items-center gap-1">
              {dashboard.cards.detailsCta} <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
          <div className="h-[240px]" dir="ltr" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyTasks} barSize={14} barGap={2}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 10 }} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: 12 }} />
                <Bar dataKey="created" fill="#E8E1D8" radius={[4, 4, 0, 0]} name={dashboard.cards.createdLabel} />
                <Bar dataKey="completed" fill="#0F3B2E" radius={[4, 4, 0, 0]} name={dashboard.cards.completedLabel} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-center gap-5 mt-3">
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-[#E8E1D8]" /><span className="text-[10px] text-[#6F6F6F]">{dashboard.cards.createdLabel}</span></div>
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-[#0F3B2E]" /><span className="text-[10px] text-[#6F6F6F]">{dashboard.cards.completedLabel}</span></div>
          </div>
        </Card>

        {/* Weekly Productivity */}
        <Card className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-[#1C1C1C]">{dashboard.cards.weeklyProductivityTitle}</h3>
            <button onClick={() => navigate('/dashboard/productivity')} className="text-xs text-[#C6A85E] hover:text-[#D4B76A] transition-colors flex items-center gap-1">
              {dashboard.cards.detailsCta} <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
          <div className="h-[240px]" dir="ltr" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklyProductivity}>
                <defs>
                  <linearGradient id="colorWeekly" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C6A85E" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#C6A85E" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 10 }} domain={[0, 100]} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: 12 }} />
                <Area type="monotone" dataKey="rate" stroke="#C6A85E" strokeWidth={3} fillOpacity={1} fill="url(#colorWeekly)"
                  dot={{ r: 4, fill: '#C6A85E', strokeWidth: 0 }} activeDot={{ r: 6, fill: '#C6A85E', strokeWidth: 0 }} name={dashboard.cards.completionRateLabel} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Cases Distribution */}
        <Card className="p-6">
          <h3 className="text-lg font-bold text-[#1C1C1C] mb-6">{dashboard.cards.caseDistributionTitle}</h3>
          <div className="h-[200px] relative" dir="ltr" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={casesDistribution} innerRadius={55} outerRadius={80} paddingAngle={4} dataKey="value">
                  {casesDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-bold text-[#1C1C1C]">{totalCases}</span>
              <span className="text-[10px] text-[#6F6F6F]">{dashboard.cards.totalCasesLabel}</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4">
            {casesDistribution.map((item, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="text-[10px] text-[#6F6F6F]">{item.name} ({item.value})</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Recent Activity Feed */}
      <Card className="p-6">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-lg font-bold text-[#1C1C1C]">{dashboard.cards.recentActivityTitle}</h3>
          <Button variant="ghost" className="text-sm h-9" onClick={() => navigate('/dashboard/system-logs')}>
            {dashboard.cards.viewLogsCta}
          </Button>
        </div>
        <div className="space-y-4">
          {recentActivity.map((activity, i) => {
            const ActivityIcon = activityIcons[activity.type] || RefreshCw;
            const color = activityColors[activity.type] || '#6F6F6F';
            return (
              <div key={i} className="flex items-start gap-4">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: `${color}10` }}>
                  <ActivityIcon className="w-4 h-4" style={{ color }} strokeWidth={1.5} />
                </div>
                <div className="flex-1 min-w-0 border-b border-[#F4EFE9] pb-4">
                  <p className="text-sm text-[#1C1C1C]">{activity.text}</p>
                  <p className="text-xs text-[#6F6F6F]/60 mt-1">{activity.time}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Pending Documents Review */}
      {pendingDocs.length > 0 && (
        <Card className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-[#1C1C1C] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#C6A85E]" />
              {isArabic ? 'مستندات تنتظر المراجعة' : 'Documents Pending Review'}
            </h3>
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 font-medium">
              {pendingDocs.length} {isArabic ? 'معلّق' : 'pending'}
            </span>
          </div>
          <div className="space-y-3">
            {pendingDocs.map((doc: any) => (
              <div key={doc.id} className="flex items-center justify-between p-4 rounded-xl bg-[#F4EFE9]/30 border border-[#F4EFE9] hover:border-[#C6A85E]/30 transition-colors">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-lg bg-[#C6A85E]/10 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-[#C6A85E]" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1C1C1C] truncate">{doc.title || doc.fileName}</p>
                    <p className="text-xs text-[#6F6F6F]">
                      {doc.fileType} · {enumLabel('documentCategory', doc.category)}
                      {doc.case && ` · ${isArabic ? 'قضية' : 'Case'} #${doc.case.caseNumber}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 ms-2">
                  <button
                    onClick={() => statusMutation.mutate({ id: doc.id, status: 'APPROVED' })}
                    disabled={statusMutation.isPending}
                    className="h-8 px-3 rounded-lg bg-[#2E7D5B]/10 text-[#2E7D5B] text-xs hover:bg-[#2E7D5B]/20 transition-colors flex items-center gap-1 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isArabic ? 'قبول' : 'Approve'}
                  </button>
                  <button
                    onClick={() => statusMutation.mutate({ id: doc.id, status: 'REJECTED' })}
                    disabled={statusMutation.isPending}
                    className="h-8 px-3 rounded-lg bg-[#C04B4B]/10 text-[#C04B4B] text-xs hover:bg-[#C04B4B]/20 transition-colors flex items-center gap-1 disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    {isArabic ? 'رفض' : 'Reject'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};

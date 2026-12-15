import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { getCurrentLanguage } from '@/shared/copy';
import { Calendar, Download, TrendingUp, Loader2, AlertCircle } from 'lucide-react';
import { useApi } from '@/shared/lib/useApi';

interface DashboardSummary {
  teamSize: number;
  activeEmployees: number;
  teamProductivity: number;
  tasksCompleted: number;
  overdueTasks: number;
}

interface DashboardTeamMember {
  id: string;
  name: string;
  role: string;
  department: string;
  isActive: boolean;
  productivity: number;
  tasksCompleted: number;
  tasksActive: number;
}

interface DashboardPayload {
  summary: DashboardSummary;
  teamMembers: DashboardTeamMember[];
}

export function PerformanceReports() {
  const isArabic = getCurrentLanguage() === 'ar';
  const { get } = useApi();
  const [periodFilter, setPeriodFilter] = useState('month');

  const {
    data: dashboard,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['manager-reports-overview', periodFilter],
    queryFn: async () => {
      const response = await get<{ data?: DashboardPayload }>('/managers/me/dashboard');
      return response?.data || {
        summary: {
          teamSize: 0,
          activeEmployees: 0,
          teamProductivity: 0,
          tasksCompleted: 0,
          overdueTasks: 0,
        },
        teamMembers: [],
      };
    },
    staleTime: 2 * 60 * 1000,
  });

  const summary = dashboard?.summary || {
    teamSize: 0,
    activeEmployees: 0,
    teamProductivity: 0,
    tasksCompleted: 0,
    overdueTasks: 0,
  };

  const teamMembers = dashboard?.teamMembers || [];

  const productivityData = useMemo(() => {
    return teamMembers.slice(0, 8).map((member) => ({
      name: member.name.split(' ')[0],
      productivity: member.productivity,
      target: summary.teamProductivity,
    }));
  }, [summary.teamProductivity, teamMembers]);

  const activeTasks = useMemo(
    () => teamMembers.reduce((sum, member) => sum + member.tasksActive, 0),
    [teamMembers]
  );

  const inProgressTasks = Math.max(activeTasks - summary.overdueTasks, 0);

  const tasksData = useMemo(
    () => [
      { name: isArabic ? 'مكتملة' : 'Completed', value: summary.tasksCompleted, color: '#2E7D5B' },
      { name: isArabic ? 'قيد التنفيذ' : 'In Progress', value: inProgressTasks, color: '#C6A85E' },
      { name: isArabic ? 'متأخرة' : 'Overdue', value: summary.overdueTasks, color: '#C04B4B' },
    ].filter((item) => item.value > 0),
    [inProgressTasks, isArabic, summary.overdueTasks, summary.tasksCompleted]
  );

  const teamPerformanceData = useMemo(() => {
    return teamMembers.map((member) => {
      const tracked = member.tasksCompleted + member.tasksActive;
      const completionRate = tracked > 0 ? Math.round((member.tasksCompleted / tracked) * 100) : 0;

      return {
        name: member.name.split(' ')[0],
        productivity: member.productivity,
        completionRate,
        activeLoad: member.tasksActive,
      };
    });
  }, [teamMembers]);

  const workloadData = useMemo(() => {
    return [...teamMembers]
      .sort((a, b) => b.tasksActive - a.tasksActive)
      .slice(0, 5)
      .map((member, index) => ({
        name: member.name.split(' ')[0],
        value: member.tasksActive,
        color: ['#0F3B2E', '#2E7D5B', '#C6A85E', '#C04B4B', '#8B5E34'][index % 5],
      }))
      .filter((member) => member.value > 0);
  }, [teamMembers]);

  const topPerformers = useMemo(() => {
    return [...teamMembers]
      .sort((a, b) => b.productivity - a.productivity)
      .slice(0, 5);
  }, [teamMembers]);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <Loader2 className="w-10 h-10 animate-spin text-[#C6A85E] mx-auto mb-4" />
        <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
          {isArabic ? 'جاري تحميل تقارير الأداء...' : 'Loading performance reports...'}
        </p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#C04B4B]/20">
        <AlertCircle className="w-10 h-10 text-[#C04B4B] mx-auto mb-4" />
        <p className="text-[#C04B4B]" style={{ fontSize: '16px' }}>
          {isArabic ? 'تعذر تحميل تقارير الأداء' : 'Failed to load performance reports'}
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[#1C1C1C]">{isArabic ? 'تقارير الأداء' : 'Performance Reports'}</h1>
          <p className="text-[#6F6F6F]" style={{ fontSize: '16px' }}>
            {isArabic ? 'تحليل أداء الفريق والمقاييس' : 'Team performance analytics and metrics'}
          </p>
        </div>
        <button className="flex items-center justify-center gap-2 px-4 py-2 bg-[#C6A85E] text-white rounded-lg hover:bg-[#D4B76A] transition-colors">
          <Download className="w-4 h-4" />
          <span style={{ fontSize: '14px' }}>{isArabic ? 'تحميل تقرير قريباً' : 'Download Report (Soon)'}</span>
        </button>
      </div>

      <div className="bg-[#0F3B2E]/5 border border-[#0F3B2E]/20 rounded-xl p-4">
        <p className="text-[#0F3B2E] font-medium" style={{ fontSize: '13px' }}>
          {isArabic
            ? 'يتم عرض هذه التقارير من بيانات فريق المدير الحالي فقط.'
            : 'These reports are generated only from the currently logged-in manager team data.'}
        </p>
      </div>

      {/* Date Range Filter */}
      <div className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 flex flex-col sm:flex-row items-center gap-3">
        <Calendar className="w-5 h-5 text-[#C6A85E]" />
        <select
          value={periodFilter}
          onChange={(event) => setPeriodFilter(event.target.value)}
          className="flex-1 px-3 py-2 border border-[#DDD6CC]/50 rounded-lg focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E]/20"
          style={{ fontSize: '14px' }}
        >
          <option value="week">{isArabic ? 'هذا الأسبوع' : 'This Week'}</option>
          <option value="month">{isArabic ? 'هذا الشهر' : 'This Month'}</option>
          <option value="quarter">{isArabic ? 'هذا الربع' : 'This Quarter'}</option>
          <option value="year">{isArabic ? 'هذه السنة' : 'This Year'}</option>
        </select>
      </div>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: isArabic ? 'إنتاجية الفريق' : 'Team Productivity', value: `${summary.teamProductivity}%`, icon: '📊' },
          { label: isArabic ? 'المهام المكتملة' : 'Tasks Completed', value: summary.tasksCompleted, icon: '✅' },
          { label: isArabic ? 'الموظفون النشطون' : 'Active Employees', value: summary.activeEmployees, icon: '👥' },
          { label: isArabic ? 'المهام المتأخرة' : 'Overdue Tasks', value: summary.overdueTasks, icon: '⚠️' },
        ].map((metric, idx) => (
          <div key={idx} className="bg-white rounded-2xl p-4 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
            <p className="text-[#6F6F6F]" style={{ fontSize: '13px' }}>
              {metric.label}
            </p>
            <p className="text-[#1C1C1C] text-2xl font-bold mt-2">{metric.value}</p>
          </div>
        ))}
      </div>

      {/* Charts Row 1: Productivity Trend and Tasks Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Productivity Trend */}
        <div className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <h3 className="text-[#1C1C1C] font-bold mb-4">{isArabic ? 'لقطة إنتاجية الفريق' : 'Team Productivity Snapshot'}</h3>
          {productivityData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={productivityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DDD6CC" />
                <XAxis dataKey="name" stroke="#6F6F6F" style={{ fontSize: '12px' }} />
                <YAxis stroke="#6F6F6F" style={{ fontSize: '12px' }} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#fff',
                    border: '1px solid #DDD6CC',
                    borderRadius: '8px',
                  }}
                  cursor={{ stroke: '#C6A85E' }}
                />
                <Legend wrapperStyle={{ fontSize: '13px' }} />
                <Line type="monotone" dataKey="productivity" stroke="#2E7D5B" strokeWidth={2} name={isArabic ? 'الإنتاجية' : 'Productivity'} />
                <Line type="monotone" dataKey="target" stroke="#C6A85E" strokeWidth={2} strokeDasharray="5 5" name={isArabic ? 'متوسط الفريق' : 'Team Average'} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-[#9A9A9A] text-sm">
              {isArabic ? 'لا توجد بيانات أعضاء فريق بعد' : 'No team member data available yet'}
            </div>
          )}
        </div>

        {/* Tasks Distribution */}
        <div className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <h3 className="text-[#1C1C1C] font-bold mb-4">{isArabic ? 'توزيع المهام' : 'Tasks Distribution'}</h3>
          {tasksData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={tasksData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, value }) => `${name}: ${value}`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {tasksData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#fff',
                    border: '1px solid #DDD6CC',
                    borderRadius: '8px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-[#9A9A9A] text-sm">
              {isArabic ? 'لا توجد مهام لعرضها' : 'No tasks to visualize yet'}
            </div>
          )}
        </div>
      </div>

      {/* Team Performance Bar Chart */}
      <div className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
        <h3 className="text-[#1C1C1C] font-bold mb-4">{isArabic ? 'أداء الفريق مقارنة' : 'Team Performance Comparison'}</h3>
        {teamPerformanceData.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={teamPerformanceData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DDD6CC" />
              <XAxis dataKey="name" stroke="#6F6F6F" style={{ fontSize: '12px' }} />
              <YAxis stroke="#6F6F6F" style={{ fontSize: '12px' }} domain={[0, 100]} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #DDD6CC',
                  borderRadius: '8px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '13px' }} />
              <Bar dataKey="productivity" fill="#2E7D5B" name={isArabic ? 'الإنتاجية' : 'Productivity'} />
              <Bar dataKey="completionRate" fill="#C6A85E" name={isArabic ? 'معدل الإنجاز' : 'Completion Rate'} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-[300px] flex items-center justify-center text-[#9A9A9A] text-sm">
            {isArabic ? 'لا توجد بيانات أداء لعرضها' : 'No performance data available yet'}
          </div>
        )}
      </div>

      {/* Workload Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <h3 className="text-[#1C1C1C] font-bold mb-4">{isArabic ? 'توزيع أيام العمل' : 'Workload Distribution'}</h3>
          {workloadData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={workloadData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, value }) => `${name}: ${value}`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {workloadData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#fff',
                    border: '1px solid #DDD6CC',
                    borderRadius: '8px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-[#9A9A9A] text-sm">
              {isArabic ? 'لا يوجد حمل عمل نشط حالياً' : 'No active workload distribution yet'}
            </div>
          )}
        </div>

        {/* Top Performers */}
        <div className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <h3 className="text-[#1C1C1C] font-bold mb-4">{isArabic ? 'أفضل الأداء' : 'Top Performers'}</h3>
          <div className="space-y-3">
            {topPerformers.map((employee, index) => (
                <div key={index} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[#C6A85E] font-bold">#{index + 1}</span>
                    <span className="text-[#1C1C1C]">{employee.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#2E7D5B]" />
                    <span className="text-[#1C1C1C] font-bold">{employee.productivity}%</span>
                  </div>
                </div>
              ))}
            {topPerformers.length === 0 && (
              <p className="text-[#9A9A9A] text-sm">
                {isArabic ? 'لا يوجد أعضاء فريق لعرضهم' : 'No team members available yet'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Summary Insights */}
      <div className="bg-[#0F3B2E]/5 border border-[#0F3B2E]/20 rounded-2xl p-6">
        <h3 className="text-[#0F3B2E] font-bold mb-3">{isArabic ? 'رؤى رئيسية' : 'Key Insights'}</h3>
        <ul className="space-y-2 text-[#0F3B2E]/80" style={{ fontSize: '14px' }}>
          <li>
            ✓ {isArabic
              ? `يتكون فريقك من ${summary.teamSize} عضو، منهم ${summary.activeEmployees} نشط.`
              : `Your team has ${summary.teamSize} members, with ${summary.activeEmployees} active.`}
          </li>
          <li>
            ✓ {isArabic
              ? `متوسط إنتاجية الفريق الحالي هو ${summary.teamProductivity}%.`
              : `Current team productivity average is ${summary.teamProductivity}%.`}
          </li>
          <li>
            ✓ {topPerformers.length > 0
              ? (isArabic
                ? `${topPerformers[0].name} يتصدر الفريق بإنتاجية ${topPerformers[0].productivity}%.`
                : `${topPerformers[0].name} leads the team with ${topPerformers[0].productivity}% productivity.`)
              : (isArabic ? 'لا يوجد قائد أداء حالياً.' : 'No top performer data yet.')}
          </li>
          <li>
            ✓ {isArabic
              ? `عدد المهام المتأخرة حالياً: ${summary.overdueTasks}.`
              : `Current overdue task count: ${summary.overdueTasks}.`}
          </li>
        </ul>
      </div>
    </div>
  );
}

import { tr } from '@/shared/copy';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
} from 'recharts';
import { TrendingUp, Clock, CheckCircle2, Target } from 'lucide-react';
import { Card, Badge } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';

interface EmployeeListItem {
  id: string;
  fullName: string;
}

interface TaskListItem {
  id: string;
  assigneeId: string;
  status: string;
  caseId?: string | null;
  createdDate?: string;
  createdAt?: string;
  completedDate?: string | null;
}

interface ProductivityEmployeeRow {
  name: string;
  assigned: number;
  completed: number;
  cases: number;
  rate: number;
  avgTime: string;
}

interface TimeBucket {
  key: string;
  name: string;
  assigned: number;
  completed: number;
}

const COMPLETED_STATUS = 'COMPLETED';
const CANCELLED_STATUS = 'CANCELLED';

function parseDate(value?: string | null): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function startOfWeek(date: Date): Date {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  const day = (value.getDay() + 6) % 7; // Monday-based week
  value.setDate(value.getDate() - day);
  return value;
}

export const ProductivityPage = () => {
  const page = copy.admin.productivityPage;
  const { get } = useApi();
  const locale = copy.direction === 'rtl' ? 'ar-SA' : 'en-US';

  const {
    data: response,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['admin-productivity-live'],
    queryFn: async () => {
      const [tasksResponse, employeesResponse] = await Promise.all([
        get<{ data: TaskListItem[] }>('/tasks'),
        get<{ data: EmployeeListItem[] }>('/employees'),
      ]);

      return {
        tasks: tasksResponse?.data || [],
        employees: employeesResponse?.data || [],
      };
    },
    staleTime: 60 * 1000,
  });

  const metrics = useMemo(() => {
    const employees = response?.employees || [];
    const tasks = response?.tasks || [];

    const employeeStats = new Map<
      string,
      {
        name: string;
        assigned: number;
        completed: number;
        cases: Set<string>;
        completionDurations: number[];
      }
    >();

    for (const employee of employees) {
      employeeStats.set(employee.id, {
        name: employee.fullName,
        assigned: 0,
        completed: 0,
        cases: new Set<string>(),
        completionDurations: [],
      });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dailyBuckets: TimeBucket[] = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      return {
        key: dateKey(date),
        name: date.toLocaleDateString(locale, { weekday: 'short' }),
        assigned: 0,
        completed: 0,
      };
    });

    const dailyIndexByKey = new Map(dailyBuckets.map((bucket, index) => [bucket.key, index]));

    const currentWeekStart = startOfWeek(today);
    const weeklyBuckets = Array.from({ length: 6 }, (_, index) => {
      const weekStart = new Date(currentWeekStart);
      weekStart.setDate(currentWeekStart.getDate() - (5 - index) * 7);
      return {
        key: dateKey(weekStart),
        name: weekStart.toLocaleDateString(locale, {
          month: 'short',
          day: 'numeric',
        }),
        assigned: 0,
        completed: 0,
        rate: 0,
      };
    });

    const weeklyIndexByKey = new Map(weeklyBuckets.map((bucket, index) => [bucket.key, index]));

    const allCompletionDurations: number[] = [];

    for (const task of tasks) {
      const assigneeId = task.assigneeId;
      if (!assigneeId || !employeeStats.has(assigneeId)) continue;

      const stats = employeeStats.get(assigneeId)!;
      const status = (task.status || '').toUpperCase();
      const createdAt = parseDate(task.createdDate || task.createdAt);
      const completedAt = parseDate(task.completedDate);
      const isTracked = status !== CANCELLED_STATUS;

      if (isTracked) {
        stats.assigned += 1;

        if (createdAt) {
          const createdDayIndex = dailyIndexByKey.get(dateKey(createdAt));
          if (createdDayIndex !== undefined) {
            dailyBuckets[createdDayIndex].assigned += 1;
          }

          const createdWeekIndex = weeklyIndexByKey.get(dateKey(startOfWeek(createdAt)));
          if (createdWeekIndex !== undefined) {
            weeklyBuckets[createdWeekIndex].assigned += 1;
          }
        }
      }

      if (status === COMPLETED_STATUS) {
        stats.completed += 1;

        if (completedAt) {
          const completedDayIndex = dailyIndexByKey.get(dateKey(completedAt));
          if (completedDayIndex !== undefined) {
            dailyBuckets[completedDayIndex].completed += 1;
          }

          const completedWeekIndex = weeklyIndexByKey.get(dateKey(startOfWeek(completedAt)));
          if (completedWeekIndex !== undefined) {
            weeklyBuckets[completedWeekIndex].completed += 1;
          }
        }

        if (createdAt && completedAt && completedAt >= createdAt) {
          const durationDays =
            (completedAt.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24);
          stats.completionDurations.push(durationDays);
          allCompletionDurations.push(durationDays);
        }
      }

      if (task.caseId) {
        stats.cases.add(task.caseId);
      }
    }

    for (const bucket of weeklyBuckets) {
      bucket.rate = bucket.assigned > 0 ? Math.round((bucket.completed / bucket.assigned) * 100) : 0;
    }

    const employeeProductivity: ProductivityEmployeeRow[] = Array.from(employeeStats.values())
      .map((stats) => {
        const rate = stats.assigned > 0 ? Math.round((stats.completed / stats.assigned) * 100) : 0;
        const avgDurationDays =
          stats.completionDurations.length > 0
            ? stats.completionDurations.reduce((sum, value) => sum + value, 0) /
              stats.completionDurations.length
            : null;

        return {
          name: stats.name,
          assigned: stats.assigned,
          completed: stats.completed,
          cases: stats.cases.size,
          rate,
          avgTime:
            avgDurationDays === null
              ? '-'
              : `${avgDurationDays.toFixed(1)} ${page.summaryLabels.avgCompletionTimeUnit}`,
        };
      })
      .sort((a, b) => {
        if (b.rate !== a.rate) return b.rate - a.rate;
        return b.assigned - a.assigned;
      });

    const totalAssigned = employeeProductivity.reduce((sum, employee) => sum + employee.assigned, 0);
    const totalCompleted = employeeProductivity.reduce((sum, employee) => sum + employee.completed, 0);
    const avgRate = totalAssigned > 0 ? Math.round((totalCompleted / totalAssigned) * 100) : 0;
    const avgCompletionTimeDays =
      allCompletionDurations.length > 0
        ? allCompletionDurations.reduce((sum, value) => sum + value, 0) / allCompletionDurations.length
        : null;

    return {
      totalAssigned,
      totalCompleted,
      avgRate,
      avgCompletionTimeDays,
      dailyCompletion: dailyBuckets,
      weeklyProductivity: weeklyBuckets,
      employeeProductivity,
    };
  }, [locale, page.summaryLabels.avgCompletionTimeUnit, response]);

  if (isLoading) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#6F6F6F]">{tr('Loading productivity data...', 'جارٍ تحميل بيانات الإنتاجية...')}</Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#C94D4D]">{tr('Failed to load productivity data.', 'تعذّر تحميل بيانات الإنتاجية.')}</Card>
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#0F3B2E]/10 flex items-center justify-center">
              <Target className="w-6 h-6 text-[#0F3B2E]" />
            </div>
            <div>
              <p className="text-[#6F6F6F] text-sm">{page.summaryLabels.assigned}</p>
              <p className="text-3xl font-bold text-[#1C1C1C]">{metrics.totalAssigned}</p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#2E7D5B]/10 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-[#2E7D5B]" />
            </div>
            <div>
              <p className="text-[#6F6F6F] text-sm">{page.summaryLabels.completed}</p>
              <p className="text-3xl font-bold text-[#2E7D5B]">{metrics.totalCompleted}</p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#C6A85E]/10 flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-[#C6A85E]" />
            </div>
            <div>
              <p className="text-[#6F6F6F] text-sm">{page.summaryLabels.completionRate}</p>
              <p className="text-3xl font-bold text-[#C6A85E]">{metrics.avgRate}%</p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#C04B4B]/10 flex items-center justify-center">
              <Clock className="w-6 h-6 text-[#C04B4B]" />
            </div>
            <div>
              <p className="text-[#6F6F6F] text-sm">{page.summaryLabels.avgCompletionTime}</p>
              <p className="text-3xl font-bold text-[#1C1C1C]">
                {metrics.avgCompletionTimeDays === null ? '-' : metrics.avgCompletionTimeDays.toFixed(1)}{' '}
                {metrics.avgCompletionTimeDays !== null && (
                  <span className="text-sm font-normal text-[#6F6F6F]">
                    {page.summaryLabels.avgCompletionTimeUnit}
                  </span>
                )}
              </p>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h3 className="text-lg font-bold text-[#1C1C1C] mb-6">{page.sections.dailyTaskCompletion}</h3>
          <div className="h-[300px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.dailyCompletion} barSize={20}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                <Bar dataKey="assigned" fill="#E8E1D8" radius={[6, 6, 0, 0]} name={page.legends.assigned} />
                <Bar dataKey="completed" fill="#0F3B2E" radius={[6, 6, 0, 0]} name={page.legends.completed} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-center gap-6 mt-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-[#E8E1D8]" />
              <span className="text-xs text-[#6F6F6F]">{page.legends.assigned}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-[#0F3B2E]" />
              <span className="text-xs text-[#6F6F6F]">{page.legends.completed}</span>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-bold text-[#1C1C1C] mb-6">{page.sections.weeklyProductivity}</h3>
          <div className="h-[300px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.weeklyProductivity}>
                <defs>
                  <linearGradient id="colorProd" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C6A85E" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#C6A85E" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6F6F6F', fontSize: 11 }} domain={[0, 100]} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#C6A85E"
                  strokeWidth={3}
                  fillOpacity={1}
                  fill="url(#colorProd)"
                  dot={{ r: 4, fill: '#C6A85E', strokeWidth: 0 }}
                  activeDot={{ r: 6, fill: '#C6A85E', strokeWidth: 0 }}
                  name={page.seriesLabels.weeklyRate}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="p-6 border-b border-[#F4EFE9]">
          <h3 className="text-lg font-bold text-[#1C1C1C]">{page.sections.employeeProductivity}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#F4EFE9] text-[#6F6F6F] text-xs font-medium">
              <tr>
                {page.tableHeaders.map((header) => (
                  <th key={header} className="px-6 py-4">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-sm">
              {metrics.employeeProductivity.map((employee) => (
                <tr key={employee.name} className="border-b border-[#F4EFE9] hover:bg-[#F4EFE9]/30 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-[#0F3B2E] text-white flex items-center justify-center text-xs font-bold">
                        {employee.name.charAt(0)}
                      </div>
                      <span className="font-medium text-[#1C1C1C]">{employee.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-[#6F6F6F]">{employee.assigned}</td>
                  <td className="px-6 py-4 text-[#2E7D5B] font-medium">{employee.completed}</td>
                  <td className="px-6 py-4 text-[#0F3B2E] font-medium">{employee.cases}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 bg-[#F4EFE9] rounded-full overflow-hidden max-w-[80px]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${employee.rate}%`,
                            backgroundColor:
                              employee.rate >= 80 ? '#2E7D5B' : employee.rate >= 60 ? '#C6A85E' : '#C04B4B',
                          }}
                        />
                      </div>
                      <span className="font-medium text-[#1C1C1C]">{employee.rate}%</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-[#6F6F6F]">{employee.avgTime}</td>
                  <td className="px-6 py-4">
                    <Badge variant={employee.rate >= 80 ? 'success' : employee.rate >= 60 ? 'warning' : 'error'}>
                      {employee.rate >= 80
                        ? page.performanceLabels.excellent
                        : employee.rate >= 60
                          ? page.performanceLabels.good
                          : page.performanceLabels.needsImprovement}
                    </Badge>
                  </td>
                </tr>
              ))}
              {metrics.employeeProductivity.length === 0 && (
                <tr>
                  <td className="px-6 py-8 text-center text-[#9A9A9A]" colSpan={7}>
                    No employee productivity data available.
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

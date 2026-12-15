import { tr } from '@/shared/copy';
import { useEffect, useMemo, useState, type ElementType } from 'react';
import { useQuery } from '@tanstack/react-query';
import Fuse from 'fuse.js';
import { LogIn, ClipboardList, RefreshCw, FileUp, UserPlus, Settings } from 'lucide-react';
import { Card, Badge } from '@/shared/ui/Primitives';
import { ListPageHeader } from '@/shared/ui/ListPageHeader';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';

type LogType = 'login' | 'task' | 'case' | 'document' | 'user' | 'system';

interface SystemLog {
  id: string;
  action: string;
  user: string;
  type: LogType;
  timestamp: string;
  searchableTimestamp: string;
  createdAtMs: number;
  details: string;
}

interface ApiSystemLog {
  id: string;
  action?: string;
  resourceType?: string;
  description?: string;
  createdAt?: string;
  timestamp?: string;
  user?: {
    fullName?: string | null;
    email?: string | null;
  } | null;
}

interface ApiPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface ApiSystemLogsResponse {
  data: ApiSystemLog[];
  pagination?: ApiPagination;
}

interface LocalSystemLogsResponse {
  data: ApiSystemLog[];
  truncated: boolean;
}

const SERVER_PAGE_SIZE = 200;
const UI_PAGE_SIZE = 50;
const MAX_CLIENT_LOGS = 5000;

const typeIcons: Record<LogType, ElementType> = {
  login: LogIn,
  task: ClipboardList,
  case: RefreshCw,
  document: FileUp,
  user: UserPlus,
  system: Settings,
};

const typeColors: Record<LogType, string> = {
  login: '#0F3B2E',
  task: '#C6A85E',
  case: '#2E7D5B',
  document: '#123F35',
  user: '#D4B76A',
  system: '#6F6F6F',
};

const actionLabels: Record<string, string> = {
  LOGIN: 'Login',
  LOGOUT: 'Logout',
  DATA_CREATE: 'Record created',
  DATA_UPDATE: 'Record updated',
  DATA_DELETE: 'Record deleted',
  FILE_UPLOAD: 'File uploaded',
  FILE_DELETE: 'File deleted',
  CONFIG_CHANGE: 'Configuration changed',
  EXPORT: 'Data exported',
  CASE_STATUS_CHANGE: 'Case status changed',
  TASK_COMPLETION: 'Task completed',
  PERMISSION_CHANGE: 'Permission changed',
  USER_ACCOUNT_CHANGE: 'User account changed',
  INTAKE_SUBMITTED: 'Intake submitted',
  INTAKE_ASSIGNED: 'Intake assigned',
  INTAKE_ACCEPTED: 'Intake accepted',
  INTAKE_REJECTED: 'Intake rejected',
  INTAKE_DEFERRED: 'Intake deferred',
  INTAKE_ESCALATED: 'Intake escalated',
};

const actionLabelsAr: Record<string, string> = {
  LOGIN: 'تسجيل دخول',
  LOGOUT: 'تسجيل خروج',
  DATA_CREATE: 'إنشاء سجل',
  DATA_UPDATE: 'تعديل سجل',
  DATA_DELETE: 'حذف سجل',
  FILE_UPLOAD: 'رفع ملف',
  FILE_DELETE: 'حذف ملف',
  CONFIG_CHANGE: 'تغيير الإعدادات',
  EXPORT: 'تصدير بيانات',
  CASE_STATUS_CHANGE: 'تغيير حالة القضية',
  TASK_COMPLETION: 'إنجاز مهمة',
  PERMISSION_CHANGE: 'تغيير الصلاحيات',
  USER_ACCOUNT_CHANGE: 'تعديل حساب مستخدم',
  INTAKE_SUBMITTED: 'تقديم طلب',
  INTAKE_ASSIGNED: 'إسناد طلب',
  INTAKE_ACCEPTED: 'قبول طلب',
  INTAKE_REJECTED: 'رفض طلب',
  INTAKE_DEFERRED: 'إحالة طلب',
  INTAKE_ESCALATED: 'تصعيد طلب',
};

function formatEnumLabel(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(' ');
}

function mapActionLabel(action?: string): string {
  const normalized = (action || '').trim().toUpperCase();

  if (!normalized) {
    return tr('Unknown action', 'إجراء غير معروف');
  }

  return tr(actionLabels[normalized] || formatEnumLabel(normalized), actionLabelsAr[normalized] || formatEnumLabel(normalized));
}

function mapLogType(log: ApiSystemLog): LogType {
  const action = (log.action || '').toUpperCase();
  const resourceType = (log.resourceType || '').toUpperCase();

  if (action === 'LOGIN' || action === 'LOGOUT') return 'login';
  if (resourceType === 'TASK' || action.startsWith('TASK_')) return 'task';
  if (resourceType === 'CASE' || action.startsWith('CASE_')) return 'case';
  if (resourceType === 'DOCUMENT' || action.startsWith('FILE_')) return 'document';
  if (resourceType === 'USER' || action === 'USER_ACCOUNT_CHANGE' || action === 'PERMISSION_CHANGE') return 'user';
  return 'system';
}

function getUserDisplayName(log: ApiSystemLog, isArabic: boolean): string {
  const fullName = log.user?.fullName?.trim();
  if (fullName) return fullName;

  const email = log.user?.email?.trim();
  if (email) return email;

  return isArabic ? 'غير معروف' : 'Unknown';
}

function formatTimestamp(value: string | undefined, isArabic: boolean): string {
  if (!value) {
    return isArabic ? 'غير معروف' : 'Unknown';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString(isArabic ? 'ar-SA' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function tokenizeSearchInput(input: string): string[] {
  const tokens: string[] = [];
  const matcher = /"([^"]+)"|'([^']+)'|(\S+)/g;

  for (const match of input.matchAll(matcher)) {
    const token = (match[1] || match[2] || match[3] || '').trim();

    if (token) {
      tokens.push(token);
    }
  }

  return tokens;
}

export const SystemLogsPage = () => {
  const page = copy.admin.systemLogsPage;
  const isArabic = copy.direction === 'rtl';
  const { get } = useApi();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filter, setFilter] = useState<'all' | LogType>('all');
  const [pageNumber, setPageNumber] = useState(1);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);

    return () => {
      window.clearTimeout(handle);
    };
  }, [searchInput]);

  useEffect(() => {
    setPageNumber(1);
  }, [debouncedSearch, filter]);

  const { data: response, isLoading, error } = useQuery({
    queryKey: ['admin-system-logs-all'],
    queryFn: async () => {
      const collected: ApiSystemLog[] = [];
      let currentPage = 1;
      let totalPages = 1;

      while (currentPage <= totalPages && collected.length < MAX_CLIENT_LOGS) {
        const params = new URLSearchParams({
          page: String(currentPage),
          limit: String(SERVER_PAGE_SIZE),
        });

        const batch = await get<ApiSystemLogsResponse>(`/system-logs?${params.toString()}`);
        const rows = batch?.data || [];

        collected.push(...rows);
        totalPages = batch?.pagination?.totalPages || 1;
        currentPage += 1;
      }

      return {
        data: collected.slice(0, MAX_CLIENT_LOGS),
        truncated: currentPage <= totalPages,
      } satisfies LocalSystemLogsResponse;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const logs = useMemo<SystemLog[]>(() => {
    const apiLogs = response?.data || [];

    return apiLogs.map((log) => {
      const rawTimestamp = log.createdAt || log.timestamp || '';
      const parsedTime = new Date(rawTimestamp);

      return {
        id: log.id,
        action: mapActionLabel(log.action),
        user: getUserDisplayName(log, isArabic),
        type: mapLogType(log),
        timestamp: formatTimestamp(rawTimestamp, isArabic),
        searchableTimestamp: rawTimestamp,
        createdAtMs: Number.isNaN(parsedTime.getTime()) ? 0 : parsedTime.getTime(),
        details: log.description || (isArabic ? 'لا توجد تفاصيل' : 'No details'),
      };
    });
  }, [isArabic, response?.data]);

  const filterOptions: Array<{ value: 'all' | LogType; label: string }> = [
    { value: 'all', label: page.filters.all },
    { value: 'login', label: page.filters.login },
    { value: 'task', label: page.filters.task },
    { value: 'case', label: page.filters.case },
    { value: 'document', label: page.filters.document },
    { value: 'user', label: page.filters.user },
    { value: 'system', label: page.filters.system },
  ];

  const filtered = useMemo(() => {
    const scoped = logs.filter((log) => filter === 'all' || log.type === filter);

    if (!debouncedSearch) {
      return scoped;
    }

    const terms = tokenizeSearchInput(debouncedSearch);

    if (terms.length === 0) {
      return scoped;
    }

    const fuse = new Fuse(scoped, {
      includeScore: true,
      shouldSort: false,
      ignoreLocation: true,
      minMatchCharLength: 2,
      threshold: 0.42,
      keys: [
        { name: 'details', weight: 0.45 },
        { name: 'action', weight: 0.18 },
        { name: 'user', weight: 0.17 },
        { name: 'type', weight: 0.1 },
        { name: 'searchableTimestamp', weight: 0.1 },
      ],
    });

    const aggregated = new Map<string, { scoreTotal: number; matchedTermCount: number }>();

    for (const term of terms) {
      const matches = fuse.search(term, { limit: scoped.length });

      if (matches.length === 0) {
        return [];
      }

      const bestScoreById = new Map<string, number>();

      for (const match of matches) {
        const score = typeof match.score === 'number' ? match.score : 0;
        const current = bestScoreById.get(match.item.id);

        if (current === undefined || score < current) {
          bestScoreById.set(match.item.id, score);
        }
      }

      for (const [id, score] of bestScoreById.entries()) {
        const existing = aggregated.get(id) || { scoreTotal: 0, matchedTermCount: 0 };

        existing.scoreTotal += score;
        existing.matchedTermCount += 1;
        aggregated.set(id, existing);
      }
    }

    return scoped
      .map((log) => {
        const score = aggregated.get(log.id);

        if (!score || score.matchedTermCount !== terms.length) {
          return null;
        }

        return {
          log,
          averageScore: score.scoreTotal / terms.length,
        };
      })
      .filter((entry): entry is { log: SystemLog; averageScore: number } => entry !== null)
      .sort((left, right) => {
        if (left.averageScore !== right.averageScore) {
          return left.averageScore - right.averageScore;
        }

        return right.log.createdAtMs - left.log.createdAtMs;
      })
      .map((entry) => entry.log);
  }, [debouncedSearch, filter, logs]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / UI_PAGE_SIZE));
  const currentPage = Math.min(pageNumber, totalPages);

  useEffect(() => {
    if (pageNumber > totalPages) {
      setPageNumber(totalPages);
    }
  }, [pageNumber, totalPages]);

  const pageRows = useMemo(() => {
    const start = (currentPage - 1) * UI_PAGE_SIZE;
    return filtered.slice(start, start + UI_PAGE_SIZE);
  }, [currentPage, filtered]);

  if (isLoading) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#6F6F6F]">
          {isArabic ? 'جاري تحميل سجلات النظام...' : 'Loading system logs...'}
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#C94D4D]">
          {isArabic ? 'تعذر تحميل سجلات النظام.' : 'Failed to load system logs.'}
        </Card>
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8">
      {response?.truncated && (
        <Card className="p-3 text-sm text-[#6F6F6F]">
          {isArabic
            ? `يتم عرض أحدث ${MAX_CLIENT_LOGS} سجل للبحث المحلي السريع.`
            : `Showing the most recent ${MAX_CLIENT_LOGS} logs for fast local search.`}
        </Card>
      )}

      <ListPageHeader
        filters={filterOptions}
        activeFilter={filter}
        onFilterChange={(value) => setFilter(value as typeof filter)}
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder={page.searchPlaceholder}
      />

      <Card className="overflow-hidden">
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
              {pageRows.map((log) => {
                const Icon = typeIcons[log.type];
                const color = typeColors[log.type];

                return (
                  <tr key={log.id} className="border-b border-[#F4EFE9] hover:bg-[#F4EFE9]/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${color}10` }}>
                          <Icon className="w-4 h-4" style={{ color }} strokeWidth={1.5} />
                        </div>
                        <Badge variant="neutral" className="text-[10px]">
                          {page.typeLabels[log.type]}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-medium text-[#1C1C1C]">{log.action}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-[#0F3B2E] text-white flex items-center justify-center text-[10px] font-bold">
                          {log.user.charAt(0)}
                        </div>
                        <span className="text-[#6F6F6F]">{log.user}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-[#6F6F6F] max-w-xs truncate">{log.details}</td>
                    <td className="px-6 py-4 text-[#6F6F6F] whitespace-nowrap" dir="ltr">
                      {log.timestamp}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-sm text-[#6F6F6F]">
                    {isArabic ? 'لا توجد سجلات مطابقة للبحث.' : 'No logs match your search.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-4 border-t border-[#F4EFE9] flex items-center justify-between gap-3 text-sm text-[#6F6F6F]">
          <span>
            {isArabic
              ? `الصفحة ${currentPage} من ${totalPages}`
              : `Page ${currentPage} of ${totalPages}`}
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPageNumber((previous) => Math.max(1, previous - 1))}
              disabled={currentPage <= 1 || isLoading}
              className="px-3 py-1.5 rounded-lg border border-[#DDD6CC] disabled:opacity-50 disabled:cursor-not-allowed hover:border-[#C6A85E]/60"
            >
              {isArabic ? 'السابق' : 'Previous'}
            </button>

            <button
              onClick={() => setPageNumber((previous) => Math.min(totalPages, previous + 1))}
              disabled={currentPage >= totalPages || isLoading}
              className="px-3 py-1.5 rounded-lg border border-[#DDD6CC] disabled:opacity-50 disabled:cursor-not-allowed hover:border-[#C6A85E]/60"
            >
              {isArabic ? 'التالي' : 'Next'}
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
};

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Search, ExternalLink, Users } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { useApi } from '@/shared/lib/useApi';
import { getCurrentLanguage } from '@/shared/copy';
import { enumLabel } from '@/shared/lib/enumLabel';

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface EmployeeCaseListItem {
  id: string;
  caseNumber: string;
  description?: string | null;
  status: string;
  priority: string;
  clientName?: string | null;
  assignedToName?: string | null;
  managerName?: string | null;
  teamName?: string | null;
  teamMembers: TeamMember[];
}

function getPriorityClass(priority: string) {
  switch (priority) {
    case 'URGENT':
    case 'HIGH':
      return 'bg-[#C94D4D]/10 text-[#C94D4D] border-[#C94D4D]/20';
    case 'MEDIUM':
      return 'bg-[#C6A85E]/10 text-[#C6A85E] border-[#C6A85E]/20';
    default:
      return 'bg-[#2E7D5B]/10 text-[#2E7D5B] border-[#2E7D5B]/20';
  }
}

function getStatusClass(status: string) {
  switch (status) {
    case 'OPEN':
    case 'IN_PROGRESS':
      return 'bg-[#2E7D5B]/10 text-[#2E7D5B] border-[#2E7D5B]/20';
    case 'PENDING':
    case 'UNDER_REVIEW':
      return 'bg-[#C6A85E]/10 text-[#C6A85E] border-[#C6A85E]/20';
    case 'CLOSED':
    case 'COMPLETED':
      return 'bg-[#9A9A9A]/15 text-[#5A5A5A] border-[#9A9A9A]/20';
    default:
      return 'bg-[#0F3B2E]/8 text-[#0F3B2E] border-[#0F3B2E]/15';
  }
}

export function WorkspaceCases() {
  const navigate = useNavigate();
  const { get } = useApi();
  const isArabic = getCurrentLanguage() === 'ar';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const { data, isLoading, error } = useQuery({
    queryKey: ['employee-cases', statusFilter],
    queryFn: async () => {
      const query =
        statusFilter !== 'all'
          ? `?${new URLSearchParams({ status: statusFilter }).toString()}`
          : '';
      return get<{ data: EmployeeCaseListItem[] }>(`/employee/cases${query}`);
    },
    staleTime: 60 * 1000,
  });

  const cases = data?.data || [];

  const filteredCases = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return cases;

    return cases.filter((item) => {
      return (
        item.caseNumber.toLowerCase().includes(term) ||
        (item.clientName || '').toLowerCase().includes(term) ||
        (item.assignedToName || '').toLowerCase().includes(term) ||
        (item.description || '').toLowerCase().includes(term)
      );
    });
  }, [cases, search]);

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-8 text-[#9A9A9A]">
        {isArabic ? 'جاري تحميل القضايا...' : 'Loading cases...'}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-[#C94D4D]/30 bg-[#C94D4D]/5 p-6 text-[#C94D4D]">
        {isArabic ? 'تعذر تحميل القضايا.' : 'Failed to load cases.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-medium text-[#1C1C1C]">
            {isArabic ? 'قضاياي' : 'My Cases'}
          </h1>
          <p className="text-[14px] text-[#9A9A9A]">
            {isArabic
              ? 'القضايا المعيّنة لك ضمن فريقك'
              : 'Cases assigned to you within your team scope'}
          </p>
        </div>

        <div className="relative w-full md:w-[320px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9A9A9A]" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={
              isArabic
                ? 'ابحث برقم القضية أو اسم العميل'
                : 'Search by case number or client'
            }
            className="h-11 w-full rounded-xl border border-[#DDD6CC] bg-white pl-10 pr-3 text-sm text-[#1C1C1C] outline-none focus:ring-2 focus:ring-[#C6A85E]/40"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {['all', 'PENDING', 'IN_PROGRESS', 'CLOSED'].map((item) => (
          <button
            key={item}
            onClick={() => setStatusFilter(item)}
            className={`rounded-lg px-3 py-1.5 text-[12px] transition-colors ${
              statusFilter === item
                ? 'bg-[#0F3B2E] text-white'
                : 'bg-white border border-[#E8E1D8] text-[#6F6F6F] hover:border-[#C6A85E]/40'
            }`}
          >
            {item === 'all' ? (isArabic ? 'الكل' : 'All') : enumLabel('caseStatus', item)}
          </button>
        ))}
      </div>

      {filteredCases.length === 0 ? (
        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-10 text-center text-[#9A9A9A]">
          {isArabic
            ? 'لا توجد قضايا مطابقة للفلاتر الحالية.'
            : 'No cases found for your current filters.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredCases.map((caseItem) => (
            <div
              key={caseItem.id}
              className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.04)]"
            >
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-[16px] font-semibold text-[#1C1C1C]">
                      {caseItem.caseNumber}
                    </h2>
                    <Badge className={`border ${getStatusClass(caseItem.status)}`}>
                      {enumLabel('caseStatus', caseItem.status)}
                    </Badge>
                    <Badge className={`border ${getPriorityClass(caseItem.priority)}`}>
                      {enumLabel('priority', caseItem.priority)}
                    </Badge>
                  </div>

                  <p className="text-[13px] text-[#6F6F6F] line-clamp-2">
                    {caseItem.description ||
                      (isArabic ? 'لا يوجد وصف متاح.' : 'No description provided.')}
                  </p>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-[#5A5A5A]">
                    <span>
                      {isArabic ? 'العميل' : 'Client'}: {caseItem.clientName || '-'}
                    </span>
                    <span>
                      {isArabic ? 'المكلّف الرئيسي' : 'Primary Assignee'}:{' '}
                      {caseItem.assignedToName || '-'}
                    </span>
                    <span>
                      {isArabic ? 'المدير' : 'Manager'}: {caseItem.managerName || '-'}
                    </span>
                    <span>
                      {isArabic ? 'الفريق' : 'Team'}: {caseItem.teamName || '-'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[12px] text-[#6F6F6F]">
                    <Users className="w-3.5 h-3.5" />
                    {caseItem.teamMembers.length}{' '}
                    {isArabic ? 'أعضاء فريق مكلّفين' : 'team members assigned'}
                  </div>
                </div>

                <Button
                  onClick={() => navigate(`/workspace/cases/${caseItem.id}`)}
                  className="bg-[#0F3B2E] hover:bg-[#0F3B2E]/90 text-white text-[12px]"
                >
                  {isArabic ? 'فتح القضية' : 'Open Case'}
                  <ExternalLink className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default WorkspaceCases;

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Search, ExternalLink, Shield } from 'lucide-react';
import { usePOAs, usePOAStats } from '@/controllers/poaController';
import { getCurrentLanguage } from '@/shared/copy';
import { enumLabel } from '@/shared/lib/enumLabel';

const isArabic = getCurrentLanguage() === 'ar';

function formatDate(value?: string | null) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString(isArabic ? 'ar-SA' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

// Tabs map to POAStatus. 'all' = no filter. Labels stay legal-domain friendly.
const STATUS_TABS = [
  'all',
  'PENDING_CLIENT',
  'CLIENT_UPLOADED',
  'UNDER_REVIEW',
  'APPROVED',
  'EXPIRED',
  'REVOKED',
] as const;

const TAB_LABEL: Record<string, string> = {
  all: isArabic ? 'الكل' : 'All',
  PENDING_CLIENT: isArabic ? 'مُرسل للعميل' : 'Sent',
  CLIENT_UPLOADED: isArabic ? 'موقّع' : 'Signed',
  UNDER_REVIEW: isArabic ? 'قيد المراجعة' : 'Under Review',
  APPROVED: isArabic ? 'مُعتمد' : 'Approved',
  EXPIRED: isArabic ? 'منتهٍ' : 'Expired',
  REVOKED: isArabic ? 'ملغى' : 'Revoked',
};

const STATUS_CLASS: Record<string, string> = {
  DRAFT: 'text-gray-500 bg-gray-50 border-gray-200',
  PENDING_CLIENT: 'text-amber-600 bg-amber-50 border-amber-200',
  CLIENT_UPLOADED: 'text-blue-600 bg-blue-50 border-blue-200',
  UNDER_REVIEW: 'text-blue-600 bg-blue-50 border-blue-200',
  APPROVED: 'text-green-600 bg-green-50 border-green-200',
  EXPIRED: 'text-red-500 bg-red-50 border-red-200',
  REVOKED: 'text-red-600 bg-red-50 border-red-200',
};

interface POATrackerProps {
  role: 'MANAGER' | 'ADMIN';
}

export function POATracker({ role }: POATrackerProps) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<(typeof STATUS_TABS)[number]>('all');
  const [search, setSearch] = useState('');

  const { data: listData, isLoading, error } = usePOAs(
    tab === 'all' ? undefined : { status: tab },
  );
  const { data: statsData } = usePOAStats();

  const poas: any[] = listData?.data || [];
  const counts: Record<string, number> = statsData?.data || {};

  const caseBasePath = role === 'ADMIN' ? '/dashboard/cases' : '/manager/cases';

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return poas;
    return poas.filter((p) =>
      [
        p.poaNumber,
        p.poaType,
        p.case?.caseNumber,
        p.case?.title,
        p.principal?.fullName,
        p.agent?.fullName,
        p.najizReferenceNumber,
        p.najizCaseNumber,
      ]
        .filter(Boolean)
        .some((v: string) => v.toLowerCase().includes(term)),
    );
  }, [poas, search]);

  const STAT_CARDS: { key: string; label: string; color: string }[] = [
    { key: 'ALL', label: isArabic ? 'الإجمالي' : 'Total', color: '#0F3B2E' },
    { key: 'APPROVED', label: isArabic ? 'مُعتمد' : 'Approved', color: '#2E7D5B' },
    { key: 'PENDING_CLIENT', label: isArabic ? 'مُرسل' : 'Sent', color: '#C6A85E' },
    { key: 'CLIENT_UPLOADED', label: isArabic ? 'موقّع' : 'Signed', color: '#3B82F6' },
    { key: 'EXPIRED', label: isArabic ? 'منتهٍ' : 'Expired', color: '#C94D4D' },
  ];

  return (
    <div className={`space-y-6 ${role === 'ADMIN' ? 'p-8' : ''}`}>
      {/* Search — the page title/logo lives in the layout header, so it's not repeated here. */}
      <div className="flex justify-end">
        <div className="relative w-full md:w-[320px]">
          <Search className={`absolute ${isArabic ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 w-4 h-4 text-[#9A9A9A]`} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isArabic ? 'بحث برقم الوكالة، القضية، الموكل' : 'Search by POA #, case, principal'}
            className={`h-11 w-full rounded-xl border border-[#DDD6CC] bg-white ${isArabic ? 'pr-10 pl-3' : 'pl-10 pr-3'} text-sm text-[#1C1C1C] outline-none focus:ring-2 focus:ring-[#C6A85E]/40 transition-shadow`}
          />
        </div>
      </div>

      {/* Summary stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {STAT_CARDS.map((c) => {
          const active = (c.key === 'ALL' ? 'all' : c.key) === tab;
          return (
            <button
              key={c.key}
              onClick={() => setTab((c.key === 'ALL' ? 'all' : c.key) as (typeof STATUS_TABS)[number])}
              className={`text-start rounded-2xl border bg-white p-4 transition-all shadow-[0_2px_16px_rgba(0,0,0,0.03)] hover:shadow-[0_4px_20px_rgba(0,0,0,0.06)] ${active ? 'border-[#C6A85E] ring-1 ring-[#C6A85E]/30' : 'border-[#E8E1D8]/60'}`}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                <span className="text-[12px] text-[#6F6F6F]">{c.label}</span>
              </div>
              <div className="text-[26px] font-semibold" style={{ color: c.color }}>
                {typeof counts[c.key] === 'number' ? counts[c.key] : '—'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Status tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((item) => {
          const count = item === 'all' ? counts.ALL : counts[item];
          return (
            <button
              key={item}
              onClick={() => setTab(item)}
              className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                tab === item ? 'bg-[#0F3B2E] text-white' : 'bg-white border border-[#E8E1D8] text-[#6F6F6F] hover:border-[#C6A85E]/50 hover:text-[#1C1C1C]'
              }`}
            >
              {TAB_LABEL[item] || item}
              {typeof count === 'number' && (
                <span className={`ms-1.5 ${tab === item ? 'text-white/70' : 'text-[#B4AC9F]'}`}>{count}</span>
              )}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-8 text-[#9A9A9A]">
          {isArabic ? 'جاري تحميل الوكالات...' : 'Loading powers of attorney...'}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-[#C94D4D]/30 bg-[#C94D4D]/5 p-6 text-[#C94D4D]">
          {isArabic ? 'فشل في تحميل الوكالات.' : 'Failed to load powers of attorney.'}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#F7F3EE] text-[#C4BDB3] flex items-center justify-center mx-auto mb-3">
            <Shield className="w-6 h-6" />
          </div>
          <p className="text-[13px] text-[#9A9A9A]">
            {isArabic ? 'لا توجد وكالات تطابق الفلاتر الحالية.' : 'No powers of attorney match the current filters.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E8E1D8]/60 bg-white shadow-[0_2px_16px_rgba(0,0,0,0.04)]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FBF9F5] border-b border-[#E8E1D8] text-[11px] uppercase tracking-wide text-[#9A9A9A]">
                <th className="px-5 py-3.5 font-medium">{isArabic ? 'رقم الوكالة' : 'POA #'}</th>
                <th className="px-5 py-3.5 font-medium">{isArabic ? 'القضية' : 'Case'}</th>
                <th className="px-5 py-3.5 font-medium">{isArabic ? 'الموكل' : 'Principal'}</th>
                <th className="px-5 py-3.5 font-medium">{isArabic ? 'الوكيل' : 'Agent'}</th>
                <th className="px-5 py-3.5 font-medium">{isArabic ? 'الحالة' : 'Status'}</th>
                <th className="px-5 py-3.5 font-medium">{isArabic ? 'ينتهي' : 'Expires'}</th>
                <th className="px-5 py-3.5 font-medium">{isArabic ? 'مرجع ناجز' : 'Najiz Ref'}</th>
                <th className="px-5 py-3.5 font-medium">{isArabic ? 'قضية ناجز' : 'Najiz Case'}</th>
                <th className="px-5 py-3.5 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBE3]">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-[#FBF9F5] transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-[#C6A85E]/12 text-[#C6A85E] flex items-center justify-center shrink-0">
                        <Shield className="w-3.5 h-3.5" />
                      </span>
                      <div>
                        <span className="font-mono text-[12px] font-medium text-[#1C1C1C]">{p.poaNumber || '—'}</span>
                        <div className="text-[11px] text-[#9A9A9A]">{p.poaType}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-[12px] font-medium text-[#1C1C1C]">{p.case?.caseNumber || '-'}</td>
                  <td className="px-5 py-3.5"><Party name={p.principal?.fullName} /></td>
                  <td className="px-5 py-3.5"><Party name={p.agent?.fullName} /></td>
                  <td className="px-5 py-3.5">
                    <span className={`text-[10px] px-2.5 py-1 rounded-full border font-medium ${STATUS_CLASS[p.status] || ''}`}>
                      {enumLabel('poaStatus', p.status)}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-[12px] text-[#5A5A5A]">{formatDate(p.expiresAt)}</td>
                  <td className="px-5 py-3.5 text-[12px] text-[#5A5A5A] font-mono">{p.najizReferenceNumber || '-'}</td>
                  <td className="px-5 py-3.5 text-[12px] text-[#5A5A5A] font-mono">{p.najizCaseNumber || '-'}</td>
                  <td className="px-5 py-3.5 text-end">
                    {p.case?.id && (
                      <button
                        onClick={() => navigate(`${caseBasePath}/${p.case.id}`)}
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0F3B2E] hover:text-[#C6A85E] transition-colors"
                      >
                        {isArabic ? 'القضية' : 'Case'}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Principal/agent cell with an initials avatar. */
function Party({ name }: { name?: string | null }) {
  if (!name) return <span className="text-[12px] text-[#B4AC9F]">-</span>;
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <div className="flex items-center gap-2">
      <span className="w-6 h-6 rounded-full bg-[#0F3B2E]/8 text-[#0F3B2E] text-[10px] font-semibold flex items-center justify-center shrink-0">{initials}</span>
      <span className="text-[12px] text-[#5A5A5A]">{name}</span>
    </div>
  );
}

export default POATracker;

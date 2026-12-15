import React, { useState } from 'react';
import { Search, Calendar, Clock, Filter } from 'lucide-react';
import { Card, Badge } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
const statusVariants: Record<string, 'success' | 'warning' | 'error'> = { present: 'success', late: 'warning', absent: 'error' };

export const AttendancePage = () => {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('2026-03-05');
  const page = copy.admin.attendancePage;

  const filtered = page.records.filter(a => {
    const matchesSearch = a.name.includes(search);
    const matchesDate = a.date === dateFilter;
    return matchesSearch && matchesDate;
  });

  const todayStats = page.records.filter(a => a.date === dateFilter);
  const presentCount = todayStats.filter(a => a.status === 'present').length;
  const lateCount = todayStats.filter(a => a.status === 'late').length;
  const absentCount = todayStats.filter(a => a.status === 'absent').length;

  return (
    <div className="p-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-end gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6F6F6F]" />
          <input
            type="text"
            placeholder={page.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64 h-12 pl-10 pr-4 bg-white rounded-xl border border-[#DDD6CC] focus:ring-1 focus:ring-[#C6A85E] text-sm"
          />
        </div>
        <select
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="h-12 px-4 bg-white rounded-xl border border-[#DDD6CC] focus:ring-1 focus:ring-[#C6A85E] text-sm appearance-none"
        >
          {page.dates.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#2E7D5B]/10 flex items-center justify-center">
              <Clock className="w-6 h-6 text-[#2E7D5B]" />
            </div>
            <div>
              <p className="text-[#6F6F6F] text-sm">{page.summaryLabels.present}</p>
              <p className="text-3xl font-bold text-[#2E7D5B]">{presentCount}</p>
            </div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#C6A85E]/10 flex items-center justify-center">
              <Clock className="w-6 h-6 text-[#C6A85E]" />
            </div>
            <div>
              <p className="text-[#6F6F6F] text-sm">{page.summaryLabels.late}</p>
              <p className="text-3xl font-bold text-[#C6A85E]">{lateCount}</p>
            </div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#C04B4B]/10 flex items-center justify-center">
              <Clock className="w-6 h-6 text-[#C04B4B]" />
            </div>
            <div>
              <p className="text-[#6F6F6F] text-sm">{page.summaryLabels.absent}</p>
              <p className="text-3xl font-bold text-[#C04B4B]">{absentCount}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Attendance Table */}
      <Card className="overflow-hidden">
        <div className="p-6 border-b border-[#F4EFE9] flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#1C1C1C]">{page.tableTitlePrefix} — {dateFilter}</h3>
          <div className="flex items-center gap-2 text-sm text-[#6F6F6F]">
            <Calendar className="w-4 h-4" />
            <span>{filtered.length} {page.employeeCountSuffix}</span>
          </div>
        </div>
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
              {filtered.map((record, i) => (
                <tr key={i} className="border-b border-[#F4EFE9] hover:bg-[#F4EFE9]/30 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-[#0F3B2E] text-white flex items-center justify-center text-xs font-bold">
                        {record.name.charAt(0)}
                      </div>
                      <span className="font-medium text-[#1C1C1C]">{record.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-[#2E7D5B] font-medium">{record.login}</td>
                  <td className="px-6 py-4 text-[#C04B4B] font-medium">{record.logout}</td>
                  <td className="px-6 py-4 text-[#6F6F6F]">{record.hours}</td>
                  <td className="px-6 py-4 text-[#6F6F6F]">{record.date}</td>
                  <td className="px-6 py-4">
                    <Badge variant={statusVariants[record.status]}>
                      {page.statusLabels[record.status as keyof typeof page.statusLabels]}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

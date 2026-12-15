import { tr } from '@/shared/copy';
import { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft, ChevronRight, X, Trash2, Plus, Users, Lock, CheckCircle2, RotateCcw } from 'lucide-react';
import { useApi } from '@/shared/lib/useApi';
import { getCurrentLanguage } from '@/shared/copy';
import {
  useCalendarEvents, useCreateEvent, useUpdateEvent, useDeleteEvent, useCompleteEvent,
  REMINDER_PRESETS, KIND_COLORS, KIND_SOURCE_LABEL, type CalendarEvent, type CreateEventInput,
} from '@/controllers/calendarController';

type Role = 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';
const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n: number) => String(n).padStart(2, '0');
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isEditable = (e: CalendarEvent) => ['MANUAL', 'MEETING'].includes(e.kind) && !e.sourceType;

function caseHref(role: Role, caseId: string) {
  if (role === 'CLIENT') return `/portal/cases/${caseId}`;
  if (role === 'MANAGER') return `/manager/cases/${caseId}`;
  if (role === 'ADMIN') return `/dashboard/cases/${caseId}`;
  return `/workspace/cases/${caseId}`;
}

export function CalendarBoard({ role }: { role: Role }) {
  const isArabic = getCurrentLanguage() === 'ar';
  const navigate = useNavigate();
  const { get } = useApi();
  const isStaff = role !== 'CLIENT';

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [modal, setModal] = useState<{ mode: 'create' | 'view'; date?: string; event?: CalendarEvent } | null>(null);

  const from = new Date(year, month, 1).toISOString();
  const to = new Date(year, month + 1, 0, 23, 59, 59).toISOString();
  const { data, isLoading } = useCalendarEvents(from, to);
  const events = data?.data || [];

  const byDate = useMemo(() => {
    const m: Record<string, CalendarEvent[]> = {};
    for (const e of events) (m[dateKey(new Date(e.startAt))] ||= []).push(e);
    return m;
  }, [events]);

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const todayKey = dateKey(today);

  const prev = () => (month === 0 ? (setMonth(11), setYear(year - 1)) : setMonth(month - 1));
  const next = () => (month === 11 ? (setMonth(0), setYear(year + 1)) : setMonth(month + 1));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] text-[#1C1C1C]">{isArabic ? 'التقويم' : 'Calendar'}</h1>
        <span className="text-[13px] text-[#6F6F6F]">{events.length} {isArabic ? 'حدث هذا الشهر' : 'events this month'}</span>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-[11px] text-[#6F6F6F]">
        {[[tr('Manual', 'يدوي'), 'bg-blue-500'], [tr('Task', 'مهمة'), 'bg-green-500'], [tr('Hearing', 'جلسة'), 'bg-purple-500'],
          [tr('Doc Request', 'طلب مستند'), 'bg-orange-500'], [tr('Deadline', 'موعد نهائي'), 'bg-red-500'], [tr('Completed', 'مكتمل'), 'bg-gray-400']].map(([l, c]) => (
          <span key={l} className="inline-flex items-center gap-1.5"><span className={`w-2.5 h-2.5 rounded-full ${c}`} />{l}</span>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-[#DDD6CC]/30">
          <button onClick={isArabic ? next : prev} className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-[#F4EFE9] text-[#6F6F6F]"><ChevronLeft className="w-5 h-5" /></button>
          <h2 className="text-[#1C1C1C]">{new Date(year, month, 1).toLocaleDateString(isArabic ? 'ar-SA' : 'en-US', { month: 'long', year: 'numeric' })}</h2>
          <button onClick={isArabic ? prev : next} className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-[#F4EFE9] text-[#6F6F6F]"><ChevronRight className="w-5 h-5" /></button>
        </div>

        <div className="grid grid-cols-7 border-b border-[#DDD6CC]/30">
          {(isArabic ? ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'] : DAYS_EN).map((d) => (
            <div key={d} className="py-3 text-center text-[#6F6F6F] text-[12px] font-semibold">{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {cells.map((day, idx) => {
            if (day === null) return <div key={`e-${idx}`} className="h-24 border-b border-l border-[#DDD6CC]/20" />;
            const key = dateKey(new Date(year, month, day));
            const dayEvents = byDate[key] || [];
            const isToday = key === todayKey;
            return (
              <div key={key} onClick={() => setModal({ mode: 'create', date: key })}
                className="h-24 p-1.5 border-b border-l border-[#DDD6CC]/20 cursor-pointer hover:bg-[#F4EFE9]/50 transition-colors">
                <div className="flex items-center justify-between mb-1">
                  <span className={`w-6 h-6 flex items-center justify-center rounded-full text-[12px] ${isToday ? 'bg-[#C6A85E] text-white font-bold' : 'text-[#1C1C1C]'}`}>{day}</span>
                </div>
                <div className="space-y-0.5 overflow-hidden">
                  {dayEvents.slice(0, 3).map((e) => (
                    <div key={e.id} onClick={(ev) => { ev.stopPropagation(); setModal({ mode: 'view', event: e }); }}
                      className={`px-1.5 py-0.5 rounded text-[10px] text-white truncate ${e.status !== 'UPCOMING' ? 'bg-gray-400' : KIND_COLORS[e.kind] || 'bg-blue-500'}`}>
                      {e.title}
                    </div>
                  ))}
                  {dayEvents.length > 3 && <div className="text-[9px] text-[#9A9A9A] px-1">+{dayEvents.length - 3}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {isLoading && <p className="text-center text-[#9A9A9A] text-[13px]">{isArabic ? 'جار التحميل...' : 'Loading...'}</p>}

      {modal && (
        <EventModal
          role={role} isStaff={isStaff} initial={modal} onClose={() => setModal(null)}
          getCases={() => get<{ data: any[] }>('/cases')}
          openCase={(caseId) => { setModal(null); navigate(caseHref(role, caseId)); }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function EventModal({ role, isStaff, initial, onClose, getCases, openCase }: {
  role: Role; isStaff: boolean;
  initial: { mode: 'create' | 'view'; date?: string; event?: CalendarEvent };
  onClose: () => void;
  getCases: () => Promise<{ data: any[] }>;
  openCase: (caseId: string) => void;
}) {
  const isArabic = getCurrentLanguage() === 'ar';
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const del = useDeleteEvent();
  const complete = useCompleteEvent();

  const ev = initial.event;
  const viewing = initial.mode === 'view';
  const editable = ev ? isEditable(ev) : true;
  // "view" of an editable event starts read-only with an Edit button; auto is always read-only.
  const [editing, setEditing] = useState(initial.mode === 'create');

  const [form, setForm] = useState<CreateEventInput & { time: string; date: string }>(() => {
    const base = ev ? new Date(ev.startAt) : initial.date ? new Date(`${initial.date}T09:00`) : new Date();
    return {
      title: ev?.title || '',
      description: ev?.description || '',
      date: `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`,
      time: `${pad(base.getHours())}:${pad(base.getMinutes())}`,
      priority: (ev?.priority as any) || 'MEDIUM',
      reminderMinutesBefore: ev?.reminderMinutesBefore ?? null,
      relatedCaseId: ev?.relatedCaseId || null,
      audience: 'JUST_ME',
    };
  });

  const [cases, setCases] = useState<any[]>([]);
  useEffect(() => {
    if (isStaff) getCases().then((r) => setCases(r.data || [])).catch(() => {});
  }, [isStaff]);

  const startAtISO = () => new Date(`${form.date}T${form.time || '09:00'}`).toISOString();

  const submit = async () => {
    if (!form.title.trim()) return;
    const payload: CreateEventInput = {
      title: form.title.trim(),
      description: form.description,
      startAt: startAtISO(),
      priority: form.priority,
      reminderMinutesBefore: form.reminderMinutesBefore,
      relatedCaseId: form.relatedCaseId || null,
      audience: isStaff ? form.audience : 'JUST_ME',
    };
    if (ev && editable) await update.mutateAsync({ id: ev.id, ...payload });
    else await create.mutateAsync(payload);
    onClose();
  };

  const fmt = (d: string) => new Date(d).toLocaleString(isArabic ? 'ar-SA' : 'en-US',
    { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[16px] font-medium text-[#1C1C1C]">
            {initial.mode === 'create' ? (isArabic ? 'حدث جديد' : 'New Event') : ev?.title}
          </h3>
          <button onClick={onClose} className="text-[#9A9A9A] hover:text-[#1C1C1C]"><X className="w-5 h-5" /></button>
        </div>

        {/* Read-only view for auto events or non-editing manual */}
        {viewing && !editing ? (
          <div className="space-y-3">
            {ev?.sourceType && ev.sourceType !== 'MANUAL_SHARE' && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6F6F6F] bg-[#F4EFE9] px-2 py-1 rounded-full">
                <Lock className="w-3 h-3" /> {KIND_SOURCE_LABEL[ev.kind] || 'Read-only'}
              </span>
            )}
            {ev?.sourceType === 'MANUAL_SHARE' && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6F6F6F] bg-[#F4EFE9] px-2 py-1 rounded-full">
                <Users className="w-3 h-3" /> {isArabic ? 'تمت مشاركته معك' : 'Shared with you'}
              </span>
            )}
            {ev?.description && <p className="text-[13px] text-[#5A5A5A]">{ev.description}</p>}
            <p className="text-[13px] text-[#6F6F6F]">{ev && fmt(ev.startAt)}</p>
            {ev?.relatedCase && (
              <button onClick={() => openCase(ev.relatedCase!.id)} className="text-[13px] text-[#0F3B2E] underline">
                #{ev.relatedCase.caseNumber} — {ev.relatedCase.title}
              </button>
            )}
            <div className="flex items-center justify-end gap-2 pt-2">
              {/* "Mark done" only applies to your own manual events. Auto events
                  (task/hearing/doc-request/POA/invoice) are read-only mirrors —
                  their status is driven by the underlying record and is
                  re-derived on every sync, so completing them here is a no-op
                  the backend rejects (403). */}
              {ev && editable && ev.status !== 'CANCELLED' && (
                <button
                  onClick={() => complete.mutate(
                    { id: ev.id, completed: ev.status !== 'COMPLETED' },
                    { onSuccess: onClose },
                  )}
                  disabled={complete.isPending}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#0F3B2E] text-[12px] hover:bg-[#F4EFE9] disabled:opacity-50 me-auto"
                >
                  {ev.status === 'COMPLETED'
                    ? <><RotateCcw className="w-3.5 h-3.5" /> {isArabic ? 'إلغاء الإكمال' : 'Mark upcoming'}</>
                    : <><CheckCircle2 className="w-3.5 h-3.5" /> {isArabic ? 'تحديد كمكتمل' : 'Mark done'}</>}
                </button>
              )}
              {editable ? (
                <>
                  <button onClick={() => del.mutate(ev!.id, { onSuccess: onClose })}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-[12px] hover:bg-red-50">
                    <Trash2 className="w-3.5 h-3.5" /> {isArabic ? 'حذف' : 'Delete'}
                  </button>
                  <button onClick={() => setEditing(true)}
                    className="px-3 py-1.5 rounded-lg bg-[#0F3B2E] text-white text-[12px]">{isArabic ? 'تعديل' : 'Edit'}</button>
                </>
              ) : isStaff && ev?.relatedCaseId ? (
                <button
                  onClick={() => { /* switch to create prefilled with this case */
                    setForm((f) => ({ ...f, title: '', description: '', relatedCaseId: ev!.relatedCaseId!, audience: 'CLIENT' }));
                    setEditing(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F3B2E] text-white text-[12px]">
                  <Plus className="w-3.5 h-3.5" /> {isArabic ? 'إضافة تذكير' : 'Add reminder'}
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          /* Create / edit form */
          <div className="space-y-3">
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={isArabic ? 'العنوان *' : 'Title *'}
              className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] text-[13px] focus:outline-none focus:border-[#C6A85E]" />
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={isArabic ? 'الوصف' : 'Description'} rows={2}
              className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] text-[13px] focus:outline-none focus:border-[#C6A85E] resize-none" />
            <div className="flex gap-2">
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="flex-1 px-3 py-2 rounded-lg border border-[#E8E1D8] text-[13px]" />
              <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })}
                className="px-3 py-2 rounded-lg border border-[#E8E1D8] text-[13px]" />
            </div>
            <div className="flex gap-2">
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as any })}
                className="flex-1 px-3 py-2 rounded-lg border border-[#E8E1D8] text-[13px]">
                <option value="HIGH">{isArabic ? 'عالية' : 'High'}</option>
                <option value="MEDIUM">{isArabic ? 'متوسطة' : 'Medium'}</option>
                <option value="LOW">{isArabic ? 'منخفضة' : 'Low'}</option>
              </select>
              <select value={form.reminderMinutesBefore ?? ''} onChange={(e) => setForm({ ...form, reminderMinutesBefore: e.target.value === '' ? null : Number(e.target.value) })}
                className="flex-1 px-3 py-2 rounded-lg border border-[#E8E1D8] text-[13px]">
                {REMINDER_PRESETS.map((p) => <option key={p.label} value={p.value ?? ''}>{isArabic ? p.label : `Reminder: ${p.label}`}</option>)}
              </select>
            </div>
            {isStaff && (
              <>
                <select value={form.relatedCaseId ?? ''} onChange={(e) => setForm({ ...form, relatedCaseId: e.target.value || null })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] text-[13px]">
                  <option value="">{isArabic ? 'قضية مرتبطة (اختياري)' : 'Related case (optional)'}</option>
                  {cases.map((c) => <option key={c.id} value={c.id}>#{c.caseNumber} — {c.title}</option>)}
                </select>
                {form.relatedCaseId && (
                  <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] text-[13px]">
                    <option value="JUST_ME">{isArabic ? 'لي فقط' : 'Just me'}</option>
                    <option value="CLIENT">{isArabic ? 'مشاركة مع العميل' : 'Share with client'}</option>
                    <option value="TEAM">{isArabic ? 'مشاركة مع الفريق' : 'Share with case team'}</option>
                    <option value="CLIENT_TEAM">{isArabic ? 'العميل + الفريق' : 'Client + team'}</option>
                  </select>
                )}
              </>
            )}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button onClick={onClose} className="px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#5A5A5A] text-[12px]">{isArabic ? 'إلغاء' : 'Cancel'}</button>
              <button onClick={submit} disabled={!form.title.trim() || create.isPending || update.isPending}
                className="px-3 py-1.5 rounded-lg bg-[#0F3B2E] text-white text-[12px] disabled:opacity-50">{isArabic ? 'حفظ' : 'Save'}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default CalendarBoard;

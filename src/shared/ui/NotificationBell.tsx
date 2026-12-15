/**
 * NotificationBell — shared, self-contained notification dropdown.
 *
 * One component for every role layout (admin / manager / employee). Fetches the
 * live notification feed (GET /notifications), shows an unread badge, and marks
 * items read via the real backend endpoints (PUT /notifications/:id/read,
 * PUT /notifications/read-all). Plan F3 — reuse the existing model/routes, no
 * mock data, no per-layout reimplementation.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Bell } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { get, put } from '@/services/infrastructure/http/client';
import { useAuth } from '@/hooks/useAuth';
import { resolveNotificationPath } from '@/shared/lib/notificationPath';

type NotificationCategory = 'ACTION_REQUIRED' | 'INFORMATION' | 'COMPLETED' | 'WARNING';

interface ApiNotification {
  id: string;
  title: string;
  description?: string;
  message?: string;
  isRead: boolean;
  actionUrl?: string | null;
  link?: string | null;
  createdAt?: string;
  timestamp?: string;
  category?: NotificationCategory;
}

// Simple colored badge per category (🔴 action / 🟠 warning / 🔵 info / 🟢 done).
const CATEGORY_META: Record<NotificationCategory, { label: string; dot: string; text: string }> = {
  ACTION_REQUIRED: { label: 'Action Required', dot: 'bg-[#C94D4D]', text: 'text-[#C94D4D]' },
  WARNING: { label: 'Warning', dot: 'bg-[#E8975E]', text: 'text-[#E8975E]' },
  INFORMATION: { label: 'Info', dot: 'bg-[#3B82C4]', text: 'text-[#3B82C4]' },
  COMPLETED: { label: 'Completed', dot: 'bg-[#2E7D5B]', text: 'text-[#2E7D5B]' },
};
const CATEGORY_ORDER: Record<NotificationCategory, number> = {
  ACTION_REQUIRED: 0, WARNING: 1, INFORMATION: 2, COMPLETED: 3,
};

function timeAgo(iso?: string): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, Date.now() - then);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function NotificationBell({
  viewAllPath,
  tone = 'light',
}: {
  viewAllPath?: string;
  /** 'dark' for use on dark headers (e.g. employee navbar). */
  tone?: 'light' | 'dark';
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  const { data } = useQuery({
    queryKey: ['notifications', 'bell'],
    queryFn: () => get<{ data: ApiNotification[] }>('/notifications?limit=8'),
    staleTime: 30 * 1000,
  });

  const notifications = useMemo<ApiNotification[]>(() => {
    const list = data?.data ?? [];
    // Action Required first, then Warning/Info/Completed; recency within a group.
    return [...list].sort((a, b) => {
      const ca = CATEGORY_ORDER[a.category ?? 'INFORMATION'];
      const cb = CATEGORY_ORDER[b.category ?? 'INFORMATION'];
      if (ca !== cb) return ca - cb;
      const ta = new Date(a.createdAt || a.timestamp || 0).getTime();
      const tb = new Date(b.createdAt || b.timestamp || 0).getTime();
      return tb - ta;
    });
  }, [data]);
  const unreadCount = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['notifications'] });

  const markOne = useMutation({
    mutationFn: (id: string) => put(`/notifications/${id}/read`, {}),
    onSuccess: invalidate,
  });
  const markAll = useMutation({
    mutationFn: () => put('/notifications/read-all', {}),
    onSuccess: invalidate,
  });

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const handleItemClick = (n: ApiNotification) => {
    if (!n.isRead) markOne.mutate(n.id);
    // Rewrite the stored actionUrl into the current viewer's role namespace so
    // the click always lands on a page this user can open (employee /workspace,
    // client /portal, etc.) rather than a foreign-role path.
    const target = resolveNotificationPath(n.actionUrl || n.link, user?.role);
    if (target) {
      setOpen(false);
      navigate(target);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`relative flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
          tone === 'dark' ? 'text-white/80 hover:bg-white/10' : 'text-[#4A4A4A] hover:bg-[#F2EEE7]'
        }`}
        aria-label="Notifications"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C94D4D] px-1 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-[#E8E1D8] bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-[#E8E1D8] px-4 py-3">
            <p className="text-[13px] font-semibold text-[#1C1C1C]">Notifications</p>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAll.mutate()}
                disabled={markAll.isPending}
                className="text-[12px] font-medium text-[#C6A85E] hover:underline disabled:opacity-50"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12px] text-[#9A9A9A]">No notifications</p>
            ) : (
              notifications.map((n) => (
                <button
                  type="button"
                  key={n.id}
                  onClick={() => handleItemClick(n)}
                  className={`flex w-full flex-col items-start gap-0.5 border-b border-[#F2EEE7] px-4 py-3 text-left transition-colors hover:bg-[#FAF8F4] ${
                    n.isRead ? '' : 'bg-[#C6A85E]/5'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#1C1C1C] line-clamp-1">{n.title}</span>
                    {!n.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-[#C6A85E]" />}
                  </div>
                  <span className="text-[12px] text-[#6F6F6F] line-clamp-2">{n.description || n.message}</span>
                  <div className="flex w-full items-center gap-2">
                    {n.category && (
                      <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${CATEGORY_META[n.category].text}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${CATEGORY_META[n.category].dot}`} />
                        {CATEGORY_META[n.category].label}
                      </span>
                    )}
                    <span className="text-[11px] text-[#9A9A9A]">{timeAgo(n.createdAt || n.timestamp)}</span>
                  </div>
                </button>
              ))
            )}
          </div>

          {viewAllPath && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate(viewAllPath);
              }}
              className="w-full border-t border-[#E8E1D8] px-4 py-2.5 text-center text-[12px] font-medium text-[#0F3B2E] hover:bg-[#F2EEE7]"
            >
              View all
            </button>
          )}
        </div>
      )}
    </div>
  );
}

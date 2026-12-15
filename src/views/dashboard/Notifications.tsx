import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Clock, AlertTriangle, Calendar, Phone, CheckCircle2 } from 'lucide-react';
import { Card, Badge } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { useAuth } from '@/hooks/useAuth';
import { resolveNotificationPath } from '@/shared/lib/notificationPath';

type NotificationType = 'deadline' | 'overdue' | 'meeting' | 'call' | 'case' | 'system';

interface ApiNotification {
  id: string;
  title: string;
  description: string;
  type: string;
  isRead: boolean;
  timestamp?: string;
  createdAt?: string;
  actionUrl?: string | null;
  priority?: string;
}

interface UiNotification {
  id: string;
  title: string;
  description: string;
  type: NotificationType;
  read: boolean;
  time: string;
  actionUrl?: string | null;
  priority?: string;
}

const typeIcons: Record<NotificationType, React.ElementType> = {
  deadline: Clock,
  overdue: AlertTriangle,
  meeting: Calendar,
  call: Phone,
  case: Bell,
  system: CheckCircle2,
};

const typeColors: Record<NotificationType, string> = {
  deadline: '#C6A85E',
  overdue: '#C04B4B',
  meeting: '#0F3B2E',
  call: '#2E7D5B',
  case: '#6F6F6F',
  system: '#6F6F6F',
};

function mapNotificationType(value?: string): NotificationType {
  const type = (value || '').toUpperCase();

  if (type === 'DEADLINE') return 'deadline';
  if (type === 'OVERDUE') return 'overdue';
  if (type === 'MEETING') return 'meeting';
  if (type === 'CALL_FOLLOWUP') return 'call';
  if (type === 'CASE_UPDATE') return 'case';
  return 'system';
}

function formatRelativeTime(value: string, isArabic: boolean): string {
  const target = new Date(value);

  if (Number.isNaN(target.getTime())) {
    return isArabic ? 'غير معروف' : 'Unknown time';
  }

  const diffMs = Date.now() - target.getTime();
  const minutes = Math.floor(diffMs / (1000 * 60));
  const hours = Math.floor(minutes / 60);

  if (minutes < 1) {
    return isArabic ? 'الآن' : 'Just now';
  }

  if (minutes < 60) {
    return isArabic ? `منذ ${minutes} دقيقة` : `${minutes} minutes ago`;
  }

  if (hours < 24) {
    return isArabic ? `منذ ${hours} ساعة` : `${hours} hours ago`;
  }

  if (hours < 48) {
    return isArabic ? 'أمس' : 'Yesterday';
  }

  return target.toLocaleString(isArabic ? 'ar-SA' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const NotificationsPage = () => {
  const page = copy.admin.notificationsPage;
  const isArabic = copy.direction === 'rtl';
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { get, put } = useApi();

  const [filter, setFilter] = useState<string>('all');

  const { data: response, isLoading, error } = useQuery({
    queryKey: ['admin-live-notifications'],
    queryFn: async () => get<{ data: ApiNotification[] }>('/notifications'),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => put(`/notifications/${id}/read`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-live-notifications'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => put('/notifications/read-all'),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-live-notifications'] });
    },
  });

  const notifications = useMemo<UiNotification[]>(() => {
    const list = response?.data || [];

    return list.map((notification) => {
      const timestamp = notification.timestamp || notification.createdAt || '';

      return {
        id: notification.id,
        title: notification.title,
        description: notification.description,
        type: mapNotificationType(notification.type),
        read: notification.isRead,
        time: formatRelativeTime(timestamp, isArabic),
        actionUrl: notification.actionUrl,
        priority: notification.priority,
      };
    });
  }, [isArabic, response?.data]);

  const filtered = notifications.filter((notification) => filter === 'all' || notification.type === filter);
  const unreadCount = notifications.filter((notification) => !notification.read).length;

  const filterOptions = [
    { value: 'all', label: page.filters.all },
    { value: 'deadline', label: page.filters.deadline },
    { value: 'overdue', label: page.filters.overdue },
    { value: 'meeting', label: page.filters.meeting },
    { value: 'call', label: page.filters.call },
    { value: 'case', label: page.filters.case },
    { value: 'system', label: page.filters.system },
  ];

  const markRead = async (notification: UiNotification) => {
    if (notification.read) return;
    await markReadMutation.mutateAsync(notification.id);
  };

  const openNotification = async (notification: UiNotification) => {
    await markRead(notification);

    const target = resolveNotificationPath(notification.actionUrl, user?.role);
    if (target) {
      navigate(target);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#6F6F6F]">
          {isArabic ? 'جاري تحميل الإشعارات...' : 'Loading notifications...'}
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#C94D4D]">
          {isArabic ? 'تعذر تحميل الإشعارات.' : 'Failed to load notifications.'}
        </Card>
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <p className="text-[#6F6F6F] text-sm mt-1">
          {unreadCount > 0
            ? `${page.unreadSummaryPrefix} ${unreadCount} ${page.unreadSummarySuffix}`
            : page.noNewNotifications}
        </p>
        {unreadCount > 0 && (
          <button
            onClick={() => markAllReadMutation.mutate()}
            disabled={markAllReadMutation.isPending}
            className="text-sm text-[#C6A85E] hover:text-[#D4B76A] transition-colors font-medium disabled:opacity-50"
          >
            {page.markAllRead}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {filterOptions.map((item) => (
          <button
            key={item.value}
            onClick={() => setFilter(item.value)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
              filter === item.value
                ? 'bg-[#0F3B2E] text-white'
                : 'bg-white text-[#6F6F6F] border border-[#DDD6CC] hover:border-[#C6A85E]/50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((notification) => {
          const Icon = typeIcons[notification.type];
          const color = typeColors[notification.type];
          const unreadClass =
            copy.direction === 'ltr'
              ? 'border-l-4 border-l-[#C6A85E] bg-[#C6A85E]/[0.02]'
              : 'border-r-4 border-r-[#C6A85E] bg-[#C6A85E]/[0.02]';

          return (
            <Card
              key={notification.id}
              className={`p-5 transition-all duration-200 hover:shadow-md cursor-pointer ${
                !notification.read ? unreadClass : ''
              }`}
            >
              <div className="flex items-start gap-4" onClick={() => openNotification(notification)}>
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${color}15` }}
                >
                  <Icon className="w-5 h-5" style={{ color }} strokeWidth={1.5} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-medium text-[#1C1C1C]">{notification.title}</h4>
                    <Badge
                      variant={
                        notification.type === 'overdue'
                          ? 'error'
                          : notification.type === 'deadline'
                            ? 'warning'
                            : notification.type === 'meeting'
                              ? 'default'
                              : 'neutral'
                      }
                      className="text-[10px] px-2 py-0.5"
                    >
                      {page.typeLabels[notification.type]}
                    </Badge>
                    {!notification.read && <span className="w-2 h-2 rounded-full bg-[#C6A85E]" />}
                  </div>
                  <p className="text-sm text-[#6F6F6F]">{notification.description}</p>
                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-xs text-[#6F6F6F]/60">{notification.time}</span>
                    {notification.priority && (
                      <span className="text-[10px] uppercase tracking-wide text-[#9A9A9A]">
                        {notification.priority}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <Card className="p-12 text-center">
          <Bell className="w-12 h-12 text-[#DDD6CC] mx-auto mb-4" />
          <p className="text-[#6F6F6F]">{page.emptyState}</p>
        </Card>
      )}
    </div>
  );
};

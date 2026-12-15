import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { User, Bell, Lock, Cog, Camera, Save } from 'lucide-react';
import { Card, Button, Badge, cn } from '@/shared/ui/Primitives';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { storageUtils } from '@/services/api';

const tabIcons = {
  profile: User,
  notifications: Bell,
  security: Lock,
  system: Cog,
} as const;

type TabId = 'profile' | 'notifications' | 'security' | 'system';

interface NotificationSettings {
  email_cases: boolean;
  email_invoices: boolean;
  email_tasks: boolean;
  push_cases: boolean;
  push_invoices: boolean;
  push_tasks: boolean;
  sms_urgent: boolean;
  sms_payments: boolean;
}

interface SecuritySession {
  id: string;
  device: string;
  location: string;
  time: string;
  active: boolean;
}

interface SettingsData {
  profile: {
    fullName: string;
    email: string;
    phone: string;
    role: string;
    jobTitle: string;
    bio: string;
  };
  notifications: NotificationSettings;
  security: {
    sessions: SecuritySession[];
  };
  system: {
    officeName: string;
    defaultCurrency: 'SAR' | 'USD' | 'EUR' | 'AED' | 'KWD';
    timeZone: string;
    language: 'EN' | 'AR';
  };
}

interface SettingsResponse {
  data: SettingsData;
}

const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  email_cases: true,
  email_invoices: true,
  email_tasks: true,
  push_cases: true,
  push_invoices: true,
  push_tasks: true,
  sms_urgent: true,
  sms_payments: false,
};

const DEFAULT_SETTINGS_DATA: SettingsData = {
  profile: {
    fullName: '',
    email: '',
    phone: '',
    role: 'ADMIN',
    jobTitle: '',
    bio: '',
  },
  notifications: DEFAULT_NOTIFICATION_SETTINGS,
  security: {
    sessions: [],
  },
  system: {
    officeName: 'MMM Legal Group',
    defaultCurrency: 'SAR',
    timeZone: 'Asia/Riyadh',
    language: 'EN',
  },
};

interface ProfileSavePayload {
  fullName: string;
  phone: string;
  jobTitle: string;
  bio: string;
}

interface ResetDatabasePayload {
  confirmationText: string;
  secondConfirmationText: string;
  confirmIrreversible: boolean;
}

export const SettingsPage = () => {
  const page = copy.admin.settingsPage;
  const isArabic = copy.direction === 'rtl';
  const [activeTab, setActiveTab] = useState<TabId>('profile');
  const { get, put, post } = useApi();
  const queryClient = useQueryClient();

  const { data: response, isLoading, error } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => get<SettingsResponse>('/settings'),
    staleTime: 30 * 1000,
  });

  const settingsData = response?.data || DEFAULT_SETTINGS_DATA;

  const refreshSettings = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
  };

  const profileMutation = useMutation({
    mutationFn: async (payload: ProfileSavePayload) => {
      await put('/settings/profile', payload);
    },
    onSuccess: refreshSettings,
  });

  const notificationMutation = useMutation({
    mutationFn: async (payload: NotificationSettings) => {
      await put('/settings/notifications', payload);
    },
    onSuccess: refreshSettings,
  });

  const changePasswordMutation = useMutation({
    mutationFn: async (payload: {
      currentPassword: string;
      newPassword: string;
      confirmPassword: string;
    }) => {
      await put('/settings/security/password', payload);
    },
  });

  const endSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      await post('/settings/security/end-session', { sessionId });
    },
    onSuccess: refreshSettings,
  });

  const systemMutation = useMutation({
    mutationFn: async (payload: {
      officeName: string;
      defaultCurrency: SettingsData['system']['defaultCurrency'];
      timeZone: string;
      language: SettingsData['system']['language'];
    }) => {
      await put('/settings/system', payload);
    },
    onSuccess: refreshSettings,
  });

  const resetDatabaseMutation = useMutation({
    mutationFn: async (payload: ResetDatabasePayload) => {
      await post('/settings/system/reset-database', payload);
    },
  });

  const handleResetDatabase = async (payload: ResetDatabasePayload) => {
    await resetDatabaseMutation.mutateAsync(payload);
    window.setTimeout(() => {
      storageUtils.clearAuth();
      window.location.href = '/';
    }, 1200);
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'profile':
        return (
          <ProfileSection
            data={settingsData.profile}
            isSaving={profileMutation.isPending}
            onSave={(payload) => profileMutation.mutateAsync(payload)}
          />
        );
      case 'notifications':
        return (
          <NotificationsSection
            data={settingsData.notifications}
            isSaving={notificationMutation.isPending}
            onSave={(payload) => notificationMutation.mutateAsync(payload)}
          />
        );
      case 'security':
        return (
          <SecuritySection
            sessions={settingsData.security.sessions}
            isSavingPassword={changePasswordMutation.isPending}
            isEndingSession={endSessionMutation.isPending}
            onChangePassword={(payload) =>
              changePasswordMutation.mutateAsync(payload)
            }
            onEndSession={(sessionId) => endSessionMutation.mutateAsync(sessionId)}
          />
        );
      case 'system':
        return (
          <SystemSection
            data={settingsData.system}
            isSaving={systemMutation.isPending}
            isResetting={resetDatabaseMutation.isPending}
            onSave={(payload) => systemMutation.mutateAsync(payload)}
            onResetDatabase={handleResetDatabase}
          />
        );
      default:
        return (
          <ProfileSection
            data={settingsData.profile}
            isSaving={profileMutation.isPending}
            onSave={(payload) => profileMutation.mutateAsync(payload)}
          />
        );
    }
  };

  if (isLoading) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#6F6F6F]">
          {isArabic ? 'جاري تحميل الإعدادات...' : 'Loading settings...'}
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <Card className="p-8 text-center text-[#C94D4D]">
          {isArabic ? 'تعذر تحميل الإعدادات.' : 'Failed to load settings.'}
        </Card>
      </div>
    );
  }

  return (
    <div className="p-8 space-y-6">
      <div className="flex flex-col lg:flex-row gap-6">
        <Card className="lg:w-64 shrink-0 p-3">
          <nav className="flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
            {page.tabs.map((tab) => {
              const Icon = tabIcons[tab.id as keyof typeof tabIcons];

              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as TabId)}
                  className={cn(
                    'flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap',
                    activeTab === tab.id
                      ? 'bg-[#C6A85E]/10 text-[#C6A85E]'
                      : 'text-[#6F6F6F] hover:bg-[#F4EFE9] hover:text-[#1C1C1C]',
                  )}
                >
                  <Icon className="w-5 h-5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </Card>

        <div className="flex-1 min-w-0">{renderContent()}</div>
      </div>
    </div>
  );
};

interface ProfileSectionProps {
  data: SettingsData['profile'];
  isSaving: boolean;
  onSave: (payload: ProfileSavePayload) => Promise<unknown>;
}

const ProfileSection = ({ data, isSaving, onSave }: ProfileSectionProps) => {
  const page = copy.admin.settingsPage.profile;
  const isArabic = copy.direction === 'rtl';
  const avatarButtonPosition = copy.direction === 'ltr' ? '-right-1' : '-left-1';
  const [form, setForm] = useState<ProfileSavePayload>({
    fullName: data.fullName,
    phone: data.phone,
    jobTitle: data.jobTitle,
    bio: data.bio,
  });
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setForm({
      fullName: data.fullName,
      phone: data.phone,
      jobTitle: data.jobTitle,
      bio: data.bio,
    });
  }, [data]);

  const profileInitial =
    form.fullName.trim().charAt(0).toUpperCase() || page.avatarInitial;

  const handleSave = async () => {
    setStatusMessage('');
    setErrorMessage('');

    if (!form.fullName.trim()) {
      setErrorMessage(
        isArabic
          ? 'الاسم الكامل مطلوب.'
          : 'Full name is required.'
      );
      return;
    }

    try {
      await onSave(form);
      setStatusMessage(
        isArabic
          ? 'تم حفظ بيانات الملف الشخصي بنجاح.'
          : 'Profile settings saved successfully.'
      );
    } catch {
      setErrorMessage(
        isArabic
          ? 'تعذر حفظ بيانات الملف الشخصي.'
          : 'Failed to save profile settings.'
      );
    }
  };

  return (
    <Card className="p-8">
      <h2 className="text-lg font-bold text-[#1C1C1C] mb-6">{page.heading}</h2>

      <div className="flex items-center gap-6 mb-8 pb-8 border-b border-[#F4EFE9]">
        <div className="relative">
          <div className="w-20 h-20 rounded-2xl bg-[#0F3B2E] text-[#C6A85E] flex items-center justify-center text-2xl font-bold">
            {profileInitial}
          </div>
          <button
            className={`absolute -bottom-1 ${avatarButtonPosition} w-8 h-8 rounded-full bg-[#C6A85E] text-white flex items-center justify-center shadow-md`}
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>
        <div>
          <h3 className="font-bold text-[#1C1C1C]">{form.fullName || page.name}</h3>
          <p className="text-sm text-[#6F6F6F]">{page.role}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.fullName}</label>
          <input
            type="text"
            value={form.fullName}
            onChange={(event) =>
              setForm((previous) => ({ ...previous, fullName: event.target.value }))
            }
            className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.email}</label>
          <input
            type="email"
            value={data.email}
            readOnly
            disabled
            className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] text-sm disabled:text-[#6F6F6F] disabled:cursor-not-allowed"
          />
          <p className="text-xs text-[#9A9A9A] mt-1">
            {isArabic
              ? 'لا يمكن تعديل البريد الإلكتروني من إعدادات الملف الشخصي.'
              : 'Email cannot be changed from profile settings.'}
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.phone}</label>
          <input
            type="tel"
            value={form.phone}
            onChange={(event) =>
              setForm((previous) => ({ ...previous, phone: event.target.value }))
            }
            className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm"
            dir="ltr"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.jobTitle}</label>
          <input
            type="text"
            value={form.jobTitle}
            onChange={(event) =>
              setForm((previous) => ({ ...previous, jobTitle: event.target.value }))
            }
            className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm"
          />
        </div>
      </div>

      <div className="mt-6">
        <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.bioLabel}</label>
        <textarea
          rows={3}
          value={form.bio}
          onChange={(event) =>
            setForm((previous) => ({ ...previous, bio: event.target.value }))
          }
          className="w-full px-4 py-3 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm resize-none"
        />
      </div>

      {statusMessage && (
        <p className="mt-4 text-sm text-[#2E7D5B]">{statusMessage}</p>
      )}

      {errorMessage && (
        <p className="mt-4 text-sm text-[#C94D4D]">{errorMessage}</p>
      )}

      <div className="flex justify-end mt-8">
        <Button icon={Save} onClick={handleSave} disabled={isSaving}>
          {isSaving
            ? isArabic
              ? 'جاري الحفظ...'
              : 'Saving...'
            : page.saveButton}
        </Button>
      </div>
    </Card>
  );
};

interface NotificationsSectionProps {
  data: NotificationSettings;
  isSaving: boolean;
  onSave: (payload: NotificationSettings) => Promise<unknown>;
}

const NotificationsSection = ({
  data,
  isSaving,
  onSave,
}: NotificationsSectionProps) => {
  const page = copy.admin.settingsPage.notifications;
  const isArabic = copy.direction === 'rtl';
  const [settings, setSettings] = useState<NotificationSettings>(data);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setSettings(data);
  }, [data]);

  const toggle = (key: keyof NotificationSettings) => {
    setSettings((previous) => ({ ...previous, [key]: !previous[key as keyof typeof previous] }));
  };

  const handleSave = async () => {
    setStatusMessage('');
    setErrorMessage('');

    try {
      await onSave(settings);
      setStatusMessage(
        isArabic
          ? 'تم حفظ تفضيلات الإشعارات.'
          : 'Notification preferences saved.'
      );
    } catch {
      setErrorMessage(
        isArabic
          ? 'تعذر حفظ تفضيلات الإشعارات.'
          : 'Failed to save notification preferences.'
      );
    }
  };

  const ToggleSwitch = ({ active, onClick }: { active: boolean; onClick: () => void }) => {
    const knobClass =
      copy.direction === 'ltr'
        ? active
          ? 'left-6'
          : 'left-1'
        : active
          ? 'right-1'
          : 'right-6';

    return (
      <button
        onClick={onClick}
        className={cn(
          'w-12 h-7 rounded-full transition-all duration-200 relative shrink-0',
          active ? 'bg-[#C6A85E]' : 'bg-[#DDD6CC]',
        )}
      >
        <div className={cn('w-5 h-5 rounded-full bg-white absolute top-1 transition-all duration-200 shadow-sm', knobClass)} />
      </button>
    );
  };

  return (
    <Card className="p-8">
      <h2 className="text-lg font-bold text-[#1C1C1C] mb-6">{page.heading}</h2>

      <div className="space-y-8">
        <div>
          <h3 className="font-medium text-[#1C1C1C] mb-4 pb-2 border-b border-[#F4EFE9]">{page.emailSection.title}</h3>
          <div className="space-y-4">
            {page.emailSection.items.map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[#1C1C1C]">{item.label}</p>
                  <p className="text-xs text-[#6F6F6F]">{item.desc}</p>
                </div>
                <ToggleSwitch
                  active={settings[item.key as keyof NotificationSettings]}
                  onClick={() => toggle(item.key as keyof NotificationSettings)}
                />
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="font-medium text-[#1C1C1C] mb-4 pb-2 border-b border-[#F4EFE9]">{page.appSection.title}</h3>
          <div className="space-y-4">
            {page.appSection.items.map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-4">
                <p className="text-sm font-medium text-[#1C1C1C]">{item.label}</p>
                <ToggleSwitch
                  active={settings[item.key as keyof NotificationSettings]}
                  onClick={() => toggle(item.key as keyof NotificationSettings)}
                />
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="font-medium text-[#1C1C1C] mb-4 pb-2 border-b border-[#F4EFE9]">{page.smsSection.title}</h3>
          <div className="space-y-4">
            {page.smsSection.items.map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[#1C1C1C]">{item.label}</p>
                  {item.desc && <p className="text-xs text-[#6F6F6F]">{item.desc}</p>}
                </div>
                <ToggleSwitch
                  active={settings[item.key as keyof NotificationSettings]}
                  onClick={() => toggle(item.key as keyof NotificationSettings)}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {statusMessage && (
        <p className="mt-4 text-sm text-[#2E7D5B]">{statusMessage}</p>
      )}

      {errorMessage && (
        <p className="mt-4 text-sm text-[#C94D4D]">{errorMessage}</p>
      )}

      <div className="flex justify-end mt-8">
        <Button icon={Save} onClick={handleSave} disabled={isSaving}>
          {isSaving
            ? isArabic
              ? 'جاري الحفظ...'
              : 'Saving...'
            : page.saveButton}
        </Button>
      </div>
    </Card>
  );
};

interface SecuritySectionProps {
  sessions: SecuritySession[];
  isSavingPassword: boolean;
  isEndingSession: boolean;
  onChangePassword: (payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<unknown>;
  onEndSession: (sessionId: string) => Promise<unknown>;
}

const SecuritySection = ({
  sessions,
  isSavingPassword,
  isEndingSession,
  onChangePassword,
  onEndSession,
}: SecuritySectionProps) => {
  const page = copy.admin.settingsPage.security;
  const isArabic = copy.direction === 'rtl';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [endingSessionId, setEndingSessionId] = useState<string | null>(null);

  const handleChangePassword = async () => {
    setStatusMessage('');
    setErrorMessage('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setErrorMessage(
        isArabic
          ? 'يرجى تعبئة كل حقول كلمة المرور.'
          : 'Please fill all password fields.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage(
        isArabic
          ? 'كلمتا المرور غير متطابقتين.'
          : 'New passwords do not match.'
      );
      return;
    }

    try {
      await onChangePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatusMessage(
        isArabic
          ? 'تم تحديث كلمة المرور بنجاح.'
          : 'Password updated successfully.'
      );
    } catch {
      setErrorMessage(
        isArabic
          ? 'تعذر تحديث كلمة المرور.'
          : 'Failed to update password.'
      );
    }
  };

  const handleEndSession = async (sessionId: string) => {
    setStatusMessage('');
    setErrorMessage('');
    setEndingSessionId(sessionId);

    try {
      await onEndSession(sessionId);
      setStatusMessage(
        isArabic
          ? 'تم إنهاء الجلسة.'
          : 'Session ended successfully.'
      );
    } catch {
      setErrorMessage(
        isArabic
          ? 'تعذر إنهاء الجلسة.'
          : 'Failed to end session.'
      );
    } finally {
      setEndingSessionId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-8">
        <h2 className="text-lg font-bold text-[#1C1C1C] mb-6">{page.changePasswordHeading}</h2>
        <div className="space-y-5 max-w-md">
          <div>
            <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.currentPassword}</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm"
              placeholder="••••••••"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.newPassword}</label>
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm"
              placeholder="••••••••"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.confirmPassword}</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm"
              placeholder="••••••••"
            />
          </div>
          <Button onClick={handleChangePassword} disabled={isSavingPassword}>
            {isSavingPassword
              ? isArabic
                ? 'جاري التحديث...'
                : 'Updating...'
              : page.updateButton}
          </Button>
        </div>

        {statusMessage && (
          <p className="mt-4 text-sm text-[#2E7D5B]">{statusMessage}</p>
        )}

        {errorMessage && (
          <p className="mt-4 text-sm text-[#C94D4D]">{errorMessage}</p>
        )}
      </Card>

      <Card className="p-8">
        <h2 className="text-lg font-bold text-[#1C1C1C] mb-4">{page.sessionsHeading}</h2>
        <p className="text-sm text-[#6F6F6F] mb-6">{page.sessionsSubtitle}</p>
        <div className="space-y-3">
          {sessions.length === 0 && (
            <p className="text-sm text-[#9A9A9A]">
              {isArabic ? 'لا توجد جلسات مسجلة.' : 'No recent sessions found.'}
            </p>
          )}

          {sessions.map((session) => (
            <div key={session.id} className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#F4EFE9]/30 border border-[#F4EFE9]">
              <div>
                <p className="text-sm font-medium text-[#1C1C1C]">{session.device}</p>
                <p className="text-xs text-[#6F6F6F]">{session.location} · {session.time}</p>
              </div>
              {session.active ? (
                <Badge variant="success">{page.activeBadge}</Badge>
              ) : (
                <Button
                  variant="ghost"
                  className="h-8 text-xs border border-[#DDD6CC]"
                  onClick={() => handleEndSession(session.id)}
                  disabled={isEndingSession && endingSessionId === session.id}
                >
                  {isEndingSession && endingSessionId === session.id
                    ? isArabic
                      ? 'جاري الإنهاء...'
                      : 'Ending...'
                    : page.endSessionButton}
                </Button>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

interface SystemSectionProps {
  data: SettingsData['system'];
  isSaving: boolean;
  isResetting: boolean;
  onSave: (payload: SettingsData['system']) => Promise<unknown>;
  onResetDatabase: (payload: ResetDatabasePayload) => Promise<unknown>;
}

const SystemSection = ({
  data,
  isSaving,
  isResetting,
  onSave,
  onResetDatabase,
}: SystemSectionProps) => {
  const page = copy.admin.settingsPage.system;
  const isArabic = copy.direction === 'rtl';
  const [form, setForm] = useState<SettingsData['system']>(data);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [showDangerConfirm, setShowDangerConfirm] = useState(false);
  const [confirmationText, setConfirmationText] = useState('');
  const [secondConfirmationText, setSecondConfirmationText] = useState('');
  const [confirmIrreversible, setConfirmIrreversible] = useState(false);

  useEffect(() => {
    setForm(data);
  }, [data]);

  const currencyOptions = useMemo(
    () => [
      {
        value: 'SAR' as const,
        label: isArabic ? 'ريال سعودي (SAR)' : 'Saudi Riyal (SAR)',
      },
      {
        value: 'USD' as const,
        label: isArabic ? 'دولار أمريكي (USD)' : 'US Dollar (USD)',
      },
      {
        value: 'EUR' as const,
        label: isArabic ? 'يورو (EUR)' : 'Euro (EUR)',
      },
      {
        value: 'AED' as const,
        label: isArabic ? 'درهم إماراتي (AED)' : 'UAE Dirham (AED)',
      },
      {
        value: 'KWD' as const,
        label: isArabic ? 'دينار كويتي (KWD)' : 'Kuwaiti Dinar (KWD)',
      },
    ],
    [isArabic]
  );

  const timezoneOptions = useMemo(
    () => [
      {
        value: 'Asia/Riyadh',
        label: isArabic ? 'توقيت الرياض (GMT+3)' : 'Riyadh Time (GMT+3)',
      },
      {
        value: 'Asia/Dubai',
        label: isArabic ? 'توقيت دبي (GMT+4)' : 'Dubai Time (GMT+4)',
      },
      {
        value: 'UTC',
        label: 'UTC',
      },
    ],
    [isArabic]
  );

  const languageOptions = useMemo(
    () => [
      {
        value: 'EN' as const,
        label: isArabic ? 'English' : 'English',
      },
      {
        value: 'AR' as const,
        label: isArabic ? 'العربية' : 'Arabic',
      },
    ],
    [isArabic]
  );

  const handleSaveSystem = async () => {
    setStatusMessage('');
    setErrorMessage('');

    if (!form.officeName.trim()) {
      setErrorMessage(
        isArabic
          ? 'اسم المكتب مطلوب.'
          : 'Office name is required.'
      );
      return;
    }

    try {
      await onSave(form);
      setStatusMessage(
        isArabic
          ? 'تم حفظ إعدادات النظام.'
          : 'System settings saved.'
      );
    } catch {
      setErrorMessage(
        isArabic
          ? 'تعذر حفظ إعدادات النظام.'
          : 'Failed to save system settings.'
      );
    }
  };

  const handleResetDatabase = async () => {
    setStatusMessage('');
    setErrorMessage('');

    if (confirmationText.trim().toUpperCase() !== 'DELETE') {
      setErrorMessage(
        isArabic
          ? 'يجب كتابة DELETE للتأكيد.'
          : 'You must type DELETE to continue.'
      );
      return;
    }

    if (secondConfirmationText.trim().toUpperCase() !== 'RESET') {
      setErrorMessage(
        isArabic
          ? 'يجب كتابة RESET كتأكيد ثانٍ.'
          : 'You must type RESET as the second confirmation.'
      );
      return;
    }

    if (!confirmIrreversible) {
      setErrorMessage(
        isArabic
          ? 'يجب تأكيد أن العملية غير قابلة للتراجع.'
          : 'You must acknowledge this action is irreversible.'
      );
      return;
    }

    const finalConfirm = window.confirm(
      isArabic
        ? 'هل أنت متأكد؟ سيتم حذف كل بيانات قاعدة البيانات نهائياً.'
        : 'Are you sure? This will permanently delete all database records.'
    );

    if (!finalConfirm) {
      return;
    }

    try {
      await onResetDatabase({
        confirmationText,
        secondConfirmationText,
        confirmIrreversible,
      });

      setStatusMessage(
        isArabic
          ? 'تمت إعادة تعيين قاعدة البيانات. سيتم تسجيل خروجك الآن.'
          : 'Database reset completed. You will be logged out now.'
      );
    } catch {
      setErrorMessage(
        isArabic
          ? 'تعذرت إعادة تعيين قاعدة البيانات.'
          : 'Failed to reset the database.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-8">
        <h2 className="text-lg font-bold text-[#1C1C1C] mb-6">{page.heading}</h2>
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.officeName}</label>
              <input
                type="text"
                value={form.officeName}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, officeName: event.target.value }))
                }
                className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.defaultCurrency}</label>
              <select
                value={form.defaultCurrency}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    defaultCurrency: event.target.value as SettingsData['system']['defaultCurrency'],
                  }))
                }
                className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm appearance-none"
              >
                {currencyOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.timezone}</label>
              <select
                value={form.timeZone}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, timeZone: event.target.value }))
                }
                className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm appearance-none"
              >
                {timezoneOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.language}</label>
              <select
                value={form.language}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    language: event.target.value as SettingsData['system']['language'],
                  }))
                }
                className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] text-sm appearance-none"
              >
                {languageOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {statusMessage && (
          <p className="mt-4 text-sm text-[#2E7D5B]">{statusMessage}</p>
        )}

        {errorMessage && (
          <p className="mt-4 text-sm text-[#C94D4D]">{errorMessage}</p>
        )}

        <div className="flex justify-end mt-8">
          <Button icon={Save} onClick={handleSaveSystem} disabled={isSaving}>
            {isSaving
              ? isArabic
                ? 'جاري الحفظ...'
                : 'Saving...'
              : page.saveButton}
          </Button>
        </div>
      </Card>

      <Card className="p-8 border-[#C04B4B]/20">
        <h2 className="text-lg font-bold text-[#C04B4B] mb-2">{page.dangerHeading}</h2>
        <p className="text-sm text-[#6F6F6F] mb-4">{page.dangerText}</p>
        <Button
          variant="outline"
          className="border-[#C04B4B] text-[#C04B4B] hover:bg-[#C04B4B] hover:text-white"
          onClick={() => setShowDangerConfirm((previous) => !previous)}
        >
          {page.dangerButton}
        </Button>

        {showDangerConfirm && (
          <div className="mt-5 rounded-xl border border-[#C04B4B]/30 bg-[#C04B4B]/5 p-4 space-y-4">
            <p className="text-sm text-[#6F6F6F]">
              {isArabic
                ? 'للمتابعة: اكتب DELETE ثم RESET، ثم فعّل التأكيد النهائي.'
                : 'To continue: type DELETE, then type RESET, then confirm the irreversible action.'}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={confirmationText}
                onChange={(event) => setConfirmationText(event.target.value)}
                placeholder={isArabic ? 'اكتب DELETE' : 'Type DELETE'}
                className="h-11 px-3 rounded-lg border border-[#DDD6CC] bg-white text-sm"
              />

              <input
                type="text"
                value={secondConfirmationText}
                onChange={(event) => setSecondConfirmationText(event.target.value)}
                placeholder={isArabic ? 'اكتب RESET' : 'Type RESET'}
                className="h-11 px-3 rounded-lg border border-[#DDD6CC] bg-white text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-[#1C1C1C]">
              <input
                type="checkbox"
                checked={confirmIrreversible}
                onChange={(event) => setConfirmIrreversible(event.target.checked)}
              />
              <span>
                {isArabic
                  ? 'أؤكد أن هذا الإجراء غير قابل للتراجع وسيحذف كل السجلات.'
                  : 'I understand this action is irreversible and will delete all records.'}
              </span>
            </label>

            <div className="flex justify-end">
              <Button
                variant="outline"
                className="border-[#C04B4B] text-[#C04B4B] hover:bg-[#C04B4B] hover:text-white"
                onClick={handleResetDatabase}
                disabled={isResetting}
              >
                {isResetting
                  ? isArabic
                    ? 'جاري إعادة التعيين...'
                    : 'Resetting...'
                  : isArabic
                    ? 'تأكيد حذف كل البيانات'
                    : 'Confirm Delete All Data'}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

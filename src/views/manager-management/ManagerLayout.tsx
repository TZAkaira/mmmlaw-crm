import logoWide from '@/shared/assets/logo-mmm-wide.png';
import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import {
  LayoutDashboard,
  Inbox,
  Briefcase,
  MessageSquare,
  FileText,
  Users,
  BarChart3,
  ListTodo,
  UserCircle,
  Languages,
  ChevronDown,
  LogOut,
  User,
  Shield,
} from 'lucide-react';
import { cn } from '@/shared/ui/Primitives';
import { NotificationBell } from '@/shared/ui/NotificationBell';
import { getCurrentLanguage, toggleLanguage } from '@/shared/copy';
import { useAuth } from '@/hooks/useAuth';
import { authAPI } from '@/services/api';
import { getInitials, getRoleDisplayName } from '@/shared/lib/userHelpers';

export function ManagerLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentLanguage = getCurrentLanguage();
  const isArabic = currentLanguage === 'ar';
  const { logout: logoutFromContext, token, user } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const navItems = [
    { path: '/manager/dashboard', label: isArabic ? 'لوحة التحكم' : 'Dashboard', icon: LayoutDashboard },
    { path: '/manager/intakes', label: isArabic ? 'طلبات التكليف' : 'Intake Queue', icon: Inbox },
    { path: '/manager/cases', label: isArabic ? 'القضايا' : 'Cases', icon: Briefcase },
    { path: '/manager/poa-tracker', label: isArabic ? 'الوكالات' : 'POA Tracker', icon: Shield },
    { path: '/manager/messages', label: isArabic ? 'الرسائل' : 'Messages', icon: MessageSquare },
    { path: '/manager/invoices', label: isArabic ? 'الفواتير' : 'Invoices', icon: FileText },
    { path: '/manager/team', label: isArabic ? 'الفريق' : 'Team', icon: Users },
    { path: '/manager/reports', label: isArabic ? 'التقارير' : 'Reports', icon: BarChart3 },
    { path: '/manager/tasks', label: isArabic ? 'المهام' : 'Tasks', icon: ListTodo },
    { path: '/manager/profile', label: isArabic ? 'الملف الشخصي' : 'Profile', icon: UserCircle },
  ];

  const isActive = (path: string) => {
    if (path === '/manager/dashboard') {
      return (
        location.pathname === '/manager' ||
        location.pathname === '/manager/' ||
        location.pathname === '/manager/dashboard'
      );
    }

    return location.pathname.startsWith(path);
  };

  const currentTitle = () => {
    if (
      location.pathname === '/manager' ||
      location.pathname === '/manager/' ||
      location.pathname === '/manager/dashboard'
    ) {
      return isArabic ? 'لوحة تحكم المدير' : 'Manager Dashboard';
    }

    if (location.pathname.startsWith('/manager/intakes')) {
      return isArabic ? 'طلبات التكليف' : 'Intake Queue';
    }

    if (location.pathname.startsWith('/manager/cases/')) {
      return isArabic ? 'تفاصيل القضية' : 'Case Details';
    }

    if (location.pathname.startsWith('/manager/cases')) {
      return isArabic ? 'القضايا' : 'Cases';
    }

    if (location.pathname.startsWith('/manager/poa-tracker')) {
      return isArabic ? 'متابعة الوكالات' : 'POA Tracker';
    }

    if (location.pathname.startsWith('/manager/messages')) {
      return isArabic ? 'الرسائل' : 'Messages';
    }

    if (location.pathname.startsWith('/manager/invoices')) {
      return isArabic ? 'الفواتير' : 'Invoices';
    }

    if (location.pathname.startsWith('/manager/team/') && location.pathname.endsWith('/assign')) {
      return isArabic ? 'تعيين مهمة' : 'Assign Task';
    }

    if (location.pathname.startsWith('/manager/team/')) {
      return isArabic ? 'أداء الموظف' : 'Employee Performance';
    }

    if (location.pathname.startsWith('/manager/team')) {
      return isArabic ? 'إدارة الفريق' : 'Team Management';
    }

    if (location.pathname.startsWith('/manager/reports')) {
      return isArabic ? 'تقارير الأداء' : 'Performance Reports';
    }

    if (location.pathname.startsWith('/manager/tasks/new')) {
      return isArabic ? 'تعيين مهمة' : 'Assign Task';
    }

    if (location.pathname.startsWith('/manager/tasks')) {
      return isArabic ? 'مهام الفريق' : 'Team Tasks';
    }

    if (location.pathname.startsWith('/manager/profile')) {
      return isArabic ? 'الملف الشخصي' : 'Profile';
    }

    return isArabic ? 'لوحة تحكم المدير' : 'Manager Dashboard';
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      if (token) {
        await authAPI.logout(token);
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      logoutFromContext();
      navigate('/workspace/login', { replace: true });
    }
  };

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setShowUserMenu(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, []);

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className="admin-glass-shell min-h-screen font-[Cairo] selection:bg-[#C6A85E] selection:text-white"
    >
      <aside
        className={cn(
          'admin-glass-sidebar w-72 h-screen flex flex-col fixed top-0 z-50 text-white',
          isArabic ? 'right-0' : 'left-0'
        )}
      >
        <div className="h-24 flex items-center px-4 border-b border-white/12">
          <div className="flex items-center justify-center w-full">
            <img src={logoWide} alt="MMM Legal Group" className="h-16 w-auto object-contain" />
          </div>
        </div>

        <nav className="flex-1 py-6 flex flex-col gap-1 px-3">
          {navItems.map((item) => {
            const active = isActive(item.path);
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={cn(
                  'w-full flex items-center gap-4 px-5 py-3.5 rounded-xl transition-all duration-200 group relative',
                  active
                    ? 'bg-[#C6A85E]/15 text-[#C6A85E]'
                    : 'text-[#E8E1D8]/60 hover:bg-[#123F35] hover:text-white'
                )}
              >
                {active && (
                  <div
                    className={cn(
                      'absolute top-2 bottom-2 w-[3px] bg-[#C6A85E]',
                      isArabic ? 'left-0 rounded-r-full' : 'right-0 rounded-l-full'
                    )}
                  />
                )}
                <item.icon
                  className={cn(
                    'w-5 h-5 transition-colors',
                    active ? 'text-[#C6A85E]' : 'group-hover:text-[#C6A85E]/70'
                  )}
                  strokeWidth={1.5}
                />
                <span className="font-medium text-[15px]">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-5 border-t border-white/12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C6A85E] flex items-center justify-center text-[#0F3B2E] font-bold">
              {user ? getInitials(user.fullName) : '?'}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-sm font-medium text-white block truncate">{user?.fullName || (isArabic ? 'مدير' : 'Manager')}</span>
              <span className="text-xs text-white/40">{user ? getRoleDisplayName(user.role as any) : (isArabic ? 'مدير' : 'Manager')}</span>
            </div>
            <button
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="text-white/30 hover:text-[#C04B4B] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title={isArabic ? 'تسجيل خروج' : 'Log out'}
            >
              <LogOut className={cn('w-4 h-4', isLoggingOut && 'animate-spin')} />
            </button>
          </div>
        </div>
      </aside>

      <div
        className={cn(
          'admin-shell-content min-h-screen flex flex-col transition-all duration-300',
          isArabic ? 'mr-72' : 'ml-72'
        )}
      >
        <header className="admin-frost-header h-20 px-8 flex items-center justify-between sticky top-0 z-40 border-b">
          <h2 className="text-xl font-bold text-[#1C1C1C]">{currentTitle()}</h2>

          <div className="flex items-center gap-5 relative">
            <button
              onClick={() => {
                toggleLanguage();
                window.location.reload();
              }}
              className="h-10 px-3 rounded-xl hover:bg-[#F4EFE9] flex items-center gap-2 text-[#6F6F6F] transition-colors"
              title={currentLanguage === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
            >
              <Languages className="w-4 h-4" strokeWidth={1.5} />
              <span className="text-xs font-medium">{currentLanguage === 'ar' ? 'EN' : 'AR'}</span>
            </button>

            <NotificationBell />

            <div className="h-8 w-px bg-[#DDD6CC]" />

            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setShowUserMenu((previous) => !previous)}
                className={cn(
                  'flex items-center gap-2 px-3 py-2 rounded-xl transition-colors',
                  showUserMenu ? 'bg-[#F4EFE9]' : 'hover:bg-[#F4EFE9]'
                )}
              >
                <div className="w-8 h-8 rounded-lg bg-[#0F3B2E] text-[#C6A85E] flex items-center justify-center text-xs font-bold">
                  {user ? getInitials(user.fullName) : 'M'}
                </div>
                <ChevronDown className="w-4 h-4 text-[#6F6F6F]" />
              </button>

              {showUserMenu && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-[#DDD6CC] bg-white shadow-xl z-[120] p-2">
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      navigate('/manager/profile');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-[#1C1C1C] hover:bg-[#F4EFE9]"
                  >
                    <User className="w-4 h-4 text-[#6F6F6F]" />
                    <span>{isArabic ? 'الملف الشخصي' : 'Profile'}</span>
                  </button>
                  <button
                    onClick={handleLogout}
                    disabled={isLoggingOut}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-[#1C1C1C] hover:bg-[#F4EFE9] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <LogOut className={cn('w-4 h-4 text-[#C04B4B]', isLoggingOut && 'animate-spin')} />
                    <span>{isArabic ? 'تسجيل خروج' : 'Log out'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="admin-shell-content flex-1 overflow-x-hidden max-w-[1440px] w-full">
          <div className="p-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

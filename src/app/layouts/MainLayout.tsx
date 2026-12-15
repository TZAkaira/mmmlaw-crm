import { tr } from '@/shared/copy';
import logoWide from '@/shared/assets/logo-mmm-wide.png';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router';
import {
  LayoutDashboard,
  Users,
  UserCog,
  Briefcase,
  ClipboardList,
  Clock,
  TrendingUp,
  Bell,
  ScrollText,
  Settings,
  MessageSquare,
  CircleDollarSign,
  ChevronDown,
  LogOut,
  Languages,
  Inbox,
  Shield,
} from 'lucide-react';
import { cn } from '@/shared/ui/Primitives';
import { copy, getCurrentLanguage, toggleLanguage } from '@/shared/copy';
import { useAuth } from '@/hooks/useAuth';
import { authAPI } from '@/services/api';
import { getRoleDisplayName, getInitials } from '@/shared/lib/userHelpers';
import { NotificationBell } from '@/shared/ui/NotificationBell';

const menuIcons = {
  '/dashboard': LayoutDashboard,
  '/dashboard/intakes': Inbox,
  '/dashboard/managers': UserCog,
  '/dashboard/employees': Users,
  '/dashboard/cases': Briefcase,
  '/dashboard/poa-tracker': Shield,
  '/dashboard/invoices': CircleDollarSign,
  '/dashboard/messages': MessageSquare,
  '/dashboard/tasks': ClipboardList,
  '/dashboard/attendance': Clock,
  '/dashboard/productivity': TrendingUp,
  '/dashboard/notifications': Bell,
  '/dashboard/system-logs': ScrollText,
  '/dashboard/settings': Settings,
};

export const MainLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const adminShell = copy.shell.admin;
  const currentLanguage = getCurrentLanguage();
  const isArabic = currentLanguage === 'ar';
  const { logout: logoutFromContext, token, user } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const isActive = (path: string) => {
    if (path === '/dashboard') return location.pathname === '/dashboard' || location.pathname === '/dashboard/';
    return location.pathname.startsWith(path);
  };

  const currentTitle = () => {
    if (location.pathname.startsWith('/dashboard/employees/')) return adminShell.pageTitles.employeeDetail;
    if (location.pathname.startsWith('/dashboard/managers/')) return adminShell.pageTitles.managerDetail;
    if (location.pathname.startsWith('/dashboard/cases/')) return adminShell.pageTitles.caseDetail;
    const pathKey = location.pathname as keyof typeof adminShell.pageTitles;
    return adminShell.pageTitles[pathKey] || adminShell.pageTitles['/'];
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      // Call logout endpoint on backend
      if (token) {
        await authAPI.logout(token);
      }
    } catch (error) {
      console.error('Logout error:', error);
      // Proceed with logout anyway, even if backend fails
    } finally {
      // Clear auth context (token and user from localStorage)
      logoutFromContext();
      
      // Redirect to login page
      navigate('/user-login', { replace: true });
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
    <div dir={copy.direction} className="admin-glass-shell min-h-screen font-[Cairo] selection:bg-[#C6A85E] selection:text-white">
      {/* Sidebar */}
      <aside
        className={cn(
          'admin-glass-sidebar w-72 h-screen flex flex-col fixed top-0 z-50 text-white',
          isArabic ? 'right-0' : 'left-0'
        )}
      >
        {/* Logo */}
        <div className="h-24 flex items-center px-4 border-b border-white/12">
          <div className="flex items-center justify-center w-full">
            <img src={logoWide} alt="MMM Legal Group" className="h-16 w-auto object-contain" />
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-6 flex flex-col gap-1 px-3">
          {adminShell.navigation.map((item) => {
            const fullPath = item.id === '/' ? '/dashboard' : `/dashboard${item.id}`;
            const active = isActive(fullPath);
            const ItemIcon = menuIcons[fullPath as keyof typeof menuIcons];
            return (
              <button
                key={item.id}
                onClick={() => navigate(fullPath)}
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
                <ItemIcon className={cn(
                  'w-5 h-5 transition-colors',
                  active ? 'text-[#C6A85E]' : 'group-hover:text-[#C6A85E]/70'
                )} strokeWidth={1.5} />
                <span className="font-medium text-[15px]">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Profile */}
        <div className="p-5 border-t border-white/12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C6A85E] flex items-center justify-center text-[#0F3B2E] font-bold">
              {user ? getInitials(user.fullName) : '?'}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-sm font-medium text-white block">{user?.fullName || 'User'}</span>
              <span className="text-xs text-white/40">{user ? getRoleDisplayName(user.role as any) : 'Loading...'}</span>
            </div>
            <button
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="text-white/30 hover:text-[#C04B4B] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title={adminShell.profile.logoutTitle}
            >
              <LogOut className={`w-4 h-4 ${isLoggingOut ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div
        className={cn(
          'admin-shell-content min-h-screen flex flex-col transition-all duration-300',
          isArabic ? 'mr-72' : 'ml-72'
        )}
      >
        {/* Header */}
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

            {/* Divider */}
            <div className="h-8 w-px bg-[#DDD6CC]" />

            {/* Notifications */}
            <button
              onClick={() => navigate('/dashboard/messages')}
              aria-label={tr('Messages', 'الرسائل')}
              className={cn(
                'w-10 h-10 rounded-xl flex items-center justify-center text-[#6F6F6F] relative transition-colors',
                isActive('/dashboard/messages') ? 'bg-[#F4EFE9]' : 'hover:bg-[#F4EFE9]'
              )}
            >
              <MessageSquare className="w-5 h-5" strokeWidth={1.5} />
              <span className="absolute top-2 right-2 w-2 h-2 bg-[#C04B4B] rounded-full border-2 border-white" />
            </button>

            <NotificationBell viewAllPath="/dashboard/notifications" />

            {/* User Dropdown */}
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => {
                  setShowUserMenu((previous) => !previous);
                }}
                className={cn(
                  'flex items-center gap-2 px-3 py-2 rounded-xl transition-colors',
                  showUserMenu ? 'bg-[#F4EFE9]' : 'hover:bg-[#F4EFE9]'
                )}
              >
                <div className="w-8 h-8 rounded-lg bg-[#0F3B2E] text-[#C6A85E] flex items-center justify-center text-xs font-bold">
                  {user ? getInitials(user.fullName) : adminShell.profile.initial}
                </div>
                <ChevronDown className="w-4 h-4 text-[#6F6F6F]" />
              </button>

              {showUserMenu && (
                <div className={cn('absolute mt-2 w-48 rounded-xl border border-[#DDD6CC] bg-white shadow-xl z-[120] p-2', isArabic ? 'left-0' : 'right-0')}>
                  <button
                    onClick={handleLogout}
                    disabled={isLoggingOut}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-[#1C1C1C] hover:bg-[#F4EFE9] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <LogOut className={cn('w-4 h-4 text-[#C04B4B]', isLoggingOut && 'animate-spin')} />
                    <span>{adminShell.profile.logoutTitle}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="admin-shell-content flex-1 overflow-x-hidden max-w-[1440px] w-full">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

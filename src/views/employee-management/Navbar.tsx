import logoWide from '@/shared/assets/logo-mmm-wide.png';
import { useState } from "react";
import { useNavigate, useLocation } from "react-router";
import { User, LogOut, ChevronDown, Menu, X, LayoutDashboard, ListTodo, CalendarDays, UserCircle, Languages, Briefcase, MessageSquare } from "lucide-react";
import { getCurrentLanguage, toggleLanguage } from '@/shared/copy';
import { useAuth } from '@/hooks/useAuth';
import { authAPI } from '@/services/api';
import { getInitials, getRoleDisplayName } from '@/shared/lib/userHelpers';
import { NotificationBell } from '@/shared/ui/NotificationBell';

export function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { logout: logoutFromContext, token, user } = useAuth();
  const isArabic = getCurrentLanguage() === 'ar';

  const navItems = [
    { path: '/workspace/dashboard', label: isArabic ? 'لوحة المهام' : 'Dashboard', icon: LayoutDashboard },
    { path: '/workspace/tasks', label: isArabic ? 'كل المهام' : 'My Tasks', icon: ListTodo },
    { path: '/workspace/cases', label: isArabic ? 'القضايا' : 'Cases', icon: Briefcase },
    { path: '/workspace/messages', label: isArabic ? 'الرسائل' : 'Messages', icon: MessageSquare },
    { path: '/workspace/calendar', label: isArabic ? 'التقويم' : 'Calendar', icon: CalendarDays },
    { path: '/workspace/profile', label: isArabic ? 'الملف الشخصي' : 'Profile', icon: UserCircle },
  ];

  const profileName = user?.fullName || (isArabic ? 'مستخدم' : 'User');
  const profileShort = user?.fullName?.split(' ')[0] || (isArabic ? 'مستخدم' : 'User');
  const profileInitial = user ? getInitials(user.fullName) : '?';
  const profileEmail = user?.email || '';
  const profileLabel = isArabic ? 'الملف الشخصي' : 'Profile';
  const signOutLabel = isArabic ? 'تسجيل الخروج' : 'Sign Out';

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

  return (
    <nav className="workspace-frost-nav sticky top-0 z-50">
      <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between">
        {/* Logo - Right side (RTL) */}
        <div
          className="flex items-center gap-3 cursor-pointer"
          onClick={() => navigate('/workspace/dashboard')}
        >
          <img src={logoWide} alt="MMM Legal Group" className="h-11 w-auto object-contain" />
        </div>

        {/* Center nav links */}
        <div className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const isActive =
              location.pathname === item.path ||
              location.pathname.startsWith(`${item.path}/`);
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`px-5 py-2 rounded-xl transition-all duration-300 flex items-center gap-2 ${
                  isActive
                    ? "bg-[#C6A85E]/20 text-[#C6A85E]"
                    : "text-white/60 hover:text-white hover:bg-white/5"
                }`}
                style={{ fontSize: '14px' }}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Profile dropdown + mobile menu - Left side (RTL) */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              toggleLanguage();
              window.location.reload();
            }}
            className="h-9 px-2.5 rounded-lg hover:bg-white/5 transition-colors flex items-center gap-1.5 text-white/80"
            title={isArabic ? 'Switch to English' : 'التبديل إلى العربية'}
          >
            <Languages className="w-4 h-4" />
            <span className="text-xs font-medium">{isArabic ? 'EN' : 'AR'}</span>
          </button>

          <NotificationBell tone="dark" />

          <div className="relative">
            <button
              onClick={() => setProfileOpen(!profileOpen)}
              className="hidden md:flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/5 transition-all duration-300"
            >
              <div className="w-8 h-8 bg-[#C6A85E]/20 rounded-full flex items-center justify-center">
                <span className="text-[#C6A85E]" style={{ fontSize: '13px', fontWeight: 700 }}>{profileInitial}</span>
              </div>
              <span className="hidden lg:block text-white/80" style={{ fontSize: '14px' }}>
                {profileShort}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-white/50 transition-transform duration-300 ${
                  profileOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {profileOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setProfileOpen(false)}
                />
                <div className="absolute left-0 top-full mt-2 w-52 bg-white rounded-2xl shadow-[0px_8px_24px_rgba(0,0,0,0.1)] py-2 z-50">
                  <div className="px-4 py-2 border-b border-[#DDD6CC]/50 mb-1">
                    <p className="text-[#1C1C1C]" style={{ fontSize: '14px', fontWeight: 600 }}>{profileName}</p>
                    <p className="text-[#6F6F6F]" style={{ fontSize: '12px' }}>{profileEmail}</p>
                  </div>
                  <button
                    onClick={() => {
                      navigate('/workspace/profile');
                      setProfileOpen(false);
                    }}
                    className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-[#F4EFE9] transition-colors text-[#1C1C1C]"
                    style={{ fontSize: '14px' }}
                  >
                    <User className="w-4 h-4 text-[#6F6F6F]" />
                    <span>{profileLabel}</span>
                  </button>
                  <div className="mx-3 my-1 border-t border-[#DDD6CC]" />
                  <button
                    onClick={handleLogout}
                    disabled={isLoggingOut}
                    className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-red-50/50 text-[#C04B4B] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ fontSize: '14px' }}
                  >
                    <LogOut className={`w-4 h-4 ${isLoggingOut ? 'animate-spin' : ''}`} />
                    <span>{signOutLabel}</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden text-white/80 p-2"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile nav */}
      {mobileOpen && (
        <div className="workspace-frost-mobile md:hidden border-t border-white/10 px-4 py-3 space-y-1">
          {/* Mobile user info */}
          <div className="flex items-center gap-3 px-4 py-3 mb-2 border-b border-white/10">
            <div className="w-9 h-9 bg-[#C6A85E]/20 rounded-full flex items-center justify-center">
              <span className="text-[#C6A85E]" style={{ fontSize: '14px', fontWeight: 700 }}>{profileInitial}</span>
            </div>
            <div>
              <p className="text-white/90" style={{ fontSize: '14px' }}>{profileName}</p>
              <p className="text-white/40" style={{ fontSize: '12px' }}>{profileEmail}</p>
            </div>
          </div>

          {navItems.map((item) => {
            const isActive =
              location.pathname === item.path ||
              location.pathname.startsWith(`${item.path}/`);
            return (
              <button
                key={item.path}
                onClick={() => {
                  navigate(item.path);
                  setMobileOpen(false);
                }}
                className={`w-full text-left px-4 py-2.5 rounded-xl transition-all duration-300 flex items-center gap-3 ${
                  isActive
                    ? "bg-[#C6A85E]/20 text-[#C6A85E]"
                    : "text-white/60 hover:text-white hover:bg-white/5"
                }`}
                style={{ fontSize: '14px' }}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
          <div className="border-t border-white/10 pt-2 mt-2">
            <button
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="w-full text-left px-4 py-2.5 rounded-xl text-[#C04B4B]/80 hover:bg-white/5 transition-all flex items-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ fontSize: '14px' }}
            >
              <LogOut className={`w-4 h-4 ${isLoggingOut ? 'animate-spin' : ''}`} />
              {signOutLabel}
            </button>
          </div>
        </div>
      )}
    </nav>
  );
}
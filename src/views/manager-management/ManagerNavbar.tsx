import logoWide from '@/shared/assets/logo-mmm-wide.png';
import { useState } from "react";
import { useNavigate, useLocation } from "react-router";
import { User, LogOut, ChevronDown, Menu, X, LayoutDashboard, Users, BarChart3, ListTodo, UserCircle, Languages, Inbox, Briefcase, MessageSquare, FileText } from "lucide-react";
import { getCurrentLanguage, toggleLanguage } from '@/shared/copy';
import { useAuth } from '@/hooks/useAuth';
import { authAPI } from '@/services/api';
import { getInitials, getRoleDisplayName } from '@/shared/lib/userHelpers';

export function ManagerNavbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { logout: logoutFromContext, token, user } = useAuth();
  const isArabic = getCurrentLanguage() === 'ar';

  // Manager-specific navigation items
  const navItems = [
    { path: '/manager/dashboard', label: isArabic ? 'لوحة التحكم' : 'Dashboard', icon: LayoutDashboard },
    { path: '/manager/intakes', label: isArabic ? 'طلبات التكليف' : 'Intake Queue', icon: Inbox },
    { path: '/manager/cases', label: isArabic ? 'القضايا' : 'Cases', icon: Briefcase },
    { path: '/manager/messages', label: isArabic ? 'الرسائل' : 'Messages', icon: MessageSquare },
    { path: '/manager/invoices', label: isArabic ? 'الفواتير' : 'Invoices', icon: FileText },
    { path: '/manager/team', label: isArabic ? 'الفريق' : 'Team', icon: Users },
    { path: '/manager/reports', label: isArabic ? 'التقارير' : 'Reports', icon: BarChart3 },
    { path: '/manager/tasks', label: isArabic ? 'المهام' : 'Tasks', icon: ListTodo },
    { path: '/manager/profile', label: isArabic ? 'الملف الشخصي' : 'Profile', icon: UserCircle },
  ];

  const profileName = user?.fullName || (isArabic ? 'مدير' : 'Manager');
  const profileShort = user?.fullName?.split(' ')[0] || (isArabic ? 'مدير' : 'Manager');
  const profileInitial = user ? getInitials(user.fullName) : '?';
  const profileEmail = user?.email || '';
  const profileLabel = isArabic ? 'الملف الشخصي' : 'Profile';
  const signOutLabel = isArabic ? 'تسجيل الخروج' : 'Sign Out';
  const managerBadge = isArabic ? 'مدير' : 'Manager';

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
      <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-3">
        {/* Logo - Right side (RTL) */}
        <div
          className="flex items-center gap-3 cursor-pointer shrink-0"
          onClick={() => navigate('/manager/dashboard')}
        >
          <img src={logoWide} alt="MMM Legal Group" className="h-11 w-auto object-contain" />
          <div className="hidden xl:flex items-center gap-1.5 px-2 py-1 bg-[#C6A85E]/15 rounded-lg">
            <div className="w-2 h-2 rounded-full bg-[#C6A85E]" />
            <span className="text-xs font-medium text-[#C6A85E]">{managerBadge}</span>
          </div>
        </div>

        {/* Center nav links */}
        <div className="hidden md:flex flex-1 min-w-0 items-center justify-center px-2">
          <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [-ms-overflow-style:none]">
            {navItems.map((item) => {
              const isActive =
                location.pathname === item.path ||
                location.pathname.startsWith(`${item.path}/`);
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={`px-3 py-2 rounded-xl transition-all duration-300 flex items-center gap-1.5 shrink-0 ${
                    isActive
                      ? "bg-[#C6A85E]/20 text-[#C6A85E]"
                      : "text-white/60 hover:text-white hover:bg-white/5"
                  }`}
                  style={{ fontSize: '13px' }}
                  title={item.label}
                >
                  <item.icon className="w-4 h-4" />
                  <span className="hidden xl:inline">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Profile dropdown + mobile menu - Left side (RTL) */}
        <div className="flex items-center gap-2 shrink-0">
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
                    <p className="text-sm font-semibold text-[#1C1C1C]">{profileName}</p>
                    <p className="text-xs text-[#6F6F6F]">{profileEmail}</p>
                    <p className="text-xs text-[#C6A85E] font-medium mt-1">{managerBadge}</p>
                  </div>
                  <button
                    onClick={() => {
                      navigate('/manager/profile');
                      setProfileOpen(false);
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-[#F4EFE9] transition-colors flex items-center gap-2 text-sm text-[#1C1C1C]"
                  >
                    <User className="w-4 h-4" />
                    {profileLabel}
                  </button>
                  <button
                    onClick={handleLogout}
                    disabled={isLoggingOut}
                    className="w-full text-left px-4 py-2 hover:bg-red-50 transition-colors flex items-center gap-2 text-sm text-red-600 disabled:opacity-50"
                  >
                    <LogOut className="w-4 h-4" />
                    {isLoggingOut ? 'Signing out...' : signOutLabel}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Mobile menu button */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 hover:bg-white/5 rounded-lg transition-colors"
          >
            {mobileOpen ? (
              <X className="w-5 h-5 text-white" />
            ) : (
              <Menu className="w-5 h-5 text-white" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="workspace-frost-mobile md:hidden border-t border-white/10">
          <div className="max-w-[1200px] mx-auto px-6 py-4 space-y-2">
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
                  className={`w-full text-left px-4 py-2.5 rounded-lg transition-all flex items-center gap-2.5 ${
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
        </div>
      )}
    </nav>
  );
}

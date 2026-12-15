import image_f7cb8c9e9b00fffee351ca1d20e0fb8e8ba89290 from '@/shared/assets/f7cb8c9e9b00fffee351ca1d20e0fb8e8ba89290.png';
import React from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router';
import imgRectangle1 from '@/shared/assets/2c8101a53118294077ef1d66a59e1d54aceaafe4.png';
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  Clock,
  TrendingUp,
  Bell,
  Settings,
  Bell as BellIcon,
  MessageSquare,
  Search,
  ChevronDown,
  LogOut,
} from 'lucide-react';
import { cn } from '@/shared/ui/Primitives';
import { useAuth } from '@/hooks/useAuth';
import { getRoleDisplayName, getInitials } from '@/shared/lib/userHelpers';

const menuItems = [
  { id: '/', label: 'لوحة التحكم', icon: LayoutDashboard },
  { id: '/employees', label: 'الموظفين', icon: Users },
  { id: '/tasks', label: 'إدارة المهام', icon: ClipboardList },
  { id: '/attendance', label: 'الحضور والانصراف', icon: Clock },
  { id: '/productivity', label: 'الإنتاجية', icon: TrendingUp },
  { id: '/notifications', label: 'الإشعارات', icon: Bell },
  { id: '/settings', label: 'الإعدادات', icon: Settings },
];

const pageTitles: Record<string, string> = {
  '/': 'لوحة التحكم',
  '/employees': 'إدارة الموظفين',
  '/tasks': 'إدارة المهام',
  '/attendance': 'الحضور والانصراف',
  '/productivity': 'إنتاجية الموظفين',
  '/notifications': 'الإشعارات',
  '/settings': 'الإعدادات',
};

export const MainLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const currentTitle = () => {
    if (location.pathname.startsWith('/employees/')) return 'ملف الموظف';
    return pageTitles[location.pathname] || 'لوحة التحكم';
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#E8E1D8] font-[Cairo] selection:bg-[#C6A85E] selection:text-white">
      {/* Sidebar */}
      <aside className="w-72 h-screen bg-[#0F3B2E] flex flex-col fixed right-0 top-0 z-50 shadow-2xl text-white">
        {/* Logo */}
        <div className="h-24 flex items-center px-4 border-b border-[#123F35]">
          <div className="flex items-center justify-center w-full">
             <img src={image_f7cb8c9e9b00fffee351ca1d20e0fb8e8ba89290} />
            
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-6 flex flex-col gap-1 px-3">
          {menuItems.map((item) => {
            const active = isActive(item.id);
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={cn(
                  'w-full flex items-center gap-4 px-5 py-3.5 rounded-xl transition-all duration-200 group relative',
                  active
                    ? 'bg-[#C6A85E]/15 text-[#C6A85E]'
                    : 'text-[#E8E1D8]/60 hover:bg-[#123F35] hover:text-white'
                )}
              >
                {active && (
                  <div className="absolute left-0 top-2 bottom-2 w-[3px] bg-[#C6A85E] rounded-r-full" />
                )}
                <item.icon className={cn(
                  'w-5 h-5 transition-colors',
                  active ? 'text-[#C6A85E]' : 'group-hover:text-[#C6A85E]/70'
                )} strokeWidth={1.5} />
                <span className="font-medium text-[15px]">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Profile */}
        <div className="p-5 border-t border-[#123F35]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C6A85E] flex items-center justify-center text-[#0F3B2E] font-bold">
              {user ? getInitials(user.fullName) : '?'}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-sm font-medium text-white block">{user?.fullName || 'User'}</span>
              <span className="text-xs text-white/40">{user ? getRoleDisplayName(user.role as any) : 'Loading...'}</span>
            </div>
            <button
              onClick={() => navigate('/login')}
              className="text-white/30 hover:text-[#C04B4B] transition-colors"
              title="تسجيل خروج"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="mr-72 min-h-screen flex flex-col transition-all duration-300">
        {/* Header */}
        <header className="h-20 bg-white/80 backdrop-blur-md px-8 flex items-center justify-between sticky top-0 z-40 border-b border-[#DDD6CC]/30">
          <h2 className="text-xl font-bold text-[#1C1C1C]">{currentTitle()}</h2>

          <div className="flex items-center gap-5">
            {/* Search */}
            <div className="relative">
              <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6F6F6F]" />
              <input
                type="text"
                placeholder="بحث..."
                className="w-72 h-10 pr-10 pl-4 bg-[#F4EFE9] rounded-xl border-none focus:ring-1 focus:ring-[#C6A85E] text-sm text-[#1C1C1C] placeholder:text-[#6F6F6F]/70"
              />
            </div>

            {/* Divider */}
            <div className="h-8 w-px bg-[#DDD6CC]" />

            {/* Notifications */}
            <button className="w-10 h-10 rounded-xl hover:bg-[#F4EFE9] flex items-center justify-center text-[#6F6F6F] relative transition-colors">
              <MessageSquare className="w-5 h-5" strokeWidth={1.5} />
              <span className="absolute top-2 right-2 w-2 h-2 bg-[#C04B4B] rounded-full border-2 border-white" />
            </button>
            <button className="w-10 h-10 rounded-xl hover:bg-[#F4EFE9] flex items-center justify-center text-[#6F6F6F] relative transition-colors">
              <Bell className="w-5 h-5" strokeWidth={1.5} />
              <span className="absolute top-2 right-2 w-2 h-2 bg-[#C04B4B] rounded-full border-2 border-white" />
            </button>

            {/* User Dropdown */}
            <button className="flex items-center gap-2 hover:bg-[#F4EFE9] px-3 py-2 rounded-xl transition-colors">
              <div className="w-8 h-8 rounded-lg bg-[#0F3B2E] text-[#C6A85E] flex items-center justify-center text-xs font-bold">
                م
              </div>
              <ChevronDown className="w-4 h-4 text-[#6F6F6F]" />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-x-hidden max-w-[1440px] w-full">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
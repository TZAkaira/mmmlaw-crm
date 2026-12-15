import React, { useState, useRef, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import {
  Scale,
  ChevronDown,
  User,
  LogOut,
  Shield,
  Languages,
} from 'lucide-react';
import { cn } from '@/shared/ui/Primitives';
import { copy, getCurrentLanguage, toggleLanguage } from '@/shared/copy';
import { useAuth } from '@/hooks/useAuth';
import { authAPI } from '@/services/api';
import { getRoleDisplayName, getInitials } from '@/shared/lib/userHelpers';
import { NotificationBell } from '@/shared/ui/NotificationBell';

export const ClientLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const portalShell = copy.shell.portal;
  const currentLanguage = getCurrentLanguage();
  const { logout: logoutFromContext, token, user } = useAuth();

  const isActive = (path: string) => {
    if (path === '/portal') return location.pathname === '/portal';
    return location.pathname.startsWith(path);
  };

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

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
      navigate('/portal/login', { replace: true });
    }
  };

  return (
    <div dir={copy.direction} className="client-portal-shell min-h-screen flex flex-col font-[Cairo] selection:bg-[#C6A85E]/20 selection:text-[#0F3B2E]">
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <motion.div
          initial={{ opacity: 0.3, x: 0, y: 0 }}
          animate={{ opacity: [0.26, 0.36, 0.26], x: [0, 28, 0], y: [0, -20, 0] }}
          transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-24 -left-24 h-[420px] w-[420px] rounded-full bg-[#0F3B2E]/25 blur-3xl"
        />
        <motion.div
          initial={{ opacity: 0.22, x: 0, y: 0 }}
          animate={{ opacity: [0.2, 0.34, 0.2], x: [0, -34, 0], y: [0, 24, 0] }}
          transition={{ duration: 30, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -bottom-24 -right-24 h-[420px] w-[420px] rounded-full bg-[#C6A85E]/35 blur-3xl"
        />
      </div>

      {/* ── Top Navigation ── */}
      <nav className="portal-frost-nav sticky top-0 z-50 border-b">
        <div className="max-w-[1100px] mx-auto px-6">
          <div className="h-[64px] flex items-center justify-between">
            {/* Right: Logo */}
            <button
              onClick={() => navigate('/portal')}
              className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
            >
              <div className="w-8 h-8 bg-gradient-to-br from-[#0F3B2E] via-[#184F3F] to-[#0B2B22] rounded-lg flex items-center justify-center shadow-[0_8px_20px_rgba(15,59,46,0.28)]">
                <Scale className="w-4 h-4 text-[#C6A85E]" />
              </div>
              <span className="text-[14px] text-[#10251E] tracking-wide hidden sm:block">
                MMM LEGAL
              </span>
            </button>

            {/* Center: Nav Links */}
            <div className="hidden md:flex items-center gap-1">
              {portalShell.navigation.map((link) => {
                const active = isActive(link.path);
                return (
                  <button
                    key={link.path}
                    onClick={() => navigate(link.path)}
                    className={cn(
                      'relative px-4 py-2 rounded-lg text-[13px] transition-all duration-200',
                      active
                        ? 'text-[#0F3B2E]'
                        : 'text-[#6F6F6F] hover:text-[#1C1C1C] hover:bg-[#F4EFE9]'
                    )}
                  >
                    {link.label}
                    {active && (
                      <motion.div
                        layoutId="portalNavIndicator"
                        className="absolute bottom-0 left-3 right-3 h-[2px] bg-[#C6A85E] rounded-full"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Left: Notifications + Language + Profile */}
            <div className="relative flex items-center gap-2" ref={dropdownRef}>
              <NotificationBell />

              <button
                onClick={() => {
                  toggleLanguage();
                  window.location.reload();
                }}
                className="h-9 px-2.5 rounded-lg hover:bg-[#F4EFE9] transition-colors flex items-center gap-1.5 text-[#6F6F6F]"
                title={currentLanguage === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
              >
                <Languages className="w-3.5 h-3.5" />
                <span className="text-[11px] font-medium">{currentLanguage === 'ar' ? 'EN' : 'AR'}</span>
              </button>

              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#F4EFE9] transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-[#0F3B2E] text-[#C6A85E] flex items-center justify-center text-[11px]">
                  {user ? getInitials(user.fullName) : '?'}
                </div>
                <span className="text-[13px] text-[#6F6F6F] hidden sm:block">{user?.fullName || 'User'}</span>
                <ChevronDown className={cn(
                  'w-3.5 h-3.5 text-[#6F6F6F] transition-transform duration-200',
                  profileOpen && 'rotate-180'
                )} />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.15 }}
                    className="absolute left-0 top-full mt-2 w-56 bg-white rounded-xl border border-[#E8E1D8] shadow-[0_12px_40px_rgba(0,0,0,0.08)] overflow-hidden z-50"
                  >
                    <div className="p-4 border-b border-[#F4EFE9]">
                      <p className="text-[13px] text-[#1C1C1C]">{user?.fullName || 'User'}</p>
                      <p className="text-[11px] text-[#6F6F6F] mt-0.5">{user?.email || ''}</p>
                    </div>
                    <div className="p-1.5">
                      <button
                        onClick={() => { navigate('/portal/profile'); setProfileOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] text-[#6F6F6F] hover:bg-[#F4EFE9] hover:text-[#1C1C1C] transition-colors"
                      >
                        <User className="w-4 h-4" strokeWidth={1.5} />
                        {portalShell.profile.profileLabel}
                      </button>
                      <button
                        onClick={handleLogout}
                        disabled={isLoggingOut}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] text-[#6F6F6F] hover:bg-[#C04B4B]/5 hover:text-[#C04B4B] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <LogOut className={`w-4 h-4 ${isLoggingOut ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                        {portalShell.profile.logoutLabel}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="md:hidden border-t border-[#F4EFE9] overflow-x-auto">
          <div className="flex items-center gap-0.5 px-4 py-1.5">
            {portalShell.navigation.map((link) => {
              const active = isActive(link.path);
              return (
                <button
                  key={link.path}
                  onClick={() => navigate(link.path)}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-[12px] whitespace-nowrap transition-colors',
                    active ? 'text-[#0F3B2E] bg-[#E8E1D8]/40' : 'text-[#6F6F6F]'
                  )}
                >
                  {link.label}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* ── Page Content ── */}
      <main className="client-portal-content relative z-10 flex-1 pb-16">
        <Outlet />
      </main>

      {/* ── Footer ── */}
      <footer className="relative z-10 mt-auto border-t border-white/45 bg-white/35 backdrop-blur-md py-6">
        <div className="max-w-[900px] mx-auto px-6 flex items-center justify-center gap-2">
          <Shield className="w-3 h-3 text-[#6F6F6F]/30" />
          <span className="text-[11px] text-[#6F6F6F]/40">
            {portalShell.footer}
          </span>
        </div>
      </footer>
    </div>
  );
};

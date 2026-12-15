import React, { useState, useRef, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import {
  Scale,
  ChevronDown,
  User,
  LogOut,
  Briefcase,
  FileText,
  FolderOpen,
  MessageCircle,
  Shield,
} from 'lucide-react';
import { cn } from '@/shared/ui/Primitives';

const navLinks = [
  { path: '/portal', label: 'الرئيسية' },
  { path: '/portal/cases', label: 'قضاياتي' },
  { path: '/portal/invoices', label: 'الفواتير' },
  { path: '/portal/documents', label: 'المستندات' },
  { path: '/portal/messages', label: 'الرسائل' },
];

const pageTitles: Record<string, string> = {
  '/portal': 'الرئيسية',
  '/portal/cases': 'قضاياتي',
  '/portal/invoices': 'الفواتير',
  '/portal/documents': 'المستندات',
  '/portal/messages': 'الرسائل',
  '/portal/profile': 'الملف الشخصي',
};

export const ClientLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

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

  return (
    <div dir="rtl" className="min-h-screen bg-[#F7F3EE] font-[Cairo] selection:bg-[#C6A85E]/20 selection:text-[#0F3B2E]">
      {/* ── Top Navigation ── */}
      <nav className="sticky top-0 z-50 bg-white/90 backdrop-blur-xl border-b border-[#E8E1D8]/60">
        <div className="max-w-[1100px] mx-auto px-6">
          <div className="h-[64px] flex items-center justify-between">
            {/* Right: Logo */}
            <button
              onClick={() => navigate('/portal')}
              className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
            >
              <div className="w-8 h-8 bg-[#0F3B2E] rounded-lg flex items-center justify-center">
                <Scale className="w-4 h-4 text-[#C6A85E]" />
              </div>
              <span className="text-[14px] text-[#0F3B2E] tracking-wide hidden sm:block">
                MMM LEGAL
              </span>
            </button>

            {/* Center: Nav Links */}
            <div className="hidden md:flex items-center gap-1">
              {navLinks.map((link) => {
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

            {/* Left: Profile */}
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#F4EFE9] transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-[#0F3B2E] text-[#C6A85E] flex items-center justify-center text-[11px]">
                  خ
                </div>
                <span className="text-[13px] text-[#6F6F6F] hidden sm:block">خالد</span>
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
                      <p className="text-[13px] text-[#1C1C1C]">خالد بن عبدالله الراجحي</p>
                      <p className="text-[11px] text-[#6F6F6F] mt-0.5">CL-2024-0042</p>
                    </div>
                    <div className="p-1.5">
                      <button
                        onClick={() => { navigate('/portal/profile'); setProfileOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] text-[#6F6F6F] hover:bg-[#F4EFE9] hover:text-[#1C1C1C] transition-colors"
                      >
                        <User className="w-4 h-4" strokeWidth={1.5} />
                        الملف الشخصي
                      </button>
                      <button
                        onClick={() => { navigate('/portal/login'); setProfileOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] text-[#6F6F6F] hover:bg-[#C04B4B]/5 hover:text-[#C04B4B] transition-colors"
                      >
                        <LogOut className="w-4 h-4" strokeWidth={1.5} />
                        تسجيل الخروج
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
            {navLinks.map((link) => {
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
      <main className="pb-16">
        <Outlet />
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-[#E8E1D8]/40 py-6">
        <div className="max-w-[900px] mx-auto px-6 flex items-center justify-center gap-2">
          <Shield className="w-3 h-3 text-[#6F6F6F]/30" />
          <span className="text-[11px] text-[#6F6F6F]/40">
            بوابة آمنة ومشفرة · MMM Legal Group
          </span>
        </div>
      </footer>
    </div>
  );
};

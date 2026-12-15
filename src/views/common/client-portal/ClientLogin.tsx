import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router';
import { motion } from 'motion/react';
import { Eye, EyeOff, Scale, Shield, Lock, AlertCircle } from 'lucide-react';
import { copy } from '@/shared/copy';
import { useAuth } from '@/hooks/useAuth';
import { authAPI } from '@/services/api';

import { LanguageToggle } from '@/shared/ui/LanguageToggle';
export const ClientLogin = () => {
  const navigate = useNavigate();
  const { login: loginToContext } = useAuth();
  const page = copy.portal.login;
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Call the backend login API
      const response = await authAPI.login({
        email,
        password,
      });

      if (response.success && response.data) {
        const { token, user } = response.data;

        // Verify user is a CLIENT
        if (user.role !== 'CLIENT') {
          setError(
            copy.direction === 'rtl'
              ? 'هذا الحساب ليس حساب عميل. يرجى استخدام بيانات اعتماد العميل.'
              : 'This account is not a client account. Please use client credentials.'
          );
          setIsLoading(false);
          return;
        }

        // Store token and user in context
        loginToContext(user, token);

        // Redirect to client portal dashboard
        navigate('/portal', { replace: true });
      } else {
        setError(copy.direction === 'rtl' ? 'فشل تسجيل الدخول. يرجى المحاولة مرة أخرى.' : 'Login failed. Please try again.');
      }
    } catch (err: any) {
      setError(err.message || (copy.direction === 'rtl' ? 'بريد إلكتروني أو كلمة مرور غير صحيحة' : 'Invalid email or password'));
    } finally {
      setIsLoading(false);
    }
  };

  const desktopPanelPosition = copy.direction === 'ltr' ? '-left-28' : '-right-28';
  const desktopPanelOpposite = copy.direction === 'ltr' ? 'right-12' : 'left-12';

  return (
    <div dir={copy.direction} className="min-h-screen flex font-[Cairo]">
      <LanguageToggle />
      <div className="hidden lg:flex lg:w-[46%] bg-[#0F3B2E] items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className={`absolute -top-28 ${desktopPanelPosition} w-[480px] h-[480px] border border-white/[0.02] rounded-full`} />
          <div className={`absolute bottom-20 ${desktopPanelOpposite} w-[340px] h-[340px] border border-white/[0.02] rounded-full`} />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="text-center z-10 px-16 max-w-[380px]"
        >
          <div className="w-16 h-16 mx-auto mb-12 bg-[#C6A85E]/10 border border-[#C6A85E]/20 rounded-2xl flex items-center justify-center">
            <Scale className="w-8 h-8 text-[#C6A85E]" />
          </div>

          <p className="text-[#C6A85E] text-[10px] tracking-[0.35em] uppercase mb-16">Maha M. Almutairi</p>
          <div className="w-8 h-px bg-[#C6A85E]/20 mx-auto mb-12" />
          <p className="text-white/40 text-[20px] leading-[1.8] mb-3">{page.branding.panelTitle}</p>
          <p className="text-white/20 text-[14px] leading-[1.9]">{page.branding.panelSubtitle}</p>

          <div className="mt-20 inline-flex items-center gap-2 opacity-30">
            <Shield className="w-3.5 h-3.5 text-[#2E7D5B]" />
            <span className="text-[10px] text-white/60 tracking-wide">{page.branding.encrypted}</span>
          </div>
        </motion.div>
      </div>

      <div className="w-full lg:w-[54%] bg-[#F7F3EE] flex items-center justify-center p-6 sm:p-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="w-full max-w-[380px]"
        >
          <div className="lg:hidden text-center mb-12">
            <div className="w-12 h-12 mx-auto mb-4 bg-[#0F3B2E] rounded-xl flex items-center justify-center">
              <Scale className="w-6 h-6 text-[#C6A85E]" />
            </div>
            <p className="text-[11px] text-[#C6A85E] tracking-wide">{page.mobileTitle}</p>
          </div>

          <div className="bg-white rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,0.04)] p-8 sm:p-10">
            <h2 className="text-[20px] text-[#1C1C1C] mb-1">{page.title}</h2>
            <p className="text-[#9A9A9A] text-[13px] mb-10">{page.subtitle}</p>

            {error && (
              <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg flex gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="block text-[12px] text-[#6F6F6F] mb-2">{page.fields.email}</label>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={isLoading}
                  required
                  className="w-full h-[50px] px-4 bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] text-[14px] text-[#1C1C1C] placeholder:text-[#C4BDB3] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/20 focus:border-[#C6A85E]/40 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                  placeholder="client@example.com"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-[12px] text-[#6F6F6F] mb-2">{page.fields.password}</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={isLoading}
                    required
                    className={`w-full h-[50px] px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] text-[14px] text-[#1C1C1C] placeholder:text-[#C4BDB3] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/20 focus:border-[#C6A85E]/40 transition-all disabled:opacity-60 disabled:cursor-not-allowed`}
                    placeholder="••••••••"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={isLoading}
                    className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 text-[#C4BDB3] hover:text-[#C6A85E] transition-colors disabled:opacity-60 disabled:cursor-not-allowed`}
                  >
                    {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <button
                  type="button"
                  onClick={() => setRemember(!remember)}
                  className={`w-[16px] h-[16px] rounded-[4px] border-[1.5px] flex items-center justify-center transition-all ${
                    remember ? 'bg-[#C6A85E] border-[#C6A85E]' : 'border-[#DDD6CC] bg-white'
                  }`}
                >
                  {remember && (
                    <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
                <span className="text-[12px] text-[#9A9A9A]">{page.rememberMe}</span>
              </label>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-[50px] bg-[#C6A85E] hover:bg-[#D4B76A] disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl transition-all duration-300 active:scale-[0.98] text-[14px] flex items-center justify-center gap-2"
              >
                {isLoading && (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                {page.submit}
              </button>

              <div className="text-center">
                <Link to="/portal/forgot-password" className="text-[12px] text-[#C6A85E] hover:text-[#D4B76A] transition-colors">
                  {page.forgotPassword}
                </Link>
              </div>
            </form>
          </div>

          <div className="text-center mt-8 flex items-center justify-center gap-1.5">
            <Lock className="w-2.5 h-2.5 text-[#C4BDB3]/50" />
            <span className="text-[10px] text-[#C4BDB3]/70">{page.footer}</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

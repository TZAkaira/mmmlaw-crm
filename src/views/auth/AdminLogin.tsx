import { tr } from '@/shared/copy';
import logoMark from '@/shared/assets/logo-mmm-mark.png';
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router';
import { Eye, EyeOff, Scale, AlertCircle } from 'lucide-react';
import { copy } from '@/shared/copy';
import { authAPI, storageUtils, type LoginPayload } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';

import { LanguageToggle } from '@/shared/ui/LanguageToggle';
export const AdminLogin = () => {
  const navigate = useNavigate();
  const { setUser, setToken } = useAuth();
  const page = copy.auth.adminLogin;
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    // Validate form
    if (!email.trim()) {
      setError(tr('Email is required', 'البريد الإلكتروني مطلوب'));
      return;
    }
    if (!password) {
      setError(tr('Password is required', 'كلمة المرور مطلوبة'));
      return;
    }
    if (!email.includes('@')) {
      setError(tr('Please enter a valid email', 'يرجى إدخال بريد إلكتروني صحيح'));
      return;
    }

    setIsLoading(true);

    try {
      const payload: LoginPayload = {
        email: email.trim(),
        password,
      };

      const response = await authAPI.adminLogin(payload);

      if (response.data) {
        // Store token and user data
        storageUtils.setToken(response.data.token);
        storageUtils.setUser(response.data.user);

        // Update auth context
        setToken(response.data.token);
        setUser(response.data.user as any);

        // Redirect to admin dashboard (main dashboard with full navigation)
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('An unexpected error occurred', 'حدث خطأ غير متوقع'));
    } finally {
      setIsLoading(false);
    }
  };

  const desktopPanelPosition = copy.direction === 'ltr' ? 'left-20' : 'right-20';
  const desktopPanelOpposite = copy.direction === 'ltr' ? 'right-16' : 'left-16';

  return (
    <div dir={copy.direction} className="min-h-screen flex font-[Cairo]">
      <LanguageToggle />
      <div className="hidden lg:flex lg:w-1/2 bg-[#0F3B2E] items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.03]">
          <div className={`absolute top-20 ${desktopPanelPosition} w-96 h-96 border border-white/20 rounded-full`} />
          <div className={`absolute bottom-32 ${desktopPanelOpposite} w-64 h-64 border border-white/20 rounded-full`} />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] border border-white/10 rounded-full" />
        </div>
        <div className="text-center z-10 px-12">
          <img src={logoMark} alt="MMM Legal Group" className="h-44 w-auto object-contain mx-auto" />
          <div className="w-16 h-px bg-[#C6A85E]/40 mx-auto mt-[35px] mb-[32px]" />
          <p className="text-white/60 text-lg leading-relaxed">{page.branding.panelTitle}</p>
          <p className="text-white/40 text-sm mt-3">{page.branding.panelSubtitle}</p>
        </div>
      </div>

      <div className="w-full lg:w-1/2 bg-[#F4EFE9] flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          <div className="lg:hidden text-center mb-10">
            <div className="w-16 h-16 mx-auto mb-4 bg-[#0F3B2E] rounded-2xl flex items-center justify-center">
              <Scale className="w-8 h-8 text-[#C6A85E]" />
            </div>
            <h1 className="text-xl font-bold text-[#0F3B2E]">{page.mobileTitle}</h1>
          </div>

          <div className="bg-white rounded-2xl shadow-[0px_8px_24px_rgba(0,0,0,0.06)] p-10">
            <h2 className="text-2xl font-bold text-[#1C1C1C] mb-2">{page.title}</h2>
            <p className="text-[#6F6F6F] text-sm mb-8">{page.subtitle}</p>

            {error && (
              <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
                <p className="text-sm text-red-600">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.email}</label>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError('');
                  }}
                  disabled={isLoading}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50"
                  placeholder="admin@mmmlegal.com"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.password}</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError('');
                    }}
                    disabled={isLoading}
                    className={`w-full h-12 px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50`}
                    placeholder="••••••••"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={isLoading}
                    className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 text-[#6F6F6F] hover:text-[#C6A85E] transition-colors disabled:opacity-50`}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center">
                <label className="flex items-center gap-2 cursor-pointer">
                  <div
                    onClick={() => setRemember(!remember)}
                    className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all cursor-pointer ${
                      remember ? 'bg-[#C6A85E] border-[#C6A85E]' : 'border-[#DDD6CC] bg-white'
                    }`}
                  >
                    {remember && (
                      <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </div>
                  <span className="text-sm text-[#6F6F6F]">{page.rememberMe}</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 bg-[#C6A85E] hover:bg-[#D4B76A] disabled:opacity-50 text-white rounded-xl font-medium transition-all duration-200 active:scale-[0.98] shadow-md shadow-[#C6A85E]/20"
              >
                {isLoading ? 'Logging in...' : page.submit}
              </button>

              <div className="text-center">
                <Link to="/forgot-password" className="text-sm text-[#C6A85E] hover:text-[#D4B76A] transition-colors">
                  {page.forgotPassword}
                </Link>
              </div>
            </form>
          </div>

          <div className="text-center mt-6 space-y-2">
            <Link to="/user-login" className="block text-sm text-[#6F6F6F] hover:text-[#C6A85E] transition-colors">
              {page.userLogin}
            </Link>
            <Link to="/signup" className="block text-sm text-[#C6A85E] hover:text-[#D4B76A] transition-colors">
              {page.signup}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
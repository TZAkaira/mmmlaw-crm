import { tr } from '@/shared/copy';
import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router';
import { Eye, EyeOff, Scale, AlertCircle } from 'lucide-react';
import { copy } from '@/shared/copy';
import logoMark from '@/shared/assets/logo-mmm-mark.png';
import { authAPI, storageUtils, type LoginPayload } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';

import { LanguageToggle } from '@/shared/ui/LanguageToggle';
export const UserLogin = () => {
  const navigate = useNavigate();
  const { user: authUser, setUser, setToken } = useAuth();
  const page = copy.auth.userLogin;
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Redirect if already logged in
  useEffect(() => {
    if (authUser) {
      redirectByRole(authUser.role);
    }
  }, [authUser]);

  const redirectByRole = (role: string) => {
    switch (role) {
      case 'ADMIN':
        navigate('/dashboard', { replace: true });
        break;
      case 'MANAGER':
        navigate('/manager/dashboard', { replace: true });
        break;
      case 'EMPLOYEE':
        navigate('/workspace/dashboard', { replace: true });
        break;
      case 'CLIENT':
        navigate('/portal', { replace: true });
        break;
      default:
        navigate('/workspace/dashboard', { replace: true });
    }
  };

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

      const response = await authAPI.login(payload);

      if (response.data) {
        // Store token and user data
        storageUtils.setToken(response.data.token);
        storageUtils.setUser(response.data.user);

        // Update auth context
        setToken(response.data.token);
        setUser(response.data.user);

        // Redirect based on role
        redirectByRole(response.data.user.role);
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
        </div>
        <div className="text-center z-10 px-12">
          <img src={logoMark} alt="MMM Legal Group" className="h-44 w-auto object-contain mx-auto mb-8" />
          <p className="text-[#C6A85E] text-sm tracking-[0.3em] uppercase mb-12">Maha M. Almutairi</p>
          <div className="w-16 h-px bg-[#C6A85E]/40 mx-auto mb-8" />
          <p className="text-white/60 text-lg leading-relaxed">{page.branding.title}</p>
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
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg mb-6">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.email}</label>
                <input
                  type="email"
                  value={email}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                    setEmail(event.target.value);
                    setError('');
                  }}
                  disabled={isLoading}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50"
                  placeholder="user@mmmlegal.com"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.password}</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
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
                    aria-label={showPassword ? tr('Hide password', 'إخفاء كلمة المرور') : tr('Show password', 'إظهار كلمة المرور')}
                    className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 text-[#6F6F6F] hover:text-[#C6A85E] transition-colors disabled:opacity-50`}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 bg-[#C6A85E] hover:bg-[#D4B76A] disabled:bg-[#B39A5A] text-white rounded-xl font-medium transition-all duration-200 active:scale-[0.98] shadow-md shadow-[#C6A85E]/20 disabled:cursor-not-allowed"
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
            <Link to="/login" className="block text-sm text-[#6F6F6F] hover:text-[#C6A85E] transition-colors">
              {page.adminLogin}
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

import { tr } from '@/shared/copy';
import { LanguageToggle } from '@/shared/ui/LanguageToggle';
  import React, { useState } from 'react';
  import { useNavigate, Link } from 'react-router-dom';
  import { Eye, EyeOff, Scale, AlertCircle } from 'lucide-react';
  import { copy } from '@/shared/copy';
  import { authAPI, storageUtils, type SignupPayload } from '@/services/api';

  // ✅ Define role type OUTSIDE component
  type UserRole = 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';

  const roleRoutes: Record<UserRole, string> = {
    ADMIN: '/admin-panel',
    MANAGER: '/manager/dashboard',
    EMPLOYEE: '/workspace/dashboard',
    CLIENT: '/portal',
  };

  export const Signup = () => {
    const navigate = useNavigate();
    const page = copy.auth.signup;

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    const [form, setForm] = useState({
      name: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      // ✅ role removed - backend hardcodes to CLIENT
    });

    const handleChange = (field: string, value: string) => {
      setForm((previous) => ({ ...previous, [field]: value }));
      setError('');
    };

    const validateForm = (): string | null => {
      if (!form.name.trim()) return tr('Name is required', 'الاسم مطلوب');
      if (!form.email.trim()) return tr('Email is required', 'البريد الإلكتروني مطلوب');
      if (!form.email.includes('@')) return tr('Please enter a valid email', 'يرجى إدخال بريد إلكتروني صحيح');
      if (!form.phone.trim()) return tr('Phone number is required', 'رقم الجوال مطلوب');
      if (!form.password) return tr('Password is required', 'كلمة المرور مطلوبة');
      if (form.password.length < 8) return 'Password must be at least 8 characters';
      if (!form.confirmPassword) return tr('Please confirm your password', 'يرجى تأكيد كلمة المرور');
      if (form.password !== form.confirmPassword) return tr('Passwords do not match', 'كلمتا المرور غير متطابقتين');
      // ✅ role validation removed - backend hardcodes to CLIENT
      return null;
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setError('');

      const validationError = validateForm();
      if (validationError) {
        setError(validationError);
        return;
      }

      setIsLoading(true);

      try {
       const payload: SignupPayload = {
      fullName: form.name,
      email: form.email,
      phone: form.phone,
      password: form.password,
      confirmPassword: form.confirmPassword, // Include confirmPassword in the payload
      // ✅ role removed - backend hardcodes to CLIENT
};

        const response = await authAPI.signup(payload);

        if (response.data) {
          // Store token & user
          storageUtils.setToken(response.data.token);
          storageUtils.setUser(response.data.user);

          // Redirect based on role
          const role = response.data.user.role as UserRole;

          if (role in roleRoutes) {
            navigate(roleRoutes[role], { replace: true });
          } else {
            navigate('/dashboard', { replace: true });
          }
        }
      } catch (err: any) {
        setError(
          err?.response?.data?.message ||
          err?.message ||
          tr('Signup failed', 'تعذّر إنشاء الحساب')
        );
      } finally {
        setIsLoading(false);
      }
    };

    const desktopPanelPosition = copy.direction === 'ltr' ? 'left-20' : 'right-20';
    const desktopPanelOpposite = copy.direction === 'ltr' ? 'right-16' : 'left-16';

    return (
      <div dir={copy.direction} className="min-h-screen flex font-[Cairo]">
        <LanguageToggle />
        <div className="hidden lg:flex lg:w-[45%] bg-[#0F3B2E] items-center justify-center relative overflow-hidden">
          <div className="absolute inset-0 opacity-[0.03]">
            <div className={`absolute top-20 ${desktopPanelPosition} w-96 h-96 border border-white/20 rounded-full`} />
            <div className={`absolute bottom-32 ${desktopPanelOpposite} w-64 h-64 border border-white/20 rounded-full`} />
          </div>
          <div className="text-center z-10 px-12">
            <div className="w-24 h-24 mx-auto mb-10 bg-[#C6A85E]/20 border-2 border-[#C6A85E] rounded-2xl flex items-center justify-center">
              <Scale className="w-12 h-12 text-[#C6A85E]" />
            </div>
            <h1 className="text-3xl font-bold text-white mb-3 tracking-wide">MMM LEGAL GROUP</h1>
            <p className="text-[#C6A85E] text-sm tracking-[0.3em] uppercase mb-12">Maha M. Almutairi</p>
            <div className="w-16 h-px bg-[#C6A85E]/40 mx-auto mb-8" />
            <p className="text-white/60 text-lg leading-relaxed">{page.branding.title}</p>
            <p className="text-white/40 text-sm mt-3">{page.branding.subtitle}</p>
          </div>
        </div>

        <div className="w-full lg:w-[55%] bg-[#F4EFE9] flex items-center justify-center p-8 overflow-y-auto">
          <div className="w-full max-w-lg">
            <div className="lg:hidden text-center mb-8">
              <div className="w-16 h-16 mx-auto mb-4 bg-[#0F3B2E] rounded-2xl flex items-center justify-center">
                <Scale className="w-8 h-8 text-[#C6A85E]" />
              </div>
              <h1 className="text-xl font-bold text-[#0F3B2E]">{page.mobileTitle}</h1>
            </div>

            <div className="bg-white rounded-2xl shadow-[0px_8px_24px_rgba(0,0,0,0.06)] p-10">
              <h2 className="text-2xl font-bold text-[#1C1C1C] mb-2">{page.title}</h2>
              <p className="text-[#6F6F6F] text-sm mb-8">{page.subtitle}</p>

              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.name}</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => handleChange('name', event.target.value)}
                    disabled={isLoading}
                    className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50"
                    placeholder={page.placeholders.name}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.email}</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => handleChange('email', event.target.value)}
                    disabled={isLoading}
                    className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50"
                    placeholder={page.placeholders.email}
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.phone}</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => handleChange('phone', event.target.value)}
                    disabled={isLoading}
                    className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50"
                    placeholder={page.placeholders.phone}
                    dir="ltr"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.password}</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={form.password}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => handleChange('password', event.target.value)}
                        disabled={isLoading}
                        className={`w-full h-12 px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50`}
                        placeholder="••••••••"
                        dir="ltr"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        disabled={isLoading}
                        className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 text-[#6F6F6F] disabled:opacity-50`}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.fields.confirmPassword}</label>
                    <div className="relative">
                      <input
                        type={showConfirm ? 'text' : 'password'}
                        value={form.confirmPassword}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => handleChange('confirmPassword', event.target.value)}
                        disabled={isLoading}
                        className={`w-full h-12 px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50`}
                        placeholder="••••••••"
                        dir="ltr"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm(!showConfirm)}
                        disabled={isLoading}
                        className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 text-[#6F6F6F] disabled:opacity-50`}
                      >
                        {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* ✅ Role selection removed - backend hardcodes all signups to CLIENT role */}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-12 bg-[#C6A85E] hover:bg-[#D4B76A] disabled:bg-[#B39A5A] text-white rounded-xl font-medium transition-all duration-200 active:scale-[0.98] shadow-md shadow-[#C6A85E]/20 mt-2 disabled:cursor-not-allowed"
                >
                  {isLoading ? 'Creating Account...' : page.submit}
                </button>
              </form>
            </div>

            <div className="text-center mt-6">
              <span className="text-sm text-[#6F6F6F]">{page.alreadyHaveAccount} </span>
              <Link to="/user-login" className="text-sm text-[#C6A85E] hover:text-[#D4B76A] transition-colors">
                {page.login}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  };

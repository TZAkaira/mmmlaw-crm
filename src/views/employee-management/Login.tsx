import { tr } from '@/shared/copy';
import logoMark from '@/shared/assets/logo-mmm-mark.png';
import { useState } from "react";
import { useNavigate } from "react-router";
import { Eye, EyeOff, Lock, Mail, AlertCircle } from "lucide-react";
import { getCurrentLanguage } from '@/shared/copy';
import { useAuth } from '@/hooks/useAuth';
import { authAPI, storageUtils } from '@/services/api';

import { LanguageToggle } from '@/shared/ui/LanguageToggle';
export function Login() {
  const navigate = useNavigate();
  const { setUser, setToken } = useAuth();
  const isArabic = getCurrentLanguage() === 'ar';
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      // Call the backend login API
      const response = await authAPI.login({
        email,
        password,
      });

      if (response.success && response.data) {
        const { token, user } = response.data;

        // Store token and user in localStorage
        storageUtils.setToken(token);
        storageUtils.setUser(user);

        // Update auth context state
        setToken(token);
        setUser(user);

        // Role-based redirect
        if (user.role === 'CLIENT') {
          navigate('/portal', { replace: true });
        } else if (user.role === 'MANAGER') {
          navigate('/manager/dashboard', { replace: true });
        } else if (user.role === 'EMPLOYEE') {
          navigate('/workspace/dashboard', { replace: true });
        } else if (user.role === 'ADMIN') {
          navigate('/admin-panel', { replace: true });
        } else {
          navigate('/workspace/dashboard', { replace: true });
        }
      } else {
        setError(tr('Login failed. Please try again.', 'تعذّر تسجيل الدخول، حاول مرة أخرى.'));
      }
    } catch (err: any) {
      setError(err.message || tr('Invalid email or password', 'البريد الإلكتروني أو كلمة المرور غير صحيحة'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex" dir={isArabic ? 'rtl' : 'ltr'}>
      <LanguageToggle />
      {/* Right side - Dark green branding */}
      <div className="hidden lg:flex lg:w-[45%] bg-[#0F3B2E] relative flex-col items-center justify-center p-12">
        <div className="absolute inset-0 opacity-5">
          <div className="absolute top-20 right-20 w-72 h-72 rounded-full border border-white/20" />
          <div className="absolute bottom-32 left-16 w-56 h-56 rounded-full border border-white/20" />
          <div className="absolute top-1/2 left-1/3 w-40 h-40 rounded-full border border-white/10" />
        </div>
        <div className="relative z-10 text-center flex flex-col items-center">
          <div className="mb-10">
            <img src={logoMark} alt="MMM Legal Group" className="h-44 w-auto object-contain mx-auto" />
          </div>
          <h1 className="text-white mb-4" style={{ fontSize: '28px' }}>
            {isArabic ? 'نظام مهام الموظفين' : 'Employee Task System'}
          </h1>
          <p className="text-white/60" style={{ fontSize: '16px' }}>
            {isArabic ? 'إدارة مهامك اليومية بسهولة وكفاءة' : 'Manage your daily tasks with speed and clarity'}
          </p>
          <div className="mt-16 flex gap-2">
            <div className="w-8 h-1 rounded-full bg-[#C6A85E]" />
            <div className="w-2 h-1 rounded-full bg-white/30" />
            <div className="w-2 h-1 rounded-full bg-white/30" />
          </div>
        </div>
      </div>

      {/* Left side - Login form */}
      <div className="flex-1 flex items-center justify-center bg-[#F4EFE9] p-6">
        <div className="w-full max-w-[420px]">
          {/* Mobile logo */}
          <div className="lg:hidden mb-10 text-center">
            <img src={logoMark} alt="MMM Legal Group" className="h-24 w-auto object-contain mx-auto mb-4 brightness-0" />
            <p className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>{isArabic ? 'نظام مهام الموظفين' : 'Employee Task System'}</p>
          </div>

          <div className="bg-white rounded-2xl p-8 shadow-[0px_8px_24px_rgba(0,0,0,0.06)]">
            <div className="mb-8">
              <h2 className="text-[#1C1C1C] mb-2" style={{ fontSize: '22px' }}>
                {isArabic ? 'تسجيل دخول الموظف' : 'Employee Sign In'}
              </h2>
              <p className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>
                {isArabic ? 'أدخل بياناتك للوصول إلى لوحة المهام' : 'Enter your details to access your workspace'}
              </p>
            </div>

            {error && (
              <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg flex gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'البريد الإلكتروني' : 'Email Address'}</label>
                <div className="relative">
                  <Mail className={`absolute top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F] ${isArabic ? 'right-3' : 'left-3'}`} />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="employee@mmmlaw.sa"
                    className={`w-full py-3 bg-[#F4EFE9] border border-[#DDD6CC] rounded-xl text-[#1C1C1C] placeholder:text-[#6F6F6F]/50 focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all ${isArabic ? 'pr-11 pl-4' : 'pl-11 pr-4'}`}
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'كلمة المرور' : 'Password'}</label>
                <div className="relative">
                  <Lock className={`absolute top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F] ${isArabic ? 'right-3' : 'left-3'}`} />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-11 pr-11 py-3 bg-[#F4EFE9] border border-[#DDD6CC] rounded-xl text-[#1C1C1C] placeholder:text-[#6F6F6F]/50 focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className={`absolute top-1/2 -translate-y-1/2 text-[#6F6F6F] hover:text-[#1C1C1C] transition-colors ${isArabic ? 'left-3' : 'right-3'}`}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="remember"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#C6A85E] cursor-pointer"
                />
                <label htmlFor="remember" className="text-[#6F6F6F] cursor-pointer" style={{ fontSize: '14px', fontWeight: 400 }}>
                  {isArabic ? 'تذكرني' : 'Remember me'}
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-[#C6A85E] hover:bg-[#D4B76A] disabled:opacity-70 text-white rounded-xl transition-all duration-300 shadow-[0px_4px_12px_rgba(198,168,94,0.3)] flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  isArabic ? 'تسجيل الدخول' : 'Sign In'
                )}
              </button>
            </form>
          </div>

          <p className="text-center text-[#6F6F6F] mt-6" style={{ fontSize: '12px' }}>
            MMM Legal Group &copy; 2026
          </p>
        </div>
      </div>
    </div>
  );
}

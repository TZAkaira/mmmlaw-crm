import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { Eye, EyeOff, Scale, AlertCircle, CheckCircle } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { getCurrentLanguage } from '@/shared/copy';
import { API_BASE_URL } from '@/services/api';

const isArabic = getCurrentLanguage() === 'ar';

interface CreateAdminForm {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export const AdminPanel = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [form, setForm] = useState<CreateAdminForm>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const handleChange = (field: keyof CreateAdminForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setError('');
    setSuccess('');
  };

  const validateForm = (): string | null => {
    if (!form.name.trim()) return isArabic ? 'الاسم مطلوب' : 'Name is required';
    if (!form.email.trim()) return isArabic ? 'البريد الإلكتروني مطلوب' : 'Email is required';
    if (!form.email.includes('@')) return isArabic ? 'يرجى إدخال بريد إلكتروني صالح' : 'Please enter a valid email';
    if (!form.password) return isArabic ? 'كلمة المرور مطلوبة' : 'Password is required';
    if (form.password.length < 8) return isArabic ? 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' : 'Password must be at least 8 characters';
    if (!/[A-Z]/.test(form.password)) return isArabic ? 'يجب أن تحتوي على حرف كبير' : 'Password must contain uppercase letter';
    if (!/[a-z]/.test(form.password)) return isArabic ? 'يجب أن تحتوي على حرف صغير' : 'Password must contain lowercase letter';
    if (!/[0-9]/.test(form.password)) return isArabic ? 'يجب أن تحتوي على رقم' : 'Password must contain number';
    if (!form.confirmPassword) return isArabic ? 'يرجى تأكيد كلمة المرور' : 'Please confirm your password';
    if (form.password !== form.confirmPassword) return isArabic ? 'كلمتا المرور غير متطابقتين' : 'Passwords do not match';
    return null;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/create-admin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('auth_token')}`,
        },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          password: form.password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || (isArabic ? 'فشل إنشاء حساب المسؤول' : 'Failed to create admin account'));
      }

      setSuccess(
        isArabic
          ? `تم إنشاء حساب المسؤول بنجاح! البريد: ${form.email}`
          : `Admin account created successfully! Email: ${form.email}`
      );
      setForm({ name: '', email: '', password: '', confirmPassword: '' });

      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : (isArabic ? 'حدث خطأ غير متوقع' : 'An unexpected error occurred'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0F3B2E] to-[#1a4f3a]">
      {/* Header */}
      <div className="bg-[#0F3B2E] border-b border-[#C6A85E]/20 px-6 py-6 md:px-12">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-[#C6A85E]/20 border-2 border-[#C6A85E] rounded-xl flex items-center justify-center">
              <Scale className="w-6 h-6 text-[#C6A85E]" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">{isArabic ? 'لوحة المسؤول' : 'Admin Panel'}</h1>
              <p className="text-[#C6A85E]/80 text-sm">MMM Legal Group</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-white/80 text-sm">{user?.email}</span>
            <button
              onClick={() => {
                logout();
                navigate('/user-login', { replace: true });
              }}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors"
            >
              {isArabic ? 'تسجيل الخروج' : 'Logout'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-6 py-12 md:px-12">
        <div className="max-w-2xl mx-auto">
          <div className="bg-white rounded-2xl shadow-xl p-8 md:p-10">
            <h2 className="text-3xl font-bold text-[#1C1C1C] mb-2">
              {isArabic ? 'إنشاء حساب مسؤول جديد' : 'Create New Admin Account'}
            </h2>
            <p className="text-[#6F6F6F] text-sm mb-8">
              {isArabic
                ? 'يمكن للمسؤولين فقط إنشاء حسابات مسؤولين جديدة. يتم تسجيل هذا الإجراء لأغراض أمنية.'
                : 'Only administrators can create new admin accounts. This action is logged for security purposes.'}
            </p>

            {error && (
              <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg mb-6">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}

            {success && (
              <div className="flex items-center gap-3 p-4 bg-green-50 border border-green-200 rounded-lg mb-6">
                <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0" />
                <p className="text-sm text-green-700">{success}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">
                  {isArabic ? 'الاسم الكامل' : 'Full Name'}
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('name', e.target.value)}
                  disabled={isLoading}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50"
                  placeholder={isArabic ? 'أحمد المسؤول' : 'John Administrator'}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1C1C1C] mb-2">
                  {isArabic ? 'البريد الإلكتروني' : 'Email Address'}
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('email', e.target.value)}
                  disabled={isLoading}
                  className="w-full h-12 px-4 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50"
                  placeholder="admin@mmmlegal.com"
                  dir="ltr"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">
                    {isArabic ? 'كلمة المرور' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={form.password}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('password', e.target.value)}
                      disabled={isLoading}
                      className="w-full h-12 px-4 pe-12 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50"
                      placeholder="••••••••"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      disabled={isLoading}
                      className="absolute end-4 top-1/2 -translate-y-1/2 text-[#6F6F6F] hover:text-[#C6A85E] transition-colors disabled:opacity-50"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-[#6F6F6F] mt-2">
                    {isArabic
                      ? 'يجب أن تحتوي على: حرف كبير، حرف صغير، رقم (8 أحرف كحد أدنى)'
                      : 'Must contain: uppercase, lowercase, number (min 8 chars)'}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">
                    {isArabic ? 'تأكيد كلمة المرور' : 'Confirm Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      value={form.confirmPassword}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        handleChange('confirmPassword', e.target.value)
                      }
                      disabled={isLoading}
                      className="w-full h-12 px-4 pe-12 bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm disabled:opacity-50"
                      placeholder="••••••••"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm(!showConfirm)}
                      disabled={isLoading}
                      className="absolute end-4 top-1/2 -translate-y-1/2 text-[#6F6F6F] hover:text-[#C6A85E] transition-colors disabled:opacity-50"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 bg-[#C6A85E] hover:bg-[#D4B76A] disabled:bg-[#B39A5A] text-white rounded-xl font-medium transition-all duration-200 active:scale-[0.98] shadow-md shadow-[#C6A85E]/20 disabled:cursor-not-allowed"
              >
                {isLoading
                  ? (isArabic ? 'جاري إنشاء الحساب...' : 'Creating Admin Account...')
                  : (isArabic ? 'إنشاء حساب المسؤول' : 'Create Admin Account')}
              </button>
            </form>

            <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
              <p className="text-xs text-blue-700">
                <span className="font-semibold">{isArabic ? 'ملاحظة أمنية:' : 'Security Note:'}</span>{' '}
                {isArabic
                  ? 'يتم تسجيل جميع عمليات إنشاء حسابات المسؤولين ولا يمكن تنفيذها إلا بواسطة المسؤولين الحاليين. سيتمكن المسؤول الجديد من إنشاء مسؤولين إضافيين وإدارة جميع مستخدمي النظام.'
                  : 'All admin account creations are logged and can only be performed by existing administrators. The new admin will be able to create additional administrators and manage all system users.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

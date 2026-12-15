import { tr } from '@/shared/copy';
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  User,
  Mail,
  Phone,
  Lock,
  Save,
  Shield,
  Briefcase,
  Building2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { getCurrentLanguage } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { useAuth } from '@/hooks/useAuth';
import { storageUtils } from '@/services/api';

interface ProfilePayload {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';
  employee: {
    jobTitle: string;
    department: string;
    managerName: string | null;
  } | null;
  manager: {
    department: string;
    teamSize: number;
  } | null;
  client: {
    companyName: string | null;
    address: string | null;
    contactPreference: 'EMAIL' | 'PHONE' | 'WHATSAPP' | 'SMS';
    clientType: string;
  } | null;
}

export function Profile() {
  const { get, put } = useApi();
  const { user, setUser } = useAuth();
  const isArabic = getCurrentLanguage() === 'ar';
  const notProvidedLabel = isArabic ? 'غير متوفر حالياً' : 'Not provided yet';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [address, setAddress] = useState('');
  const [contactPreference, setContactPreference] = useState<'EMAIL' | 'PHONE' | 'WHATSAPP' | 'SMS'>('EMAIL');
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['auth-me-profile'],
    queryFn: async () => get<{ data: ProfilePayload }>('/auth/me'),
    staleTime: 60 * 1000,
  });

  const profile = data?.data || null;

  useEffect(() => {
    if (!profile) return;

    setName(profile.fullName || '');
    setEmail(profile.email || '');
    setPhone(profile.phone || '');
    setJobTitle(profile.employee?.jobTitle || '');
    setDepartment(profile.employee?.department || profile.manager?.department || '');
    setCompanyName(profile.client?.companyName || '');
    setAddress(profile.client?.address || '');
    setContactPreference(profile.client?.contactPreference || 'EMAIL');
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        fullName: name.trim(),
        phone: phone.trim() || null,
      };

      if (profile?.role === 'EMPLOYEE') {
        payload.jobTitle = jobTitle.trim();
        payload.department = department.trim();
      }

      if (profile?.role === 'MANAGER') {
        payload.department = department.trim();
      }

      if (profile?.role === 'CLIENT') {
        payload.companyName = companyName.trim() || null;
        payload.address = address.trim() || null;
        payload.contactPreference = contactPreference;
      }

      if (currentPassword || newPassword || confirmPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
        payload.confirmPassword = confirmPassword;
      }

      return put<{ data: ProfilePayload }>('/auth/me', payload);
    },
    onSuccess: async (response) => {
      const updated = response?.data;

      if (updated) {
        const nextUser = {
          ...(user || {}),
          id: updated.id,
          email: updated.email,
          fullName: updated.fullName,
          role: updated.role,
        };

        setUser(nextUser as any);
        storageUtils.setUser(nextUser);
      }

      toast.success(isArabic ? 'تم حفظ البيانات بنجاح' : 'Profile updated successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await refetch();
    },
    onError: (mutationError: Error) => {
      toast.error(mutationError.message || (isArabic ? 'تعذر تحديث الملف الشخصي' : 'Failed to update profile'));
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    const wantsPasswordChange = Boolean(currentPassword || newPassword || confirmPassword);

    if (wantsPasswordChange) {
      if (!currentPassword || !newPassword || !confirmPassword) {
        toast.error(isArabic ? 'يرجى تعبئة جميع حقول كلمة المرور' : 'Please fill all password fields');
        return;
      }

      if (newPassword !== confirmPassword) {
        toast.error(isArabic ? 'كلمة المرور الجديدة غير متطابقة' : 'New passwords do not match');
        return;
      }
    }

    if (!name.trim()) {
      toast.error(isArabic ? 'يرجى إدخال الاسم الكامل' : 'Please enter full name');
      return;
    }

    saveMutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="max-w-[600px] mx-auto rounded-2xl bg-white p-8 text-center border border-[#DDD6CC]/30">
        <Loader2 className="w-5 h-5 text-[#C6A85E] animate-spin mx-auto mb-3" />
        <p className="text-[#6F6F6F]">{isArabic ? 'جاري تحميل الملف الشخصي...' : 'Loading profile...'}</p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-[600px] mx-auto rounded-2xl bg-white p-8 text-center border border-[#C04B4B]/20">
        <p className="text-[#C04B4B]">{isArabic ? 'تعذر تحميل الملف الشخصي' : 'Failed to load profile'}</p>
      </div>
    );
  }

  const profileInitial = (name.trim().charAt(0) || '?').toUpperCase();
  const subtitle =
    profile.role === 'EMPLOYEE'
      ? `${jobTitle || notProvidedLabel} - ${department || notProvidedLabel}`
      : profile.role === 'MANAGER'
        ? `${isArabic ? 'مدير' : 'Manager'} - ${department || notProvidedLabel}`
        : `${isArabic ? 'مستخدم النظام' : 'System User'}`;

  return (
    <div className="max-w-[600px] mx-auto space-y-6">
      <h1 className="text-[#1C1C1C]">{isArabic ? 'الملف الشخصي' : 'Profile'}</h1>

      {/* Profile Header Card */}
      <div className="bg-white rounded-2xl p-6 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30 flex items-center gap-5">
        <div className="w-16 h-16 bg-[#C6A85E]/15 rounded-2xl flex items-center justify-center flex-shrink-0">
          <span className="text-[#C6A85E]" style={{ fontSize: '24px', fontWeight: 700 }}>
            {profileInitial}
          </span>
        </div>
        <div>
          <h3 className="text-[#1C1C1C] mb-0.5">{name || notProvidedLabel}</h3>
          <p className="text-[#6F6F6F]" style={{ fontSize: '14px' }}>{subtitle}</p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Personal Info */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <div className="flex items-center gap-2 mb-6">
            <User className="w-5 h-5 text-[#C6A85E]" />
            <h3 className="text-[#1C1C1C]">{isArabic ? 'المعلومات الشخصية' : 'Personal Information'}</h3>
          </div>

          <div className="space-y-5">
            <div>
              <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'الاسم الكامل' : 'Full Name'}</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'البريد الإلكتروني' : 'Email Address'}</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]" />
                <input
                  type="email"
                  value={email}
                  readOnly
                  disabled
                  className="w-full pl-11 pr-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] focus:outline-none transition-all disabled:text-[#6F6F6F] disabled:cursor-not-allowed"
                  dir="ltr"
                />
              </div>
              <p className="text-[#9A9A9A] mt-1" style={{ fontSize: '12px' }}>
                {isArabic
                  ? 'لا يمكن تعديل البريد الإلكتروني من الملف الشخصي.'
                  : 'Email cannot be changed from profile settings.'}
              </p>
            </div>

            <div>
              <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'رقم الجوال' : 'Phone Number'}</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                  dir="ltr"
                />
              </div>
              {!phone && (
                <p className="text-[#9A9A9A] mt-1" style={{ fontSize: '12px' }}>
                  {isArabic ? 'لا يوجد رقم جوال محفوظ حالياً' : 'No phone number saved yet'}
                </p>
              )}
            </div>
          </div>
        </div>

        {(profile.role === 'EMPLOYEE' || profile.role === 'MANAGER') && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
            <div className="flex items-center gap-2 mb-6">
              <Briefcase className="w-5 h-5 text-[#C6A85E]" />
              <h3 className="text-[#1C1C1C]">{isArabic ? 'البيانات المهنية' : 'Professional Details'}</h3>
            </div>

            <div className="space-y-5">
              {profile.role === 'EMPLOYEE' && (
                <div>
                  <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'المسمى الوظيفي' : 'Job Title'}</label>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    className="w-full px-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                  />
                  {!jobTitle && (
                    <p className="text-[#9A9A9A] mt-1" style={{ fontSize: '12px' }}>
                      {isArabic ? 'لم يتم تحديد المسمى الوظيفي بعد' : 'Job title is not set yet'}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'القسم' : 'Department'}</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                />
                {!department && (
                  <p className="text-[#9A9A9A] mt-1" style={{ fontSize: '12px' }}>
                    {isArabic ? 'لم يتم تحديد القسم بعد' : 'Department is not set yet'}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {profile.role === 'CLIENT' && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
            <div className="flex items-center gap-2 mb-6">
              <Building2 className="w-5 h-5 text-[#C6A85E]" />
              <h3 className="text-[#1C1C1C]">{isArabic ? 'بيانات العميل' : 'Client Details'}</h3>
            </div>

            <div className="space-y-5">
              <div>
                <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'اسم الشركة' : 'Company Name'}</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                />
                {!companyName && (
                  <p className="text-[#9A9A9A] mt-1" style={{ fontSize: '12px' }}>
                    {isArabic ? 'لم يتم إدخال اسم شركة' : 'No company name saved yet'}
                  </p>
                )}
              </div>

              <div>
                <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'العنوان' : 'Address'}</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                />
                {!address && (
                  <p className="text-[#9A9A9A] mt-1" style={{ fontSize: '12px' }}>
                    {isArabic ? 'لم يتم إدخال عنوان بعد' : 'No address saved yet'}
                  </p>
                )}
              </div>

              <div>
                <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'طريقة التواصل المفضلة' : 'Preferred Contact Method'}</label>
                <select
                  value={contactPreference}
                  onChange={(e) => setContactPreference(e.target.value as any)}
                  className="w-full px-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                >
                  <option value="EMAIL">{tr('Email', 'البريد الإلكتروني')}</option>
                  <option value="PHONE">{tr('Phone', 'الهاتف')}</option>
                  <option value="WHATSAPP">{tr('WhatsApp', 'واتساب')}</option>
                  <option value="SMS">SMS</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Change Password */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[#DDD6CC]/30">
          <div className="flex items-center gap-2 mb-6">
            <Shield className="w-5 h-5 text-[#C6A85E]" />
            <h3 className="text-[#1C1C1C]">{isArabic ? 'تغيير كلمة المرور' : 'Change Password'}</h3>
          </div>

          <div className="space-y-5">
            <div>
              <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'كلمة المرور الحالية' : 'Current Password'}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]" />
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-11 pr-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] placeholder:text-[#6F6F6F]/50 focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                  dir="ltr"
                />
              </div>
            </div>

            <div>
              <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'كلمة المرور الجديدة' : 'New Password'}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]" />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-11 pr-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] placeholder:text-[#6F6F6F]/50 focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                  dir="ltr"
                />
              </div>
            </div>

            <div>
              <label className="block mb-2 text-[#1C1C1C]">{isArabic ? 'تأكيد كلمة المرور' : 'Confirm Password'}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]" />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-11 pr-4 py-3 bg-[#F4EFE9] border border-[#DDD6CC]/50 rounded-xl text-[#1C1C1C] placeholder:text-[#6F6F6F]/50 focus:outline-none focus:border-[#C6A85E] focus:ring-1 focus:ring-[#C6A85E] transition-all"
                  dir="ltr"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Save Button */}
        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="w-full py-3.5 bg-[#C6A85E] hover:bg-[#D4B76A] text-white rounded-xl transition-all duration-300 shadow-[0px_4px_12px_rgba(198,168,94,0.3)] flex items-center justify-center gap-2"
        >
          {saveMutation.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>{saveMutation.isPending ? (isArabic ? 'جاري الحفظ...' : 'Saving...') : (isArabic ? 'حفظ' : 'Save')}</span>
        </button>
      </form>
    </div>
  );
}

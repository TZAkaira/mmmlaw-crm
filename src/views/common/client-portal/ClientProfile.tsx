import { tr } from '@/shared/copy';
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { copy } from '@/shared/copy';
import { useApi } from '@/shared/lib/useApi';
import { useAuth } from '@/hooks/useAuth';
import { storageUtils } from '@/services/api';

interface ProfilePayload {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';
  client: {
    companyName: string | null;
    address: string | null;
    contactPreference: 'EMAIL' | 'PHONE' | 'WHATSAPP' | 'SMS';
    clientType: string;
  } | null;
}

const InputField = ({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <div>
    <label className="block text-[12px] text-[#9A9A9A] mb-2">{label}</label>
    <input
      {...props}
      className={`w-full h-[50px] px-4 bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] text-[14px] text-[#1C1C1C] placeholder:text-[#C4BDB3] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/20 focus:border-[#C6A85E]/40 transition-all disabled:text-[#C4BDB3] disabled:cursor-not-allowed ${props.className || ''}`}
    />
  </div>
);

export const ClientProfile = () => {
  const page = copy.portal.profile;
  const isArabic = copy.direction === 'rtl';
  const { get, put } = useApi();
  const { user, setUser } = useAuth();

  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [address, setAddress] = useState('');
  const [contactPreference, setContactPreference] = useState<'EMAIL' | 'PHONE' | 'WHATSAPP' | 'SMS'>('EMAIL');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['auth-me-client-profile'],
    queryFn: async () => get<{ data: ProfilePayload }>('/auth/me'),
    staleTime: 60 * 1000,
  });

  const profile = data?.data || null;

  useEffect(() => {
    if (!profile) return;

    const nameParts = (profile.fullName || '').trim().split(/\s+/).filter(Boolean);
    const first = nameParts.shift() || '';
    const last = nameParts.join(' ');

    setFirstName(first);
    setLastName(last);
    setEmail(profile.email || '');
    setPhone(profile.phone || '');
    setCompanyName(profile.client?.companyName || '');
    setAddress(profile.client?.address || '');
    setContactPreference(profile.client?.contactPreference || 'EMAIL');
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();

      const payload: Record<string, unknown> = {
        fullName,
        phone: phone.trim() || null,
        companyName: companyName.trim() || null,
        address: address.trim() || null,
        contactPreference,
      };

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

      toast.success(isArabic ? 'تم حفظ الملف الشخصي' : 'Profile updated successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await refetch();
    },
    onError: (mutationError: Error) => {
      toast.error(mutationError.message || (isArabic ? 'تعذر حفظ الملف الشخصي' : 'Failed to update profile'));
    },
  });

  const handleSave = () => {
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();

    if (!fullName) {
      toast.error(isArabic ? 'يرجى إدخال الاسم الكامل' : 'Please enter full name');
      return;
    }

    if (newPassword || confirmPassword || currentPassword) {
      if (!currentPassword || !newPassword || !confirmPassword) {
        toast.error(isArabic ? 'يرجى تعبئة جميع حقول كلمة المرور' : 'Please fill all password fields');
        return;
      }

      if (newPassword !== confirmPassword) {
        toast.error(isArabic ? 'كلمة المرور الجديدة غير متطابقة' : 'New passwords do not match');
        return;
      }
    }

    saveMutation.mutate();
  };

  if (isLoading) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-[900px] mx-auto px-6 pt-10 pb-8">
        <div className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-8 text-center">
          <Loader2 className="w-5 h-5 animate-spin text-[#C6A85E] mx-auto mb-3" />
          <p className="text-[14px] text-[#9A9A9A]">{isArabic ? 'جاري تحميل بيانات الملف الشخصي...' : 'Loading profile data...'}</p>
        </div>
      </motion.div>
    );
  }

  if (error || !profile) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-[900px] mx-auto px-6 pt-10 pb-8">
        <div className="bg-white rounded-2xl border border-[#C04B4B]/20 p-8 text-center">
          <p className="text-[14px] text-[#C04B4B]">{isArabic ? 'تعذر تحميل الملف الشخصي' : 'Failed to load profile'}</p>
        </div>
      </motion.div>
    );
  }

  const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.trim().toUpperCase() || profile.fullName.charAt(0).toUpperCase() || 'U';
  const clientIdLabel = isArabic ? 'رقم العميل' : 'Client ID';

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="max-w-[900px] mx-auto px-6 pt-10 pb-8">
      <div className="mb-10">
        <h1 className="text-[24px] text-[#1C1C1C] mb-1">{page.title}</h1>
        <p className="text-[14px] text-[#9A9A9A]">{page.subtitle}</p>
      </div>

      <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-8 mb-5">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-[#0F3B2E] text-[#C6A85E] flex items-center justify-center text-[20px]">
            {initials}
          </div>
          <div>
            <h2 className="text-[16px] text-[#1C1C1C]">{`${firstName} ${lastName}`.trim() || (isArabic ? 'عميل' : 'Client')}</h2>
            <p className="text-[12px] text-[#9A9A9A] mt-0.5">{clientIdLabel}: {profile.id}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-8 mb-5">
        <h3 className="text-[15px] text-[#1C1C1C] mb-6">{page.sections.personal}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <InputField label={page.fields.firstName} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          <InputField label={page.fields.lastName} value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-8 mb-5">
        <h3 className="text-[15px] text-[#1C1C1C] mb-6">{page.sections.contact}</h3>
        <div className="space-y-5">
          <InputField
            label={page.fields.email}
            type="email"
            value={email}
            readOnly
            disabled
            dir="ltr"
          />
          <p className="text-[12px] text-[#9A9A9A]">
            {isArabic
              ? 'لا يمكن تعديل البريد الإلكتروني من الملف الشخصي.'
              : 'Email cannot be changed from profile settings.'}
          </p>
          <InputField label={page.fields.phone} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" />
          {!phone && (
            <p className="text-[12px] text-[#9A9A9A]">{isArabic ? 'لا يوجد رقم هاتف محفوظ حالياً' : 'No phone number saved yet'}</p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-8 mb-5">
        <h3 className="text-[15px] text-[#1C1C1C] mb-6">{isArabic ? 'بيانات العميل' : 'Client Details'}</h3>
        <div className="space-y-5">
          <InputField
            label={isArabic ? 'اسم الشركة' : 'Company Name'}
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
          />
          {!companyName && (
            <p className="text-[12px] text-[#9A9A9A]">{isArabic ? 'لا يوجد اسم شركة محفوظ حالياً' : 'No company name saved yet'}</p>
          )}

          <InputField
            label={isArabic ? 'العنوان' : 'Address'}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          {!address && (
            <p className="text-[12px] text-[#9A9A9A]">{isArabic ? 'لا يوجد عنوان محفوظ حالياً' : 'No address saved yet'}</p>
          )}

          <div>
            <label className="block text-[12px] text-[#9A9A9A] mb-2">{isArabic ? 'طريقة التواصل المفضلة' : 'Preferred Contact Method'}</label>
            <select
              value={contactPreference}
              onChange={(e) => setContactPreference(e.target.value as any)}
              className="w-full h-[50px] px-4 bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] text-[14px] text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/20 focus:border-[#C6A85E]/40 transition-all"
            >
              <option value="EMAIL">{tr('Email', 'البريد الإلكتروني')}</option>
              <option value="PHONE">{tr('Phone', 'الهاتف')}</option>
              <option value="WHATSAPP">{tr('WhatsApp', 'واتساب')}</option>
              <option value="SMS">SMS</option>
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-8 mb-8">
        <h3 className="text-[15px] text-[#1C1C1C] mb-6">{page.sections.password}</h3>
        <div className="space-y-5 max-w-md">
          <div>
            <label className="block text-[12px] text-[#9A9A9A] mb-2">{page.fields.currentPassword}</label>
            <div className="relative">
              <input
                type={showOld ? 'text' : 'password'}
                className={`w-full h-[50px] px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] text-[14px] text-[#1C1C1C] placeholder:text-[#C4BDB3] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/20 focus:border-[#C6A85E]/40 transition-all`}
                placeholder="••••••••"
                dir="ltr"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowOld(!showOld)}
                className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 text-[#C4BDB3] hover:text-[#C6A85E] transition-colors`}
              >
                {showOld ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-[12px] text-[#9A9A9A] mb-2">{page.fields.newPassword}</label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                className={`w-full h-[50px] px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] text-[14px] text-[#1C1C1C] placeholder:text-[#C4BDB3] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/20 focus:border-[#C6A85E]/40 transition-all`}
                placeholder="••••••••"
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 text-[#C4BDB3] hover:text-[#C6A85E] transition-colors`}
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-[12px] text-[#9A9A9A] mb-2">{isArabic ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'}</label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                className={`w-full h-[50px] px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] text-[14px] text-[#1C1C1C] placeholder:text-[#C4BDB3] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/20 focus:border-[#C6A85E]/40 transition-all`}
                placeholder="••••••••"
                dir="ltr"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 text-[#C4BDB3] hover:text-[#C6A85E] transition-colors`}
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={handleSave}
          disabled={saveMutation.isPending}
          className="h-[50px] px-10 bg-[#C6A85E] hover:bg-[#D4B76A] text-white rounded-xl transition-all duration-300 active:scale-[0.98] flex items-center gap-2 text-[14px] disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saveMutation.isPending ? (isArabic ? 'جاري الحفظ...' : 'Saving...') : page.save}
        </button>
      </div>
    </motion.div>
  );
};

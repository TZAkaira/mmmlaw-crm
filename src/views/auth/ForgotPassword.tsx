import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Scale, ArrowLeft, ArrowRight, Mail, Lock, CheckCircle2, AlertCircle, Loader } from 'lucide-react';
import { copy } from '@/shared/copy';
import { authAPI } from '@/services/api';

import { LanguageToggle } from '@/shared/ui/LanguageToggle';
type Step = 'email' | 'otp' | 'password' | 'success';

export const ForgotPassword = () => {
  const page = copy.auth.forgotPassword;
  const navigate = useNavigate();
  const BackIcon = copy.direction === 'ltr' ? ArrowLeft : ArrowRight;

  // Form states
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // ====================================================================
  // Step 1: Request OTP
  // ====================================================================
  const handleRequestOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await authAPI.forgotPassword(email);
      setStep('otp');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ====================================================================
  // Step 2: Verify OTP
  // ====================================================================
  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!/^\d{6}$/.test(otp)) {
      setError('OTP must be 6 digits');
      return;
    }

    setLoading(true);

    try {
      await authAPI.verifyOTP(email, otp);
      setStep('password');
    } catch (err: any) {
      if (err.message.includes('expired')) {
        setError(page.codeExpiredError);
      } else if (err.message.includes('Too many')) {
        setError(page.tooManyAttempts);
      } else {
        setError(page.invalidCodeError);
      }
    } finally {
      setLoading(false);
    }
  };

  // ====================================================================
  // Step 3: Reset Password
  // ====================================================================
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (newPassword !== confirmPassword) {
      setError(page.passwordMismatch);
      return;
    }

    if (newPassword.length < 8) {
      setError(page.passwordTooWeak);
      return;
    }

    setLoading(true);

    try {
      await authAPI.resetPassword(email, otp, newPassword, confirmPassword);
      setStep('success');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    setError('');
    setLoading(true);

    try {
      await authAPI.forgotPassword(email);
      setOtp('');
      setError('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div dir={copy.direction} className="min-h-screen bg-[#F4EFE9] flex items-center justify-center font-[Cairo] p-8">
      <LanguageToggle />
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-10">
          <div className="w-20 h-20 mx-auto mb-6 bg-[#0F3B2E] rounded-2xl flex items-center justify-center">
            <Scale className="w-10 h-10 text-[#C6A85E]" />
          </div>
          <h1 className="text-xl font-bold text-[#0F3B2E] tracking-wide">MMM LEGAL GROUP</h1>
          <p className="text-[#C6A85E] text-xs tracking-[0.2em] uppercase mt-1">Maha M. Almutairi</p>
        </div>

        <div className="bg-white rounded-2xl shadow-[0px_8px_24px_rgba(0,0,0,0.06)] p-10">
          {/* Step 1: Email */}
          {step === 'email' && (
            <>
              <h2 className="text-2xl font-bold text-[#1C1C1C] mb-2">{page.title}</h2>
              <p className="text-[#6F6F6F] text-sm mb-8">{page.subtitle}</p>

              {error && (
                <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              <form onSubmit={handleRequestOTP} className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.field}</label>
                  <div className="relative">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className={`w-full h-12 px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm`}
                      placeholder="your@email.com"
                      dir="ltr"
                      disabled={loading}
                    />
                    <Mail className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]`} />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 bg-[#C6A85E] hover:bg-[#D4B76A] disabled:opacity-50 text-white rounded-xl font-medium transition-all duration-200 active:scale-[0.98] shadow-md shadow-[#C6A85E]/20 flex items-center justify-center gap-2"
                >
                  {loading ? <Loader className="w-4 h-4 animate-spin" /> : null}
                  {page.submit}
                </button>
              </form>
            </>
          )}

          {/* Step 2: OTP Verification */}
          {step === 'otp' && (
            <>
              <h2 className="text-2xl font-bold text-[#1C1C1C] mb-2">{page.verifyTitle}</h2>
              <p className="text-[#6F6F6F] text-sm mb-8">{page.verifySubtitle}</p>

              {error && (
                <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              <form onSubmit={handleVerifyOTP} className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.codeField}</label>
                  <input
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    maxLength={6}
                    required
                    className={`w-full h-12 px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm font-mono tracking-widest text-center`}
                    placeholder={page.codePlaceholder}
                    disabled={loading}
                    dir="ltr"
                  />
                  <div className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]`} />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 bg-[#C6A85E] hover:bg-[#D4B76A] disabled:opacity-50 text-white rounded-xl font-medium transition-all duration-200 active:scale-[0.98] shadow-md shadow-[#C6A85E]/20 flex items-center justify-center gap-2"
                >
                  {loading ? <Loader className="w-4 h-4 animate-spin" /> : null}
                  {page.verifyButton}
                </button>

                <button
                  type="button"
                  onClick={handleResendOTP}
                  disabled={loading}
                  className="w-full text-[#C6A85E] hover:text-[#D4B76A] text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {page.resendCode}
                </button>
              </form>

              <button
                onClick={() => { setStep('email'); setError(''); }}
                className="mt-6 text-[#6F6F6F] text-sm hover:text-[#C6A85E] transition-colors"
              >
                ← {page.backToLogin}
              </button>
            </>
          )}

          {/* Step 3: Reset Password */}
          {step === 'password' && (
            <>
              <h2 className="text-2xl font-bold text-[#1C1C1C] mb-2">{page.resetTitle}</h2>
              <p className="text-[#6F6F6F] text-sm mb-2">{page.resetSubtitle}</p>
              <p className="text-[#999999] text-xs mb-8">{page.passwordRequirements}</p>

              {error && (
                <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.passwordField}</label>
                  <div className="relative">
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      className={`w-full h-12 px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm`}
                      placeholder="••••••••"
                      disabled={loading}
                    />
                    <Lock className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]`} />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-2">{page.confirmPasswordField}</label>
                  <div className="relative">
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      className={`w-full h-12 px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F4EFE9] rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-2 focus:ring-[#C6A85E] focus:border-transparent text-sm`}
                      placeholder="••••••••"
                      disabled={loading}
                    />
                    <Lock className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6F6F]`} />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 bg-[#C6A85E] hover:bg-[#D4B76A] disabled:opacity-50 text-white rounded-xl font-medium transition-all duration-200 active:scale-[0.98] shadow-md shadow-[#C6A85E]/20 flex items-center justify-center gap-2 mt-6"
                >
                  {loading ? <Loader className="w-4 h-4 animate-spin" /> : null}
                  {page.resetButton}
                </button>
              </form>
            </>
          )}

          {/* Step 4: Success */}
          {step === 'success' && (
            <div className="text-center py-4">
              <div className="w-16 h-16 mx-auto mb-6 bg-[#2E7D5B]/10 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-[#2E7D5B]" />
              </div>
              <h2 className="text-xl font-bold text-[#1C1C1C] mb-2">{page.resetSuccess}</h2>
              <p className="text-[#6F6F6F] text-sm mb-8">{page.resetSuccessMessage}</p>
              <button
                onClick={() => navigate('/login')}
                className="w-full h-12 bg-[#C6A85E] hover:bg-[#D4B76A] text-white rounded-xl font-medium transition-all duration-200 active:scale-[0.98] shadow-md shadow-[#C6A85E]/20"
              >
                {page.loginNow}
              </button>
            </div>
          )}
        </div>

        {step !== 'success' && (
          <div className="text-center mt-6">
            <Link to="/login" className="inline-flex items-center gap-2 text-sm text-[#6F6F6F] hover:text-[#C6A85E] transition-colors">
              <BackIcon className="w-4 h-4" />
              {page.backToLogin}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

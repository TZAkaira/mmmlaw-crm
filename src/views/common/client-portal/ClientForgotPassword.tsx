import React, { useState } from 'react';
import { Link } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { Scale, ArrowLeft, ArrowRight, Mail, CheckCircle2, Lock } from 'lucide-react';
import { copy } from '@/shared/copy';

import { LanguageToggle } from '@/shared/ui/LanguageToggle';
export const ClientForgotPassword = () => {
  const page = copy.portal.forgotPassword;
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const BackIcon = copy.direction === 'ltr' ? ArrowLeft : ArrowRight;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSent(true);
  };

  return (
    <div dir={copy.direction} className="min-h-screen bg-[#F7F3EE] flex items-center justify-center font-[Cairo] p-6">
      <LanguageToggle />
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="w-full max-w-[380px]">
        <div className="text-center mb-12">
          <div className="w-12 h-12 mx-auto mb-4 bg-[#0F3B2E] rounded-xl flex items-center justify-center">
            <Scale className="w-6 h-6 text-[#C6A85E]" />
          </div>
          <p className="text-[11px] text-[#C6A85E] tracking-wide">{page.mobileTitle}</p>
        </div>

        <div className="bg-white rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,0.04)] p-8 sm:p-10">
          <AnimatePresence mode="wait">
            {!sent ? (
              <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <h2 className="text-[20px] text-[#1C1C1C] mb-1">{page.title}</h2>
                <p className="text-[#9A9A9A] text-[13px] mb-10">{page.subtitle}</p>

                <form onSubmit={handleSubmit} className="space-y-6">
                  <div>
                    <label className="block text-[12px] text-[#6F6F6F] mb-2">{page.field}</label>
                    <div className="relative">
                      <input
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className={`w-full h-[50px] px-4 ${copy.direction === 'ltr' ? 'pr-12' : 'pl-12'} bg-[#F7F3EE] rounded-xl border border-[#E8E1D8] text-[14px] text-[#1C1C1C] placeholder:text-[#C4BDB3] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/20 focus:border-[#C6A85E]/40 transition-all`}
                        placeholder="client@example.com"
                        dir="ltr"
                      />
                      <Mail className={`absolute ${copy.direction === 'ltr' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 w-4 h-4 text-[#C4BDB3]`} />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full h-[50px] bg-[#C6A85E] hover:bg-[#D4B76A] text-white rounded-xl transition-all duration-300 active:scale-[0.98] text-[14px]"
                  >
                    {page.submit}
                  </button>
                </form>
              </motion.div>
            ) : (
              <motion.div key="success" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6">
                <div className="w-14 h-14 mx-auto mb-5 bg-[#2E7D5B]/8 rounded-full flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7 text-[#2E7D5B]" />
                </div>
                <h2 className="text-[18px] text-[#1C1C1C] mb-2">{page.successTitle}</h2>
                <p className="text-[#9A9A9A] text-[13px] mb-6 leading-[1.9]">{page.successMessage}</p>
                <button onClick={() => setSent(false)} className="text-[#C6A85E] text-[13px] hover:text-[#D4B76A] transition-colors">
                  {page.resend}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="text-center mt-8">
          <Link to="/portal/login" className="inline-flex items-center gap-1.5 text-[13px] text-[#9A9A9A] hover:text-[#C6A85E] transition-colors">
            <BackIcon className="w-3.5 h-3.5" />
            {page.backToLogin}
          </Link>
        </div>

        <div className="text-center mt-5 flex items-center justify-center gap-1.5">
          <Lock className="w-2.5 h-2.5 text-[#C4BDB3]/50" />
          <span className="text-[10px] text-[#C4BDB3]/70">{page.footer}</span>
        </div>
      </motion.div>
    </div>
  );
};

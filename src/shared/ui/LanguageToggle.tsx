import { Languages } from 'lucide-react';
import { getCurrentLanguage, switchLanguage } from '@/shared/copy';

/**
 * Arabic / English switch for screens without a navigation bar (login, signup,
 * password reset). Sits in the top corner on the reading-end side.
 */
export function LanguageToggle({ className = '' }: { className?: string }) {
  const isArabic = getCurrentLanguage() === 'ar';
  return (
    <button
      type="button"
      onClick={switchLanguage}
      className={`fixed top-4 end-4 z-50 h-10 px-3 rounded-xl bg-white/90 border border-[#C6A85E]/40 shadow-sm flex items-center gap-2 text-sm font-medium text-[#0F3B2E] hover:bg-white transition-colors ${className}`}
      title={isArabic ? 'Switch to English' : 'التبديل إلى العربية'}
      aria-label={isArabic ? 'Switch to English' : 'التبديل إلى العربية'}
    >
      <Languages className="w-4 h-4" strokeWidth={1.5} />
      <span>{isArabic ? 'English' : 'العربية'}</span>
    </button>
  );
}

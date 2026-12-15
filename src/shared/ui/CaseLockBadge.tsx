import { Lock, LockOpen } from 'lucide-react';
import { getCurrentLanguage } from '@/shared/copy';

const isArabic = getCurrentLanguage() === 'ar';

/**
 * Shows whether a case's Court / Parties / Hearing are editable yet. They stay
 * locked until the case has a verified (APPROVED) POA — driven by the `unlocked`
 * flag on the case detail response (Epic 6A signature gate).
 */
export function CaseLockBadge({ unlocked }: { unlocked?: boolean }) {
  // Older responses without the flag: don't render anything misleading.
  if (unlocked === undefined) return null;

  if (unlocked) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-[11px] text-green-700">
        <LockOpen className="w-3 h-3" />
        {isArabic ? 'مفتوح' : 'Unlocked'}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-700"
      title={isArabic
        ? 'المحكمة والأطراف والجلسة مقفلة حتى يتم التحقق من وكالة القضية'
        : 'Court, parties and hearing are locked until the case POA is verified'}
    >
      <Lock className="w-3 h-3" />
      {isArabic ? 'مقفل حتى توثيق الوكالة' : 'Court & hearing locked until POA verified'}
    </span>
  );
}

export default CaseLockBadge;

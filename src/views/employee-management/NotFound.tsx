import { useNavigate } from "react-router";
import { FileQuestion } from "lucide-react";
import { getCurrentLanguage } from '@/shared/copy';

export function NotFound() {
  const navigate = useNavigate();
  const isArabic = getCurrentLanguage() === 'ar';

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="text-center">
        <FileQuestion className="w-20 h-20 text-[#DDD6CC] mx-auto mb-6" />
        <h1 className="text-[#1C1C1C] mb-2">{isArabic ? 'الصفحة غير موجودة' : 'Page not found'}</h1>
        <p className="text-[#6F6F6F] mb-8" style={{ fontSize: '16px' }}>
          {isArabic ? 'الصفحة التي تبحث عنها غير متوفرة' : 'The page you are looking for is not available.'}
        </p>
        <button
          onClick={() => navigate('/workspace/dashboard')}
          className="px-8 py-3 bg-[#0F3B2E] hover:bg-[#123F35] text-white rounded-xl transition-all"
        >
          {isArabic ? 'العودة للرئيسية' : 'Back to dashboard'}
        </button>
      </div>
    </div>
  );
}

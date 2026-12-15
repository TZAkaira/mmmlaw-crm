import React, { useRef, useState } from 'react';
import { useCreateIntakeMutation } from '../../controllers/intakeController';
import { useUploadIntakeDocumentMutation } from '../../controllers/documentController';
import { motion } from 'motion/react';
import { AlertCircle, ShieldCheck, Upload, FileText, X, Loader2 } from 'lucide-react';
import SuccessSubmissionModal from '@/views/common/modals/SuccessSubmissionModal';
import { getCurrentLanguage } from '@/shared/copy';

const isArabic = getCurrentLanguage() === 'ar';

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } },
};

interface IntakeFormData {
  caseType: string;
  description: string;
  preferredArea: string;
  priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
}

/**
 * Client Portal - Intake Submission & Status
 */
export function ClientPortal() {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="max-w-[900px] mx-auto px-4 sm:px-6 pt-8 sm:pt-10 pb-10"
    >
      <IntakeSubmissionForm />
    </motion.div>
  );
}

// ============================================================================
// Intake Submission Form
// ============================================================================

const caseTypesEn = [
  'Contract Dispute',
  'Personal Injury',
  'Employment Law',
  'Family Law',
  'Intellectual Property',
  'Real Estate',
  'Property Dispute',
  'Corporate Law',
  'Tax Law',
  'Criminal Defense',
  'Other',
];

const caseTypesAr = [
  'نزاع تعاقدي',
  'إصابة شخصية',
  'قانون العمل',
  'قانون الأسرة',
  'الملكية الفكرية',
  'العقارات',
  'نزاع عقاري',
  'قانون الشركات',
  'القانون الضريبي',
  'الدفاع الجنائي',
  'أخرى',
];

function IntakeSubmissionForm() {
  const [formData, setFormData] = useState<IntakeFormData>({
    caseType: '',
    description: '',
    preferredArea: '',
    priority: 'MEDIUM',
  });
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [submittedIntakeId, setSubmittedIntakeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const createMutation = useCreateIntakeMutation();
  const uploadDocMutation = useUploadIntakeDocumentMutation();

  // Always submit in English for backend consistency
  const caseTypes = caseTypesEn;
  const caseTypeLabels = isArabic ? caseTypesAr : caseTypesEn;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError(null);
  };

  const handleSelectChange = (name: string, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.caseType || !formData.description) {
      setError(isArabic ? 'يرجى ملء جميع الحقول المطلوبة' : 'Please fill in all required fields');
      return;
    }

    if (formData.description.length < 20) {
      setError(isArabic ? 'يجب أن يكون الوصف 20 حرفًا على الأقل' : 'Description must be at least 20 characters');
      return;
    }

    try {
      const result = await createMutation.mutateAsync(formData);
      if (result.data?.id) {
        const intakeId = result.data.id;

        // Upload attached files
        if (selectedFiles.length > 0) {
          setIsUploadingFiles(true);
          for (const file of selectedFiles) {
            try {
              await uploadDocMutation.mutateAsync({ intakeId, file, title: file.name });
            } catch {
              // Continue uploading remaining files even if one fails
            }
          }
          setIsUploadingFiles(false);
        }

        setSubmittedIntakeId(intakeId);
        setShowSuccessDialog(true);
        setFormData({
          caseType: '',
          description: '',
          preferredArea: '',
          priority: 'MEDIUM',
        });
        setSelectedFiles([]);
      }
    } catch (err) {
      setIsUploadingFiles(false);
      const errorMsg = err instanceof Error
        ? err.message
        : (isArabic ? 'فشل في تقديم الطلب. يرجى التحقق من الاتصال والمحاولة مرة أخرى.' : 'Failed to submit intake. Please check your connection and try again.');
      setError(errorMsg);
    }
  };

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-6">
      <motion.div variants={itemVariants} className="bg-white/55 rounded-2xl shadow-[0_20px_46px_rgba(12,43,34,0.14)] border border-white/45 backdrop-blur-xl p-8 sm:p-9">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="flex items-start gap-3 rounded-xl border border-[#0F3B2E]/10 bg-gradient-to-r from-[#0F3B2E]/6 to-[#C6A85E]/6 px-4 py-3.5">
            <ShieldCheck className="w-5 h-5 text-[#0F3B2E] mt-0.5 shrink-0" />
            <div>
              <p className="text-[13px] font-semibold text-[#0F3B2E]">
                {isArabic ? 'نموذج تقديم طلب أولي' : 'Matter Intake Form'}
              </p>
              <p className="text-[12px] text-[#6F6F6F] mt-0.5">
                {isArabic
                  ? 'قدّم تفاصيل القضية حتى يتمكن الفريق القانوني من فرز طلبك بشكل أسرع.'
                  : 'Provide structured case details so the legal team can triage your request faster.'}
              </p>
            </div>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="flex gap-3 bg-[#FEE8E8] border border-[#FCCAC7] rounded-lg p-4">
              <AlertCircle className="w-5 h-5 text-[#C94D4D] shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] text-[#C94D4D] font-medium">{isArabic ? 'خطأ' : 'Error'}</p>
                <p className="text-[12px] text-[#C94D4D]/70 mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {/* Case Type */}
          <div>
            <label className="block text-[13px] font-medium text-[#0F3B2E] mb-3">
              {isArabic ? 'نوع القضية القانونية' : 'Type of Legal Matter'} <span className="text-[#C94D4D]">*</span>
            </label>
            <select
              value={formData.caseType}
              onChange={(e) => handleSelectChange('caseType', e.target.value)}
              className="w-full px-4 py-3 rounded-lg border border-[#DDD3C6]/85 bg-white/45 text-[14px] text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/35 focus:border-[#C6A85E]/45 transition-all"
            >
              <option value="">{isArabic ? 'اختر نوع القضية...' : 'Select case type...'}</option>
              {caseTypes.map((type, idx) => (
                <option key={type} value={type}>
                  {caseTypeLabels[idx]}
                </option>
              ))}
            </select>
          </div>

          {/* Priority */}
          <div>
            <label className="block text-[13px] font-medium text-[#0F3B2E] mb-3">
              {isArabic ? 'مستوى الاستعجال' : 'Urgency Level'}
            </label>
            <select
              value={formData.priority}
              onChange={(e) =>
                handleSelectChange('priority', e.target.value as 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW')
              }
              className="w-full px-4 py-3 rounded-lg border border-[#DDD3C6]/85 bg-white/45 text-[14px] text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/35 focus:border-[#C6A85E]/45 transition-all"
            >
              <option value="URGENT">{isArabic ? '🔴 عاجل (يتطلب اهتمامًا فوريًا)' : '🔴 Urgent (requires immediate attention)'}</option>
              <option value="HIGH">{isArabic ? '🟠 عالي (خلال 24 ساعة)' : '🟠 High (within 24 hours)'}</option>
              <option value="MEDIUM">{isArabic ? '🟡 متوسط (خلال يوم أو يومين)' : '🟡 Medium (within 1-2 days)'}</option>
              <option value="LOW">{isArabic ? '🟢 منخفض (جدول زمني مرن)' : '🟢 Low (flexible timeline)'}</option>
            </select>
          </div>

          {/* Description */}
          <div>
            <label className="block text-[13px] font-medium text-[#0F3B2E] mb-3">
              {isArabic ? 'وصف القضية' : 'Case Description'} <span className="text-[#C94D4D]">*</span>
            </label>
            <textarea
              name="description"
              placeholder={isArabic
                ? 'صف قضيتك القانونية بالتفصيل. اذكر التواريخ ذات الصلة والأطراف المعنية وأي إجراءات سابقة.'
                : 'Describe your legal matter in detail. Include relevant dates, parties involved, and any previous actions taken.'}
              value={formData.description}
              onChange={handleChange}
              maxLength={2000}
              rows={5}
              className="w-full px-4 py-3 rounded-lg border border-[#DDD3C6]/85 bg-white/45 text-[14px] text-[#1C1C1C] placeholder-[#B8AEA2] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/35 focus:border-[#C6A85E]/45 transition-all resize-none"
            />
            <p className="text-[12px] text-[#9A9A9A] mt-2">
              {formData.description.length} / 2000 {isArabic ? 'حرف' : 'characters'}
            </p>
          </div>

          {/* Preferred Practice Area */}
          <div>
            <label className="block text-[13px] font-medium text-[#0F3B2E] mb-3">
              {isArabic ? 'مجال الممارسة المفضل (اختياري)' : 'Preferred Practice Area (Optional)'}
            </label>
            <input
              type="text"
              name="preferredArea"
              placeholder={isArabic ? 'مثال: القانون التجاري، التقاضي في الملكية الفكرية...' : 'e.g., Commercial Law, IP Litigation...'}
              value={formData.preferredArea}
              onChange={handleChange}
              className="w-full px-4 py-3 rounded-lg border border-[#DDD3C6]/85 bg-white/45 text-[14px] text-[#1C1C1C] placeholder-[#B8AEA2] focus:outline-none focus:ring-2 focus:ring-[#C6A85E]/35 focus:border-[#C6A85E]/45 transition-all"
            />
          </div>

          {/* File Attachments */}
          <div>
            <label className="block text-[13px] font-medium text-[#0F3B2E] mb-3">
              {isArabic ? 'المرفقات (اختياري)' : 'Attachments (Optional)'}
            </label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2 py-6 px-4 rounded-lg border-2 border-dashed border-[#DDD3C6]/85 bg-white/30 hover:bg-[#F4EFE9]/40 hover:border-[#C6A85E]/40 cursor-pointer transition-all"
            >
              <Upload className="w-6 h-6 text-[#C4BDB3]" />
              <p className="text-[13px] text-[#6F6F6F]">
                {isArabic ? 'انقر لرفع الملفات (بحد أقصى 5 ملفات)' : 'Click to upload files (max 5 files)'}
              </p>
              <p className="text-[11px] text-[#9A9A9A]">
                PDF, DOC, DOCX, JPG, PNG · {isArabic ? 'حتى 20 ميجابايت لكل ملف' : 'Up to 20MB each'}
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.txt"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                setSelectedFiles((prev) => [...prev, ...files].slice(0, 5));
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            />
            {selectedFiles.length > 0 && (
              <div className="mt-3 space-y-2">
                {selectedFiles.map((file, idx) => (
                  <div key={`${file.name}-${idx}`} className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#F4EFE9]/50 border border-[#E8E1D8]/40">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#C6A85E] shrink-0" />
                      <span className="text-[12px] text-[#1C1C1C] truncate">{file.name}</span>
                      <span className="text-[11px] text-[#9A9A9A] shrink-0">
                        {(file.size / 1024).toFixed(0)} KB
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="w-6 h-6 rounded flex items-center justify-center text-[#9A9A9A] hover:text-[#C04B4B] hover:bg-[#C04B4B]/10 transition-colors shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Legal Disclaimer */}
          <div className="rounded-lg bg-gradient-to-br from-[#0F3B2E]/10 to-[#C6A85E]/8 border border-[#0F3B2E]/15 p-4">
            <p className="text-[12px] font-medium text-[#0F3B2E] mb-2">
              {isArabic ? 'معلومات مهمة' : 'Important Information'}
            </p>
            <ul className="text-[12px] text-[#9A9A9A] space-y-1">
              <li>• {isArabic ? 'هذا التقديم لا يُنشئ علاقة محامٍ-موكل' : 'This submission does not create an attorney-client relationship'}</li>
              <li>• {isArabic ? 'جميع المعلومات ستُحفظ بسرية تامة' : 'All information will be kept confidential'}</li>
              <li>• {isArabic ? 'سيتم التواصل معك لمناقشة قضيتك خلال 24 ساعة' : 'You will be contacted to discuss your case within 24 hours'}</li>
            </ul>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={createMutation.isPending || isUploadingFiles}
            className="w-full py-3 px-4 rounded-lg bg-gradient-to-r from-[#0F3B2E] to-[#154939] text-white text-[14px] font-medium hover:from-[#123F35] hover:to-[#1B5745] disabled:opacity-60 disabled:cursor-not-allowed transition-all duration-200 shadow-[0_12px_30px_rgba(15,59,46,0.28)]"
          >
            {isUploadingFiles
              ? (isArabic ? 'جاري رفع الملفات...' : 'Uploading files...')
              : createMutation.isPending
              ? (isArabic ? 'جاري التقديم...' : 'Submitting...')
              : (isArabic ? 'تقديم الطلب' : 'Submit Request')}
          </button>
        </form>
      </motion.div>

      {/* Success Modal */}
      <SuccessSubmissionModal
        isOpen={showSuccessDialog}
        onClose={() => setShowSuccessDialog(false)}
        title={isArabic ? 'تم تقديم الطلب بنجاح' : 'Intake Submitted Successfully'}
        description={isArabic ? 'تم تقديم طلبك للمراجعة.' : 'Your case intake has been submitted for review.'}
        submittedId={submittedIntakeId || undefined}
        steps={isArabic
          ? [
              'طلبك الآن في قائمة المراجعة',
              'سيتم تعيين مدير خلال 24 ساعة',
              'ستصلك رسالة بريد إلكتروني بتفاصيل القضية',
            ]
          : [
              'Your intake is now in our review queue',
              'A manager will be assigned within 24 hours',
              "You'll receive an email with case details",
            ]}
        buttonText={isArabic ? 'حسنًا، شكرًا!' : 'Got it, thanks!'}
      />
    </motion.div>
  );
}

export default ClientPortal;

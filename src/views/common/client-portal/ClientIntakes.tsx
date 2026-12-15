import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { FileText, Check, ArrowRight, ArrowLeft } from 'lucide-react';
import { useFormattedClientIntakes } from '../../../controllers/intakeController';
import { IntakeStatusBadge } from '@/app/components/ui/IntakeStatusBadge';
import { Button } from '@/shared/ui/button';
import { copy, getCurrentLanguage } from '@/shared/copy';
import { IntakeDocumentsList } from '@/views/common/documents/IntakeDocumentsList';

const t = copy.portal.myIntakes;
const isRTL = copy.direction === 'rtl';
const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
};

const CLIENT_LIFECYCLE_STEP_KEYS = [
  { key: 'INTAKE_SUBMITTED', labelKey: 'submitted' },
  { key: 'ASSIGNED_TO_MANAGER', labelKey: 'underReview' },
  { key: 'CASE_CREATED', labelKey: 'caseCreated' },
  { key: 'CASE_IN_PROGRESS', labelKey: 'inProgress' },
  { key: 'CASE_COMPLETED', labelKey: 'completed' },
] as const;

function ClientLifecycleStepper({ events }: { events: Array<{ eventType: string }> }) {
  const completedTypes = new Set(events.map((e) => e.eventType));

  if (completedTypes.has('MANAGER_ACCEPTED')) {
    completedTypes.add('CASE_CREATED');
  }

  let currentIndex = -1;
  for (let i = CLIENT_LIFECYCLE_STEP_KEYS.length - 1; i >= 0; i--) {
    if (completedTypes.has(CLIENT_LIFECYCLE_STEP_KEYS[i].key)) {
      currentIndex = i;
      break;
    }
  }

  return (
    <div className="flex items-center gap-0 w-full mt-3">
      {CLIENT_LIFECYCLE_STEP_KEYS.map((step, i) => {
        const isCompleted = i <= currentIndex;
        return (
          <div key={step.key} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center">
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 ${
                  isCompleted
                    ? 'bg-[#2E7D5B] text-white'
                    : 'bg-[#E8E1D8] text-[#9A9A9A]'
                }`}
              >
                {isCompleted ? <Check className="w-2.5 h-2.5" /> : i + 1}
              </div>
              <span
                className={`text-[9px] mt-1 text-center leading-tight w-12 ${
                  isCompleted ? 'text-[#2E7D5B] font-medium' : 'text-[#9A9A9A]'
                }`}
              >
                {t.lifecycle[step.labelKey as keyof typeof t.lifecycle]}
              </span>
            </div>
            {i < CLIENT_LIFECYCLE_STEP_KEYS.length - 1 && (
              <div
                className={`h-px flex-1 mx-0.5 ${
                  i < currentIndex ? 'bg-[#2E7D5B]' : 'bg-[#E8E1D8]'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ClientIntakes() {
  const navigate = useNavigate();
  const { data: intakes, isLoading, error } = useFormattedClientIntakes();

  if (isLoading) {
    return (
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="max-w-[900px] mx-auto px-6 pt-10 pb-8"
      >
        <motion.div variants={itemVariants} className="mb-10">
          <h1 className="text-[24px] text-[#1C1C1C] mb-1">{t.title}</h1>
          <p className="text-[14px] text-[#9A9A9A]">{t.subtitle}</p>
        </motion.div>
        <motion.div variants={itemVariants} className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-8 text-center text-[#9A9A9A]">
          {t.loading}
        </motion.div>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="max-w-[900px] mx-auto px-6 pt-10 pb-8"
      >
        <motion.div variants={itemVariants} className="mb-10">
          <h1 className="text-[24px] text-[#1C1C1C] mb-1">{t.title}</h1>
          <p className="text-[14px] text-[#9A9A9A]">{t.subtitle}</p>
        </motion.div>
        <motion.div variants={itemVariants} className="bg-[#FEE8E8] border border-[#FCCAC7] rounded-2xl p-6 text-[#C94D4D] text-[14px]">
          {t.errorLoading}
        </motion.div>
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="max-w-[900px] mx-auto px-6 pt-10 pb-8"
    >
      <motion.div variants={itemVariants} className="mb-10">
        <h1 className="text-[24px] text-[#1C1C1C] mb-1">{t.title}</h1>
        <p className="text-[14px] text-[#9A9A9A]">{t.subtitle}</p>
      </motion.div>

      {(!intakes || intakes.length === 0) ? (
        <motion.div variants={itemVariants} className="bg-white rounded-2xl border border-[#E8E1D8]/40 p-12 text-center">
          <FileText className="w-16 h-16 text-[#E8E1D8] mx-auto mb-4" />
          <p className="text-[15px] text-[#9A9A9A] mb-4">{t.emptyState}</p>
          <Button
            onClick={() => navigate('/portal/submit-intake')}
            className="bg-[#0F3B2E] hover:bg-[#0F3B2E]/90 text-white text-[13px] px-6"
          >
            {t.submitNewCase}
            <ArrowIcon className="w-4 h-4 ms-1.5" />
          </Button>
        </motion.div>
      ) : (
        <div className="space-y-4">
          {intakes.map((intake) => (
            <motion.div
              key={intake.id}
              variants={itemVariants}
              className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6"
            >
              {/* Header row */}
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2.5 mb-1">
                    <span className="text-[12px] text-[#C6A85E] font-mono">#{intake.id.substring(0, 8)}</span>
                    <IntakeStatusBadge status={intake.status as any} size="sm" />
                  </div>
                  <h3 className="text-[16px] text-[#1C1C1C]">{intake.caseType}</h3>
                </div>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                    intake.priority === 'URGENT'
                      ? 'bg-[#C94D4D]/10 text-[#C94D4D]'
                      : intake.priority === 'HIGH'
                        ? 'bg-[#E8975E]/10 text-[#E8975E]'
                        : intake.priority === 'MEDIUM'
                          ? 'bg-[#C6A85E]/10 text-[#C6A85E]'
                          : 'bg-[#2E7D5B]/10 text-[#2E7D5B]'
                  }`}
                >
                  {intake.priority}
                </span>
              </div>

              {/* Description */}
              <p className="text-[13px] text-[#9A9A9A] line-clamp-2 mb-3">
                {intake.description}
              </p>

              {/* Meta row */}
              <div className="flex items-center gap-4 text-[12px] text-[#9A9A9A] mb-1">
                <span>{t.submittedLabel}: {new Date(intake.createdAt).toLocaleDateString()}</span>
                {intake.createdCase && (
                  <button
                    onClick={() => navigate(`/portal/cases/${intake.createdCase!.id}`)}
                    className="text-[#0F3B2E] font-medium hover:underline flex items-center gap-1"
                  >
                    Case #{intake.createdCase.caseNumber}
                    <ArrowIcon className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Rejection reason */}
              {intake.rejectionReason && (
                <div className="mt-2 bg-[#C94D4D]/5 border border-[#C94D4D]/15 rounded-lg px-3 py-2">
                  <p className="text-[12px] text-[#C94D4D]">
                    <span className="font-medium">{t.reasonLabel}:</span> {intake.rejectionReason}
                  </p>
                </div>
              )}

              {/* Lifecycle stepper */}
              {intake.lifecycleEvents && intake.lifecycleEvents.length > 0 && (
                <ClientLifecycleStepper events={intake.lifecycleEvents} />
              )}

              {/* Attached documents */}
              <div className="mt-3">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-[#9A9A9A] mb-2">
                  {getCurrentLanguage() === 'ar' ? 'المستندات' : 'Documents'}
                </p>
                <IntakeDocumentsList intakeRequestId={intake.id} />
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

export default ClientIntakes;

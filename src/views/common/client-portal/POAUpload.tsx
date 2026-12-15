import { tr } from '@/shared/copy';
import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { FileText, Upload, CheckCircle2, Clock, Loader2, Shield } from 'lucide-react';
import { copy } from '@/shared/copy';
import { usePOAs, useClientUploadPOAMutation } from '@/controllers/poaController';

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } },
};

const statusConfig: Record<string, { icon: any; color: string; bg: string; label: string }> = {
  DRAFT: { icon: FileText, color: 'text-gray-500', bg: 'bg-gray-50', label: tr('Draft', 'مسودة') },
  PENDING_CLIENT: { icon: Upload, color: 'text-amber-600', bg: 'bg-amber-50', label: tr('Awaiting Your Signature', 'بانتظار توقيعك') },
  CLIENT_UPLOADED: { icon: Clock, color: 'text-blue-600', bg: 'bg-blue-50', label: tr('Under Review', 'قيد المراجعة') },
  UNDER_REVIEW: { icon: Clock, color: 'text-blue-600', bg: 'bg-blue-50', label: tr('Under Review', 'قيد المراجعة') },
  APPROVED: { icon: CheckCircle2, color: 'text-green-600', bg: 'bg-green-50', label: tr('Approved', 'معتمدة') },
  EXPIRED: { icon: Clock, color: 'text-red-500', bg: 'bg-red-50', label: tr('Expired', 'منتهية') },
  REVOKED: { icon: Shield, color: 'text-red-600', bg: 'bg-red-50', label: tr('Revoked', 'ملغاة') },
};

export const POAUpload = () => {
  const { data: poasResponse, isLoading } = usePOAs();
  const uploadMutation = useClientUploadPOAMutation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedPoaId, setSelectedPoaId] = useState<string | null>(null);

  const poas = poasResponse?.data || [];
  const portalCopy = copy.portal;

  const handleUploadClick = (poaId: string) => {
    setSelectedPoaId(poaId);
    fileInputRef.current?.click();
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedPoaId) return;

    uploadMutation.mutate(
      { poaId: selectedPoaId, file },
      {
        onSettled: () => {
          setSelectedPoaId(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
        },
      }
    );
  };

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="max-w-[900px] mx-auto px-6 pt-10 pb-8">
      <motion.div variants={itemVariants} className="mb-10">
        <h1 className="text-[24px] text-[#1C1C1C] mb-1">
          {(portalCopy as any).poa?.title || tr('Power of Attorney', 'الوكالات')}
        </h1>
        <p className="text-[14px] text-[#9A9A9A]">
          {(portalCopy as any).poa?.subtitle || tr('Review and upload your signed power of attorney documents', 'راجع وكالاتك وارفع النسخ الموقّعة')}
        </p>
      </motion.div>

      <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-5 h-5 animate-spin text-[#C6A85E]" />
          </div>
        ) : poas.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-[#9A9A9A]">
            <Shield className="w-8 h-8 mb-2 text-[#C4BDB3]" />
            <p className="text-[14px]">{tr('No power of attorney requests', 'لا توجد طلبات وكالة')}</p>
          </div>
        ) : (
          poas.map((poa: any, index: number) => {
            const config = statusConfig[poa.status] || statusConfig.DRAFT;
            const StatusIcon = config.icon;
            const needsUpload = poa.status === 'PENDING_CLIENT';

            return (
              <motion.div
                key={poa.id}
                variants={itemVariants}
                className={`py-5 px-6 ${index !== poas.length - 1 ? 'border-b border-[#F4EFE9]' : ''}`}
              >
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="text-[14px] font-medium text-[#1C1C1C]">{poa.poaType}</h3>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${config.bg} ${config.color}`}>
                        {config.label}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#9A9A9A] line-clamp-2 mb-1">{poa.scope}</p>
                    <div className="flex items-center gap-3 text-[11px] text-[#C4BDB3]">
                      {poa.case && <span>Case #{poa.case.caseNumber}</span>}
                      {poa.agent && <span>· Agent: {poa.agent.fullName}</span>}
                      {poa.expiresAt && <span>· Expires: {new Date(poa.expiresAt).toLocaleDateString()}</span>}
                    </div>
                    {poa.najizReferenceNumber && (
                      <div className="mt-1 text-[11px] text-[#C6A85E]">
                        Najiz Ref: {poa.najizReferenceNumber}
                      </div>
                    )}
                  </div>
                  {needsUpload && (
                    <button
                      onClick={() => handleUploadClick(poa.id)}
                      disabled={uploadMutation.isPending}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C6A85E] text-white text-[12px] hover:bg-[#B89A4E] transition-colors disabled:opacity-50 shrink-0"
                    >
                      {uploadMutation.isPending && selectedPoaId === poa.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      Upload Signed POA
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={handleFileSelected}
        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
      />
    </motion.div>
  );
};

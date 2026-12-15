import { useMemo, useRef, useState } from 'react';
import {
  FileText,
  Upload,
  Download,
  Loader2,
  Eye,
  Tag,
  Shield,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  User,
  PenLine,
} from 'lucide-react';
import { getCurrentLanguage } from '@/shared/copy';
import {
  useDocuments,
  useUploadDocumentMutation,
  useChangeDocumentStatusMutation,
  useChangeDocumentVisibilityMutation,
  useDocumentLabels,
  useAddLabelMutation,
} from '@/controllers/documentController';
import {
  useDocumentRequestsByCase,
  useCreateDocumentRequestMutation,
  useFulfillDocumentRequestMutation,
  useCancelDocumentRequestMutation,
  useWaiveDocumentRequestMutation,
} from '@/controllers/documentRequestController';
import {
  usePOAs,
  useCreatePOAMutation,
  useSendPOAToClientMutation,
  useClientUploadPOAMutation,
  useApprovePOAMutation,
  useSimulateSignatureMutation,
  useUpdatePOAMutation,
  useRevokePOAMutation,
} from '@/controllers/poaController';
import { enumLabel } from '@/shared/lib/enumLabel';

const isArabic = getCurrentLanguage() === 'ar';

const API_BASE_URL = (() => {
  const configured = (import.meta.env.VITE_API_URL || '').trim();
  if (!configured) return '/api';
  const withoutTrailingSlash = configured.replace(/\/+$/, '');
  return withoutTrailingSlash.endsWith('/api')
    ? withoutTrailingSlash
    : `${withoutTrailingSlash}/api`;
})();

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString(isArabic ? 'ar-SA' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatWhen(dateStr?: string): string {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleString(isArabic ? 'ar-SA' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function initials(name?: string): string {
  return (name || '?')
    .trim()
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function roleLabel(r?: string): string {
  switch (r) {
    case 'CLIENT': return isArabic ? 'العميل' : 'Client';
    case 'EMPLOYEE': return isArabic ? 'الموظف' : 'Employee';
    case 'MANAGER': return isArabic ? 'المدير' : 'Manager';
    case 'ADMIN': return isArabic ? 'المشرف' : 'Admin';
    default: return r || '';
  }
}

const visibilityColor: Record<string, string> = {
  CLIENT: 'text-green-600 bg-green-50',
  INTERNAL: 'text-blue-600 bg-blue-50',
  MANAGEMENT_ONLY: 'text-purple-600 bg-purple-50',
};

interface CaseDocumentsSectionProps {
  caseId: string;
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';
  /** When the case is CLOSED, new requests/uploads/POAs are disabled (BUG-2). */
  caseClosed?: boolean;
}

type TabKey = 'documents' | 'court' | 'poa';

// One entry in the case document conversation.
type TimelineEntry = {
  key: string;
  ts: number;
  order: number; // tie-break within the same timestamp: request(0) < reply(1) < verify(2)
  type: 'request' | 'reply' | 'attachment' | 'verify';
  req?: any;
  doc?: any;
};

export function CaseDocumentsSection({ caseId, role, caseClosed = false }: CaseDocumentsSectionProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('documents');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fulfillFileRef = useRef<HTMLInputElement>(null);
  const [fulfillingId, setFulfillingId] = useState<string | null>(null);

  const { data: docsResponse, isLoading: docsLoading } = useDocuments({ caseId });
  const uploadMutation = useUploadDocumentMutation();
  const statusMutation = useChangeDocumentStatusMutation();
  const visibilityMutation = useChangeDocumentVisibilityMutation();

  const { data: reqsResponse, isLoading: reqsLoading } = useDocumentRequestsByCase(caseId);
  const fulfillMutation = useFulfillDocumentRequestMutation();
  const createReqMutation = useCreateDocumentRequestMutation();
  const cancelReqMutation = useCancelDocumentRequestMutation();
  const waiveReqMutation = useWaiveDocumentRequestMutation();

  const { data: poasResponse, isLoading: poasLoading } = usePOAs({ caseId });
  const sendPOAMutation = useSendPOAToClientMutation();
  const createPOAMutation = useCreatePOAMutation();
  const clientUploadPOAMutation = useClientUploadPOAMutation();
  const approvePOAMutation = useApprovePOAMutation();
  const simulateSignatureMutation = useSimulateSignatureMutation();
  const updatePOAMutation = useUpdatePOAMutation();
  const revokePOAMutation = useRevokePOAMutation();

  const { data: labelsResponse } = useDocumentLabels();
  const addLabelMutation = useAddLabelMutation();

  const documents = docsResponse?.data?.documents || [];
  const requests = reqsResponse?.data || [];
  const poas = poasResponse?.data || [];
  const labels = labelsResponse?.data || [];

  const canUpload = role !== 'CLIENT' && !caseClosed;
  const canLabel = role === 'ADMIN' || role === 'MANAGER';
  const canChangeVisibility = role === 'ADMIN' || role === 'MANAGER';
  // Verification is the assigned employee's authority (admin may override).
  // Managers supervise/monitor only — no Verify/Reject. Backend enforces it.
  const canReview = role === 'ADMIN' || role === 'EMPLOYEE';
  // Employees, managers and admins may request documents from the client.
  // Anyone on the case may open a request — staff request from the client, and
  // the client may request from their legal team (backend resolves the assignee).
  // Business rule (BUG-2): a CLOSED case is read-only — no new requests/uploads/POAs.
  const canRequestDocs = !caseClosed;
  const canSendPOA = (role === 'EMPLOYEE' || role === 'MANAGER') && !caseClosed;

  const handleUploadClick = () => fileInputRef.current?.click();

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Categorize uploads by the active channel so they land in the right tab.
    const category = activeTab === 'court' ? 'COURT_FILING' : undefined;
    uploadMutation.mutate(
      { file, caseId, category },
      { onSettled: () => { if (fileInputRef.current) fileInputRef.current.value = ''; } }
    );
  };

  const handleDownload = (docId: string) => {
    const token = localStorage.getItem('auth_token');
    fetch(`${API_BASE_URL}/documents/${docId}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.setAttribute('download', '');
        a.click();
        URL.revokeObjectURL(url);
      });
  };

  const handleFulfillClick = (requestId: string) => {
    setFulfillingId(requestId);
    fulfillFileRef.current?.click();
  };

  // --- Cancel / Waive a document request (staff) — both require a reason ---
  const [reqActionModal, setReqActionModal] = useState<{ req: any; action: 'cancel' | 'waive' } | null>(null);
  const [reqActionReason, setReqActionReason] = useState('');
  const closeReqActionModal = () => { setReqActionModal(null); setReqActionReason(''); };
  const submitReqAction = () => {
    if (!reqActionModal || !reqActionReason.trim()) return;
    const payload = { id: reqActionModal.req.id, reason: reqActionReason.trim() };
    const mutation = reqActionModal.action === 'cancel' ? cancelReqMutation : waiveReqMutation;
    mutation.mutate(payload, { onSuccess: closeReqActionModal });
  };
  const canCancelReq = role === 'ADMIN' || role === 'MANAGER'; // matches backend managerOrAdmin
  const canWaiveReq = role === 'ADMIN'; // matches backend adminOnly

  const handleFulfillFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !fulfillingId) return;
    fulfillMutation.mutate(
      { requestId: fulfillingId, file },
      { onSettled: () => { setFulfillingId(null); if (fulfillFileRef.current) fulfillFileRef.current.value = ''; } }
    );
  };

  // --- Request a document from the client ---
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqTitle, setReqTitle] = useState('');
  const [reqDescription, setReqDescription] = useState('');
  const [reqCategory, setReqCategory] = useState('IDENTITY');
  const [reqDueDate, setReqDueDate] = useState('');

  const resetRequestForm = () => {
    setReqTitle('');
    setReqDescription('');
    setReqCategory('IDENTITY');
    setReqDueDate('');
    setShowRequestForm(false);
  };

  const handleCreateRequest = () => {
    if (!reqTitle.trim()) return;
    createReqMutation.mutate(
      {
        caseId,
        title: reqTitle.trim(),
        description: reqDescription.trim() || undefined,
        category: reqCategory,
        dueDate: reqDueDate || undefined,
      },
      { onSuccess: resetRequestForm }
    );
  };

  // --- POA workflow ---
  const poaSignFileRef = useRef<HTMLInputElement>(null);
  const [signingPoaId, setSigningPoaId] = useState<string | null>(null);
  const [showPOAForm, setShowPOAForm] = useState(false);
  const [poaType, setPoaType] = useState('General Power of Attorney');
  const [poaScope, setPoaScope] = useState('');
  const poaGenFileRef = useRef<HTMLInputElement>(null);
  const [poaGenFile, setPoaGenFile] = useState<File | null>(null);

  const resetPOAForm = () => {
    setPoaType('General Power of Attorney');
    setPoaScope('');
    setPoaGenFile(null);
    setShowPOAForm(false);
    if (poaGenFileRef.current) poaGenFileRef.current.value = '';
  };

  const handleGeneratePOA = () => {
    if (!poaType.trim() || !poaScope.trim()) return;
    createPOAMutation.mutate(
      { caseId, poaType: poaType.trim(), scope: poaScope.trim(), file: poaGenFile || undefined },
      { onSuccess: resetPOAForm }
    );
  };

  const handleClientSignClick = (poaId: string) => {
    setSigningPoaId(poaId);
    poaSignFileRef.current?.click();
  };

  // --- Najiz reference capture ---
  // The Najiz reference is the number Najiz (MoJ portal) issues when the POA is
  // registered. The verifying employee/admin enters it at verification (the moment
  // it's known), or adds it later on an already-verified POA if it arrives after.
  const [najizModal, setNajizModal] = useState<{ poa: any; mode: 'verify' | 'edit' } | null>(null);
  const [najizRefInput, setNajizRefInput] = useState('');
  const [najizCaseInput, setNajizCaseInput] = useState('');

  const openNajizModal = (poa: any, mode: 'verify' | 'edit') => {
    setNajizRefInput(poa.najizReferenceNumber || '');
    setNajizCaseInput(poa.najizCaseNumber || '');
    setNajizModal({ poa, mode });
  };

  const closeNajizModal = () => {
    setNajizModal(null);
    setNajizRefInput('');
    setNajizCaseInput('');
  };

  const submitNajizModal = () => {
    if (!najizModal) return;
    const payload = {
      id: najizModal.poa.id,
      najizReferenceNumber: najizRefInput.trim() || undefined,
      najizCaseNumber: najizCaseInput.trim() || undefined,
    };
    const mutation = najizModal.mode === 'verify' ? approvePOAMutation : updatePOAMutation;
    mutation.mutate(payload as any, { onSuccess: closeNajizModal });
  };

  // --- POA revoke (admin only) ---
  const [revokePoa, setRevokePoa] = useState<any | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const closeRevokeModal = () => { setRevokePoa(null); setRevokeReason(''); };
  const submitRevoke = () => {
    if (!revokePoa || !revokeReason.trim()) return;
    revokePOAMutation.mutate(
      { id: revokePoa.id, reason: revokeReason.trim() },
      { onSuccess: closeRevokeModal },
    );
  };

  const handlePOASignFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !signingPoaId) return;
    clientUploadPOAMutation.mutate(
      { poaId: signingPoaId, file },
      { onSettled: () => { setSigningPoaId(null); if (poaSignFileRef.current) poaSignFileRef.current.value = ''; } }
    );
  };

  const REQUEST_CATEGORIES = [
    'IDENTITY', 'CONTRACT', 'COURT_FILING', 'EVIDENCE', 'CORRESPONDENCE',
    'POWER_OF_ATTORNEY', 'FINANCIAL', 'WITNESS_STATEMENT', 'EXPERT_REPORT', 'OTHER',
  ];

  // Build the chronological conversation: request -> client reply -> verification,
  // plus standalone uploads. A fulfilled document is shown once (as the reply),
  // never duplicated as a standalone attachment. Pure so it can be reused for
  // each channel (Documents = all, Court Decision = COURT_FILING only).
  const buildTimeline = (reqs: any[], docs: any[]): TimelineEntry[] => {
    const docById = new Map<string, any>();
    for (const d of docs) docById.set(d.id, d);

    const fulfilledDocIds = new Set<string>();
    for (const r of reqs) if (r.fulfilledDocument?.id) fulfilledDocIds.add(r.fulfilledDocument.id);

    const verifyMeta = (doc: any) => {
      const log = (doc?.auditLogs || [])[0];
      const when = log?.timestamp || doc?.updatedAt || null;
      return { ts: when ? new Date(when).getTime() : 0, name: log?.performedBy?.fullName || null, when };
    };

    const entries: TimelineEntry[] = [];
    const pushVerification = (doc: any, fallbackTs: number) => {
      if (!doc?.status || doc.status === 'PENDING_REVIEW') return;
      const v = verifyMeta(doc);
      entries.push({
        key: `verify-${doc.id}`,
        ts: v.ts || fallbackTs,
        order: 2,
        type: 'verify',
        doc: { ...doc, _verifyName: v.name, _verifyWhen: v.when },
      });
    };

    for (const r of reqs) {
      entries.push({ key: `req-${r.id}`, ts: new Date(r.createdAt).getTime(), order: 0, type: 'request', req: r });
      if (r.fulfilledDocument?.id) {
        const doc = docById.get(r.fulfilledDocument.id) || r.fulfilledDocument;
        const replyTs = r.fulfilledAt
          ? new Date(r.fulfilledAt).getTime()
          : new Date(doc.createdAt || r.createdAt).getTime();
        entries.push({ key: `reply-${doc.id}`, ts: replyTs, order: 1, type: 'reply', req: r, doc });
        pushVerification(doc, replyTs);
      }
    }
    for (const d of docs) {
      if (fulfilledDocIds.has(d.id)) continue; // already shown as a reply
      const ts = new Date(d.createdAt).getTime();
      entries.push({ key: `att-${d.id}`, ts, order: 1, type: 'attachment', doc: d });
      pushVerification(d, ts);
    }
    entries.sort((a, b) => a.ts - b.ts || a.order - b.order);
    return entries;
  };

  const COURT_CATEGORY = 'COURT_FILING';
  const allTimeline = useMemo(() => buildTimeline(requests, documents), [requests, documents]);
  const courtTimeline = useMemo(
    () => buildTimeline(
      requests.filter((r: any) => r.category === COURT_CATEGORY),
      documents.filter((d: any) => d.category === COURT_CATEGORY),
    ),
    [requests, documents],
  );
  const timeline = activeTab === 'court' ? courtTimeline : allTimeline;

  const loading = docsLoading || reqsLoading;

  // --- doc action buttons (download / verify / visibility / label) reused on reply + attachment ---
  const DocActions = ({ doc }: { doc: any }) => (
    <div className="flex items-center gap-1.5 shrink-0">
      {canReview && doc.status === 'PENDING_REVIEW' && (
        <>
          <button
            onClick={() => statusMutation.mutate({ id: doc.id, status: 'APPROVED' })}
            disabled={statusMutation.isPending}
            className="flex items-center gap-1 px-2 h-7 rounded-md bg-green-50 border border-green-200 text-green-600 text-[11px] hover:bg-green-100 transition-all"
            title={isArabic ? 'تحقق' : 'Verify'}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {isArabic ? 'تحقق' : 'Verify'}
          </button>
          <button
            onClick={() => statusMutation.mutate({ id: doc.id, status: 'REJECTED' })}
            disabled={statusMutation.isPending}
            className="w-7 h-7 rounded-md bg-red-50 border border-red-200 flex items-center justify-center text-red-600 hover:bg-red-100 transition-all"
            title={isArabic ? 'رفض' : 'Reject'}
          >
            <XCircle className="w-3.5 h-3.5" />
          </button>
        </>
      )}
      {canChangeVisibility && (
        <div className="relative group">
          <button className="w-7 h-7 rounded-md bg-white border border-[#E8E1D8]/50 flex items-center justify-center text-[#C4BDB3] hover:text-[#C6A85E] hover:border-[#C6A85E]/30 transition-all">
            <Eye className="w-3.5 h-3.5" />
          </button>
          <div className="hidden group-hover:block absolute end-0 top-full mt-1 bg-white rounded-lg border border-[#E8E1D8] shadow-lg z-10 py-1 min-w-[150px]">
            {['CLIENT', 'INTERNAL', 'MANAGEMENT_ONLY'].map((vis) => (
              <button
                key={vis}
                onClick={() => visibilityMutation.mutate({ id: doc.id, visibility: vis })}
                className={`w-full text-start px-3 py-1.5 text-[12px] hover:bg-[#F4EFE9] ${
                  doc.visibility === vis ? 'text-[#C6A85E] font-medium' : 'text-[#1C1C1C]'
                }`}
              >
                {enumLabel('documentVisibility', vis)}
              </button>
            ))}
          </div>
        </div>
      )}
      {canLabel && labels.length > 0 && (
        <div className="relative group">
          <button className="w-7 h-7 rounded-md bg-white border border-[#E8E1D8]/50 flex items-center justify-center text-[#C4BDB3] hover:text-[#C6A85E] hover:border-[#C6A85E]/30 transition-all">
            <Tag className="w-3.5 h-3.5" />
          </button>
          <div className="hidden group-hover:block absolute end-0 top-full mt-1 bg-white rounded-lg border border-[#E8E1D8] shadow-lg z-10 py-1 min-w-[140px]">
            {labels.map((label: any) => (
              <button
                key={label.id}
                onClick={() => addLabelMutation.mutate({ documentId: doc.id, labelId: label.id })}
                className="w-full text-start px-3 py-1.5 text-[12px] text-[#1C1C1C] hover:bg-[#F4EFE9] flex items-center gap-2"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: label.color }} />
                {isArabic ? (label.nameAr || label.name) : label.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <button
        onClick={() => handleDownload(doc.id)}
        className="w-7 h-7 rounded-md bg-white border border-[#E8E1D8]/50 flex items-center justify-center text-[#C4BDB3] hover:text-[#C6A85E] hover:border-[#C6A85E]/30 transition-all"
        title={isArabic ? 'تنزيل' : 'Download'}
      >
        <Download className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const Avatar = ({ name }: { name?: string }) => (
    <div className="w-8 h-8 rounded-full bg-[#0F3B2E]/10 flex items-center justify-center shrink-0 text-[10px] font-semibold text-[#0F3B2E]">
      {name ? initials(name) : <User className="w-4 h-4" />}
    </div>
  );

  const renderEntry = (e: TimelineEntry) => {
    if (e.type === 'verify') {
      const approved = e.doc.status === 'APPROVED';
      const underReview = e.doc.status === 'UNDER_REVIEW';
      const name = e.doc._verifyName;
      const when = e.doc._verifyWhen;
      const text = underReview
        ? (isArabic ? 'قيد المراجعة' : 'Under review')
        : approved
          ? (isArabic ? 'تم التحقق' : 'Verified')
          : (isArabic ? 'مرفوض' : 'Rejected');
      return (
        <div key={e.key} className="flex items-center justify-center gap-2 py-1">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full ${
              approved ? 'text-green-700 bg-green-50' : underReview ? 'text-blue-700 bg-blue-50' : 'text-red-700 bg-red-50'
            }`}
          >
            {approved ? <CheckCircle2 className="w-3.5 h-3.5" /> : underReview ? <Clock className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
            {text}{name ? ` ${isArabic ? 'بواسطة' : 'by'} ${name}` : ''}{when ? ` · ${formatWhen(when)}` : ''}
          </span>
        </div>
      );
    }

    if (e.type === 'request') {
      const r = e.req;
      const overdue = r.status === 'OVERDUE';
      const canRespond = (role === 'CLIENT' || role === 'EMPLOYEE') && (r.status === 'PENDING' || r.status === 'OVERDUE');
      const isOpen = r.status === 'PENDING' || r.status === 'OVERDUE';
      return (
        <div key={e.key} className="flex gap-3">
          <Avatar name={r.requestedBy?.fullName} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-[#1C1C1C]">{r.requestedBy?.fullName || 'Staff'}</span>
              <span className="text-[10px] text-[#C4BDB3]">{roleLabel(r.requestedBy?.role)}</span>
              <span className="text-[10px] text-[#C4BDB3] ms-auto">{formatWhen(r.createdAt)}</span>
            </div>
            <div className="mt-1 rounded-2xl rounded-tl-sm bg-[#F7F3EE]/70 border border-[#E8E1D8]/40 p-3">
              <p className="text-[13px] text-[#1C1C1C]">
                <span className="text-[#9A9A9A]">{isArabic ? 'طلب: ' : 'Requested: '}</span>
                <span className="font-medium">{r.title}</span>
              </p>
              {r.description && <p className="text-[12px] text-[#6F6F6F] mt-0.5">{r.description}</p>}
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white border border-[#E8E1D8] text-[#6F6F6F]">
                  {enumLabel('documentCategory', r.category)}
                </span>
                {r.dueDate && (
                  <span className="text-[10px] text-[#C4BDB3]">
                    {isArabic ? 'الموعد:' : 'Due:'} {formatDate(r.dueDate)}
                  </span>
                )}
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  overdue ? 'text-red-600 bg-red-50' : r.status === 'FULFILLED' ? 'text-green-600 bg-green-50' : 'text-amber-600 bg-amber-50'
                }`}>
                  {enumLabel('requestedDocumentStatus', r.status)}
                </span>
                {canRespond && (
                  <button
                    onClick={() => handleFulfillClick(r.id)}
                    disabled={fulfillMutation.isPending}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#C6A85E] text-white text-[11px] hover:bg-[#B89A4E] transition-colors disabled:opacity-50 ms-auto"
                  >
                    {fulfillMutation.isPending && fulfillingId === r.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {isArabic ? 'رفع الرد' : 'Upload reply'}
                  </button>
                )}
                {isOpen && canCancelReq && (
                  <button
                    onClick={() => setReqActionModal({ req: r, action: 'cancel' })}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E8E1D8] text-[#6F6F6F] text-[11px] hover:bg-[#F7F3EE] transition-colors"
                  >
                    <XCircle className="w-3 h-3" />
                    {isArabic ? 'إلغاء الطلب' : 'Cancel'}
                  </button>
                )}
                {isOpen && canWaiveReq && (
                  <button
                    onClick={() => setReqActionModal({ req: r, action: 'waive' })}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E8E1D8] text-[#6F6F6F] text-[11px] hover:bg-[#F7F3EE] transition-colors"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {isArabic ? 'إعفاء' : 'Waive'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // reply or attachment — a document bubble
    const doc = e.doc;
    const isReply = e.type === 'reply';
    const uploaderName = doc.uploadedBy?.fullName || (isReply ? e.req?.assignedTo?.fullName : undefined);
    const uploaderRole = doc.uploadedBy?.role || (isReply ? e.req?.assignedTo?.role : undefined);
    return (
      <div key={e.key} className="flex gap-3">
        <Avatar name={uploaderName} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-[#1C1C1C]">{uploaderName || (isArabic ? 'مستخدم' : 'User')}</span>
            <span className="text-[10px] text-[#C4BDB3]">{roleLabel(uploaderRole)}</span>
            {isReply && <span className="text-[10px] text-[#C6A85E]">{isArabic ? '· رد على الطلب' : '· reply'}</span>}
            <span className="text-[10px] text-[#C4BDB3] ms-auto">{formatWhen(isReply ? (e.req?.fulfilledAt || doc.createdAt) : doc.createdAt)}</span>
          </div>
          <div className="mt-1 rounded-2xl rounded-tl-sm bg-white border border-[#E8E1D8]/60 p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#F7F3EE] border border-[#E8E1D8] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-[#C6A85E]" strokeWidth={1.5} />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] text-[#1C1C1C] truncate">{doc.title || doc.fileName}</p>
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    {doc.fileType && <span className="text-[11px] text-[#C4BDB3]">{doc.fileType}</span>}
                    {typeof doc.fileSize === 'number' && <span className="text-[11px] text-[#C4BDB3]">· {formatFileSize(doc.fileSize)}</span>}
                    {doc.category && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#F7F3EE] text-[#6F6F6F]">
                        {enumLabel('documentCategory', doc.category)}
                      </span>
                    )}
                    {doc.visibility && (canChangeVisibility || role !== 'CLIENT') && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${visibilityColor[doc.visibility] || ''}`}>
                        {enumLabel('documentVisibility', doc.visibility)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <DocActions doc={doc} />
            </div>
          </div>
        </div>
      </div>
    );
  };

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: 'documents', label: isArabic ? 'المستندات' : 'Documents', count: allTimeline.length },
    { key: 'poa', label: isArabic ? 'التوكيلات' : 'POA', count: poas.length },
    { key: 'court', label: isArabic ? 'قرار المحكمة' : 'Court Decision', count: courtTimeline.length },
  ];

  return (
    <div className="rounded-2xl border border-[#E8E1D8]/40 bg-white shadow-[0_2px_16px_rgba(0,0,0,0.04)]">
      {/* Tab header */}
      <div className="flex items-center gap-1 px-5 pt-4 pb-0 border-b border-[#F4EFE9]">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2.5 text-[13px] rounded-t-lg transition-colors relative ${
              activeTab === tab.key ? 'text-[#1C1C1C] font-medium' : 'text-[#9A9A9A] hover:text-[#6F6F6F]'
            }`}
          >
            {tab.label}
            {tab.count > 0 && (
              <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-[#F4EFE9] text-[#6F6F6F]">{tab.count}</span>
            )}
            {activeTab === tab.key && <div className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#C6A85E] rounded-full" />}
          </button>
        ))}
      </div>

      <div className="p-5">
        {caseClosed && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#E8E1D8] bg-[#F7F3EE] px-3 py-2 text-[12px] text-[#6F6F6F]">
            <AlertCircle className="w-4 h-4 text-[#9A8A6A]" />
            {isArabic
              ? 'هذه القضية مغلقة — لا يمكن إضافة مستندات أو طلبات أو وكالات جديدة.'
              : 'This case is closed — new documents, requests, and POAs are disabled.'}
          </div>
        )}
        {/* Documents / Court Decision conversation (same component, channel-filtered) */}
        {activeTab !== 'poa' && (
          <div className="space-y-4">
            {/* Header actions: upload (staff) + request (staff) */}
            {(canUpload || canRequestDocs) && (
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-medium text-[#1C1C1C]">
                  {activeTab === 'court'
                    ? (isArabic ? 'محادثة قرار المحكمة' : 'Court Decision Conversation')
                    : (isArabic ? 'محادثة المستندات' : 'Document Conversation')}
                </h3>
                <div className="flex items-center gap-2">
                  {canUpload && (
                    <button
                      onClick={handleUploadClick}
                      disabled={uploadMutation.isPending}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#0F3B2E] text-[12px] hover:bg-[#F7F3EE] transition-colors disabled:opacity-50"
                    >
                      {uploadMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      {isArabic ? 'رفع' : 'Upload'}
                    </button>
                  )}
                  {canRequestDocs && !showRequestForm && (
                    <button
                      onClick={() => { setReqCategory(activeTab === 'court' ? 'COURT_FILING' : 'IDENTITY'); setShowRequestForm(true); }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F3B2E] text-white text-[12px] hover:bg-[#0F3B2E]/90 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {isArabic ? 'طلب مستند' : 'Request Document'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Request composer */}
            {canRequestDocs && showRequestForm && (
              <div className="p-4 rounded-xl border border-[#E8E1D8] bg-[#F7F3EE]/50 space-y-3">
                <p className="text-[12px] text-[#6F6F6F]">
                  {role === 'CLIENT'
                    ? (isArabic ? 'سيُطلب من فريقك القانوني تقديم هذا المستند.' : 'Your legal team will be asked to provide this document.')
                    : (isArabic ? 'سيُطلب من العميل تقديم هذا المستند.' : 'The client will be asked to provide this document.')}
                </p>
                <input
                  type="text"
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  placeholder={isArabic ? 'عنوان المستند المطلوب *' : 'Document title *'}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] bg-white text-[13px] focus:outline-none focus:border-[#C6A85E]"
                />
                <textarea
                  value={reqDescription}
                  onChange={(e) => setReqDescription(e.target.value)}
                  placeholder={isArabic ? 'تفاصيل (اختياري)' : 'Details (optional)'}
                  rows={2}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] bg-white text-[13px] focus:outline-none focus:border-[#C6A85E] resize-none"
                />
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1">
                    <label className="block text-[11px] text-[#9A9A9A] mb-1">{isArabic ? 'الفئة' : 'Category'}</label>
                    <select
                      value={reqCategory}
                      onChange={(e) => setReqCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] bg-white text-[13px] focus:outline-none focus:border-[#C6A85E]"
                    >
                      {REQUEST_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{enumLabel('documentCategory', c)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="block text-[11px] text-[#9A9A9A] mb-1">{isArabic ? 'الموعد النهائي' : 'Due date'}</label>
                    <input
                      type="date"
                      value={reqDueDate}
                      onChange={(e) => setReqDueDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] bg-white text-[13px] focus:outline-none focus:border-[#C6A85E]"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    onClick={resetRequestForm}
                    className="px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#5A5A5A] text-[12px] hover:bg-white transition-colors"
                  >
                    {isArabic ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    onClick={handleCreateRequest}
                    disabled={!reqTitle.trim() || createReqMutation.isPending}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F3B2E] text-white text-[12px] hover:bg-[#0F3B2E]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {createReqMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {isArabic ? 'إرسال الطلب' : 'Send Request'}
                  </button>
                </div>
              </div>
            )}

            {/* Conversation timeline */}
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-5 h-5 animate-spin text-[#C6A85E]" />
              </div>
            ) : timeline.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-[#9A9A9A]">
                <FileText className="w-8 h-8 mb-2 text-[#C4BDB3]" />
                <p className="text-[13px]">{isArabic ? 'لا توجد مستندات بعد' : 'No documents yet'}</p>
              </div>
            ) : (
              <div className="space-y-3">{timeline.map(renderEntry)}</div>
            )}
          </div>
        )}

        {/* POA Tab (unchanged — Epic 4 will rework this) */}
        {activeTab === 'poa' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-medium text-[#1C1C1C]">
                {isArabic ? 'محادثة التوكيل' : 'Power of Attorney'}
              </h3>
              {canSendPOA && !showPOAForm && (
                <button
                  onClick={() => setShowPOAForm(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F3B2E] text-white text-[12px] hover:bg-[#0F3B2E]/90 transition-colors"
                >
                  <Shield className="w-3.5 h-3.5" />
                  {isArabic ? 'إنشاء توكيل' : 'Generate POA'}
                </button>
              )}
            </div>

            {/* Generate POA composer (employee/manager) */}
            {canSendPOA && showPOAForm && (
              <div className="p-4 rounded-xl border border-[#E8E1D8] bg-[#F7F3EE]/50 space-y-3">
                <p className="text-[12px] text-[#6F6F6F]">
                  {isArabic ? 'أنشئ توكيلاً وأرفق النسخة غير الموقعة ليوقعها العميل.' : 'Create a POA and attach the unsigned copy for the client to sign.'}
                </p>
                <input
                  type="text"
                  value={poaType}
                  onChange={(e) => setPoaType(e.target.value)}
                  placeholder={isArabic ? 'نوع التوكيل *' : 'POA type *'}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] bg-white text-[13px] focus:outline-none focus:border-[#C6A85E]"
                />
                <textarea
                  value={poaScope}
                  onChange={(e) => setPoaScope(e.target.value)}
                  placeholder={isArabic ? 'نطاق التوكيل *' : 'Scope / powers granted *'}
                  rows={2}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] bg-white text-[13px] focus:outline-none focus:border-[#C6A85E] resize-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => poaGenFileRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#0F3B2E] text-[12px] hover:bg-white transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {poaGenFile ? poaGenFile.name.slice(0, 24) : (isArabic ? 'إرفاق نسخة غير موقعة' : 'Attach unsigned POA')}
                  </button>
                  <div className="flex items-center gap-2">
                    <button onClick={resetPOAForm} className="px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#5A5A5A] text-[12px] hover:bg-white transition-colors">
                      {isArabic ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                      onClick={handleGeneratePOA}
                      disabled={!poaType.trim() || !poaScope.trim() || createPOAMutation.isPending}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F3B2E] text-white text-[12px] hover:bg-[#0F3B2E]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {createPOAMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {isArabic ? 'إنشاء' : 'Create'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {poasLoading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-5 h-5 animate-spin text-[#C6A85E]" />
              </div>
            ) : poas.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-[#9A9A9A]">
                <Shield className="w-8 h-8 mb-2 text-[#C4BDB3]" />
                <p className="text-[13px]">{isArabic ? 'لا توجد توكيلات' : 'No POA records'}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {poas.map((poa: any) => {
                  const poaStatusColor: Record<string, string> = {
                    DRAFT: 'text-gray-500 bg-gray-50',
                    PENDING_CLIENT: 'text-amber-600 bg-amber-50',
                    CLIENT_UPLOADED: 'text-blue-600 bg-blue-50',
                    UNDER_REVIEW: 'text-blue-600 bg-blue-50',
                    APPROVED: 'text-green-600 bg-green-50',
                    EXPIRED: 'text-red-500 bg-red-50',
                    REVOKED: 'text-red-600 bg-red-50',
                  };
                  const busy = sendPOAMutation.isPending || clientUploadPOAMutation.isPending || approvePOAMutation.isPending || simulateSignatureMutation.isPending || revokePOAMutation.isPending;
                  return (
                    <div key={poa.id} className="p-4 rounded-xl bg-white border border-[#E8E1D8]/60">
                      <div className="flex items-center gap-2 mb-1">
                        <Shield className="w-4 h-4 text-[#C6A85E]" />
                        <p className="text-[13px] font-medium text-[#1C1C1C]">{poa.poaType}</p>
                        {poa.poaNumber && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-[#F7F3EE] text-[#6F6F6F]">
                            {poa.poaNumber}
                          </span>
                        )}
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${poaStatusColor[poa.status] || ''}`}>
                          {enumLabel('poaStatus', poa.status)}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#6F6F6F] mb-1">{poa.scope}</p>
                      <div className="flex items-center gap-2 mb-2 text-[11px] text-[#C4BDB3] flex-wrap">
                        {poa.principal && <span>{isArabic ? 'الموكل:' : 'Principal:'} {poa.principal.fullName}</span>}
                        {poa.agent && <span>· {isArabic ? 'الوكيل:' : 'Agent:'} {poa.agent.fullName}</span>}
                        {poa.expiresAt && <span>· {isArabic ? 'ينتهي:' : 'Expires:'} {formatDate(poa.expiresAt)}</span>}
                        {poa.najizReferenceNumber && <span>· {isArabic ? 'مرجع ناجز:' : 'Najiz:'} {poa.najizReferenceNumber}</span>}
                        {poa.najizCaseNumber && <span>· {isArabic ? 'قضية ناجز:' : 'Najiz case:'} {poa.najizCaseNumber}</span>}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {poa.document?.id && (
                          <button
                            onClick={() => handleDownload(poa.document.id)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#0F3B2E] text-[12px] hover:bg-[#F7F3EE] transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {isArabic ? 'تنزيل' : 'Download'}
                          </button>
                        )}
                        {canSendPOA && poa.status === 'DRAFT' && (
                          <button
                            onClick={() => sendPOAMutation.mutate(poa.id)}
                            disabled={busy}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F3B2E] text-white text-[12px] hover:bg-[#0F3B2E]/90 transition-colors disabled:opacity-50"
                          >
                            {sendPOAMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                            {isArabic ? 'إرسال للعميل' : 'Send to Client'}
                          </button>
                        )}
                        {role === 'CLIENT' && poa.status === 'PENDING_CLIENT' && (
                          <button
                            onClick={() => handleClientSignClick(poa.id)}
                            disabled={busy}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C6A85E] text-white text-[12px] hover:bg-[#B89A4E] transition-colors disabled:opacity-50"
                          >
                            {clientUploadPOAMutation.isPending && signingPoaId === poa.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                            {isArabic ? 'رفع النسخة الموقعة' : 'Upload signed POA'}
                          </button>
                        )}
                        {canSendPOA && poa.status === 'PENDING_CLIENT' && (
                          <button
                            onClick={() => simulateSignatureMutation.mutate(poa.id)}
                            disabled={busy}
                            title={isArabic ? 'محاكاة توقيع العميل (عرض توضيحي)' : 'Simulate the client signing (demo)'}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#C6A85E] text-[#8A7434] text-[12px] hover:bg-[#FBF7EF] transition-colors disabled:opacity-50"
                          >
                            {simulateSignatureMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PenLine className="w-3.5 h-3.5" />}
                            {isArabic ? 'محاكاة التوقيع' : 'Simulate signature'}
                          </button>
                        )}
                        {canReview && (poa.status === 'CLIENT_UPLOADED' || poa.status === 'UNDER_REVIEW') && (
                          <button
                            onClick={() => openNajizModal(poa, 'verify')}
                            disabled={busy}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 text-white text-[12px] hover:bg-green-700 transition-colors disabled:opacity-50"
                          >
                            {approvePOAMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                            {isArabic ? 'تحقق' : 'Verify'}
                          </button>
                        )}
                        {canReview && poa.status === 'APPROVED' && (
                          <button
                            onClick={() => openNajizModal(poa, 'edit')}
                            disabled={busy}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#5A5A5A] text-[12px] hover:bg-[#F7F3EE] transition-colors disabled:opacity-50"
                          >
                            <PenLine className="w-3.5 h-3.5" />
                            {poa.najizReferenceNumber
                              ? (isArabic ? 'تعديل مرجع ناجز' : 'Edit Najiz ref')
                              : (isArabic ? 'إضافة مرجع ناجز' : 'Add Najiz ref')}
                          </button>
                        )}
                        {role === 'ADMIN' && poa.status !== 'REVOKED' && poa.status !== 'EXPIRED' && (
                          <button
                            onClick={() => setRevokePoa(poa)}
                            disabled={busy}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-[12px] hover:bg-red-50 transition-colors disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            {isArabic ? 'إلغاء الوكالة' : 'Revoke'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileSelected}
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.txt" />
      <input ref={fulfillFileRef} type="file" className="hidden" onChange={handleFulfillFileSelected}
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.txt" />
      <input ref={poaSignFileRef} type="file" className="hidden" onChange={handlePOASignFileSelected}
        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp" />
      <input ref={poaGenFileRef} type="file" className="hidden"
        onChange={(e) => setPoaGenFile(e.target.files?.[0] || null)}
        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp" />

      {/* Najiz reference capture — shown on Verify (and later Add/Edit) by the agent/admin */}
      {najizModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={closeNajizModal}>
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#C6A85E]" />
              <h3 className="text-[16px] font-semibold text-[#1C1C1C]">
                {najizModal.mode === 'verify'
                  ? (isArabic ? 'التحقق من التوكيل' : 'Verify Power of Attorney')
                  : (isArabic ? 'مرجع ناجز' : 'Najiz Reference')}
              </h3>
            </div>
            <p className="text-[12px] text-[#6F6F6F]">
              {najizModal.mode === 'verify'
                ? (isArabic
                    ? 'أدخل رقم مرجع ناجز الصادر عند تسجيل التوكيل (اختياري). يمكنك التحقق الآن وإضافته لاحقاً.'
                    : 'Enter the Najiz reference issued when the POA was registered (optional). You can verify now and add it later.')
                : (isArabic
                    ? 'أدخل أو حدّث رقم مرجع ناجز لهذا التوكيل.'
                    : 'Enter or update the Najiz reference for this POA.')}
            </p>
            {najizModal.poa.poaNumber && (
              <p className="text-[11px] font-mono text-[#9A9A9A]">{najizModal.poa.poaNumber}</p>
            )}
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-[#6F6F6F] mb-1">
                  {isArabic ? 'رقم مرجع ناجز' : 'Najiz reference number'}
                </label>
                <input
                  type="text"
                  value={najizRefInput}
                  onChange={(e) => setNajizRefInput(e.target.value)}
                  placeholder="NAJIZ-2026-00000"
                  className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] bg-white text-[13px] focus:outline-none focus:border-[#C6A85E]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6F6F6F] mb-1">
                  {isArabic ? 'رقم قضية ناجز (اختياري)' : 'Najiz case number (optional)'}
                </label>
                <input
                  type="text"
                  value={najizCaseInput}
                  onChange={(e) => setNajizCaseInput(e.target.value)}
                  placeholder={isArabic ? 'اختياري' : 'Optional'}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] bg-white text-[13px] focus:outline-none focus:border-[#C6A85E]"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={closeNajizModal}
                className="px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#5A5A5A] text-[12px] hover:bg-[#F7F3EE] transition-colors"
              >
                {isArabic ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                onClick={submitNajizModal}
                disabled={approvePOAMutation.isPending || updatePOAMutation.isPending}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-green-600 text-white text-[12px] hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                {(approvePOAMutation.isPending || updatePOAMutation.isPending)
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : <CheckCircle2 className="w-3.5 h-3.5" />}
                {najizModal.mode === 'verify'
                  ? (isArabic ? 'تأكيد التحقق' : 'Confirm & Verify')
                  : (isArabic ? 'حفظ' : 'Save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revoke POA (admin) — requires a reason */}
      {revokePoa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={closeRevokeModal}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2">
              <XCircle className="w-5 h-5 text-red-600" />
              <h3 className="text-[16px] font-semibold text-[#1C1C1C]">
                {isArabic ? 'إلغاء الوكالة' : 'Revoke Power of Attorney'}
              </h3>
            </div>
            <p className="text-[12px] text-[#6F6F6F]">
              {isArabic
                ? 'سيتم إلغاء هذه الوكالة. الرجاء إدخال سبب الإلغاء (إلزامي).'
                : 'This POA will be revoked. Please provide a reason (required).'}
            </p>
            {revokePoa.poaNumber && (
              <p className="text-[11px] font-mono text-[#9A9A9A]">{revokePoa.poaNumber}</p>
            )}
            <textarea
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder={isArabic ? 'سبب الإلغاء' : 'Reason for revocation'}
              rows={3}
              className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] bg-white text-[13px] focus:outline-none focus:border-red-400 resize-none"
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={closeRevokeModal}
                className="px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#5A5A5A] text-[12px] hover:bg-[#F7F3EE] transition-colors"
              >
                {isArabic ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                onClick={submitRevoke}
                disabled={!revokeReason.trim() || revokePOAMutation.isPending}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-red-600 text-white text-[12px] hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {revokePOAMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                {isArabic ? 'تأكيد الإلغاء' : 'Confirm Revoke'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel / Waive a document request (staff) — requires a reason */}
      {reqActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={closeReqActionModal}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-[16px] font-semibold text-[#1C1C1C]">
              {reqActionModal.action === 'cancel'
                ? (isArabic ? 'إلغاء طلب المستند' : 'Cancel document request')
                : (isArabic ? 'إعفاء من طلب المستند' : 'Waive document request')}
            </h3>
            <p className="text-[12px] text-[#6F6F6F]">
              {reqActionModal.action === 'cancel'
                ? (isArabic ? 'لن يعود هذا الطلب مطلوباً. الرجاء إدخال السبب.' : 'This request will no longer be required. Please give a reason.')
                : (isArabic ? 'سيتم إعفاء العميل من هذا الطلب. الرجاء إدخال السبب.' : 'The client will be excused from this request. Please give a reason.')}
            </p>
            <p className="text-[12px] text-[#1C1C1C] font-medium">{reqActionModal.req.title}</p>
            <textarea
              value={reqActionReason}
              onChange={(e) => setReqActionReason(e.target.value)}
              placeholder={isArabic ? 'السبب' : 'Reason'}
              rows={3}
              className="w-full px-3 py-2 rounded-lg border border-[#E8E1D8] bg-white text-[13px] focus:outline-none focus:border-[#C6A85E] resize-none"
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={closeReqActionModal}
                className="px-3 py-1.5 rounded-lg border border-[#E8E1D8] text-[#5A5A5A] text-[12px] hover:bg-[#F7F3EE] transition-colors"
              >
                {isArabic ? 'رجوع' : 'Back'}
              </button>
              <button
                onClick={submitReqAction}
                disabled={!reqActionReason.trim() || cancelReqMutation.isPending || waiveReqMutation.isPending}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0F3B2E] text-white text-[12px] hover:bg-[#0F3B2E]/90 transition-colors disabled:opacity-50"
              >
                {(cancelReqMutation.isPending || waiveReqMutation.isPending) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {reqActionModal.action === 'cancel'
                  ? (isArabic ? 'تأكيد الإلغاء' : 'Confirm Cancel')
                  : (isArabic ? 'تأكيد الإعفاء' : 'Confirm Waive')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

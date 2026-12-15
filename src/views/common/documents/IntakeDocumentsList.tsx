import { tr } from '@/shared/copy';
/**
 * IntakeDocumentsList — shows the documents attached to an intake request, with
 * download. Used on the admin intake drawer and the client intake card so both
 * can view intake attachments BEFORE the intake becomes a case (plan F6).
 *
 * Reuses the existing GET /documents?intakeRequestId= endpoint and the standard
 * auth-fetch blob download pattern.
 */
import { FileText, Download, Loader2 } from 'lucide-react';
import { useDocuments } from '@/controllers/documentController';

const API_BASE_URL = (() => {
  const configured = (import.meta.env.VITE_API_URL || '').trim();
  if (!configured) return '/api';
  const withoutTrailingSlash = configured.replace(/\/+$/, '');
  return withoutTrailingSlash.endsWith('/api') ? withoutTrailingSlash : `${withoutTrailingSlash}/api`;
})();

function formatFileSize(bytes: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function downloadDocument(docId: string) {
  const token = localStorage.getItem('auth_token');
  const a = document.createElement('a');
  a.setAttribute('download', '');
  fetch(`${API_BASE_URL}/documents/${docId}/download`, {
    headers: { Authorization: `Bearer ${token}` },
  })
    .then((res) => res.blob())
    .then((blob) => {
      const blobUrl = URL.createObjectURL(blob);
      a.href = blobUrl;
      a.click();
      URL.revokeObjectURL(blobUrl);
    });
}

export function IntakeDocumentsList({
  intakeRequestId,
  tone = 'light',
}: {
  intakeRequestId: string;
  tone?: 'light' | 'dark';
}) {
  const { data, isLoading } = useDocuments({ intakeRequestId });
  const documents: any[] = data?.data?.documents || [];

  const dark = tone === 'dark';
  const label = dark ? 'text-white/60' : 'text-[#9A9A9A]';
  const name = dark ? 'text-white' : 'text-[#1C1C1C]';

  if (isLoading) {
    return (
      <div className={`flex items-center gap-2 text-[12px] ${label}`}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading documents…
      </div>
    );
  }

  if (documents.length === 0) {
    return <p className={`text-[12px] ${label}`}>{tr('No documents attached.', 'لا توجد مستندات مرفقة.')}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {documents.map((doc) => (
        <div
          key={doc.id}
          className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 ${
            dark ? 'border-white/10 bg-white/5' : 'border-[#E8E1D8] bg-white'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <FileText className={`h-4 w-4 shrink-0 ${dark ? 'text-[#C6A85E]' : 'text-[#0F3B2E]'}`} />
            <div className="min-w-0">
              <p className={`truncate text-[13px] font-medium ${name}`}>{doc.title || doc.fileName}</p>
              <p className={`text-[11px] ${label}`}>
                {doc.fileType}
                {doc.fileSize ? ` · ${formatFileSize(doc.fileSize)}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => downloadDocument(doc.id)}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
              dark ? 'text-white/80 hover:bg-white/10' : 'text-[#0F3B2E] hover:bg-[#F2EEE7]'
            }`}
            title={tr('Download', 'تنزيل')}
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

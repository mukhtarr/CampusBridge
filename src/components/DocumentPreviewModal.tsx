import React, { useEffect, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';
import type { DocumentAttachment } from '../types/campus';

interface DocumentPreviewModalProps {
  attachment: DocumentAttachment | null;
  onClose: () => void;
  onError: (message: string) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DocumentPreviewModal: React.FC<DocumentPreviewModalProps> = ({
  attachment,
  onClose,
  onError,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [resolvedMime, setResolvedMime] = useState<string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!attachment) {
      setBlobUrl(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setLoading(true);
    setBlobUrl(null);

    api
      .fetchAttachmentBlob(attachment.storedName)
      .then(({ blob, mimeType }) => {
        if (cancelled) return;
        const effectiveMime =
          attachment.mimeType || mimeType || blob.type || 'application/octet-stream';
        const typedBlob = blob.type ? blob : new Blob([blob], { type: effectiveMime });
        createdUrl = URL.createObjectURL(typedBlob);
        setResolvedMime(effectiveMime);
        setBlobUrl(createdUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        onError(err instanceof Error ? err.message : 'Unable to open document.');
        onClose();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [attachment, onClose, onError]);

  if (!attachment) return null;

  const lowerName = attachment.originalName.toLowerCase();
  const isPdf = resolvedMime.includes('pdf') || lowerName.endsWith('.pdf');
  const isImage =
    resolvedMime.startsWith('image/') ||
    lowerName.endsWith('.png') ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg');

  const handleSaveCopy = () => {
    if (!blobUrl) return;
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = attachment.originalName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={attachment.originalName}
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-lg max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-blue-700 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-sm font-semibold text-slate-900 truncate">
                {attachment.originalName}
              </h3>
              <p className="text-[11px] text-slate-500 font-mono-num">
                {formatBytes(attachment.size)}
                {attachment.uploadedBy ? ` · Uploaded by ${attachment.uploadedBy}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {blobUrl && (
              <button
                type="button"
                onClick={handleSaveCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
              aria-label="Close document preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 p-4 overflow-auto flex items-center justify-center min-h-[60vh]">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-xs text-slate-600">
              <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
              <span>Opening document...</span>
            </div>
          ) : blobUrl && isPdf ? (
            <iframe
              src={blobUrl}
              title={attachment.originalName}
              className="w-full h-[76vh] border border-slate-200 rounded-md bg-white"
            />
          ) : blobUrl && isImage ? (
            <img
              src={blobUrl}
              alt={attachment.originalName}
              className="max-w-full max-h-[76vh] object-contain rounded-md border border-slate-200 bg-white"
            />
          ) : blobUrl ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center max-w-md space-y-3">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-900">
                Inline preview unavailable for this file format
              </p>
              <p className="text-xs text-slate-500">
                Browser inline viewing supports PDF and image certificates. You can save a copy of{' '}
                <span className="font-medium text-slate-700">{attachment.originalName}</span> to
                view it locally.
              </p>
              <button
                type="button"
                onClick={handleSaveCopy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download File</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

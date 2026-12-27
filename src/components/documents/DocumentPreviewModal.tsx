import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  History,
  Link2,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CrmDocument, DocumentAssociation, DocumentModuleType } from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import {
  DOCUMENT_MODULE_LABELS,
  FILE_ACCEPT_ATTRIBUTE,
  canDeleteDocument,
  canEditDocument,
  canUploadToModule,
  formatFileSize,
  getDocumentVersions,
  isSafeDocumentLink,
  parseTagInput,
} from '../../lib/documents';
import { convertDocxToHtml } from '../../lib/document-extract';
import { formatShortDate } from '../../lib/crm-logic';
import { Button, Field, Input, Select, Textarea } from '../ui/Primitives';

const ALLOWED_HTML_TAGS = new Set([
  'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i',
  'u', 'br', 'hr', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a', 'code',
  'pre', 'span', 'div', 'sup', 'sub',
]);

/**
 * Converts mammoth HTML output into pure React elements without ever using dangerouslySetInnerHTML.
 * Only whitelisted structural tags and verified safe URLs are rendered.
 */
function renderSafeHtmlNode(node: Node, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (!ALLOWED_HTML_TAGS.has(tag)) {
    return Array.from(el.childNodes).map((c, idx) => renderSafeHtmlNode(c, `${key}-${idx}`));
  }

  const children = Array.from(el.childNodes).map((c, idx) => renderSafeHtmlNode(c, `${key}-${idx}`));

  const classMap: Record<string, string> = {
    h1: 'text-xl font-bold text-[#212121] mt-4 mb-2 font-display',
    h2: 'text-lg font-bold text-[#212121] mt-4 mb-2 font-display',
    h3: 'text-base font-semibold text-[#212121] mt-3 mb-1.5',
    h4: 'text-sm font-semibold text-[#212121] mt-2 mb-1',
    p: 'text-xs leading-relaxed text-[#35322e] mb-2.5',
    ul: 'list-disc pl-5 text-xs text-[#35322e] space-y-1 mb-2.5',
    ol: 'list-decimal pl-5 text-xs text-[#35322e] space-y-1 mb-2.5',
    li: 'leading-relaxed',
    blockquote: 'bg-[#faf9f7] border border-[#e0e0e0] rounded-[7px] px-3.5 py-2 italic text-xs text-[#505050] my-2.5',
    table: 'w-full border-collapse text-xs my-3 border border-[#e0e0e0]',
    th: 'border border-[#e0e0e0] bg-[#eeece9] px-2.5 py-1.5 text-left font-semibold text-[#212121]',
    td: 'border border-[#e0e0e0] px-2.5 py-1.5 text-[#35322e] align-top',
    pre: 'bg-[#eeece9] border border-[#e0e0e0] rounded-[7px] p-3 text-[11px] font-mono overflow-x-auto my-2.5',
    code: 'font-mono text-[11px] bg-[#eeece9] px-1 rounded',
    hr: 'border-[#e0e0e0] my-4',
    strong: 'font-semibold text-[#212121]',
    b: 'font-semibold text-[#212121]',
  };

  if (tag === 'br' || tag === 'hr') {
    return React.createElement(tag, { key, className: classMap[tag] });
  }
  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    if (!isSafeDocumentLink(href)) {
      return React.createElement('span', { key }, children);
    }
    return React.createElement(
      'a',
      {
        key,
        href,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'text-[#b7472a] underline hover:text-[#963820]',
      },
      children
    );
  }

  return React.createElement(tag, { key, className: classMap[tag] }, children);
}

export function DocumentPreviewModal({
  document: activeDoc,
  onClose,
  onSelectDocument,
  onNavigateToRecord,
}: {
  document: CrmDocument | null;
  onClose: () => void;
  onSelectDocument?: (doc: CrmDocument) => void;
  onNavigateToRecord?: (entityType: DocumentModuleType, entityId: string, companyId?: string) => void;
}) {
  const {
    state,
    currentUser,
    fetchDocumentBytes,
    downloadDocumentFile,
    uploadDocument,
    updateDocumentMetadata,
    archiveDocumentRecord,
    deleteDocumentRecord,
    showToast,
  } = useCrm();

  const [loading, setLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfZoom, setPdfZoom] = useState(100);
  const [textContent, setTextContent] = useState<string>('');
  const [docxNodes, setDocxNodes] = useState<React.ReactNode[] | null>(null);
  const [sideTab, setSideTab] = useState<'details' | 'versions' | 'links'>('details');

  // Metadata edit state
  const [editCategory, setEditCategory] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTags, setEditTags] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  // Version upload state
  const versionInputRef = useRef<HTMLInputElement>(null);
  const [uploadingVersion, setUploadingVersion] = useState(false);
  const [versionProgress, setVersionProgress] = useState(0);

  // Secondary association builder
  const [assocModule, setAssocModule] = useState<DocumentModuleType>('company');
  const [assocEntityId, setAssocEntityId] = useState('');

  const versions = useMemo(() => {
    if (!activeDoc) return [];
    return getDocumentVersions(state.documents, activeDoc.documentGroupId);
  }, [state.documents, activeDoc]);

  const companyName = useMemo(() => {
    if (!activeDoc?.companyId) return '—';
    return state.companies.find((c) => c.id === activeDoc.companyId)?.name || '—';
  }, [activeDoc, state.companies]);

  const assocOptions = useMemo(() => {
    switch (assocModule) {
      case 'company':
        return state.companies.filter((c) => !c.archived).map((c) => ({ id: c.id, label: c.name, companyId: c.id }));
      case 'research':
        return state.researchReports.filter((r) => !r.archived).map((r) => ({ id: r.id, label: `${r.reportCode} · ${r.title}`, companyId: r.companyId }));
      case 'assessment':
        return state.assessments.filter((a) => !a.archived).map((a) => ({ id: a.id, label: `${a.assessmentCode} · ${a.title}`, companyId: a.companyId }));
      case 'opportunity':
        return state.opportunities.filter((o) => !o.archived).map((o) => ({ id: o.id, label: `${o.oppCode} · ${o.title}`, companyId: o.companyId }));
      case 'proposal':
        return state.proposals.filter((p) => !p.archived).map((p) => ({ id: p.id, label: `${p.proposalCode} · ${p.title}`, companyId: p.companyId }));
      case 'meeting':
        return state.meetings.filter((m) => !m.archived).map((m) => ({ id: m.id, label: m.title, companyId: m.companyId }));
      case 'outreach':
        return state.outreach.filter((a) => !a.archived).map((a) => ({ id: a.id, label: a.subject, companyId: a.companyId }));
      case 'handover':
        return state.handovers.map((h) => ({ id: h.id, label: `Handover · ${state.companies.find((c) => c.id === h.companyId)?.name || h.id}`, companyId: h.companyId }));
      case 'client':
        return state.clientAccounts.map((ca) => ({ id: ca.id, label: `Client · ${state.companies.find((c) => c.id === ca.companyId)?.name || ca.id}`, companyId: ca.companyId }));
      case 'task':
        return state.tasks.filter((t) => !t.archived).map((t) => ({ id: t.id, label: t.title, companyId: t.companyId }));
      default:
        return [];
    }
  }, [assocModule, state]);

  useEffect(() => {
    setAssocEntityId(assocOptions[0]?.id || '');
  }, [assocOptions]);

  useEffect(() => {
    if (!activeDoc) return;
    setEditCategory(activeDoc.category);
    setEditDesc(activeDoc.description || '');
    setEditTags((activeDoc.tags || []).join(', '));
    setPdfPage(1);
    setPdfZoom(100);
    setPreviewError(null);
    setTextContent('');
    setDocxNodes(null);

    let revoked = false;
    let localUrl: string | null = null;

    const loadPreview = async () => {
      setLoading(true);
      try {
        const bytes = await fetchDocumentBytes(activeDoc);
        if (revoked) return;

        if (activeDoc.fileExtension === 'pdf') {
          const blob = new Blob([bytes.slice()], { type: 'application/pdf' });
          localUrl = URL.createObjectURL(blob);
          setPdfUrl(localUrl);
        } else if (activeDoc.fileExtension === 'txt' || activeDoc.fileExtension === 'md') {
          const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
          setTextContent(text);
        } else if (activeDoc.fileExtension === 'docx') {
          const html = await convertDocxToHtml(bytes);
          const parser = new DOMParser();
          const parsed = parser.parseFromString(html, 'text/html');
          const nodes = Array.from(parsed.body.childNodes).map((n, i) =>
            renderSafeHtmlNode(n, `docx-${i}`)
          );
          setDocxNodes(nodes);
        }
      } catch (err) {
        if (!revoked) {
          setPreviewError(
            err instanceof Error
              ? err.message
              : 'Preview could not be generated. You can still download the original file.'
          );
        }
      } finally {
        if (!revoked) setLoading(false);
      }
    };

    void loadPreview();
    return () => {
      revoked = true;
      if (localUrl) URL.revokeObjectURL(localUrl);
      setPdfUrl(null);
    };
  }, [activeDoc, fetchDocumentBytes]);

  useEffect(() => {
    if (!activeDoc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeDoc, onClose]);

  if (!activeDoc) return null;

  const canEdit = canEditDocument(currentUser.role, currentUser.uid, activeDoc);
  const canUploadNewVersion = canUploadToModule(currentUser.role, activeDoc.associatedEntityType);
  const canDelete = canDeleteDocument(currentUser.role);

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMeta(true);
    try {
      await updateDocumentMetadata(activeDoc.id, {
        category: editCategory,
        description: editDesc,
        tags: parseTagInput(editTags),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save details.', 'error');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleUploadNewVersion = async (file: File) => {
    setUploadingVersion(true);
    setVersionProgress(0);
    try {
      const nextDoc = await uploadDocument({
        file,
        category: activeDoc.category,
        description: activeDoc.description,
        tags: activeDoc.tags || [],
        associatedEntityType: activeDoc.associatedEntityType,
        associatedEntityId: activeDoc.associatedEntityId,
        associatedEntityLabel: activeDoc.associatedEntityLabel,
        companyId: activeDoc.companyId,
        associations: activeDoc.associations,
        previousVersion: activeDoc,
        onProgress: setVersionProgress,
      });
      onSelectDocument?.(nextDoc);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Version upload failed.', 'error');
    } finally {
      setUploadingVersion(false);
      setVersionProgress(0);
      if (versionInputRef.current) versionInputRef.current.value = '';
    }
  };

  const handleAddAssociation = async () => {
    const selected = assocOptions.find((o) => o.id === assocEntityId);
    if (!selected) return;
    const exists = (activeDoc.associations || []).some(
      (a) => a.entityType === assocModule && a.entityId === selected.id
    );
    if (exists) {
      showToast('This document is already linked to that record.', 'info');
      return;
    }
    const next: DocumentAssociation[] = [
      ...(activeDoc.associations || []),
      {
        entityType: assocModule,
        entityId: selected.id,
        entityLabel: selected.label,
        ...(selected.companyId ? { companyId: selected.companyId } : {}),
      },
    ];
    try {
      await updateDocumentMetadata(activeDoc.id, { associations: next });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not link record.', 'error');
    }
  };

  const handleRemoveAssociation = async (target: DocumentAssociation) => {
    if (
      target.entityType === activeDoc.associatedEntityType &&
      target.entityId === activeDoc.associatedEntityId
    ) {
      showToast('Primary record link cannot be removed.', 'info');
      return;
    }
    const next = (activeDoc.associations || []).filter(
      (a) => !(a.entityType === target.entityType && a.entityId === target.entityId)
    );
    try {
      await updateDocumentMetadata(activeDoc.id, { associations: next });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not unlink record.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#171615]/40 backdrop-blur-[2px] p-3 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${activeDoc.originalFileName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[1280px] h-[90vh] bg-white border border-[#e0e0e0] rounded-[11px] shadow-[0_18px_44px_rgba(23,22,21,0.18)] flex flex-col overflow-hidden rf-enter">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#e0e0e0] bg-[#faf9f7] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[7px] bg-[#f8ece8] border border-[#e6c8bf] text-[#b7472a] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-display text-sm font-bold text-[#212121] truncate">
                  {activeDoc.originalFileName}
                </h2>
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#eeece9] border border-[#e0e0e0] text-[#b7472a] shrink-0">
                  {activeDoc.fileExtension}
                </span>
                <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded bg-[#f8ece8] border border-[#e6c8bf] text-[#b7472a] shrink-0">
                  v{activeDoc.versionNumber}{activeDoc.isLatest ? ' · Latest' : ''}
                </span>
              </div>
              <p className="text-[11px] text-[#505050] mt-0.5 truncate">
                {activeDoc.category} · {formatFileSize(activeDoc.fileSize)} · {DOCUMENT_MODULE_LABELS[activeDoc.associatedEntityType]} · {activeDoc.associatedEntityLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onNavigateToRecord && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onNavigateToRecord(
                    activeDoc.associatedEntityType,
                    activeDoc.associatedEntityId,
                    activeDoc.companyId
                  );
                  onClose();
                }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Record
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={() => void downloadDocumentFile(activeDoc)}
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document preview"
              className="p-1.5 rounded-[7px] text-[#505050] hover:text-[#212121] hover:bg-[#eeece9] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Preview Canvas + Details Sidebar */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          {/* Preview Pane */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#f7f5f2]">
            {activeDoc.fileExtension === 'pdf' && pdfUrl && !previewError && (
              <div className="flex items-center justify-between px-4 py-2 border-b border-[#e0e0e0] bg-white text-xs shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous PDF page"
                    className="p-1 rounded border border-[#e0e0e0] hover:bg-[#eeece9] cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] text-[#505050]">Page</span>
                  <input
                    type="number"
                    min={1}
                    value={pdfPage}
                    onChange={(e) => setPdfPage(Math.max(1, Number(e.target.value) || 1))}
                    className="w-12 px-1.5 py-0.5 text-center border border-[#e0e0e0] rounded text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setPdfPage((p) => p + 1)}
                    aria-label="Next PDF page"
                    className="p-1 rounded border border-[#e0e0e0] hover:bg-[#eeece9] cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPdfZoom((z) => Math.max(50, z - 25))}
                    aria-label="Zoom out"
                    className="p-1 rounded border border-[#e0e0e0] hover:bg-[#eeece9] cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono w-10 text-center text-[#212121]">{pdfZoom}%</span>
                  <button
                    type="button"
                    onClick={() => setPdfZoom((z) => Math.min(200, z + 25))}
                    aria-label="Zoom in"
                    className="p-1 rounded border border-[#e0e0e0] hover:bg-[#eeece9] cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-auto p-4 lg:p-6">
              {loading ? (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#505050]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#b7472a]" />
                  <span>Loading secure document preview...</span>
                </div>
              ) : previewError ? (
                <div className="max-w-md mx-auto mt-12 bg-white border border-[#e6c2be] rounded-[9px] p-6 text-center">
                  <AlertTriangle className="w-6 h-6 text-[#9a2f2a] mx-auto mb-2" />
                  <h3 className="text-sm font-bold text-[#212121]">Preview unavailable</h3>
                  <p className="text-xs text-[#505050] mt-1.5 leading-relaxed">{previewError}</p>
                  <Button
                    variant="primary"
                    size="sm"
                    className="mt-4"
                    onClick={() => void downloadDocumentFile(activeDoc)}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Original File
                  </Button>
                </div>
              ) : activeDoc.fileExtension === 'pdf' && pdfUrl ? (
                <iframe
                  key={`${pdfPage}-${pdfZoom}`}
                  title={activeDoc.originalFileName}
                  src={`${pdfUrl}#page=${pdfPage}&zoom=${pdfZoom}`}
                  className="w-full h-full min-h-[540px] bg-white border border-[#e0e0e0] rounded-[7px]"
                />
              ) : activeDoc.fileExtension === 'md' ? (
                <article className="max-w-3xl mx-auto bg-white border border-[#e0e0e0] rounded-[9px] p-6 lg:p-8 text-xs text-[#35322e] leading-relaxed">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    urlTransform={(url) => (isSafeDocumentLink(url) ? url : '')}
                    components={{
                      h1: ({ children }) => <h1 className="font-display text-xl font-bold text-[#212121] mb-3 mt-4 first:mt-0 border-b border-[#e0e0e0] pb-2">{children}</h1>,
                      h2: ({ children }) => <h2 className="font-display text-lg font-bold text-[#212121] mb-2 mt-5">{children}</h2>,
                      h3: ({ children }) => <h3 className="text-sm font-bold text-[#212121] mb-1.5 mt-4">{children}</h3>,
                      p: ({ children }) => <p className="mb-3 leading-relaxed">{children}</p>,
                      ul: ({ children }) => <ul className="list-disc pl-5 mb-3 space-y-1">{children}</ul>,
                      ol: ({ children }) => <ol className="list-decimal pl-5 mb-3 space-y-1">{children}</ol>,
                      blockquote: ({ children }) => <blockquote className="bg-[#faf9f7] border border-[#e0e0e0] rounded-[7px] px-3.5 py-2 italic text-[#505050] my-3">{children}</blockquote>,
                      table: ({ children }) => <div className="overflow-x-auto my-3"><table className="w-full border-collapse border border-[#e0e0e0] text-xs">{children}</table></div>,
                      th: ({ children }) => <th className="border border-[#e0e0e0] bg-[#eeece9] px-2.5 py-1.5 text-left font-semibold text-[#212121]">{children}</th>,
                      td: ({ children }) => <td className="border border-[#e0e0e0] px-2.5 py-1.5">{children}</td>,
                      pre: ({ children }) => <pre className="bg-[#eeece9] border border-[#e0e0e0] rounded-[7px] p-3 font-mono text-[11px] overflow-x-auto my-3">{children}</pre>,
                      code: ({ children }) => <code className="font-mono text-[11px] bg-[#eeece9] px-1 py-0.5 rounded">{children}</code>,
                      a: ({ href, children }) => (
                        <a href={href} target="_blank" rel="noopener noreferrer" className="text-[#b7472a] underline">
                          {children}
                        </a>
                      ),
                    }}
                  >
                    {textContent}
                  </ReactMarkdown>
                </article>
              ) : activeDoc.fileExtension === 'txt' ? (
                <pre className="max-w-3xl mx-auto bg-white border border-[#e0e0e0] rounded-[9px] p-6 text-xs font-mono text-[#212121] whitespace-pre-wrap leading-relaxed">
                  {textContent}
                </pre>
              ) : activeDoc.fileExtension === 'docx' && docxNodes ? (
                <article className="max-w-3xl mx-auto bg-white border border-[#e0e0e0] rounded-[9px] p-6 lg:p-8">
                  {docxNodes.length > 0 ? docxNodes : <p className="text-xs text-[#6e6c69]">This document contains no readable text content.</p>}
                </article>
              ) : (
                <p className="text-xs text-[#6e6c69] text-center py-12">Preview unavailable for this file.</p>
              )}
            </div>
          </div>

          {/* Right Inspector Sidebar */}
          <aside className="w-full lg:w-[340px] border-t lg:border-t-0 lg:border-l border-[#e0e0e0] bg-white flex flex-col shrink-0 min-h-0">
            <div className="flex border-b border-[#e0e0e0] shrink-0">
              {([
                ['details', 'Details'],
                ['versions', `Versions (${versions.length})`],
                ['links', `Links (${(activeDoc.associations || []).length})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSideTab(key)}
                  className={`flex-1 py-2.5 text-[11px] font-semibold border-b-2 transition-colors cursor-pointer ${
                    sideTab === key
                      ? 'border-[#b7472a] text-[#b7472a] bg-[#faf9f7]'
                      : 'border-transparent text-[#6e6c69] hover:text-[#212121]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {sideTab === 'details' && (
                <>
                  <dl className="grid grid-cols-2 gap-y-2.5 gap-x-2 text-[11px] pb-3 border-b border-[#e0e0e0]">
                    <dt className="text-[#6e6c69]">Company / Client</dt>
                    <dd className="text-[#212121] font-medium text-right truncate">{companyName}</dd>
                    <dt className="text-[#6e6c69]">Uploaded By</dt>
                    <dd className="text-[#212121] font-medium text-right truncate">{activeDoc.uploadedByName}</dd>
                    <dt className="text-[#6e6c69]">Upload Date</dt>
                    <dd className="text-[#212121] font-mono text-right">{formatShortDate(activeDoc.uploadedAt)}</dd>
                    <dt className="text-[#6e6c69]">Last Updated</dt>
                    <dd className="text-[#212121] font-mono text-right">{formatShortDate(activeDoc.updatedAt)}</dd>
                    <dt className="text-[#6e6c69]">Access Class</dt>
                    <dd className="text-[#b7472a] font-semibold text-right">{activeDoc.accessClassification}</dd>
                    <dt className="text-[#6e6c69]">Text Indexing</dt>
                    <dd className="text-right font-semibold text-[#212121]">{activeDoc.processingStatus}</dd>
                  </dl>

                  {activeDoc.processingError && (
                    <div className="p-2.5 rounded-[7px] bg-[#faf5eb] border border-[#e2cfa5] text-[11px] text-[#8a6128]">
                      {activeDoc.processingError}
                    </div>
                  )}

                  <form onSubmit={(e) => void handleSaveMetadata(e)} className="space-y-3">
                    <Field label="Category">
                      <Select
                        disabled={!canEdit}
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                      >
                        {state.documentCategories.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Description">
                      <Textarea
                        disabled={!canEdit}
                        rows={3}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        placeholder="Add optional context about this document..."
                      />
                    </Field>
                    <Field label="Tags (comma-separated)">
                      <Input
                        disabled={!canEdit}
                        value={editTags}
                        onChange={(e) => setEditTags(e.target.value)}
                        placeholder="scope, discovery, final"
                      />
                    </Field>
                    {canEdit && (
                      <Button type="submit" variant="secondary" size="sm" disabled={savingMeta} className="w-full justify-center">
                        <Save className="w-3.5 h-3.5" />
                        {savingMeta ? 'Saving...' : 'Save Metadata'}
                      </Button>
                    )}
                  </form>

                  <div className="pt-3 border-t border-[#e0e0e0] space-y-2">
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full justify-center text-[#505050]"
                        onClick={async () => {
                          await archiveDocumentRecord(activeDoc.id);
                          onClose();
                        }}
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Archive Document
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full justify-center text-[#9a2f2a] hover:bg-[#fbf1f0]"
                        onClick={async () => {
                          await deleteDocumentRecord(activeDoc.id);
                          onClose();
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Permanently Delete (Admin)
                      </Button>
                    )}
                  </div>
                </>
              )}

              {sideTab === 'versions' && (
                <div className="space-y-3">
                  {canUploadNewVersion && (
                    <div className="p-3 rounded-[7px] border border-dashed border-[#d4d0cb] bg-[#faf9f7]">
                      <input
                        ref={versionInputRef}
                        type="file"
                        accept={FILE_ACCEPT_ATTRIBUTE}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadNewVersion(f);
                        }}
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={uploadingVersion}
                        className="w-full justify-center"
                        onClick={() => versionInputRef.current?.click()}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingVersion ? `Uploading ${versionProgress}%...` : 'Upload New Version'}
                      </Button>
                      <p className="text-[10.5px] text-[#6e6c69] mt-1.5 text-center">
                        Previous versions stay preserved and downloadable.
                      </p>
                    </div>
                  )}

                  <div className="space-y-2">
                    {versions.map((v) => {
                      const isCurrent = v.id === activeDoc.id;
                      return (
                        <div
                          key={v.id}
                          className={`p-2.5 rounded-[7px] border ${
                            isCurrent ? 'border-[#b7472a] bg-[#f8ece8]' : 'border-[#e0e0e0] bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[#212121] flex items-center gap-1.5">
                              <History className="w-3 h-3 text-[#b7472a]" />
                              v{v.versionNumber}
                              {v.isLatest && (
                                <span className="text-[9px] font-sans uppercase px-1.5 py-0.5 rounded bg-[#b7472a] text-white">
                                  Latest
                                </span>
                              )}
                            </span>
                            <span className="text-[10px] font-mono text-[#6e6c69]">
                              {formatShortDate(v.uploadedAt)}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#212121] truncate mt-1">{v.originalFileName}</p>
                          <p className="text-[10.5px] text-[#6e6c69] mt-0.5">
                            {v.uploadedByName} · {formatFileSize(v.fileSize)}
                          </p>
                          <div className="flex items-center gap-2 mt-2">
                            {!isCurrent && onSelectDocument && (
                              <button
                                type="button"
                                onClick={() => onSelectDocument(v)}
                                className="text-[11px] font-semibold text-[#b7472a] hover:underline cursor-pointer"
                              >
                                Preview
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void downloadDocumentFile(v)}
                              className="text-[11px] font-semibold text-[#505050] hover:text-[#212121] hover:underline cursor-pointer"
                            >
                              Download
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {sideTab === 'links' && (
                <div className="space-y-3">
                  <p className="text-[11px] text-[#505050]">
                    Associate this single document with multiple CRM records without duplicating the file.
                  </p>
                  <div className="space-y-2">
                    {(activeDoc.associations || []).map((assoc) => {
                      const isPrimary =
                        assoc.entityType === activeDoc.associatedEntityType &&
                        assoc.entityId === activeDoc.associatedEntityId;
                      return (
                        <div
                          key={`${assoc.entityType}-${assoc.entityId}`}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-[7px] border border-[#e0e0e0] bg-[#faf9f7]"
                        >
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#6e6c69]">
                              {DOCUMENT_MODULE_LABELS[assoc.entityType]}
                              {isPrimary ? ' · Primary' : ''}
                            </p>
                            <p className="text-[11px] font-medium text-[#212121] truncate mt-0.5">
                              {assoc.entityLabel}
                            </p>
                          </div>
                          {!isPrimary && canEdit && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveAssociation(assoc)}
                              aria-label="Remove record link"
                              className="p-1 text-[#6e6c69] hover:text-[#9a2f2a] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {canEdit && (
                    <div className="pt-3 border-t border-[#e0e0e0] space-y-2">
                      <p className="text-[11px] font-bold text-[#212121] flex items-center gap-1.5">
                        <Link2 className="w-3.5 h-3.5 text-[#b7472a]" />
                        Link Another CRM Record
                      </p>
                      <Select
                        value={assocModule}
                        onChange={(e) => setAssocModule(e.target.value as DocumentModuleType)}
                      >
                        {(Object.keys(DOCUMENT_MODULE_LABELS) as DocumentModuleType[]).map((m) => (
                          <option key={m} value={m}>{DOCUMENT_MODULE_LABELS[m]}</option>
                        ))}
                      </Select>
                      <Select
                        value={assocEntityId}
                        onChange={(e) => setAssocEntityId(e.target.value)}
                      >
                        {assocOptions.length === 0 ? (
                          <option value="">No records available</option>
                        ) : (
                          assocOptions.map((o) => (
                            <option key={o.id} value={o.id}>{o.label}</option>
                          ))
                        )}
                      </Select>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!assocEntityId}
                        className="w-full justify-center"
                        onClick={() => void handleAddAssociation()}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Association
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

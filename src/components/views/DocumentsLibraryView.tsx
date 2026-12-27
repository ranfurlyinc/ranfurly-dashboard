import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  History,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type {
  CrmDocument,
  DocumentExtension,
  DocumentModuleType,
  NavRouteId,
} from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import {
  DOCUMENT_MODULE_LABELS,
  FILE_ACCEPT_ATTRIBUTE,
  canReadDocument,
  canUploadToModule,
  defaultCategoryForModule,
  filterAndSortDocuments,
  formatFileSize,
  parseTagInput,
} from '../../lib/documents';
import { formatShortDate } from '../../lib/crm-logic';
import { Button, Field, Input, Modal, PageHeader, Select, Textarea } from '../ui/Primitives';
import { DocumentPreviewModal } from '../documents/DocumentPreviewModal';

const MODULE_TO_ROUTE: Record<DocumentModuleType, NavRouteId> = {
  company: 'companies',
  research: 'research-reports',
  assessment: 'assessments',
  opportunity: 'opportunities',
  proposal: 'proposals',
  meeting: 'discovery-meetings',
  outreach: 'outreach',
  handover: 'project-handover',
  client: 'client-accounts',
  task: 'team-tasks',
};

export function DocumentsLibraryView({
  onNavigate,
  onOpenCompany,
}: {
  onNavigate: (route: NavRouteId) => void;
  onOpenCompany: (companyId: string) => void;
}) {
  const {
    state,
    currentUser,
    permissions,
    uploadDocument,
    downloadDocumentFile,
    showToast,
  } = useCrm();

  const [query, setQuery] = useState('');
  const [extensionFilter, setExtensionFilter] = useState<DocumentExtension | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [moduleFilter, setModuleFilter] = useState<DocumentModuleType | 'all'>('all');
  const [uploaderFilter, setUploaderFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [latestOnly, setLatestOnly] = useState(true);
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name'>('newest');

  const [previewDoc, setPreviewDoc] = useState<CrmDocument | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  // Central upload modal state
  const [uploadModule, setUploadModule] = useState<DocumentModuleType>('company');
  const [uploadEntityId, setUploadEntityId] = useState('');
  const [uploadCategory, setUploadCategory] = useState(defaultCategoryForModule('company'));
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadTags, setUploadTags] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const companyNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of state.companies) map[c.id] = c.name;
    return map;
  }, [state.companies]);

  const authorizedDocs = useMemo(() => {
    return state.documents.filter((d) =>
      canReadDocument(currentUser.role, currentUser.uid, d, permissions)
    );
  }, [state.documents, currentUser, permissions]);

  const uploaders = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of authorizedDocs) {
      if (d.uploadedBy && !map.has(d.uploadedBy)) {
        map.set(d.uploadedBy, d.uploadedByName || d.uploadedBy);
      }
    }
    return Array.from(map.entries());
  }, [authorizedDocs]);

  const visibleDocs = useMemo(
    () =>
      filterAndSortDocuments(authorizedDocs, {
        query,
        extension: extensionFilter,
        category: categoryFilter,
        moduleType: moduleFilter,
        uploaderId: uploaderFilter,
        dateFrom,
        dateTo,
        latestOnly,
        sortBy,
        companyNameById,
      }),
    [
      authorizedDocs,
      query,
      extensionFilter,
      categoryFilter,
      moduleFilter,
      uploaderFilter,
      dateFrom,
      dateTo,
      latestOnly,
      sortBy,
      companyNameById,
    ]
  );

  const uploadEntityOptions = useMemo(() => {
    switch (uploadModule) {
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
        return state.handovers.map((h) => ({ id: h.id, label: `Handover · ${companyNameById[h.companyId] || h.id}`, companyId: h.companyId }));
      case 'client':
        return state.clientAccounts.map((ca) => ({ id: ca.id, label: `Client · ${companyNameById[ca.companyId] || ca.id}`, companyId: ca.companyId }));
      case 'task':
        return state.tasks.filter((t) => !t.archived).map((t) => ({ id: t.id, label: t.title, companyId: t.companyId }));
      default:
        return [];
    }
  }, [uploadModule, state, companyNameById]);

  const effectiveUploadEntityId = uploadEntityId && uploadEntityOptions.some((o) => o.id === uploadEntityId)
    ? uploadEntityId
    : (uploadEntityOptions[0]?.id || '');

  const handleNavigateToRecord = (entityType: DocumentModuleType, entityId: string, companyId?: string) => {
    if (entityType === 'company') {
      onOpenCompany(entityId);
      return;
    }
    if (entityType === 'client' && companyId) {
      onOpenCompany(companyId);
      return;
    }
    onNavigate(MODULE_TO_ROUTE[entityType] || 'documents');
  };

  const handleCentralUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = uploadEntityOptions.find((o) => o.id === effectiveUploadEntityId);
    if (!uploadFile) {
      setUploadError('Please select a file (.docx, .md, .txt, or .pdf).');
      return;
    }
    if (!target) {
      setUploadError('Please select a CRM record to associate this document with.');
      return;
    }
    setUploading(true);
    setUploadError(null);
    setUploadProgress(0);
    try {
      await uploadDocument({
        file: uploadFile,
        category: uploadCategory,
        description: uploadDescription,
        tags: parseTagInput(uploadTags),
        associatedEntityType: uploadModule,
        associatedEntityId: target.id,
        associatedEntityLabel: target.label,
        companyId: target.companyId,
        onProgress: setUploadProgress,
      });
      setUploadFile(null);
      setUploadDescription('');
      setUploadTags('');
      setUploadOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      setUploadError(msg);
      showToast(msg, 'error');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const allowedUploadModules = (Object.keys(DOCUMENT_MODULE_LABELS) as DocumentModuleType[]).filter((m) =>
    canUploadToModule(currentUser.role, m)
  );

  const hasFilters =
    query.trim() !== '' ||
    extensionFilter !== 'all' ||
    categoryFilter !== 'all' ||
    moduleFilter !== 'all' ||
    uploaderFilter !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '' ||
    !latestOnly;

  const clearFilters = () => {
    setQuery('');
    setExtensionFilter('all');
    setCategoryFilter('all');
    setModuleFilter('all');
    setUploaderFilter('all');
    setDateFrom('');
    setDateTo('');
    setLatestOnly(true);
    setSortBy('newest');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb="Business Development / Document Library"
        title="Documents"
        description="Centralized, permission-scoped repository for .docx, .md, .txt, and .pdf files across all CRM records."
        actions={
          allowedUploadModules.length > 0 && (
            <Button variant="primary" onClick={() => setUploadOpen(true)}>
              <Upload className="w-3.5 h-3.5" />
              Upload Document
            </Button>
          )
        }
      />

      {/* Search & Filters */}
      <div className="bg-white border border-[#e0e0e0] rounded-[9px] p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#6e6c69] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search document name, company, tag, uploader, or extracted text content..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-[#faf9f7] border border-[#e0e0e0] rounded-[7px] text-[#212121] placeholder:text-[#6e6c69] focus:outline-none focus:border-[#b7472a]"
            />
          </div>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'name')} className="md:w-44">
            <option value="newest">Sort: Newest first</option>
            <option value="oldest">Sort: Oldest first</option>
            <option value="name">Sort: Name (A–Z)</option>
          </Select>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
          <Select value={extensionFilter} onChange={(e) => setExtensionFilter(e.target.value as DocumentExtension | 'all')}>
            <option value="all">All file types</option>
            <option value="pdf">PDF (.pdf)</option>
            <option value="docx">Word (.docx)</option>
            <option value="md">Markdown (.md)</option>
            <option value="txt">Text (.txt)</option>
          </Select>

          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">All categories</option>
            {state.documentCategories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>

          <Select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value as DocumentModuleType | 'all')}>
            <option value="all">All CRM modules</option>
            {(Object.keys(DOCUMENT_MODULE_LABELS) as DocumentModuleType[]).map((m) => (
              <option key={m} value={m}>{DOCUMENT_MODULE_LABELS[m]}</option>
            ))}
          </Select>

          <Select value={uploaderFilter} onChange={(e) => setUploaderFilter(e.target.value)}>
            <option value="all">All uploaders</option>
            {uploaders.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </Select>

          <Input
            type="date"
            aria-label="Uploaded from date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Uploaded from"
          />

          <Input
            type="date"
            aria-label="Uploaded to date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Uploaded to"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-1.5 text-[#505050] cursor-pointer">
              <input
                type="checkbox"
                checked={latestOnly}
                onChange={(e) => setLatestOnly(e.target.checked)}
                className="accent-[#b7472a]"
              />
              Latest versions only
            </label>
            <span className="font-mono text-[#6e6c69]">{visibleDocs.length} documents shown</span>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="flex items-center gap-1 text-[#b7472a] font-semibold hover:underline cursor-pointer"
            >
              <X className="w-3 h-3" />
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Document Table */}
      <div className="bg-white border border-[#e0e0e0] rounded-[9px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#faf9f7] border-b border-[#e0e0e0] text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#6e6c69]">
                <th className="px-4 py-3">Document</th>
                <th className="px-3 py-3">Type</th>
                <th className="px-3 py-3">Size</th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3">Company / Client</th>
                <th className="px-3 py-3">CRM Record</th>
                <th className="px-3 py-3">Uploaded By</th>
                <th className="px-3 py-3">Uploaded</th>
                <th className="px-3 py-3">Updated</th>
                <th className="px-3 py-3">Version</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e0e0e0]">
              {visibleDocs.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-[#6e6c69]">
                    {authorizedDocs.length === 0
                      ? 'No documents have been uploaded to records you are authorized to access yet.'
                      : 'No documents match your current search or filter criteria.'}
                  </td>
                </tr>
              ) : (
                visibleDocs.map((d) => {
                  const companyName = d.companyId ? companyNameById[d.companyId] || '—' : '—';
                  return (
                    <tr key={d.id} className="hover:bg-[#faf9f7] transition-colors">
                      <td className="px-4 py-3 max-w-[260px]">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(d)}
                          className="flex items-center gap-2 text-left font-semibold text-[#212121] hover:text-[#b7472a] cursor-pointer max-w-full"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#b7472a] shrink-0" />
                          <span className="truncate">{d.originalFileName}</span>
                        </button>
                        {d.tags && d.tags.length > 0 && (
                          <p className="text-[10px] text-[#6e6c69] truncate mt-0.5 pl-5">
                            {d.tags.join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 uppercase font-mono text-[10.5px] font-bold text-[#b7472a]">
                        {d.fileExtension}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[#505050] whitespace-nowrap">
                        {formatFileSize(d.fileSize)}
                      </td>
                      <td className="px-3 py-3 text-[#35322e] whitespace-nowrap">{d.category}</td>
                      <td className="px-3 py-3 text-[#35322e] whitespace-nowrap">
                        {d.companyId && companyName !== '—' ? (
                          <button
                            type="button"
                            onClick={() => onOpenCompany(d.companyId!)}
                            className="hover:text-[#b7472a] hover:underline cursor-pointer"
                          >
                            {companyName}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleNavigateToRecord(d.associatedEntityType, d.associatedEntityId, d.companyId)}
                          className="inline-flex items-center gap-1 text-[#b7472a] hover:underline cursor-pointer"
                        >
                          <span className="truncate max-w-[160px]">{d.associatedEntityLabel}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </button>
                      </td>
                      <td className="px-3 py-3 text-[#505050] whitespace-nowrap">{d.uploadedByName}</td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[#505050] whitespace-nowrap">
                        {formatShortDate(d.uploadedAt)}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[#505050] whitespace-nowrap">
                        {formatShortDate(d.updatedAt)}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-[#212121]">
                          <History className="w-3 h-3 text-[#6e6c69]" />
                          v{d.versionNumber}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(d)}
                            aria-label={`Preview ${d.originalFileName}`}
                            className="p-1.5 rounded-[6px] text-[#505050] hover:text-[#b7472a] hover:bg-[#eeece9] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void downloadDocumentFile(d)}
                            aria-label={`Download ${d.originalFileName}`}
                            className="p-1.5 rounded-[6px] text-[#505050] hover:text-[#b7472a] hover:bg-[#eeece9] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => {
          setUploadOpen(false);
          setUploadError(null);
        }}
        title="Upload Document"
        subtitle="Attach a .docx, .md, .txt, or .pdf file to a CRM record. Original files are preserved unchanged."
      >
        <form onSubmit={(e) => void handleCentralUpload(e)} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="CRM Module">
              <Select
                value={uploadModule}
                onChange={(e) => {
                  const next = e.target.value as DocumentModuleType;
                  setUploadModule(next);
                  setUploadEntityId('');
                  setUploadCategory(defaultCategoryForModule(next));
                }}
              >
                {allowedUploadModules.map((m) => (
                  <option key={m} value={m}>{DOCUMENT_MODULE_LABELS[m]}</option>
                ))}
              </Select>
            </Field>
            <Field label="Associated Record">
              <Select value={effectiveUploadEntityId} onChange={(e) => setUploadEntityId(e.target.value)}>
                {uploadEntityOptions.length === 0 ? (
                  <option value="">No records in this module</option>
                ) : (
                  uploadEntityOptions.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))
                )}
              </Select>
            </Field>
          </div>

          <div
            onClick={() => fileRef.current?.click()}
            className="border border-dashed border-[#cfcbc5] rounded-[7px] p-5 text-center cursor-pointer hover:border-[#b7472a] bg-[#faf9f7]"
          >
            <input
              ref={fileRef}
              type="file"
              accept={FILE_ACCEPT_ATTRIBUTE}
              className="hidden"
              onChange={(e) => {
                setUploadFile(e.target.files?.[0] || null);
                setUploadError(null);
              }}
            />
            <Upload className="w-5 h-5 text-[#b7472a] mx-auto mb-1.5" />
            {uploadFile ? (
              <p className="text-xs font-semibold text-[#212121]">
                {uploadFile.name} <span className="font-normal text-[#6e6c69]">({formatFileSize(uploadFile.size)})</span>
              </p>
            ) : (
              <>
                <p className="text-xs font-medium text-[#212121]">Click to choose a file</p>
                <p className="text-[11px] text-[#6e6c69] mt-0.5">Supported: .docx, .md, .txt, .pdf (up to 25 MB)</p>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Category">
              <Select value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)}>
                {state.documentCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Tags (comma-separated)">
              <Input
                value={uploadTags}
                onChange={(e) => setUploadTags(e.target.value)}
                placeholder="proposal, scope, reference"
              />
            </Field>
          </div>

          <Field label="Description (optional)">
            <Textarea
              rows={2}
              value={uploadDescription}
              onChange={(e) => setUploadDescription(e.target.value)}
              placeholder="Optional summary or context..."
            />
          </Field>

          {uploading && (
            <div className="space-y-1">
              <div className="h-1.5 w-full bg-[#e5e2dd] rounded-full overflow-hidden">
                <div className="h-full bg-[#b7472a] transition-[width]" style={{ width: `${uploadProgress}%` }} />
              </div>
              <p className="text-[11px] text-[#505050] font-mono">Uploading & indexing... {uploadProgress}%</p>
            </div>
          )}

          {uploadError && (
            <p className="text-xs text-[#9a2f2a] bg-[#fbf1f0] border border-[#e6c2be] rounded-[7px] px-3 py-2">
              {uploadError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={uploading || !uploadFile || !effectiveUploadEntityId}>
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Uploading...' : 'Upload Document'}
            </Button>
          </div>
        </form>
      </Modal>

      <DocumentPreviewModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
        onSelectDocument={(d) => setPreviewDoc(d)}
        onNavigateToRecord={handleNavigateToRecord}
      />
    </div>
  );
}

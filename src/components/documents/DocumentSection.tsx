import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  History,
  Upload,
  X,
} from 'lucide-react';
import type { CrmDocument, DocumentModuleType } from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import {
  FILE_ACCEPT_ATTRIBUTE,
  canReadDocument,
  canUploadToModule,
  defaultCategoryForModule,
  formatFileSize,
  parseTagInput,
} from '../../lib/documents';
import { formatShortDate } from '../../lib/crm-logic';
import { Button, Field, Input, Select, Textarea } from '../ui/Primitives';
import { DocumentPreviewModal } from './DocumentPreviewModal';

export function DocumentSection({
  moduleType,
  entityId,
  entityLabel,
  companyId,
  includeCompanyDocs = false,
  title = 'Documents',
  compact = false,
}: {
  moduleType: DocumentModuleType;
  entityId: string;
  entityLabel: string;
  companyId?: string;
  includeCompanyDocs?: boolean;
  title?: string;
  compact?: boolean;
}) {
  const { state, currentUser, permissions, uploadDocument, downloadDocumentFile, showToast } = useCrm();
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [category, setCategory] = useState(() => defaultCategoryForModule(moduleType));
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<CrmDocument | null>(null);
  const [versionTarget, setVersionTarget] = useState<CrmDocument | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canUpload = canUploadToModule(currentUser.role, moduleType);

  const relatedDocs = useMemo(() => {
    return state.documents
      .filter((d) => {
        if (d.archived || !d.isLatest) return false;
        if (!canReadDocument(currentUser.role, currentUser.uid, d, permissions)) return false;
        if (d.associatedEntityType === moduleType && d.associatedEntityId === entityId) return true;
        if ((d.associations || []).some((a) => a.entityType === moduleType && a.entityId === entityId)) {
          return true;
        }
        if (includeCompanyDocs && companyId && d.companyId === companyId) return true;
        return false;
      })
      .sort((a, b) => Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt));
  }, [state.documents, currentUser, permissions, moduleType, entityId, includeCompanyDocs, companyId]);

  const versionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of state.documents) {
      if (!d.archived) counts[d.documentGroupId] = (counts[d.documentGroupId] || 0) + 1;
    }
    return counts;
  }, [state.documents]);

  const resetForm = () => {
    setSelectedFile(null);
    setDescription('');
    setTagsText('');
    setCategory(defaultCategoryForModule(moduleType));
    setError(null);
    setVersionTarget(null);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please choose a .docx, .md, .txt, or .pdf file.');
      return;
    }
    setUploading(true);
    setError(null);
    setProgress(0);
    try {
      await uploadDocument({
        file: selectedFile,
        category: versionTarget ? versionTarget.category : category,
        description: versionTarget ? (description || versionTarget.description) : description,
        tags: versionTarget && !tagsText.trim() ? versionTarget.tags : parseTagInput(tagsText),
        associatedEntityType: versionTarget ? versionTarget.associatedEntityType : moduleType,
        associatedEntityId: versionTarget ? versionTarget.associatedEntityId : entityId,
        associatedEntityLabel: versionTarget ? versionTarget.associatedEntityLabel : entityLabel,
        companyId: versionTarget?.companyId || companyId,
        associations: versionTarget?.associations,
        previousVersion: versionTarget || undefined,
        onProgress: setProgress,
      });
      resetForm();
      setShowUploadForm(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setUploading(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setSelectedFile(file);
      setError(null);
      setShowUploadForm(true);
    }
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className={`${compact ? 'text-[11px]' : 'text-xs'} font-bold text-[#212121] uppercase tracking-[0.06em]`}>
            {title}
          </h4>
          <span className="text-[10px] font-mono text-[#6e6c69]">({relatedDocs.length})</span>
        </div>
        {canUpload && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (showUploadForm) {
                resetForm();
                setShowUploadForm(false);
              } else {
                setShowUploadForm(true);
              }
            }}
          >
            {showUploadForm ? <X className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
            {showUploadForm ? 'Cancel' : 'Upload Document'}
          </Button>
        )}
      </div>

      {showUploadForm && canUpload && (
        <form
          onSubmit={(e) => void handleUploadSubmit(e)}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={onDrop}
          className={`p-3.5 rounded-[9px] border ${
            dragActive ? 'border-[#b7472a] bg-[#f8ece8]' : 'border-[#e0e0e0] bg-[#faf9f7]'
          } space-y-3`}
        >
          {versionTarget && (
            <div className="text-[11px] font-semibold text-[#b7472a] bg-[#f8ece8] border border-[#e6c8bf] rounded-[7px] px-2.5 py-1.5 flex items-center justify-between">
              <span>Uploading new version of {versionTarget.originalFileName} (after v{versionTarget.versionNumber})</span>
              <button
                type="button"
                onClick={() => setVersionTarget(null)}
                className="text-[#505050] hover:text-[#212121] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <div
            onClick={() => fileInputRef.current?.click()}
            className="border border-dashed border-[#cfcbc5] rounded-[7px] p-4 text-center cursor-pointer hover:border-[#b7472a] hover:bg-white transition-colors"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={FILE_ACCEPT_ATTRIBUTE}
              className="hidden"
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] || null);
                setError(null);
              }}
            />
            <Upload className="w-4 h-4 text-[#b7472a] mx-auto mb-1" />
            {selectedFile ? (
              <p className="text-xs font-semibold text-[#212121]">
                {selectedFile.name} <span className="font-normal text-[#6e6c69]">({formatFileSize(selectedFile.size)})</span>
              </p>
            ) : (
              <>
                <p className="text-xs font-medium text-[#212121]">Drag & drop or click to browse</p>
                <p className="text-[10.5px] text-[#6e6c69] mt-0.5">Allowed: .docx, .md, .txt, .pdf (max 25 MB)</p>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Category">
              <Select
                value={versionTarget ? versionTarget.category : category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={Boolean(versionTarget)}
              >
                {state.documentCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Tags (comma-separated)">
              <Input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="discovery, v1, client-input"
              />
            </Field>
          </div>

          <Field label="Description (optional)">
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes on contents, source, or revision changes..."
            />
          </Field>

          {uploading && (
            <div className="space-y-1">
              <div className="h-1.5 w-full bg-[#e5e2dd] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#b7472a] transition-[width] duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-[10.5px] text-[#505050] font-mono">Uploading & validating... {progress}%</p>
            </div>
          )}

          {error && (
            <p className="text-[11px] font-medium text-[#9a2f2a] bg-[#fbf1f0] border border-[#e6c2be] rounded-[7px] px-2.5 py-1.5">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                resetForm();
                setShowUploadForm(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={uploading || !selectedFile}>
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Uploading...' : versionTarget ? 'Upload Version' : 'Save Document'}
            </Button>
          </div>
        </form>
      )}

      {relatedDocs.length === 0 ? (
        <p className="text-xs text-[#6e6c69] py-2">No documents attached yet.</p>
      ) : (
        <div className="divide-y divide-[#e0e0e0] border border-[#e0e0e0] rounded-[9px] bg-white overflow-hidden">
          {relatedDocs.map((d) => {
            const vCount = versionCounts[d.documentGroupId] || 1;
            return (
              <div key={d.id} className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-[#faf9f7]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#b7472a] shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(d)}
                        className="text-xs font-semibold text-[#212121] hover:text-[#b7472a] truncate cursor-pointer"
                      >
                        {d.originalFileName}
                      </button>
                      <span className="text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#eeece9] border border-[#e0e0e0] text-[#b7472a] shrink-0">
                        {d.fileExtension}
                      </span>
                      <span className="text-[10px] font-mono text-[#6e6c69] shrink-0">
                        v{d.versionNumber}{vCount > 1 ? ` (${vCount})` : ''}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[#6e6c69] truncate mt-0.5">
                      {d.category} · {formatFileSize(d.fileSize)} · {d.uploadedByName} · {formatShortDate(d.uploadedAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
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
                  {canUpload && (
                    <button
                      type="button"
                      onClick={() => {
                        setVersionTarget(d);
                        setShowUploadForm(true);
                      }}
                      aria-label={`Upload new version of ${d.originalFileName}`}
                      title="Upload new version"
                      className="p-1.5 rounded-[6px] text-[#505050] hover:text-[#b7472a] hover:bg-[#eeece9] cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <DocumentPreviewModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
        onSelectDocument={(d) => setPreviewDoc(d)}
      />
    </div>
  );
}

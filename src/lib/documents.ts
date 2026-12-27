/**
 * Pure Document Management utilities: validation (extension + MIME + magic bytes/content),
 * sanitization, RBAC visibility aligned with CRM modules, filtering/sorting, version grouping,
 * and safe text helpers. Zero React/DOM dependencies so it is unit-testable via node:test.
 */
import type {
  CrmDocument,
  DocumentAccessClassification,
  DocumentExtension,
  DocumentModuleType,
  PermissionSet,
  UserRole,
} from '../types/crm';

export const MAX_DOCUMENT_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_EXTRACTED_TEXT_LENGTH = 28000;
export const MAX_TAGS_PER_DOCUMENT = 10;
export const MAX_ASSOCIATIONS_PER_DOCUMENT = 10;

export const INITIAL_DOCUMENT_CATEGORIES: string[] = [
  'Company Research',
  'Industry Research',
  'Digital Assessment',
  'Technical Assessment',
  'Opportunity Assessment',
  'Proposal',
  'Proposal Revision',
  'Scope of Work',
  'Requirements',
  'Meeting Notes',
  'Contract / Agreement',
  'Project Documentation',
  'Delivery Report',
  'Handover',
  'Reference Material',
  'Other',
];

export const DOCUMENT_MODULE_LABELS: Record<DocumentModuleType, string> = {
  company: 'Company / Account',
  research: 'Research',
  assessment: 'Assessment',
  opportunity: 'Opportunity',
  proposal: 'Proposal',
  meeting: 'Discovery Meeting',
  outreach: 'Outreach',
  handover: 'Project Handover',
  client: 'Client Account',
  task: 'Task',
};

export const ALLOWED_EXTENSIONS: DocumentExtension[] = ['docx', 'md', 'txt', 'pdf'];

export const ALLOWED_MIME_BY_EXTENSION: Record<DocumentExtension, string[]> = {
  pdf: ['application/pdf'],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream', // Some browsers report octet-stream before magic-byte inspection
  ],
  md: ['text/markdown', 'text/x-markdown', 'text/plain', 'application/octet-stream', ''],
  txt: ['text/plain', ''],
};

export const CANONICAL_MIME_BY_EXTENSION: Record<DocumentExtension, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  md: 'text/markdown',
  txt: 'text/plain',
};

export const FILE_ACCEPT_ATTRIBUTE =
  '.pdf,.docx,.md,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain';

export interface DocumentValidationResult {
  valid: boolean;
  extension?: DocumentExtension;
  canonicalMimeType?: string;
  sanitizedFileName?: string;
  error?: string;
}

/**
 * Extracts and lowercases the final extension of a filename.
 * Rejects double-extension executable disguises such as report.exe.pdf? No — we allow
 * legitimate dots like "Proposal.v2.final.pdf" while explicitly blocking dangerous penultimate
 * executable extensions when present right before the extension.
 */
const DANGEROUS_EXTENSIONS = new Set([
  'exe', 'dll', 'bat', 'cmd', 'sh', 'ps1', 'vbs', 'js', 'mjs', 'cjs',
  'jar', 'msi', 'scr', 'pif', 'com', 'php', 'asp', 'aspx', 'jsp', 'html', 'htm', 'svg',
]);

export function getFileExtension(fileName: string): string {
  const base = (fileName || '').trim().split(/[\\/]/).pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot + 1).toLowerCase();
}

export function sanitizeFileName(rawName: string): string {
  const base = (rawName || 'document').trim().split(/[\\/]/).pop() || 'document';
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const cleanStem = stem
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 120) || 'document';
  return ext ? `${cleanStem}.${ext}` : cleanStem;
}

function bytesStartWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (bytes[i] !== signature[i]) return false;
  }
  return true;
}

function bytesContainAscii(bytes: Uint8Array, needle: string, maxScanBytes = 256 * 1024): boolean {
  const scanLen = Math.min(bytes.length, maxScanBytes);
  const target = Array.from(needle).map((c) => c.charCodeAt(0));
  if (target.length === 0 || scanLen < target.length) return false;
  outer: for (let i = 0; i <= scanLen - target.length; i++) {
    for (let j = 0; j < target.length; j++) {
      if (bytes[i + j] !== target[j]) continue outer;
    }
    return true;
  }
  return false;
}

function isLikelyPlainUtf8Text(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return true;
  const scanLen = Math.min(bytes.length, 65536);
  let controlCount = 0;
  for (let i = 0; i < scanLen; i++) {
    const b = bytes[i];
    // Reject NUL bytes (binary files, UTF-16 executables, disguised images)
    if (b === 0) return false;
    // Allow tab (9), LF (10), CR (13), and printable bytes
    if (b < 32 && b !== 9 && b !== 10 && b !== 13) {
      controlCount++;
    }
  }
  if (controlCount / scanLen > 0.02) return false;

  // Reject HTML/script disguised as .txt/.md only if starting with executable binaries (MZ/ELF)
  if (bytesStartWith(bytes, [0x4d, 0x5a]) || bytesStartWith(bytes, [0x7f, 0x45, 0x4c, 0x46])) {
    return false;
  }

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    decoder.decode(bytes.subarray(0, scanLen));
    return true;
  } catch {
    return false;
  }
}

/**
 * Strict multi-layer file validator checking:
 * 1. Non-empty file & max size cap (25 MB)
 * 2. Extension allowlist (.docx, .md, .txt, .pdf) & dangerous double-extension guard
 * 3. MIME type allowlist
 * 4. Actual file content / magic-byte inspection
 */
export function validateDocumentFile(params: {
  name: string;
  mimeType: string;
  size: number;
  bytes: Uint8Array;
  maxSizeBytes?: number;
}): DocumentValidationResult {
  const { name, mimeType, size, bytes, maxSizeBytes = MAX_DOCUMENT_SIZE_BYTES } = params;
  const baseName = (name || '').trim().split(/[\\/]/).pop() || '';
  if (!baseName) {
    return { valid: false, error: 'Missing file name.' };
  }

  if (size <= 0 || bytes.length === 0) {
    return { valid: false, error: 'Empty files cannot be uploaded.' };
  }

  if (size > maxSizeBytes) {
    return {
      valid: false,
      error: `File exceeds the ${Math.round(maxSizeBytes / (1024 * 1024))} MB size limit.`,
    };
  }

  const ext = getFileExtension(baseName);
  if (!ALLOWED_EXTENSIONS.includes(ext as DocumentExtension)) {
    return {
      valid: false,
      error: `Unsupported file format ".${ext || 'unknown'}". Allowed formats: .docx, .md, .txt, and .pdf.`,
    };
  }

  const parts = baseName.toLowerCase().split('.');
  if (parts.length >= 3) {
    const penultimate = parts[parts.length - 2];
    if (DANGEROUS_EXTENSIONS.has(penultimate)) {
      return {
        valid: false,
        error: `Potentially unsafe filename pattern ".${penultimate}.${ext}" was rejected.`,
      };
    }
  }

  const typedExt = ext as DocumentExtension;
  const cleanMime = (mimeType || '').trim().toLowerCase().split(';')[0];
  const allowedMimes = ALLOWED_MIME_BY_EXTENSION[typedExt];
  if (!allowedMimes.includes(cleanMime)) {
    return {
      valid: false,
      error: `MIME type "${cleanMime || 'unknown'}" does not match ".${typedExt}".`,
    };
  }

  // Magic-byte / content verification
  if (typedExt === 'pdf') {
    // Allow optional leading whitespace/BOM before %PDF- (per PDF spec tolerance up to 1024 bytes)
    const isPdf = bytesContainAscii(bytes, '%PDF-', 1024);
    if (!isPdf) {
      return { valid: false, error: 'File content is not a valid PDF document (missing %PDF- header).' };
    }
  } else if (typedExt === 'docx') {
    // DOCX is a ZIP archive starting with PK\x03\x04 and containing WordprocessingML entries
    const isZip =
      bytesStartWith(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
      bytesStartWith(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
      bytesStartWith(bytes, [0x50, 0x4b, 0x07, 0x08]);
    if (!isZip) {
      return { valid: false, error: 'File content is not a valid .docx archive (invalid ZIP header).' };
    }
    const hasWordContent =
      bytesContainAscii(bytes, 'word/', Math.min(bytes.length, 512 * 1024)) ||
      bytesContainAscii(bytes, '[Content_Types].xml', Math.min(bytes.length, 512 * 1024));
    if (!hasWordContent) {
      return {
        valid: false,
        error: 'ZIP archive does not appear to be a valid Microsoft Word (.docx) document.',
      };
    }
  } else if (typedExt === 'md' || typedExt === 'txt') {
    // Explicitly reject disguised binary payloads such as PDF/ZIP/MZ/PNG renamed to .txt/.md
    if (
      bytesStartWith(bytes, [0x25, 0x50, 0x44, 0x46]) || // %PDF
      bytesStartWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || // PK ZIP
      bytesStartWith(bytes, [0x4d, 0x5a]) || // MZ EXE
      bytesStartWith(bytes, [0x7f, 0x45, 0x4c, 0x46]) || // ELF
      bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47]) // PNG
    ) {
      return { valid: false, error: `Binary file disguised as .${typedExt} was rejected.` };
    }
    if (!isLikelyPlainUtf8Text(bytes)) {
      return { valid: false, error: `File content is not valid UTF-8 plain text for .${typedExt}.` };
    }
  }

  return {
    valid: true,
    extension: typedExt,
    canonicalMimeType: CANONICAL_MIME_BY_EXTENSION[typedExt],
    sanitizedFileName: sanitizeFileName(baseName),
  };
}

export function buildDocumentStoragePath(params: {
  companyId?: string;
  documentGroupId: string;
  versionNumber: number;
  sanitizedFileName: string;
}): string {
  const safeScope = (params.companyId || 'workspace').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'workspace';
  const safeGroup = params.documentGroupId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  const safeVersion = Math.max(1, Math.floor(params.versionNumber));
  const safeName = sanitizeFileName(params.sanitizedFileName);
  return `documents/${safeScope}/${safeGroup}/v${safeVersion}/${safeName}`;
}

export function classifyModuleAccess(moduleType: DocumentModuleType): DocumentAccessClassification {
  switch (moduleType) {
    case 'proposal':
    case 'opportunity':
      return 'Commercial';
    case 'handover':
    case 'client':
      return 'Delivery';
    case 'outreach':
    case 'meeting':
      return 'Restricted';
    default:
      return 'Standard';
  }
}

export function defaultCategoryForModule(moduleType: DocumentModuleType): string {
  switch (moduleType) {
    case 'research':
      return 'Company Research';
    case 'assessment':
      return 'Digital Assessment';
    case 'opportunity':
      return 'Opportunity Assessment';
    case 'proposal':
      return 'Proposal';
    case 'meeting':
    case 'outreach':
      return 'Meeting Notes';
    case 'handover':
      return 'Handover';
    case 'client':
      return 'Project Documentation';
    case 'task':
      return 'Reference Material';
    default:
      return 'Other';
  }
}

/**
 * Mirrors Firestore document read RBAC across all 8 roles.
 */
export function canReadDocument(
  role: UserRole,
  uid: string,
  doc: Pick<CrmDocument, 'associatedEntityType' | 'uploadedBy' | 'archived'>,
  permissions?: PermissionSet
): boolean {
  if (doc.archived && role !== 'Administrator') return false;
  if (role === 'Administrator' || role === 'Management') return true;
  if (doc.uploadedBy === uid) return true;

  switch (doc.associatedEntityType) {
    case 'company':
      return true;
    case 'research':
    case 'assessment':
      return [
        'Business Development Manager',
        'Research Analyst',
        'Technical Lead',
        'Business Development Executive',
      ].includes(role);
    case 'opportunity':
      return (
        ['Business Development Manager', 'Technical Lead', 'Finance'].includes(role) ||
        Boolean(permissions?.viewFinanceAnalytics)
      );
    case 'proposal':
      return [
        'Business Development Manager',
        'Business Development Executive',
        'Technical Lead',
        'Finance',
      ].includes(role);
    case 'outreach':
      return role === 'Business Development Manager';
    case 'meeting':
      return ['Business Development Manager', 'Technical Lead'].includes(role);
    case 'handover':
    case 'client':
      return ['Project Manager', 'Technical Lead', 'Business Development Manager', 'Finance'].includes(role);
    case 'task':
      return role === 'Business Development Manager';
    default:
      return false;
  }
}

/**
 * Mirrors Firestore document create/upload RBAC across all 8 roles.
 */
export function canUploadToModule(role: UserRole, moduleType: DocumentModuleType): boolean {
  if (role === 'Administrator' || role === 'Management') return true;
  switch (moduleType) {
    case 'company':
    case 'task':
      return true;
    case 'research':
    case 'assessment':
      return ['Business Development Manager', 'Research Analyst', 'Technical Lead'].includes(role);
    case 'opportunity':
    case 'outreach':
      return ['Business Development Manager', 'Business Development Executive'].includes(role);
    case 'meeting':
      return ['Business Development Manager', 'Business Development Executive', 'Technical Lead'].includes(role);
    case 'proposal':
      return ['Business Development Manager', 'Finance'].includes(role);
    case 'handover':
      return ['Project Manager', 'Technical Lead'].includes(role);
    case 'client':
      return ['Project Manager', 'Business Development Manager', 'Finance'].includes(role);
    default:
      return false;
  }
}

export function canEditDocument(
  role: UserRole,
  uid: string,
  doc: Pick<CrmDocument, 'associatedEntityType' | 'uploadedBy'>
): boolean {
  if (role === 'Administrator' || role === 'Management') return true;
  if (doc.uploadedBy === uid) return true;
  return canUploadToModule(role, doc.associatedEntityType);
}

export function canDeleteDocument(role: UserRole): boolean {
  return role === 'Administrator';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function parseTagInput(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim().slice(0, 32);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= MAX_TAGS_PER_DOCUMENT) break;
  }
  return out;
}

export interface DocumentFilterOptions {
  query?: string;
  extension?: DocumentExtension | 'all';
  category?: string;
  moduleType?: DocumentModuleType | 'all';
  uploaderId?: string;
  dateFrom?: string;
  dateTo?: string;
  latestOnly?: boolean;
  sortBy?: 'newest' | 'oldest' | 'name';
  companyNameById?: Record<string, string>;
}

export function filterAndSortDocuments(
  docs: CrmDocument[],
  options: DocumentFilterOptions
): CrmDocument[] {
  const q = (options.query || '').trim().toLowerCase();
  const latestOnly = options.latestOnly ?? true;
  const companies = options.companyNameById || {};

  const filtered = docs.filter((d) => {
    if (d.archived) return false;
    if (latestOnly && !d.isLatest) return false;
    if (options.extension && options.extension !== 'all' && d.fileExtension !== options.extension) {
      return false;
    }
    if (options.category && options.category !== 'all' && d.category !== options.category) {
      return false;
    }
    if (options.moduleType && options.moduleType !== 'all') {
      const matchesPrimary = d.associatedEntityType === options.moduleType;
      const matchesSecondary = (d.associations || []).some((a) => a.entityType === options.moduleType);
      if (!matchesPrimary && !matchesSecondary) return false;
    }
    if (options.uploaderId && options.uploaderId !== 'all' && d.uploadedBy !== options.uploaderId) {
      return false;
    }
    const day = (d.uploadedAt || d.createdAt || '').slice(0, 10);
    if (options.dateFrom && day && day < options.dateFrom) return false;
    if (options.dateTo && day && day > options.dateTo) return false;
    if (q) {
      const companyName = d.companyId ? (companies[d.companyId] || '').toLowerCase() : '';
      const hay = [
        d.fileName,
        d.originalFileName,
        d.category,
        d.description,
        d.associatedEntityLabel,
        d.uploadedByName,
        companyName,
        ...(d.tags || []),
        d.extractedText || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sortBy = options.sortBy || 'newest';
  return [...filtered].sort((a, b) => {
    if (sortBy === 'name') return a.fileName.localeCompare(b.fileName);
    const aMs = Date.parse(a.uploadedAt || a.createdAt || '') || 0;
    const bMs = Date.parse(b.uploadedAt || b.createdAt || '') || 0;
    return sortBy === 'oldest' ? aMs - bMs : bMs - aMs;
  });
}

export function getDocumentVersions(docs: CrmDocument[], documentGroupId: string): CrmDocument[] {
  return docs
    .filter((d) => d.documentGroupId === documentGroupId && !d.archived)
    .sort((a, b) => b.versionNumber - a.versionNumber);
}

/**
 * Lightweight, safe client-side plain-text extractor for PDF files.
 * Extracts literal parenthesized strings inside uncompressed text streams.
 * Always leaves the original PDF untouched; falls back honestly when streams are compressed.
 */
export function extractBasicPdfText(bytes: Uint8Array): string {
  const decoder = new TextDecoder('latin1');
  const raw = decoder.decode(bytes.subarray(0, Math.min(bytes.length, 2 * 1024 * 1024)));
  const matches: string[] = [];
  const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let m: RegExpExecArray | null;
  let totalLen = 0;
  while ((m = tjRegex.exec(raw)) !== null && totalLen < MAX_EXTRACTED_TEXT_LENGTH) {
    const cleaned = m[1]
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, ' ')
      .replace(/\\t/g, ' ')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\')
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .trim();
    if (cleaned.length >= 2) {
      matches.push(cleaned);
      totalLen += cleaned.length + 1;
    }
  }
  return matches.join(' ').replace(/\s{2,}/g, ' ').trim().slice(0, MAX_EXTRACTED_TEXT_LENGTH);
}

/**
 * Validates that a link URL found inside Markdown or DOCX content uses a safe scheme.
 */
export function isSafeDocumentLink(url: string | undefined | null): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (trimmed.startsWith('#')) return true;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('mailto:')) {
    return true;
  }
  return false;
}

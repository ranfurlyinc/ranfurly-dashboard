import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_DOCUMENT_CATEGORIES,
  buildDocumentStoragePath,
  canDeleteDocument,
  canReadDocument,
  canUploadToModule,
  filterAndSortDocuments,
  getDocumentVersions,
  isSafeDocumentLink,
  parseTagInput,
  sanitizeFileName,
  validateDocumentFile,
} from './documents';
import type { CrmDocument } from '../types/crm';

const enc = new TextEncoder();

describe('document file validation', () => {
  it('accepts valid PDF with %PDF- header', () => {
    const bytes = enc.encode('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n');
    const res = validateDocumentFile({
      name: 'Client Report.pdf',
      mimeType: 'application/pdf',
      size: bytes.length,
      bytes,
    });
    assert.equal(res.valid, true);
    assert.equal(res.extension, 'pdf');
    assert.equal(res.canonicalMimeType, 'application/pdf');
    assert.equal(res.sanitizedFileName, 'Client_Report.pdf');
  });

  it('rejects PDF disguised with invalid header', () => {
    const bytes = enc.encode('<html><script>alert(1)</script></html>');
    const res = validateDocumentFile({
      name: 'fake.pdf',
      mimeType: 'application/pdf',
      size: bytes.length,
      bytes,
    });
    assert.equal(res.valid, false);
  });

  it('accepts valid DOCX zip signature containing word/ entry', () => {
    const header = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
    const body = enc.encode('word/document.xml <w:document/>');
    const bytes = new Uint8Array(header.length + body.length);
    bytes.set(header, 0);
    bytes.set(body, header.length);
    const res = validateDocumentFile({
      name: 'Proposal v2.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: bytes.length,
      bytes,
    });
    assert.equal(res.valid, true);
    assert.equal(res.extension, 'docx');
  });

  it('rejects arbitrary ZIP disguised as DOCX', () => {
    const header = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
    const body = enc.encode('random/payload.bin');
    const bytes = new Uint8Array(header.length + body.length);
    bytes.set(header, 0);
    bytes.set(body, header.length);
    const res = validateDocumentFile({
      name: 'archive.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: bytes.length,
      bytes,
    });
    assert.equal(res.valid, false);
  });

  it('accepts valid UTF-8 Markdown and TXT files', () => {
    const mdBytes = enc.encode('# Scope of Work\n\n- Deliverable A\n- Deliverable B\n');
    assert.equal(
      validateDocumentFile({ name: 'scope.md', mimeType: 'text/markdown', size: mdBytes.length, bytes: mdBytes }).valid,
      true
    );
    const txtBytes = enc.encode('Meeting summary from discovery call.');
    assert.equal(
      validateDocumentFile({ name: 'notes.txt', mimeType: 'text/plain', size: txtBytes.length, bytes: txtBytes }).valid,
      true
    );
  });

  it('rejects executable or binary payloads disguised as .txt/.md', () => {
    const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    assert.equal(
      validateDocumentFile({ name: 'readme.txt', mimeType: 'text/plain', size: exe.length, bytes: exe }).valid,
      false
    );
    const pdfAsMd = enc.encode('%PDF-1.4\nhello');
    assert.equal(
      validateDocumentFile({ name: 'doc.md', mimeType: 'text/markdown', size: pdfAsMd.length, bytes: pdfAsMd }).valid,
      false
    );
  });

  it('rejects unsupported extensions, dangerous double extensions, empty and oversized files', () => {
    const bytes = enc.encode('hello world');
    assert.equal(
      validateDocumentFile({ name: 'script.html', mimeType: 'text/html', size: bytes.length, bytes }).valid,
      false
    );
    assert.equal(
      validateDocumentFile({ name: 'evil.exe.txt', mimeType: 'text/plain', size: bytes.length, bytes }).valid,
      false
    );
    assert.equal(
      validateDocumentFile({ name: 'empty.txt', mimeType: 'text/plain', size: 0, bytes: new Uint8Array() }).valid,
      false
    );
    assert.equal(
      validateDocumentFile({
        name: 'huge.txt',
        mimeType: 'text/plain',
        size: 30 * 1024 * 1024,
        bytes,
      }).valid,
      false
    );
  });
});

describe('document paths, sanitization, and categories', () => {
  it('sanitizes filenames and builds deterministic non-public storage paths', () => {
    assert.equal(sanitizeFileName('../../etc/My Report (Final).PDF'), 'My_Report_Final.pdf');
    assert.equal(
      buildDocumentStoragePath({
        companyId: 'co-123',
        documentGroupId: 'grp-abc',
        versionNumber: 3,
        sanitizedFileName: 'Scope v3.pdf',
      }),
      'documents/co-123/grp-abc/v3/Scope_v3.pdf'
    );
  });

  it('includes all 16 required initial categories', () => {
    assert.equal(INITIAL_DOCUMENT_CATEGORIES.length, 16);
    assert.ok(INITIAL_DOCUMENT_CATEGORIES.includes('Company Research'));
    assert.ok(INITIAL_DOCUMENT_CATEGORIES.includes('Contract / Agreement'));
    assert.ok(INITIAL_DOCUMENT_CATEGORIES.includes('Handover'));
    assert.ok(INITIAL_DOCUMENT_CATEGORIES.includes('Other'));
  });

  it('deduplicates and caps tags', () => {
    const tags = parseTagInput('alpha, ALPHA, beta, , gamma, d, e, f, g, h, i, j, k, l');
    assert.equal(tags.length, 10);
    assert.equal(tags[0], 'alpha');
    assert.equal(tags[1], 'beta');
  });

  it('validates safe document URLs', () => {
    assert.equal(isSafeDocumentLink('https://ranfurly.us'), true);
    assert.equal(isSafeDocumentLink('mailto:team@ranfurly.us'), true);
    assert.equal(isSafeDocumentLink('javascript:alert(1)'), false);
    assert.equal(isSafeDocumentLink('data:text/html,<script>'), false);
  });
});

describe('document RBAC and version/search helpers', () => {
  const sampleDocs: CrmDocument[] = [
    {
      id: 'd1',
      documentGroupId: 'g1',
      fileName: 'Acme_Proposal_v1.pdf',
      originalFileName: 'Acme Proposal v1.pdf',
      fileExtension: 'pdf',
      mimeType: 'application/pdf',
      fileSize: 10240,
      storagePath: 'documents/co-1/g1/v1/Acme_Proposal_v1.pdf',
      category: 'Proposal',
      description: 'Initial commercial proposal',
      tags: ['enterprise'],
      uploadedBy: 'u1',
      uploadedByName: 'Alice',
      uploadedAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
      versionNumber: 1,
      isLatest: false,
      associatedEntityType: 'proposal',
      associatedEntityId: 'p1',
      associatedEntityLabel: 'PR-101',
      companyId: 'co-1',
      associations: [{ entityType: 'proposal', entityId: 'p1', entityLabel: 'PR-101', companyId: 'co-1' }],
      accessClassification: 'Commercial',
      processingStatus: 'Completed',
      extractedText: 'Cloud modernization budget 120k',
      archived: false,
      createdBy: 'u1',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'd2',
      documentGroupId: 'g1',
      fileName: 'Acme_Proposal_v2.pdf',
      originalFileName: 'Acme Proposal v2.pdf',
      fileExtension: 'pdf',
      mimeType: 'application/pdf',
      fileSize: 12000,
      storagePath: 'documents/co-1/g1/v2/Acme_Proposal_v2.pdf',
      category: 'Proposal Revision',
      description: 'Revised scope after discovery',
      tags: ['final'],
      uploadedBy: 'u2',
      uploadedByName: 'Bob',
      uploadedAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
      versionNumber: 2,
      parentDocumentId: 'd1',
      isLatest: true,
      associatedEntityType: 'proposal',
      associatedEntityId: 'p1',
      associatedEntityLabel: 'PR-101',
      companyId: 'co-1',
      associations: [{ entityType: 'proposal', entityId: 'p1', entityLabel: 'PR-101', companyId: 'co-1' }],
      accessClassification: 'Commercial',
      processingStatus: 'Completed',
      extractedText: 'Kubernetes migration phase one timeline',
      archived: false,
      createdBy: 'u2',
      createdAt: '2026-12-10T10:00:00.000Z',
    },
  ];

  it('enforces module-aligned RBAC for reading, uploading, and deleting', () => {
    assert.equal(canReadDocument('Research Analyst', 'u3', sampleDocs[1]), false);
    assert.equal(canReadDocument('Finance', 'u3', sampleDocs[1]), true);
    assert.equal(canReadDocument('Administrator', 'u3', sampleDocs[1]), true);
    assert.equal(canUploadToModule('Research Analyst', 'research'), true);
    assert.equal(canUploadToModule('Research Analyst', 'proposal'), false);
    assert.equal(canDeleteDocument('Administrator'), true);
    assert.equal(canDeleteDocument('Management'), false);
  });

  it('filters by extracted content and company name, and groups versions descending', () => {
    const hits = filterAndSortDocuments(sampleDocs, {
      query: 'kubernetes',
      latestOnly: true,
      companyNameById: { 'co-1': 'Acme Corp' },
    });
    assert.equal(hits.length, 1);
    assert.equal(hits[0].id, 'd2');

    const companyHits = filterAndSortDocuments(sampleDocs, {
      query: 'acme corp',
      latestOnly: false,
      sortBy: 'oldest',
      companyNameById: { 'co-1': 'Acme Corp' },
    });
    assert.equal(companyHits.length, 2);
    assert.equal(companyHits[0].id, 'd1');

    const versions = getDocumentVersions(sampleDocs, 'g1');
    assert.deepEqual(versions.map((v) => v.versionNumber), [2, 1]);
  });
});

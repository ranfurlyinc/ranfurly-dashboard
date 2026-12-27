import mammoth from 'mammoth';
import type { DocumentExtension } from '../types/crm';
import { MAX_EXTRACTED_TEXT_LENGTH, extractBasicPdfText } from './documents';

export interface ExtractionResult {
  status: 'Completed' | 'Failed';
  text: string;
  error?: string;
}

/**
 * Extracts searchable plain text from an uploaded document buffer without altering
 * the original binary file.
 */
export async function extractDocumentText(
  extension: DocumentExtension,
  bytes: Uint8Array
): Promise<ExtractionResult> {
  try {
    if (extension === 'md' || extension === 'txt') {
      const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      return {
        status: 'Completed',
        text: decoded.trim().slice(0, MAX_EXTRACTED_TEXT_LENGTH),
      };
    }

    if (extension === 'docx') {
      const arrayBuffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer;
      const result = await mammoth.extractRawText({ arrayBuffer });
      const text = (result.value || '').trim().slice(0, MAX_EXTRACTED_TEXT_LENGTH);
      return {
        status: 'Completed',
        text,
      };
    }

    if (extension === 'pdf') {
      const text = extractBasicPdfText(bytes);
      if (!text) {
        return {
          status: 'Completed',
          text: '',
          error: 'No embedded plain text could be extracted (scanned or compressed PDF). Original file preserved for preview and download.',
        };
      }
      return { status: 'Completed', text };
    }

    return {
      status: 'Failed',
      text: '',
      error: 'Unsupported format for text extraction.',
    };
  } catch (err) {
    return {
      status: 'Failed',
      text: '',
      error: err instanceof Error ? err.message.slice(0, 300) : 'Text extraction failed.',
    };
  }
}

/**
 * Converts a DOCX ArrayBuffer into clean HTML for safe React-parsed preview rendering
 * (never injected directly with dangerouslySetInnerHTML).
 */
export async function convertDocxToHtml(bytes: Uint8Array): Promise<string> {
  const arrayBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const result = await mammoth.convertToHtml({ arrayBuffer });
  return result.value || '';
}

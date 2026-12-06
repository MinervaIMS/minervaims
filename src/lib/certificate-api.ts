import type { Session } from '@supabase/supabase-js';
import { invokeFunction } from '@/lib/errors';

// =====================================================================
// The verified certificate of membership (edge function
// `membership-certificate`). A member downloads a PDF of the role they
// hold this semester, signed by the Board in office; anybody can confirm
// a certificate number on minervaims.org/verify.
// =====================================================================

export interface CertificateSummary {
  code: string;
  holder_name: string;
  role_label: string;
  semester_label: string;
  issued_at: string;
}

export interface CertificateStatus {
  eligible: boolean;
  /** Why not, in a sentence, when not eligible. */
  reason: string | null;
  semester_label: string;
  role_label: string | null;
  /** This semester's certificate for the current role, if already issued. */
  certificate: CertificateSummary | null;
  /** The Board withdrew this role and semester's certificate. */
  withdrawn?: boolean;
  /** 'alumni': a former member's certificate of the last semester they served. */
  holder_status?: 'member' | 'alumni';
}

// ── The register (Settings, Certificates) ───────────────────────────────
export type RegisterStatus = 'valid' | 'withdrawn' | 'expelled' | 'left';

export interface RegisterEntry {
  id: string;
  code: string;
  holder_name: string;
  role_label: string;
  semester_key: string;
  semester_label: string;
  issued_at: string;
  status: RegisterStatus;
  withdrawn_at: string | null;
  withdrawn_reason: string | null;
  /** Step 121: the holder is expelled, so a withdrawn certificate is never restored. */
  holder_expelled?: boolean;
  withdrawn_by: string | null;
  /** 'alumni' for a former member's certificate. */
  holder_status?: 'member' | 'alumni';
  /** Why a certificate whose holder left the register is no longer valid. */
  left_reason?: string | null;
}

export async function certificateRegister(session: Session | null): Promise<{ certificates: RegisterEntry[]; can_manage: boolean }> {
  const res = await invokeFunction<{ certificates: RegisterEntry[]; can_manage: boolean }>(
    'membership-certificate', { body: { action: 'register' }, session },
  );
  return { certificates: res?.certificates ?? [], can_manage: !!res?.can_manage };
}

export function withdrawCertificate(session: Session | null, id: string, reason: string) {
  return invokeFunction('membership-certificate', { body: { action: 'withdraw', id, reason }, session });
}

export function restoreCertificate(session: Session | null, id: string) {
  return invokeFunction('membership-certificate', { body: { action: 'restore', id }, session });
}

export interface CertificateCheck {
  found: boolean;
  valid?: boolean;
  reason?: 'format' | 'unknown';
  code?: string;
  holder_name?: string;
  role_label?: string;
  semester_label?: string;
  issued_at?: string;
}

export function certificateStatus(session: Session | null): Promise<CertificateStatus> {
  return invokeFunction<CertificateStatus>('membership-certificate', { body: { action: 'status' }, session });
}

function pdfBlob(base64: string): Blob {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: 'application/pdf' });
}

/** The certificate as its holder downloads it, for the register's preview. */
export async function previewCertificate(session: Session | null, id: string): Promise<{ blob: Blob; fileName: string }> {
  const res = await invokeFunction<{ file_name: string; pdf: string }>(
    'membership-certificate', { body: { action: 'preview', id }, session },
  );
  return { blob: pdfBlob(res.pdf), fileName: res.file_name };
}

/**
 * Step 120: the reader's own certificate as a PDF to draw on the page (a
 * read: it issues nothing). An issued certificate as it downloads; before
 * the first download, as it will be, its number to come.
 */
export async function ownCertificatePreview(session: Session | null): Promise<ArrayBuffer> {
  const res = await invokeFunction<{ pdf: string; issued: boolean }>(
    'membership-certificate', { body: { action: 'own-preview' }, session },
  );
  const bin = atob(res.pdf);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/** Asks for the PDF and saves it. Returns what was certified. */
export async function downloadCertificate(session: Session | null): Promise<CertificateSummary> {
  const res = await invokeFunction<{ certificate: CertificateSummary; file_name: string; pdf: string }>(
    'membership-certificate', { body: { action: 'issue' }, session },
  );
  const bin = atob(res.pdf);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = res.file_name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return res.certificate;
}

export function verifyCertificate(code: string): Promise<CertificateCheck> {
  return invokeFunction<CertificateCheck>('membership-certificate', { body: { action: 'verify', code } });
}

/** The public page for a certificate number. */
export const verifyPath = (code: string) => `/verify/${encodeURIComponent(code)}`;

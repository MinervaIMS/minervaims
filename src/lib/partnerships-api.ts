// =====================================================================
// partnerships-api: the partners on /partnerships (Step 105; Step 114).
// ---------------------------------------------------------------------
// Two kinds of partner, in the order the Board sets (Step 114):
//
//   company       a company whose services support the members' studies
//                 and careers; it may give members a discount code,
//                 which is never on the website (memberBenefits, for
//                 current members only, in My Profile > Membership)
//   association   another student association the Society collaborates
//                 with, shown with the joint reports and events
//
// Visitors read the published partners through public_partnerships(),
// which carries no code. The workspace, Website > Partnerships, reads and
// writes through the admin-partnerships function, which checks the access
// matrix and records every change.
// =====================================================================

import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { invokeFunction } from '@/lib/errors';

export type PartnerCategory = 'company' | 'association';

/** The two kinds, as the website and the workspace name them. */
export const PARTNER_CATEGORIES: { key: PartnerCategory; label: string; plural: string }[] = [
  { key: 'company', label: 'Partner company', plural: 'Partner companies' },
  { key: 'association', label: 'Student association', plural: 'Student associations' },
];

export const categoryLabel = (c: PartnerCategory | null | undefined) =>
  PARTNER_CATEGORIES.find((x) => x.key === c)?.label ?? 'Partner company';

export interface Partner {
  id: string;
  name: string;
  /** Step 114: a partner company or a student association. */
  category: PartnerCategory;
  /** What the agreement covers, in a sentence or two. */
  summary: string | null;
  url: string | null;
  logo_url: string | null;
  display_order: number;
  published: boolean;
  updated_at?: string;
  /** A company's code for members, and how to use it (workspace only). */
  benefit?: { code: string | null; details: string | null } | null;
  /** An association's joint reports and events, by id (workspace only). */
  links?: { reports: string[]; events: string[] };
}

export interface PartnerInput {
  id?: string;
  name: string;
  category?: PartnerCategory;
  summary?: string | null;
  url?: string | null;
  logo_url?: string | null;
  published?: boolean;
  benefit?: { code: string | null; details: string | null } | null;
  links?: { reports: string[]; events: string[] };
}

/** A published report or a website event an association can be linked to. */
export interface LinkChoice { id: string; title: string; date: string | null }
export interface LinkChoices { reports: LinkChoice[]; events: LinkChoice[] }

/** A partner as the website shows it: no code, and only what the website may show. */
export interface PublicPartner {
  id: string;
  name: string;
  category: PartnerCategory;
  summary: string | null;
  url: string | null;
  logo_url: string | null;
  display_order: number;
  reports: { title: string; slug: string; date: string | null }[];
  events: { title: string; date: string | null }[];
}

/** A company's benefit, as a member reads it. */
export interface MemberBenefit {
  id: string;
  name: string;
  summary: string | null;
  url: string | null;
  logo_url: string | null;
  code: string | null;
  details: string | null;
  /** Step 116: the reader has scratched this code (and it has not changed since). */
  revealed?: boolean;
}


const rpc = (fn: string) => (supabase.rpc as unknown as (f: string) => Promise<{ data: unknown; error: unknown }>)(fn);

const asList = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** The published partners, for the public page; empty when they cannot be read. */
export async function listPublishedPartners(): Promise<PublicPartner[]> {
  try {
    const { data, error } = await rpc('public_partnerships');
    if (error) return [];
    return asList<PublicPartner>(data).map((p) => ({
      ...p,
      category: p.category === 'association' ? 'association' : 'company',
      reports: asList(p.reports),
      events: asList(p.events),
    }));
  } catch {
    return [];
  }
}

/** The partner companies' codes, for the member reading them; empty for anybody else. */
export async function listMemberBenefits(): Promise<MemberBenefit[]> {
  try {
    const { data, error } = await rpc('member_benefits');
    if (error) return [];
    return asList<MemberBenefit>(data);
  } catch {
    return [];
  }
}

/**
 * Step 116: the member has scratched a code, remembered for them on every
 * device. Written by reveal_member_benefit (the same people as
 * member_benefits(), and only when something changes); false when it
 * could not be saved, and the code stays revealed on this page anyway.
 */
export async function revealMemberBenefit(partnerId: string): Promise<boolean> {
  try {
    const { data, error } = await (supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> })
      .rpc('reveal_member_benefit', { p_partner_id: partnerId });
    return !error && data === true;
  } catch {
    return false;
  }
}

/** Where a joint event is read on the website: the Events page, found by its title. */
export const partnerEventPath = (title: string) => `/events?q=${encodeURIComponent(title)}`;

const call = <T>(session: Session | null, body: Record<string, unknown>) =>
  invokeFunction<T>('admin-partnerships', { body, session });

export async function listAllPartners(session: Session | null): Promise<{ partners: Partner[]; choices: LinkChoices }> {
  const r = await call<{ partnerships: Partner[]; choices?: LinkChoices }>(session, { action: 'list' });
  return {
    partners: (r.partnerships || []).map((p) => ({ ...p, category: p.category === 'association' ? 'association' : 'company' })),
    choices: { reports: r.choices?.reports ?? [], events: r.choices?.events ?? [] },
  };
}

export function savePartner(session: Session | null, partner: PartnerInput) {
  return call<{ success: true; id: string }>(session, { action: 'save', partner });
}

export function deletePartner(session: Session | null, id: string) {
  return call<{ success: true }>(session, { action: 'delete', id });
}

export function reorderPartners(session: Session | null, ids: string[]) {
  return call<{ success: true }>(session, { action: 'reorder', ids });
}

/** Puts a logo in storage through a one-time link and returns its public address. */
export async function uploadPartnerLogo(session: Session | null, file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) throw new Error('A logo must be a PNG, JPEG, WebP or SVG image.');
  if (file.size > 2 * 1024 * 1024) throw new Error('A logo must be under 2 MB.');
  const link = await call<{ bucket: string; path: string; token: string; public_url: string }>(session, { action: 'logo-upload-url', content_type: file.type });
  const { error } = await supabase.storage.from(link.bucket).uploadToSignedUrl(link.path, link.token, file, { contentType: file.type });
  if (error) throw new Error('The logo did not upload. Please try again.');
  return link.public_url;
}

// =====================================================================
// security-notice.ts: a role or Role Permissions change, told (Step 128).
// ---------------------------------------------------------------------
// Each change is kept in public.security_notices; one summary goes to the
// President, the Vice President and the association account an hour
// after the first change not yet reported, listing every change since
// (public.process_security_digest, every five minutes). The President
// asked for a summary, never an email per change.
//
// Role Permissions changes are recorded by the database itself
// (role_access_apply); the functions that change a role call this.
// A notice that cannot be written never stops the change it describes.
// =====================================================================

type Client = { rpc: (fn: string, args: Record<string, unknown>) => unknown };

/** A role's name as people read it. */
export function roleLabel(role: string | null | undefined): string {
  const r = String(role ?? '').trim();
  if (!r) return 'no role';
  const special: Record<string, string> = {
    head_of_asset_management: 'Head of Asset Management',
    head_of_media: 'Head of Media & Communication',
    media_analyst: 'Media & Communication Analyst',
    vice_president: 'Vice President',
    alumni: 'Alumni',
    admin: 'Association account',
  };
  if (special[r]) return special[r];
  return r.split('_').map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w === 'of' ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
}

export async function securityNotice(
  supabase: Client,
  kind: 'role' | 'permissions',
  actor: { id: string | null; name: string | null },
  summary: string,
): Promise<void> {
  try {
    const { error } = (await supabase.rpc('security_notice_add', {
      p_kind: kind, p_actor: actor.id, p_actor_name: actor.name, p_summary: summary.slice(0, 400),
    })) as { error: unknown };
    if (error) console.error('security_notice_add failed:', error);
  } catch (e) {
    console.error('security_notice_add failed:', e);
  }
}

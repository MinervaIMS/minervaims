// =====================================================================
// display-name.ts: the name printed as the author of what a person writes.
// ---------------------------------------------------------------------
// A candidate note, a library item, a calendar entry, a recruiting call,
// an event's "added by", a declaration's countersignature: each prints
// who wrote it. Step 128: the name is the member register's (first name
// and surname), then the name the account was made with, then the
// address. The account's own name is no longer writable from the
// browser, so nobody can sign a note with another person's name.
// =====================================================================

type Client = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function actorName(
  supabase: Client,
  user: { id: string; email?: string | null },
  fallback = '',
): Promise<string> {
  try {
    const { data: m } = await supabase.from('members')
      .select('first_name, surname').eq('user_id', user.id).limit(1).maybeSingle();
    const register = [m?.first_name, m?.surname].map((x: unknown) => String(x ?? '').trim()).filter(Boolean).join(' ');
    if (register) return register;
  } catch { /* the next source answers */ }
  try {
    const { data: p } = await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle();
    const profile = String(p?.full_name ?? '').trim();
    if (profile) return profile;
  } catch { /* the address answers */ }
  return user.email || fallback;
}

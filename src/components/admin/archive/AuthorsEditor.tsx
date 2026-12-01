import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Building2, Link2, Plus, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { AUTHORS_MAX, AUTHOR_AFFILIATION_MAX, type ReportAuthor } from '@/lib/report-meta';
import { listPeople, type PersonOption } from '@/lib/archive-api';
import { alumniCallPrefill } from '@/lib/alumni-aod-api';
import { PREFILLED_FIELD, PrefilledTag, prefilledNoteId, usePrefilled } from '@/components/admin/kit/Prefilled';

// =====================================================================
// A report's authors, in the order printed on its cover (Step 93).
// ---------------------------------------------------------------------
// Each author is a name and a role. Picked from the list, the author is
// linked to their Members or Alumni entry, and the report page links to
// it; typed by hand, the name is printed as it is. Only names and roles
// are kept: never an email or a phone number, even when the cover has
// them.
//
// Step 108: an author picked from the list comes with a role, unless one
// was typed first: a member with the position they hold today, an alumnus
// with the role they held at Minerva (from the roster history, for the
// roles that may read it). The role says "From the records" until it is
// changed, and it can always be changed for this report.
//
// Step 115: an author from another society (a report written with another
// association) is added under "From another society": a name, a role and
// their society, which starts as the society the report is written with.
// Such an author is marked `external` and is never linked to, or matched
// by name with, one of Minerva's people (report-meta.ts, public_reports).
// =====================================================================

interface Props {
  value: ReportAuthor[];
  onChange: (next: ReportAuthor[]) => void;
  /** Step 115: the society the report is written with, offered as an outside author's society. */
  collaboration?: string | null;
}

type Mode = 'minerva' | 'outside';

export function AuthorsEditor({ value, onChange, collaboration }: Props) {
  const [people, setPeople] = useState<PersonOption[]>([]);
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [mode, setMode] = useState<Mode>('minerva');
  const [society, setSociety] = useState('');
  const societyDefault = (collaboration ?? '').trim();
  const filled = usePrefilled();
  const keyOf = (name: string) => name.trim().toLowerCase();
  // The list as it is now, for a role that arrives after the pick.
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => { listPeople().then(setPeople).catch(() => setPeople([])); }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return people.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8);
  }, [people, query]);

  const full = value.length >= AUTHORS_MAX;
  const add = (a: ReportAuthor) => {
    if (full || value.some((x) => x.name.toLowerCase() === a.name.toLowerCase())) return;
    onChange([...value, a]);
    setQuery('');
    setRole('');
    setSociety('');
  };
  // Step 115: an author from another society, never linked to anybody here.
  const addOutside = () => {
    const name = query.trim();
    if (!name) return;
    const aff = (society.trim() || societyDefault).slice(0, AUTHOR_AFFILIATION_MAX);
    add({ name, role: role.trim() || null, external: true, ...(aff ? { affiliation: aff } : {}) });
  };
  // A person from the list: the role typed beside the name, else the one
  // the records give, marked as such.
  const pick = (p: PersonOption) => {
    if (full || value.some((x) => keyOf(x.name) === keyOf(p.name))) return;
    const typed = role.trim();
    const fromRecords = typed ? '' : (p.role ?? '').trim();
    add({ name: p.name, role: typed || fromRecords || null, ...(p.kind === 'member' ? { member_id: p.id } : { alumni_id: p.id }) });
    if (fromRecords) filled.mark([keyOf(p.name)]);
    if (typed || fromRecords || p.kind !== 'alumni') return;
    alumniCallPrefill([p.id]).then((rows) => {
      const was = (rows.find((r) => r.alumni_id === p.id)?.role_label ?? '').trim();
      if (!was) return;
      const cur = latest.current;
      const i = cur.findIndex((x) => x.alumni_id === p.id);
      if (i < 0 || (cur[i].role ?? '').trim()) return;
      onChange(cur.map((x, j) => (j === i ? { ...x, role: was } : x)));
      filled.mark([keyOf(p.name)]);
    }).catch(() => undefined);
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...value];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x);
    onChange(next);
  };
  const linkedLabel = (a: ReportAuthor) => (a.external ? null : a.member_id ? 'Members' : a.alumni_id ? 'Alumni' : null);
  const setAt = (i: number, patch: Partial<ReportAuthor>) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <ol className="space-y-2">
          {value.map((a, i) => (
            <li key={`${a.name}-${i}`} className="flex items-center gap-2 border border-separator px-2 py-1.5">
              <div className="flex-1 min-w-0">
                <p className="font-body text-sm truncate">
                  {a.name}
                  {linkedLabel(a) && (
                    <span className="ml-2 inline-flex items-center gap-1 text-xs text-primary" title={`Linked to the ${linkedLabel(a)} page`}>
                      <Link2 className="h-3 w-3" aria-hidden="true" />{linkedLabel(a)}
                    </span>
                  )}
                  {a.external && (
                    <span className="ml-2 inline-flex items-center gap-1 text-xs text-muted-foreground" data-outside-author>
                      <Building2 className="h-3 w-3" aria-hidden="true" />Another society
                    </span>
                  )}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Input
                    id={`author-role-${i}`}
                    value={a.role ?? ''}
                    onChange={(e) => { filled.release(keyOf(a.name)); onChange(value.map((x, j) => (j === i ? { ...x, role: e.target.value } : x))); }}
                    placeholder="Role on the cover, e.g. Lead Analyst"
                    className={`h-8 min-w-[10rem] flex-1 text-xs ${filled.has(keyOf(a.name)) ? PREFILLED_FIELD : ''}`}
                    aria-label={`Role of ${a.name}`}
                    aria-describedby={filled.has(keyOf(a.name)) ? prefilledNoteId(`author-role-${i}`) : undefined}
                  />
                  {filled.has(keyOf(a.name)) && <PrefilledTag fieldId={`author-role-${i}`} className="shrink-0" />}
                  {a.external && (
                    <Input
                      value={a.affiliation ?? ''}
                      onChange={(e) => setAt(i, { affiliation: e.target.value })}
                      placeholder="Their society"
                      maxLength={AUTHOR_AFFILIATION_MAX}
                      className="h-8 min-w-[10rem] flex-1 text-xs"
                      aria-label={`Society of ${a.name}`}
                    />
                  )}
                </div>
              </div>
              <div className="flex flex-col">
                <button type="button" className="p-1 disabled:opacity-30" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${a.name} up`}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button type="button" className="p-1 disabled:opacity-30" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label={`Move ${a.name} down`}>
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
              <button type="button" className="p-1 text-muted-foreground hover:text-destructive" onClick={() => { filled.release(keyOf(a.name)); onChange(value.filter((_, j) => j !== i)); }} aria-label={`Remove ${a.name}`}>
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ol>
      )}
      {!full && (
        <div className="space-y-2">
          {/* Step 115: who the next author is. */}
          <div className="inline-flex rounded-md border border-separator p-0.5" role="group" aria-label="Where the next author comes from">
            {([['minerva', 'From Minerva'], ['outside', 'From another society']] as [Mode, string][]).map(([m, label]) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`rounded px-3 py-1.5 font-body text-sm transition-colors max-lg:min-h-11 ${mode === m ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === 'minerva' ? (
            <>
              <div className="flex gap-2">
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name: search Members and Alumni, or type it" aria-label="Author's name" />
                <Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role" className="max-w-[10rem]" aria-label="Author's role" />
              </div>
              {matches.length > 0 && (
                <ul className="border border-separator divide-y divide-separator max-h-48 overflow-y-auto">
                  {matches.map((p) => (
                    <li key={`${p.kind}-${p.id}`}>
                      <button
                        type="button"
                        className="w-full text-left px-3 py-2 hover:bg-muted font-body text-sm"
                        onClick={() => pick(p)}
                      >
                        {p.name} <span className="text-xs text-muted-foreground">· {p.detail}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {query.trim().length > 1 && (
                <Button type="button" variant="outline" size="sm" className="font-body" onClick={() => add({ name: query.trim(), role: role.trim() || null })}>
                  <Plus className="h-4 w-4 mr-1" />Add "{query.trim()}" by name, without a link
                </Button>
              )}
            </>
          ) : (
            <div className="space-y-2" data-outside-author-form>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Full name, as on the cover" aria-label="Outside author's name" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOutside(); } }} />
                <Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role" aria-label="Outside author's role" />
              </div>
              <Input
                value={society}
                onChange={(e) => setSociety(e.target.value)}
                placeholder={societyDefault || 'Their society, e.g. the partner association'}
                maxLength={AUTHOR_AFFILIATION_MAX}
                aria-label="Outside author's society"
              />
              <Button type="button" size="sm" className="font-body" disabled={!query.trim()} onClick={addOutside}>
                <Plus className="h-4 w-4 mr-1" />Add author from another society
              </Button>
            </div>
          )}
        </div>
      )}
      <p className="font-body text-xs text-muted-foreground">
        In the order of the cover. Picked from the list, an author is linked to their entry on the website and comes with the role on file, which you can change. An author from another society is listed with their society and never linked to anybody at Minerva. Names, roles and societies only.
      </p>
    </div>
  );
}

export default AuthorsEditor;

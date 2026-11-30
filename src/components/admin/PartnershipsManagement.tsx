import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, ImagePlus, Loader2, Lock, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useAccess } from '@/hooks/useAccess';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { MoreMenu, type MoreAction } from '@/components/admin/kit/MoreMenu';
import { useConfirm } from '@/components/admin/kit/ConfirmDialog';
import { RecordCard, RecordList } from '@/components/admin/kit/RecordCard';
import { REGISTER_FIRST_COLUMN, REGISTER_HEAD, RegisterFrame } from '@/components/admin/kit/Register';
import { Segmented } from '@/components/admin/career/gpa/shared';
import {
  PARTNER_CATEGORIES, deletePartner, listAllPartners, reorderPartners, savePartner, uploadPartnerLogo,
  type LinkChoice, type LinkChoices, type Partner, type PartnerCategory,
} from '@/lib/partnerships-api';

// =====================================================================
// Website > Partnerships (Step 105; two kinds since Step 114).
// ---------------------------------------------------------------------
// The partners shown on /partnerships, in two groups:
//
//   Partner companies     companies whose services support the members;
//                         each may carry a discount code and how to use
//                         it, FOR MEMBERS ONLY: never on the website,
//                         read by current members in My Profile >
//                         Membership ("Member exclusive benefits")
//   Student associations  the associations the Society collaborates
//                         with, each with the published reports written
//                         together and the website's events organised
//                         together, linked from the page
//
// Each has a name, a sentence on what the agreement covers, a link and a
// logo; it can be hidden without being removed, and the order here is the
// order on the page. Built with the Step 98 kit (kit/AGENTS.md): a card
// per partner on a phone, a register on a computer, the rarer actions in
// More, every removal asked first.
// =====================================================================

interface FormState {
  id: string | null; category: PartnerCategory; name: string; summary: string; url: string; logo_url: string; published: boolean;
  code: string; details: string; reports: string[]; events: string[];
}
const EMPTY: FormState = {
  id: null, category: 'company', name: '', summary: '', url: '', logo_url: '', published: true,
  code: '', details: '', reports: [], events: [],
};

const shortDate = (d: string | null) => {
  if (!d) return '';
  const t = new Date(`${d.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

/**
 * Pick some of a long list (the archive's reports, the website's events):
 * the ones chosen first, in the order chosen, then a search over the rest.
 */
function PickList({ label, choices, chosen, onChange, empty }: {
  label: string; choices: LinkChoice[]; chosen: string[]; onChange: (ids: string[]) => void; empty: string;
}) {
  const [q, setQ] = useState('');
  const byId = useMemo(() => new Map(choices.map((c) => [c.id, c])), [choices]);
  const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const rest = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return choices
      .filter((c) => !chosen.includes(c.id))
      .filter((c) => words.every((w) => fold(c.title).includes(w)))
      .slice(0, 30);
  }, [choices, chosen, q]);
  const toggle = (id: string) => onChange(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  return (
    <div className="space-y-2" data-pick-list={label}>
      <Label>{label}</Label>
      {chosen.length > 0 && (
        <ul className="divide-y divide-separator border border-separator">
          {chosen.map((id) => {
            const c = byId.get(id);
            return (
              <li key={id} className="flex min-h-11 items-center gap-3 px-3 py-1.5">
                <input type="checkbox" checked onChange={() => toggle(id)} aria-label={`Remove ${c?.title ?? 'this item'}`} className="h-4 w-4 accent-[hsl(var(--accent))]" />
                <span className="min-w-0 flex-1 text-sm text-foreground">{c?.title ?? 'No longer on the website'}</span>
                {c?.date && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{shortDate(c.date)}</span>}
              </li>
            );
          })}
        </ul>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title" className="h-11 pl-9 lg:h-10" aria-label={`Search ${label.toLowerCase()}`} />
      </div>
      <ul className="max-h-48 divide-y divide-separator overflow-y-auto border border-separator">
        {rest.length === 0 ? (
          <li className="px-3 py-3 text-sm text-muted-foreground">{choices.length === 0 ? empty : 'Nothing else matches.'}</li>
        ) : rest.map((c) => (
          <li key={c.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-muted/50">
              <input type="checkbox" checked={false} onChange={() => toggle(c.id)} className="h-4 w-4 accent-[hsl(var(--accent))]" />
              <span className="min-w-0 flex-1 text-sm text-foreground">{c.title}</span>
              {c.date && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{shortDate(c.date)}</span>}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PartnershipsManagement() {
  const { session } = useAuth();
  const { toast } = useToast();
  const access = useAccess();
  const canManage = access.canManage('website-partnerships');
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [items, setItems] = useState<Partner[] | null>(null);
  const [choices, setChoices] = useState<LinkChoices>({ reports: [], events: [] });
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    try { const r = await listAllPartners(session); setItems(r.partners); setChoices(r.choices); }
    catch (e) { setItems([]); toast({ title: 'Could not load the partnerships', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  // In the page's order.
  const rows = useMemo(() => [...(items ?? [])].sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name)), [items]);

  const openEdit = (p: Partner) => setForm({
    id: p.id, category: p.category, name: p.name, summary: p.summary ?? '', url: p.url ?? '', logo_url: p.logo_url ?? '', published: p.published,
    code: p.benefit?.code ?? '', details: p.benefit?.details ?? '',
    reports: p.links?.reports ?? [], events: p.links?.events ?? [],
  });

  const save = async () => {
    if (!form) return;
    if (!form.name.trim()) { toast({ title: 'A name is required', variant: 'destructive' }); return; }
    if (form.url.trim() && !/^https?:\/\/\S+$/i.test(form.url.trim())) { toast({ title: 'The link must start with https://', variant: 'destructive' }); return; }
    setSaving(true);
    try {
      // Only what belongs to the kind is sent: a company's code, an
      // association's joint work. What the other kind held is kept as it is.
      await savePartner(session, {
        id: form.id ?? undefined, category: form.category, name: form.name.trim(),
        summary: form.summary.trim() || null, url: form.url.trim() || null, logo_url: form.logo_url.trim() || null, published: form.published,
        ...(form.category === 'company'
          ? { benefit: { code: form.code.trim() || null, details: form.details.trim() || null } }
          : { links: { reports: form.reports, events: form.events } }),
      });
      toast({ title: form.id ? 'Partner updated' : 'Partner added', description: form.published ? 'Shown on the Partnerships page.' : 'Hidden from the website until you show it.' });
      setForm(null);
      await load();
    } catch (e) { toast({ title: 'Could not save', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setSaving(false); }
  };

  const pickLogo = async (file: File | undefined) => {
    if (!file || !form) return;
    setUploading(true);
    try { const url = await uploadPartnerLogo(session, file); setForm((f) => (f ? { ...f, logo_url: url } : f)); }
    catch (e) { toast({ title: 'Could not upload the logo', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  // Up and down within the partner's own group; the page keeps one order.
  const move = async (id: string, dir: -1 | 1) => {
    const p = rows.find((r) => r.id === id);
    if (!p) return;
    const group = rows.filter((r) => r.category === p.category);
    const gi = group.findIndex((r) => r.id === id);
    const other = group[gi + dir];
    if (!other) return;
    const ids = rows.map((r) => r.id);
    const a = ids.indexOf(id);
    const b = ids.indexOf(other.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    setBusy(true);
    try { await reorderPartners(session, ids); await load(); }
    catch (e) { toast({ title: 'Could not reorder', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setBusy(false); }
  };

  const togglePublished = async (p: Partner) => {
    setBusy(true);
    try {
      await savePartner(session, { id: p.id, name: p.name, summary: p.summary, url: p.url, logo_url: p.logo_url, published: !p.published });
      toast({ title: p.published ? 'Hidden from the website' : 'Shown on the website', description: p.name });
      await load();
    } catch (e) { toast({ title: 'Could not change it', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setBusy(false); }
  };

  const remove = async (p: Partner) => {
    const ok = await confirm({
      title: `Remove ${p.name}?`,
      body: <p>{p.name} disappears from the Partnerships page and from this list. To take it off the website for a while instead, hide it.</p>,
      action: 'Remove partner',
    });
    if (!ok) return;
    setBusy(true);
    try { await deletePartner(session, p.id); toast({ title: 'Partner removed', description: p.name }); await load(); }
    catch (e) { toast({ title: 'Could not remove', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setBusy(false); }
  };

  const actionsFor = (p: Partner, index: number, count: number): MoreAction[] => [
    { key: 'up', label: 'Move up', icon: ArrowUp, disabled: busy || index === 0, onSelect: () => { void move(p.id, -1); } },
    { key: 'down', label: 'Move down', icon: ArrowDown, disabled: busy || index === count - 1, onSelect: () => { void move(p.id, 1); } },
    { key: 'publish', label: p.published ? 'Hide from the website' : 'Show on the website', icon: p.published ? EyeOff : Eye, disabled: busy, onSelect: () => { void togglePublished(p); } },
    { key: 'delete', label: 'Remove partner', icon: Trash2, destructive: true, disabled: busy, onSelect: () => { void remove(p); } },
  ];

  const header = (
    <WorkspacePageHeader
      title="Partnerships"
      description="The partner companies and the student associations shown on the website's Partnerships page. Company relations, the events with companies and professionals, has its own page."
    />
  );
  if (items === null) return <div>{header}<WorkspaceLoader /></div>;

  const logo = (p: Partner) => (p.logo_url
    ? <img src={p.logo_url} alt="" className="h-10 w-16 shrink-0 border border-separator bg-background object-contain p-1" loading="lazy" />
    : <span className="flex h-10 w-16 shrink-0 items-center justify-center border border-dashed border-separator text-[10px] uppercase tracking-wider text-muted-foreground">Logo</span>);
  const shown = (p: Partner) => (
    <span className={`whitespace-nowrap text-[11px] px-1.5 py-0.5 ${p.published ? 'bg-accent/10 text-accent' : 'bg-muted text-muted-foreground'}`}>{p.published ? 'On the website' : 'Hidden'}</span>
  );
  // What each kind adds: a company's code for members, an association's joint work.
  const extra = (p: Partner) => {
    if (p.category === 'company') {
      const has = !!(p.benefit?.code || p.benefit?.details);
      return has
        ? <span className="inline-flex items-center gap-1 text-foreground"><Lock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />{p.benefit?.code || 'Instructions only'}</span>
        : <span className="text-muted-foreground">None</span>;
    }
    const r = p.links?.reports.length ?? 0;
    const e = p.links?.events.length ?? 0;
    if (!r && !e) return <span className="text-muted-foreground">None yet</span>;
    return <span className="text-foreground">{[r ? `${r} ${r === 1 ? 'report' : 'reports'}` : '', e ? `${e} ${e === 1 ? 'event' : 'events'}` : ''].filter(Boolean).join(', ')}</span>;
  };

  const group = (category: PartnerCategory) => {
    const kind = PARTNER_CATEGORIES.find((c) => c.key === category)!;
    const list = rows.filter((r) => r.category === category);
    const extraHead = category === 'company' ? 'Members\' code' : 'Produced together';
    return (
      <section className="mb-8" aria-label={kind.plural} data-partner-group={category}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-separator pb-2">
          <h2 className="font-serif text-xl text-accent">{kind.plural}</h2>
          <p className="text-xs text-muted-foreground">
            {category === 'company'
              ? 'Services that support the members. Any code is for members only, never on the website.'
              : 'Collaborations: the reports written and the events organised together.'}
          </p>
        </div>
        {list.length === 0 ? (
          <p className="border border-dashed border-separator px-4 py-6 text-center text-sm text-muted-foreground">
            {category === 'company' ? 'No partner company yet.' : 'No student association yet.'}
          </p>
        ) : (
          <>
            <RecordList label={kind.plural}>
              {list.map((p, i) => (
                <RecordCard
                  key={p.id}
                  title={<span className="flex items-center gap-3">{logo(p)}<span className="min-w-0">{p.name}</span></span>}
                  aside={shown(p)}
                  lines={(
                    <>
                      {p.summary && <p className="text-sm text-muted-foreground">{p.summary}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">{extraHead}: {extra(p)}</p>
                    </>
                  )}
                  actions={canManage ? (
                    <>
                      <Button data-ro variant="outline" className="h-11 flex-1" onClick={() => openEdit(p)}><Pencil className="mr-1.5 h-4 w-4" aria-hidden="true" />Edit</Button>
                      <MoreMenu label={`More actions for ${p.name}`} title={p.name} actions={actionsFor(p, i, list.length)} />
                    </>
                  ) : undefined}
                />
              ))}
            </RecordList>
            <RegisterFrame>
              <table className="w-full text-left text-sm">
                <thead className={REGISTER_HEAD}>
                  <tr>
                    <th className={`px-3 py-2 font-normal ${REGISTER_FIRST_COLUMN}`}>Partner</th>
                    <th className="px-3 py-2 font-normal">What the agreement covers</th>
                    <th className="px-3 py-2 font-normal">{extraHead}</th>
                    <th className="px-3 py-2 font-normal">Link</th>
                    <th className="px-3 py-2 font-normal">Website</th>
                    {canManage && <th className="px-3 py-2 font-normal text-right"><span className="sr-only">Actions</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {list.map((p, i) => (
                    <tr key={p.id} className="border-t border-separator align-top">
                      <td className={`px-3 py-2 ${REGISTER_FIRST_COLUMN}`}><span className="flex items-center gap-3">{logo(p)}<span className="text-foreground">{p.name}</span></span></td>
                      <td className="max-w-md px-3 py-2 text-muted-foreground">{p.summary || '-'}</td>
                      <td className="px-3 py-2">{extra(p)}</td>
                      <td className="px-3 py-2">{p.url ? <a data-ro href={p.url} target="_blank" rel="noopener noreferrer" className="break-all text-accent underline-offset-2 hover:underline">{p.url.replace(/^https?:\/\//, '')}</a> : '-'}</td>
                      <td className="px-3 py-2">{shown(p)}</td>
                      {canManage && (
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-2">
                            <Button data-ro variant="outline" size="sm" onClick={() => openEdit(p)} aria-label={`Edit ${p.name}`}><Pencil className="mr-1.5 h-4 w-4" aria-hidden="true" />Edit</Button>
                            <MoreMenu label={`More actions for ${p.name}`} title={p.name} actions={actionsFor(p, i, list.length)} />
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </RegisterFrame>
          </>
        )}
      </section>
    );
  };

  return (
    <div className="font-body">
      {header}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        {canManage && (
          <Button className="h-11 lg:h-10" onClick={() => setForm({ ...EMPTY })}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />Add partner
          </Button>
        )}
        <a href="/partnerships" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-accent underline-offset-4 hover:underline lg:min-h-0">
          <ExternalLink className="h-4 w-4" aria-hidden="true" />See the page
        </a>
        <HelpDot page="website-partnerships" topic="partners" />
      </div>

      {group('company')}
      {group('association')}

      <Dialog open={!!form} onOpenChange={(o) => { if (!o && !saving) setForm(null); }}>
        <DialogContent className="ws-form-touch max-w-lg max-h-[90vh] overflow-y-auto font-body">
          <DialogHeader className="text-left">
            <DialogTitle className="font-serif text-xl">{form?.id ? 'Edit partner' : 'Add partner'}</DialogTitle>
            <DialogDescription>
              {form?.category === 'association'
                ? 'Shown under Student associations on the website\'s Partnerships page unless you hide it. A partnership with another student association needs the prior request to the CASA Committee (Statute, Art. 26).'
                : 'Shown under Partner companies on the website\'s Partnerships page unless you hide it. The members\' code is never on the website.'}
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Kind of partner</Label>
                <Segmented<PartnerCategory>
                  value={form.category}
                  onChange={(v) => setForm({ ...form, category: v })}
                  label="Kind of partner"
                  className="w-full"
                  options={PARTNER_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))}
                />
                <p className="text-xs text-muted-foreground">
                  {form.category === 'company'
                    ? 'A company whose services support our members, such as an application tracker or an assessment training centre.'
                    : 'Another student association we collaborate with, on reports we write together or events we organise together.'}
                </p>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pt-name">Name *</Label>
                <Input id="pt-name" value={form.name} maxLength={160} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={form.category === 'company' ? 'e.g. Trackr' : 'e.g. Bocconi Students Investment Club'} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pt-summary">What the agreement covers</Label>
                <Textarea id="pt-summary" rows={3} maxLength={600} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="One or two sentences, as the page shows them" />
                <p className="text-xs text-muted-foreground">{form.summary.length}/600</p>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pt-url">Link</Label>
                <Input id="pt-url" type="url" inputMode="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://" />
              </div>
              <div className="space-y-2">
                <Label>Logo</Label>
                <div className="flex flex-wrap items-center gap-3">
                  {form.logo_url
                    ? <img src={form.logo_url} alt="" className="h-14 w-24 border border-separator bg-background object-contain p-1" />
                    : <span className="flex h-14 w-24 items-center justify-center border border-dashed border-separator text-xs text-muted-foreground">No logo</span>}
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => pickLogo(e.target.files?.[0])} />
                  <Button type="button" variant="outline" className="h-11 lg:h-10" disabled={uploading} onClick={() => fileRef.current?.click()}>
                    {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" aria-hidden="true" />}
                    {form.logo_url ? 'Replace logo' : 'Upload logo'}
                  </Button>
                  {form.logo_url && <Button type="button" variant="ghost" className="h-11 lg:h-10" onClick={() => setForm({ ...form, logo_url: '' })}>Remove logo</Button>}
                </div>
                <p className="text-xs text-muted-foreground">PNG, JPEG, WebP or SVG, up to 2 MB. A wide logo on a transparent background reads best.</p>
              </div>
              {form.category === 'company' ? (
                <fieldset className="space-y-3 border border-separator bg-muted/30 p-3" data-members-only>
                  <legend className="flex items-center gap-1.5 px-1 text-sm font-medium text-foreground"><Lock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />For members only</legend>
                  <p className="text-xs text-muted-foreground">
                    Never shown on the website. Current members read it in My Profile, Membership, under Member exclusive benefits; applicants and alumni do not.
                  </p>
                  <div className="space-y-1">
                    <Label htmlFor="pt-code">Discount code</Label>
                    <Input id="pt-code" value={form.code} maxLength={80} autoComplete="off" spellCheck={false} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="e.g. MINERVA20" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pt-details">How to use it</Label>
                    <Textarea id="pt-details" rows={2} maxLength={400} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="e.g. 20% off the first year: enter the code at checkout." />
                    <p className="text-xs text-muted-foreground">{form.details.length}/400. Leave both empty to show members nothing.</p>
                  </div>
                </fieldset>
              ) : (
                <fieldset className="space-y-4 border border-separator p-3" data-produced-together>
                  <legend className="px-1 text-sm font-medium text-foreground">Produced together</legend>
                  <p className="text-xs text-muted-foreground">The page links each one under the association: a report to its page in the archive, an event to the Events page.</p>
                  <PickList label="Joint reports" choices={choices.reports} chosen={form.reports} onChange={(ids) => setForm({ ...form, reports: ids })} empty="No published report yet." />
                  <PickList label="Joint events" choices={choices.events} chosen={form.events} onChange={(ids) => setForm({ ...form, events: ids })} empty="No event on the website yet." />
                </fieldset>
              )}
              <label className="flex min-h-11 items-center justify-between gap-3 border border-separator px-3">
                <span className="text-sm text-foreground">Show on the website</span>
                <Switch checked={form.published} onCheckedChange={(v) => setForm({ ...form, published: v })} />
              </label>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" className="h-11 lg:h-10" disabled={saving} onClick={() => setForm(null)}>Cancel</Button>
            <Button className="h-11 lg:h-10" disabled={saving || uploading} onClick={save}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}{form?.id ? 'Save changes' : 'Add partner'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}

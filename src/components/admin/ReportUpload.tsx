import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, UploadCloud, FileText, Info, Check, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { workspacePath } from '@/lib/workspace-nav';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useAccess } from '@/hooks/useAccess';
import { supabase } from '@/integrations/supabase/client';
import { callFunction, friendlyError } from '@/lib/errors';
import { REPORT_DESCRIPTION_MAX, describeLength } from '@/lib/archive-limits';
import { divisionLabels, type OrgDivision } from '@/lib/roles';
import { activeFunds, fundLabels, type Fund } from '@/lib/types';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { logActivity } from '@/lib/activity-log';
import { PdfThumbnail, countPdfPages } from '@/components/shared/PdfThumbnail';
import { IntoTheArchive } from '@/components/admin/motion/IntoTheArchive';
import { prefersLessMotion } from '@/lib/motion';
import { DEFAULT_REPORT_TYPE, REPORT_TYPES, REPORT_TYPE_LABELS, type ReportAuthor, type ReportDivision, type ReportType } from '@/lib/report-meta';
import { AuthorsEditor } from '@/components/admin/archive/AuthorsEditor';
import { TagsInput } from '@/components/admin/archive/TagsInput';
import { CollaborationField } from '@/components/admin/archive/CollaborationField';

// =====================================================================
// REPORTS > UPLOAD REPORT.
// ---------------------------------------------------------------------
// Step 115: four numbered parts in the order the job is done, as in
// Application Setup: 1 The PDF (a large drop zone that shows the cover
// once attached; first on a phone, beside the form on a computer),
// 2 About the report, 3 Authors (with "Written with another society" and
// authors from another society), 4 Publish. The button says what is
// missing until the report can be saved.
// =====================================================================

function UploadPart({ n, id, title, description, children }: {
  n: number; id: string; title: string; description?: string; children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="rounded-lg border border-separator bg-background p-4 sm:p-5" data-upload-part={n}>
      <div className="mb-4 flex min-w-0 items-start gap-3">
        <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent font-serif text-sm text-accent-foreground">{n}</span>
        <div className="min-w-0">
          <h3 id={`${id}-title`} className="font-serif text-xl leading-tight text-accent">{title}</h3>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

const CORE: OrgDivision[] = ['equity', 'investment', 'macro', 'portfolio', 'quant'];

export default function ReportUpload() {
  const { session } = useAuth();
  const access = useAccess();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const canPublishDirectly = access.canManage('reports-upload') || access.primaryRole === 'head_of_division';
  const allowedDivisions = useMemo<OrgDivision[]>(() => {
    // Full access and division-less leadership (VP, Head of AM) may upload for
    // any division; division-scoped roles only for their own.
    if (access.isFullAccess || !access.allowedDivisions?.length) return CORE;
    return access.allowedDivisions.filter((d) => (CORE as string[]).includes(d)) as OrgDivision[];
  }, [access]);

  const [form, setForm] = useState({
    title: '', description: '',
    date: new Date().toISOString().slice(0, 10),
    division: (allowedDivisions[0] ?? '') as OrgDivision | '',
    fund: '' as Fund | '',
    // Step 93: what the report page and the PDF's own details say.
    report_type: '' as ReportType | '',
    tags: [] as string[],
    authors: [] as ReportAuthor[],
    // Step 115: the other society a joint report was written with.
    collaboration: null as string | null,
  });
  const [fileUrl, setFileUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [pageCount, setPageCount] = useState('');
  const [uploading, setUploading] = useState(false);
  const [publishNow, setPublishNow] = useState(canPublishDirectly);
  // Step 124 (proposal O): the published cover goes into the archive.
  const [pressed, setPressed] = useState<{ cover: string; from: DOMRect } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const isFundReport = form.division === 'portfolio' && !!form.fund;

  const handleUpload = async (file: File) => {
    if (file.type !== 'application/pdf') { toast({ title: 'Only PDF files are allowed', variant: 'destructive' }); return; }
    if (file.size > 10 * 1024 * 1024) { toast({ title: 'File must be under 10 MB', variant: 'destructive' }); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (form.division) fd.append('division', form.division);
      const { data, error } = await callFunction('admin-files', { body: fd, session });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setFileUrl(data.file_url); setFileName(file.name);
      // Page count is detected automatically from the PDF. No user input.
      countPdfPages(file).then((pages) => setPageCount(pages ? String(pages) : '')).catch(() => setPageCount(''));
      toast({ title: 'File uploaded' });
    } catch (e) {
      toast({ title: 'Upload failed', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally { setUploading(false); }
  };

  const submit = async () => {
    if (!form.title.trim() || !form.date || !form.division) { toast({ title: 'Title, date and division are required', variant: 'destructive' }); return; }
    if (!fileUrl) { toast({ title: 'Please attach the report PDF first', variant: 'destructive' }); return; }
    // Said here, with the text still on screen, rather than after a round
    // trip that returns nothing a writer can act on.
    const descriptionLength = describeLength(form.description);
    if (descriptionLength.over) {
      toast({
        title: 'Description is too long',
        description: `It is ${descriptionLength.length.toLocaleString()} characters and the limit is `
          + `${REPORT_DESCRIPTION_MAX.toLocaleString()}. Please shorten it by `
          + `${(descriptionLength.length - REPORT_DESCRIPTION_MAX).toLocaleString()} and save again.`,
        variant: 'destructive',
      });
      return;
    }
    setSubmitting(true);
    // Step 124 (O): the cover as the page shows it, kept for the moment after publishing.
    let shownCover: { cover: string; from: DOMRect } | null = null;
    if (publishNow && !prefersLessMotion()) {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-pdf-attached] canvas');
      try { if (canvas && canvas.width) shownCover = { cover: canvas.toDataURL('image/png'), from: canvas.getBoundingClientRect() }; } catch { shownCover = null; }
    }
    try {
      const { data, error } = await callFunction('admin-files', { body: {
          action: 'create',
          file: {
            title: form.title, description: form.description || null, file_url: fileUrl,
            date: form.date, division: form.division, fund: form.division === 'portfolio' ? (form.fund || null) : null,
            status: publishNow ? 'published' : 'draft',
            page_count: pageCount && Number(pageCount) > 0 ? Number(pageCount) : null,
            report_type: form.report_type || null,
            tags: form.tags,
            authors: form.authors,
            collaboration: form.collaboration?.trim() || null,
          },
        }, session });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (shownCover) setPressed(shownCover);
      toast({
        title: publishNow ? 'Report published' : 'Report saved as draft',
        description: isFundReport
          ? 'Reminder: add the updated performance data in Funds\' Performances so it appears on the public fund table.'
          : 'You can find it in Reports > Archive.',
      });
      if (data?.pdf_metadata && data.pdf_metadata.ok === false) {
        toast({ title: 'The PDF\'s own details were not written', description: data.pdf_metadata.reason, variant: 'destructive' });
      }
      setForm((f) => ({ ...f, title: '', description: '', fund: '', report_type: '', tags: [], authors: [], collaboration: null }));
      setFileUrl(''); setFileName(''); setPageCount('');
    } catch (e) {
      toast({ title: 'Could not save report', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally { setSubmitting(false); }
  };

  // What still stands between the writer and the button, said on it.
  const missing = !fileUrl ? 'Attach the PDF first'
    : !form.title.trim() ? 'Add a title'
    : !form.division ? 'Choose a division'
    : '';
  const pickFile = () => fileRef.current?.click();

  return (
    <div className="ws-form-touch">
      {pressed && <IntoTheArchive cover={pressed.cover} from={pressed.from} onDone={() => setPressed(null)} />}
      <WorkspacePageHeader
        title="Upload Report"
        description="Publish a report to the archive, or save it as a draft. Start with the PDF."
        actions={
          // Step 116: opened from the Report Archive's Upload report button.
          <Button asChild variant="outline" className="font-body h-11 lg:h-10" data-back-to-archive>
            <Link to={workspacePath('reports', 'reports-archive')}><ArrowLeft className="h-4 w-4 mr-2" aria-hidden="true" />Back to the Report Archive</Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 font-body lg:grid-cols-[minmax(0,1fr),360px] lg:gap-8">
        {/* 1 THE PDF: first on a phone, beside the form on a computer. */}
        <div className="min-w-0 lg:order-2">
          <div className="lg:sticky lg:top-4">
            <UploadPart n={1} id="upload-pdf" title="The PDF" description="One PDF per report, up to 10 MB.">
              <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" data-pdf-input
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f); e.target.value = ''; }} />
              {fileUrl ? (
                <div className="overflow-hidden rounded-md border border-separator" data-pdf-attached>
                  <div className="bg-muted/30">
                    <PdfThumbnail url={fileUrl} renderWidth={300} className="w-full" />
                  </div>
                  <div className="flex items-center gap-3 border-t border-separator p-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent"><Check className="h-4 w-4" aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-foreground">{fileName}</p>
                      <p className="text-xs text-muted-foreground">{pageCount ? `Attached, ${pageCount} ${pageCount === '1' ? 'page' : 'pages'}` : 'Attached'}</p>
                    </div>
                    <Button type="button" variant="outline" size="sm" className="h-11 lg:h-9" disabled={uploading} onClick={pickFile}>
                      {uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : 'Replace'}
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-pdf-drop
                  disabled={uploading}
                  onClick={pickFile}
                  onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) handleUpload(f); }}
                  className={`flex min-h-[13rem] w-full flex-col items-center justify-center gap-3 rounded-md border-2 border-dashed p-6 text-center transition-colors lg:aspect-[1/1.4142] lg:min-h-0 ${dragging ? 'border-accent bg-accent/10' : 'border-accent/40 bg-accent/5 hover:border-accent hover:bg-accent/10'}`}
                >
                  {uploading
                    ? <Loader2 className="h-10 w-10 animate-spin text-accent" aria-hidden="true" />
                    : <UploadCloud className="h-10 w-10 text-accent" aria-hidden="true" />}
                  <span className="font-serif text-xl text-accent">{uploading ? 'Uploading the PDF' : 'Attach the PDF'}</span>
                  {!uploading && (
                    <span className="inline-flex h-10 items-center rounded-md bg-accent px-5 text-sm text-accent-foreground">Choose a file</span>
                  )}
                  <span className="text-xs text-muted-foreground">or drop it here. Its cover appears here once attached.</span>
                </button>
              )}
            </UploadPart>
          </div>
        </div>

        {/* 2 to 4 */}
        <div className="min-w-0 space-y-6 lg:order-1">
          <UploadPart n={2} id="upload-about" title="About the report" description="What the report page and the PDF's own details say.">
            <div className="space-y-5">
              <div className="space-y-1"><Label htmlFor="upload-title">Title *</Label><Input id="upload-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Equity Research - Q1 2026 sector outlook" /></div>
              <div className="space-y-1">
                <Label htmlFor="upload-description">Description</Label>
                <Textarea
                  id="upload-description"
                  rows={6}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="A short summary of what this report covers and its main conclusions."
                />
                {/* Appears only once the length is worth knowing about, and
                    turns red where saving would fail. */}
                {describeLength(form.description).near && (
                  <p
                    className={`font-body text-xs ${describeLength(form.description).over ? 'text-destructive' : 'text-muted-foreground'}`}
                    aria-live="polite"
                  >
                    {describeLength(form.description).text}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1"><Label htmlFor="upload-date">Date *</Label><Input id="upload-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
                <div className="space-y-1">
                  <Label>Division *</Label>
                  <Select value={form.division} onValueChange={(v) => setForm({ ...form, division: v as OrgDivision, fund: '' })}>
                    <SelectTrigger aria-label="Division"><SelectValue placeholder="Select a division" /></SelectTrigger>
                    <SelectContent>{allowedDivisions.map((d) => <SelectItem key={d} value={d}>{divisionLabels[d]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                {form.division === 'portfolio' && (
                  <div className="space-y-1">
                    <Label>Fund</Label>
                    <Select value={form.fund} onValueChange={(v) => setForm({ ...form, fund: v as Fund })}>
                      <SelectTrigger aria-label="Fund"><SelectValue placeholder="Optional - select a fund" /></SelectTrigger>
                      <SelectContent>{activeFunds.map((f) => <SelectItem key={f} value={f}>{fundLabels[f]}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              {/* Step 93: the type (from the division unless changed) and
                  tags, shown on the report's page and written into the
                  PDF's own details. */}
              <div className="space-y-1">
                <Label htmlFor="upload-type">Type</Label>
                <select
                  id="upload-type"
                  value={form.report_type}
                  onChange={(e) => setForm({ ...form, report_type: e.target.value as ReportType | '' })}
                  className="font-body bg-background border border-separator px-3 h-10 w-full"
                >
                  <option value="">
                    {form.division && form.division in DEFAULT_REPORT_TYPE
                      ? `From the division (${REPORT_TYPE_LABELS[DEFAULT_REPORT_TYPE[form.division as ReportDivision]]})`
                      : 'From the division'}
                  </option>
                  {REPORT_TYPES.map((t) => <option key={t} value={t}>{REPORT_TYPE_LABELS[t]}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="upload-tags">Tags</Label>
                <TagsInput id="upload-tags" value={form.tags} onChange={(tags) => setForm({ ...form, tags })} />
              </div>
            </div>
          </UploadPart>

          <UploadPart n={3} id="upload-authors" title="Authors" description="In the order of the cover, from Minerva or from another society.">
            <div className="space-y-4">
              <CollaborationField value={form.collaboration} onChange={(collaboration) => setForm((f) => ({ ...f, collaboration }))} />
              <AuthorsEditor value={form.authors} onChange={(authors) => setForm({ ...form, authors })} collaboration={form.collaboration} />
            </div>
          </UploadPart>

          {isFundReport && (
            <Card className="border-accent/30 bg-accent/5"><CardContent className="py-3 flex gap-2 items-start">
              <Info className="h-4 w-4 text-accent mt-0.5 shrink-0" />
              <p className="text-sm text-foreground">Remember to add the updated performance data in the Funds' Performances section, so it appears correctly on the public fund performance table.</p>
            </CardContent></Card>
          )}

          <UploadPart n={4} id="upload-publish" title={publishNow ? 'Publish' : 'Save as a draft'}>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="publish">Publish now</Label>
                <Switch id="publish" checked={publishNow} disabled={!canPublishDirectly} onCheckedChange={setPublishNow} />
              </div>
              <p className="text-sm text-muted-foreground">
                {publishNow
                  ? 'On: the report is published straight away and listed in Reports > Archive.'
                  : 'Off: the report is saved as a draft and held for a Head to review; it is not listed in the public website until it is published.'}
              </p>
              {!canPublishDirectly && <p className="text-xs text-muted-foreground">You can save drafts; a Head of Division publishes them.</p>}
            </div>
          </UploadPart>

          {/* On a phone the button stays at the foot of the screen while the
              form scrolls, as in Create Event (Step 98). `-bottom-[5.5rem]`
              cancels the room the pane keeps under every page for the help
              button. On a computer it sits where it always has. */}
          <div className="flex flex-wrap items-center gap-3 max-lg:sticky max-lg:-bottom-[5.5rem] max-lg:z-10 max-lg:border-t max-lg:border-separator max-lg:bg-background max-lg:py-3" data-upload-submit>
            <Button size="lg" className="h-11 min-w-[12rem]" onClick={submit} disabled={submitting || uploading || !!missing}>
              {submitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving</> : publishNow ? 'Publish report' : 'Save draft'}
            </Button>
            {missing && !submitting && (
              missing === 'Attach the PDF first'
                ? <button type="button" className="text-sm text-accent underline underline-offset-2" onClick={pickFile}>{missing}</button>
                : <span className="text-sm text-muted-foreground">{missing}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

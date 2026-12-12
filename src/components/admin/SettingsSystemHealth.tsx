import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { useAuth } from '@/contexts/AuthContext';
import {
  ERROR_KIND_LABEL, healthSummary, jobResult, jobsWindow, loadSystemHealth, romeDay, romeTime, templateName,
  type SystemHealth,
} from '@/lib/system-health';

// =====================================================================
// Settings, System health (Step 131, decisions D5 and D8).
// ---------------------------------------------------------------------
// For whoever looks, with no email: the scheduled jobs and whether they
// failed, the emails set aside, held or waiting, and the errors people
// met on the website and in the Workspace (thirty days, no name, email
// address or account). Read only: the one button reads it again. Open to
// the association account, the President, the Vice President and the
// Head of Operations, a fixed page in Role Permissions; the database
// answers those four and nobody else (`system_health()`).
// =====================================================================

const cell = 'px-3 py-2 align-top';
const head = 'px-3 py-2 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground';

function Figure({ label, value, note, alert }: { label: string; value: number; note: string; alert: boolean }) {
  return (
    <div className="border border-separator p-4" data-health-figure>
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`mt-1 font-serif text-3xl ${alert ? 'text-destructive' : 'text-accent'}`}>{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

export default function SettingsSystemHealth() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const read = useCallback(async () => {
    setBusy(true);
    try {
      setHealth(await loadSystemHealth());
      setFailure(null);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'System health could not be read.');
    } finally {
      setBusy(false);
    }
  }, []);

  // Read once per signed-in user (Step 126), never once per session object.
  useEffect(() => { if (userId) void read(); }, [userId, read]);

  const refresh = (
    <button
      type="button"
      data-ro
      onClick={() => void read()}
      disabled={busy}
      className="inline-flex h-11 items-center gap-2 rounded-md border border-separator px-4 text-sm text-accent disabled:opacity-60 lg:h-10"
    >
      <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
      Refresh
    </button>
  );

  const header = (
    <WorkspacePageHeader
      title="System health"
      description="What runs behind the scenes: the scheduled jobs, the emails and the errors people met on the website and in the Workspace. Read only."
      actions={refresh}
    />
  );

  if (!health && !failure) return <div className="font-body">{header}<WorkspaceLoader /></div>;
  if (!health) {
    return (
      <div className="font-body">
        {header}
        <p role="alert" className="border border-destructive/40 bg-destructive/[0.06] p-4 text-sm text-destructive">{failure}</p>
      </div>
    );
  }

  const s = healthSummary(health);
  const failing = health.jobs.filter((j) => j.failed_24h > 0);
  // Step 132: how far back the scheduler's log was read, when short of 7 days.
  const logWindow = jobsWindow(health);

  return (
    <div className="font-body" data-system-health>
      {header}
      {failure && <p role="alert" className="mb-4 border border-destructive/40 bg-destructive/[0.06] p-3 text-sm text-destructive">{failure}</p>}
      <p className="mb-4 text-xs text-muted-foreground">Read at {romeTime(health.generated_at)}, Rome time.</p>

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Figure label="Jobs that failed" value={s.failingJobs} alert={s.failingJobs > 0} note="Scheduled jobs with a failed run in the last 24 hours." />
        <Figure label="Emails set aside" value={s.setAside24} alert={s.setAside24 > 0} note="Emails that could not be sent in the last 24 hours." />
        <Figure label="Errors people met" value={s.errors24} alert={s.errors24 > 0} note="Times a page failed in the last 24 hours." />
      </div>

      {/* ── The scheduled jobs ─────────────────────────────────── */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <h2 className="font-serif text-lg text-accent">Scheduled jobs</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            The jobs the database runs by itself: reminders, the email queue, the clean-ups. A job that keeps failing
            stops doing its work until it is fixed, so a failure here is worth telling the web team about.
          </p>
          {!health.jobs_known ? (
            <p className="mt-4 text-sm text-muted-foreground">The scheduled jobs could not be read on this database.</p>
          ) : (
            <>
              {failing.length === 0 && <p className="mt-4 text-sm text-accent" data-health-ok>Every job ran without a failure in the last 24 hours.</p>}
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <caption className="sr-only">Scheduled jobs, their last run and their failures</caption>
                  <thead className="border-b border-separator">
                    <tr>
                      <th scope="col" className={head}>Job</th>
                      <th scope="col" className={head}>Schedule</th>
                      <th scope="col" className={head}>Last run</th>
                      <th scope="col" className={head}>Result</th>
                      <th scope="col" className={`${head} text-right`}>Failed, 24 h</th>
                      <th scope="col" className={`${head} text-right`}>{logWindow.label}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {health.jobs.map((j) => (
                      <tr key={j.name} className="border-b border-separator last:border-0">
                        <td className={`${cell} font-mono text-xs`}>{j.name}</td>
                        <td className={`${cell} font-mono text-xs text-muted-foreground`}>{j.schedule}</td>
                        <td className={cell}>{romeTime(j.last_run)}</td>
                        <td className={`${cell} ${j.last_status === 'failed' ? 'text-destructive' : ''}`}>{jobResult(j, logWindow.since)}</td>
                        <td className={`${cell} text-right tabular-nums ${j.failed_24h > 0 ? 'text-destructive' : ''}`}>{j.failed_24h}</td>
                        <td className={`${cell} text-right tabular-nums`}>{j.failed_7d}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {logWindow.since && (
                <p className="mt-3 text-xs text-muted-foreground" data-health-window>
                  The scheduler&apos;s log is read from its newest line back to {romeDay(logWindow.since)}; a job that runs less often shows no run since then.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* ── The emails ─────────────────────────────────────────── */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <h2 className="font-serif text-lg text-accent">Emails</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            An email that cannot be sent is tried again for up to an hour, then set aside. Each one is in Settings,
            Emails, Sent Emails, as Set aside. Emails that wait for working hours are held and go out by themselves.
          </p>
          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {health.emails.queues_known
              ? health.emails.queues.map((q) => (
                <div key={q.name} className="border border-separator p-3">
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">{q.name === 'auth_emails' ? 'Sign-in emails waiting' : 'Other emails waiting'}</dt>
                  <dd className="mt-1 text-sm">{q.waiting === 0 ? 'None' : `${q.waiting}, the oldest for ${q.oldest_minutes} min`}</dd>
                </div>
              ))
              : (
                <div className="border border-separator p-3">
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Emails waiting</dt>
                  <dd className="mt-1 text-sm text-muted-foreground">Could not be read on this database.</dd>
                </div>
              )}
            <div className="border border-separator p-3">
              <dt className="text-xs uppercase tracking-wider text-muted-foreground">Held for working hours</dt>
              <dd className="mt-1 text-sm">{health.emails.held === 0 ? 'None' : `${health.emails.held}, the next at ${romeTime(health.emails.next_release)}`}</dd>
            </div>
            <div className="border border-separator p-3">
              <dt className="text-xs uppercase tracking-wider text-muted-foreground">Attempts that failed, 24 h</dt>
              <dd className="mt-1 text-sm">{health.emails.failed_24h === 0 ? 'None' : `${health.emails.failed_24h}, tried again by themselves`}</dd>
            </div>
          </dl>
          {health.emails.set_aside.length === 0 ? (
            <p className="mt-4 text-sm text-accent" data-health-ok>No email was set aside in the last 7 days.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[28rem] text-sm">
                <caption className="sr-only">Emails set aside in the last 7 days, by kind</caption>
                <thead className="border-b border-separator">
                  <tr>
                    <th scope="col" className={head}>Set aside</th>
                    <th scope="col" className={`${head} text-right`}>24 h</th>
                    <th scope="col" className={`${head} text-right`}>7 days</th>
                  </tr>
                </thead>
                <tbody>
                  {health.emails.set_aside.map((t) => (
                    <tr key={t.template} className="border-b border-separator last:border-0">
                      <td className={cell}>{templateName(t.template)}</td>
                      <td className={`${cell} text-right tabular-nums ${t.count_24h > 0 ? 'text-destructive' : ''}`}>{t.count_24h}</td>
                      <td className={`${cell} text-right tabular-nums`}>{t.count_7d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── The errors people met ──────────────────────────────── */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <h2 className="font-serif text-lg text-accent">Errors people met</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            When a page fails, the website sends the error message, the page, the browser and the time: no name, no
            email address, no account. The same error on the same page in the same browser is one line a day, with
            the times it happened. Kept thirty days (Privacy Policy, sections 4, 5 and 15).
          </p>
          {health.errors.length === 0 ? (
            <p className="mt-4 text-sm text-accent" data-health-ok>No error was reported in the last 30 days.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[48rem] text-sm">
                <caption className="sr-only">Errors reported in the last 30 days, newest first</caption>
                <thead className="border-b border-separator">
                  <tr>
                    <th scope="col" className={head}>Last seen</th>
                    <th scope="col" className={head}>Where</th>
                    <th scope="col" className={head}>What</th>
                    <th scope="col" className={head}>Browser</th>
                    <th scope="col" className={`${head} text-right`}>Times</th>
                  </tr>
                </thead>
                <tbody>
                  {health.errors.map((e) => (
                    <tr key={`${e.last_seen}|${e.page}|${e.message}|${e.browser}`} className="border-b border-separator last:border-0">
                      <td className={`${cell} whitespace-nowrap`}>{romeTime(e.last_seen)}</td>
                      <td className={cell}>
                        <span className="block font-mono text-xs break-all">{e.page}</span>
                        <span className="text-xs text-muted-foreground">{e.area === 'workspace' ? 'Workspace' : 'Website'}</span>
                      </td>
                      <td className={cell}>
                        <span className="block break-words">{e.message}</span>
                        <span className="text-xs text-muted-foreground">{ERROR_KIND_LABEL[e.kind] ?? e.kind}</span>
                      </td>
                      <td className={`${cell} text-xs`}>{e.browser}</td>
                      <td className={`${cell} text-right tabular-nums`}>{e.occurrences}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.119.2/cors';
import { overLimit } from '../_shared/rate-limit.ts';
import { browserLabel, cleanReport } from '../_shared/error-report.ts';

// =====================================================================
// client-errors: the website's own error log (Step 131, decision D8).
// ---------------------------------------------------------------------
// When a page fails, the browser sends the error message, the page and
// the kind of failure here; the browser type is read from the request
// itself and the time is the server's. The report is cleaned again
// (_shared/error-report.ts, identical to the browser's copy) and kept
// by public.client_error_add, one row a day for the same error on the
// same page in the same browser, for thirty days. Nothing else is kept:
// no name, no email address, no account, and the address of the device
// is used only to count the reports it sends (rate-limit.ts), never
// stored with them. Settings, System health shows them.
//
// IT ALWAYS ANSWERS 204. A report that is noise, too large, over the
// limit or refused by the database is dropped without a word, so the
// answer tells a script nothing and a failing page is never slowed.
// =====================================================================

/** A report is a few hundred bytes; anything much larger is not one. */
const MAX_BODY = 4096;
/** Reports per address in ten minutes (the whole site takes ten times as many). */
const PER_ADDRESS = 30;
const WINDOW_SECONDS = 600;

const done = () => new Response(null, { status: 204, headers: { ...corsHeaders, 'Cache-Control': 'no-store' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return done();
  try {
    const text = await req.text();
    if (!text || text.length > MAX_BODY) return done();
    let body: unknown = null;
    try { body = JSON.parse(text); } catch { return done(); }
    const report = cleanReport(body);
    if (!report) return done();

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    if (await overLimit(supabase, req, 'client-errors', PER_ADDRESS, WINDOW_SECONDS)) return done();

    await supabase.rpc('client_error_add', {
      p_fingerprint: report.fingerprint,
      p_message: report.message,
      p_page: report.page,
      p_browser: browserLabel(req.headers.get('user-agent')),
      p_area: report.area,
      p_kind: report.kind,
    });
  } catch {
    /* a report that cannot be kept is dropped */
  }
  return done();
});

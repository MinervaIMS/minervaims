import { createClient } from 'npm:@supabase/supabase-js@2.119.2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2.119.2/cors'

function jsonResponse(data: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

// The kinds of email a reader can stop on their own (auto_email_templates
// .optout_topic): only optional ones, never what a member needs. Step 123b:
// 'stories', the email that says a semester's story is open.
const OPT_OUT_TOPICS = new Set(['events', 'stories'])

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!supabaseUrl || !supabaseServiceKey) {
    return jsonResponse({ error: 'Server configuration error' }, 500)
  }

  // Extract token from query params (GET) or body (POST)
  const url = new URL(req.url)
  let token: string | null = url.searchParams.get('token')
  // Step 96: an optional topic. The link at the foot of an optional email
  // (an event reminder, a thank-you note) stops that kind of email only;
  // without a topic, as from a mail client's own unsubscribe button, the
  // address stops receiving everything, as before.
  let topic: string | null = url.searchParams.get('topic')

  if (req.method === 'POST') {
    // Detect RFC 8058 one-click unsubscribe: POST with form-encoded body
    // containing "List-Unsubscribe=One-Click". Email clients (Gmail, Apple Mail,
    // etc.) send this when the user clicks "Unsubscribe" in the mail UI.
    const contentType = req.headers.get('content-type') ?? ''
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const formText = await req.text()
      const params = new URLSearchParams(formText)
      // For one-click, token comes from query param (already set above).
      // Otherwise, token may be in the form body.
      if (!params.get('List-Unsubscribe')) {
        const formToken = params.get('token')
        if (formToken) {
          token = formToken
        }
      }
    } else {
      // JSON body (from the app's unsubscribe page)
      try {
        const body = await req.json()
        if (body.token) {
          token = body.token
        }
        if (typeof body.topic === 'string') {
          topic = body.topic
        }
      } catch {
        // Fall through — token stays from query param
      }
    }
  }

  if (!token) {
    return jsonResponse({ error: 'Token is required' }, 400)
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  // Look up the token
  const { data: tokenRecord, error: lookupError } = await supabase
    .from('email_unsubscribe_tokens')
    .select('*')
    .eq('token', token)
    .maybeSingle()

  if (lookupError || !tokenRecord) {
    return jsonResponse({ error: 'Invalid or expired token' }, 404)
  }

  if (tokenRecord.used_at) {
    return jsonResponse({ valid: false, reason: 'already_unsubscribed' })
  }

  const email = String(tokenRecord.email).toLowerCase()
  const scoped = topic !== null && OPT_OUT_TOPICS.has(topic)
  if (topic !== null && !scoped) {
    return jsonResponse({ error: 'Unknown topic' }, 400)
  }
  if (scoped) {
    const { data: already } = await supabase
      .from('email_optouts').select('topic').eq('email', email).eq('topic', topic).maybeSingle()
    // GET: the page asks whether this kind of email is still being sent.
    if (req.method === 'GET') {
      return jsonResponse(already ? { valid: false, reason: 'already_opted_out', topic } : { valid: true, topic })
    }
    if (already) {
      return jsonResponse({ success: false, reason: 'already_opted_out', topic })
    }
    // POST: stop this kind of email only. The token stays usable, so the
    // same link can still stop everything later.
    const { error: optError } = await supabase
      .from('email_optouts')
      .upsert({ email, topic }, { onConflict: 'email,topic', ignoreDuplicates: true })
    if (optError) {
      console.error('Failed to record the opt-out', { error: optError, topic })
      return jsonResponse({ error: 'Failed to process unsubscribe' }, 500)
    }
    console.log('Email opted out of a topic', { topic })
    return jsonResponse({ success: true, topic })
  }

  // GET: Validate token (the app's unsubscribe page calls this on load)
  if (req.method === 'GET') {
    return jsonResponse({ valid: true })
  }

  // POST: Process the unsubscribe
  // Atomic check-and-update to avoid TOCTOU race
  const { data: updated, error: updateError } = await supabase
    .from('email_unsubscribe_tokens')
    .update({ used_at: new Date().toISOString() })
    .eq('token', token)
    .is('used_at', null)
    .select()
    .maybeSingle()

  if (updateError) {
    console.error('Failed to mark token as used', { error: updateError })
    return jsonResponse({ error: 'Failed to process unsubscribe' }, 500)
  }

  if (!updated) {
    return jsonResponse({ success: false, reason: 'already_unsubscribed' })
  }

  // Add email to suppressed list (upsert to handle duplicates)
  const { error: suppressError } = await supabase
    .from('suppressed_emails')
    .upsert(
      { email: tokenRecord.email.toLowerCase(), reason: 'unsubscribe' },
      { onConflict: 'email' },
    )

  if (suppressError) {
    console.error('Failed to suppress email', {
      error: suppressError,
    })
    return jsonResponse({ error: 'Failed to process unsubscribe' }, 500)
  }

  console.log('Email unsubscribed')

  return jsonResponse({ success: true })
})

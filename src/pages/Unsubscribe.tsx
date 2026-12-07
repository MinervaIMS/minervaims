import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { callFunction, friendlyError } from '@/lib/errors';
import { Loader2 } from 'lucide-react';
import AuthLayout from '@/components/shared/AuthLayout';
import { AuthButton } from '@/components/shared/AuthUI';

type State = 'validating' | 'ready' | 'already' | 'invalid' | 'confirming' | 'success' | 'error';
type Topic = 'events' | 'stories';

/** What each optional kind of email is called on this page. */
const TOPIC_WORDS: Record<Topic, { title: string; subtitle: string; button: string; done: string }> = {
  events: {
    title: 'Stop event reminders',
    subtitle: 'Confirm below to stop event reminders and thank-you notes at this address.',
    button: 'Stop event reminders',
    done: 'Done. You will no longer receive event reminders or thank-you notes at this address. Everything else still reaches you.',
  },
  stories: {
    title: 'Stop the semester stories',
    subtitle: 'Confirm below to stop the emails that tell you your semester in review is ready.',
    button: 'Stop these emails',
    done: 'Done. You will no longer receive an email when your semester in review is ready. The story itself stays in the Workspace, and everything else still reaches you.',
  },
};

export default function Unsubscribe() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  // Step 96: the link at the foot of an optional email (an event reminder,
  // a thank-you note) stops that kind of email only. The reader can still
  // choose to stop everything instead. Step 123b: the semester's story.
  const asked = params.get('topic');
  const [scope, setScope] = useState<Topic | null>(asked === 'events' || asked === 'stories' ? asked : null);
  const [state, setState] = useState<State>('validating');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setState('invalid');
      return;
    }
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
    (async () => {
      try {
        const res = await fetch(
          `${supabaseUrl}/functions/v1/handle-email-unsubscribe?token=${encodeURIComponent(token)}${scope ? `&topic=${scope}` : ''}`,
          { headers: { apikey: supabaseAnonKey } },
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setState('invalid');
          return;
        }
        if (data.valid === false && (data.reason === 'already_unsubscribed' || data.reason === 'already_opted_out')) {
          setState('already');
          return;
        }
        setState('ready');
      } catch {
        setState('invalid');
      }
    })();
  }, [token, scope]);

  const confirm = async () => {
    setState('confirming');
    try {
      const { data, error } = await callFunction('handle-email-unsubscribe', { body: scope ? { token, topic: scope } : { token } });
      if (error) throw error;
      if (data?.success === false && (data?.reason === 'already_unsubscribed' || data?.reason === 'already_opted_out')) {
        setState('already');
        return;
      }
      if (data?.success) {
        setState('success');
        return;
      }
      throw new Error('Unexpected response');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      setState('error');
    }
  };

  const missOutCopy = (
    <div className="font-body text-left" style={{ fontSize: '14px', color: '#404040', lineHeight: 1.6 }}>
      <p style={{ marginBottom: '12px', color: '#141414' }}>
        Before you go, here is what you will no longer receive:
      </p>
      <ul style={{ paddingLeft: '18px', listStyle: 'disc', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <li>Announcements when applications open, along with deadline reminders.</li>
        <li>Invitations to public events, guest lectures, and panel discussions.</li>
        <li>Updates on new research publications from our five divisions.</li>
        <li>Occasional Society news, milestones, and alumni highlights.</li>
      </ul>
      <p style={{ marginTop: '14px', color: '#737373' }}>
      </p>
    </div>
  );

  const eventsCopy = (
    <div className="font-body text-left" style={{ fontSize: '14px', color: '#404040', lineHeight: 1.6 }}>
      <p style={{ marginBottom: '12px', color: '#141414' }}>
        You will no longer receive reminders to register for events, or thank-you notes after them.
      </p>
      <p style={{ color: '#737373' }}>
        Everything you need still reaches you: the confirmation of an event you register for, and every email about your application, your forms and your membership.
      </p>
    </div>
  );

  const storiesCopy = (
    <div className="font-body text-left" style={{ fontSize: '14px', color: '#404040', lineHeight: 1.6 }}>
      <p style={{ marginBottom: '12px', color: '#141414' }}>
        You will no longer receive the email that tells you your semester in review is ready.
      </p>
      <p style={{ color: '#737373' }}>
        The story stays on My Profile, Commitment, in the Workspace, and everything you need still reaches you: every email about your membership, your forms and the Society&rsquo;s events.
      </p>
    </div>
  );
  const scopedCopy = scope === 'stories' ? storiesCopy : eventsCopy;

  return (
    <AuthLayout
      title="Unsubscribe"
      cardTitle={scope ? TOPIC_WORDS[scope].title : 'Unsubscribe from Minerva IMS'}
      cardSubtitle={scope
        ? TOPIC_WORDS[scope].subtitle
        : 'Confirm below to stop receiving emails from the Society at this address.'}
    >
      {state === 'validating' && (
        <div className="flex items-center justify-center gap-2 py-4 font-body" style={{ color: '#737373', fontSize: '14px' }}>
          <Loader2 className="h-4 w-4 animate-spin" /> Checking your link…
        </div>
      )}

      {state === 'ready' && (
        <div className="space-y-6">
          {scope ? scopedCopy : missOutCopy}
          <AuthButton onClick={confirm} className="w-full">
            {scope ? TOPIC_WORDS[scope].button : 'Confirm unsubscribe'}
          </AuthButton>
          {scope && (
            <button
              type="button"
              onClick={() => { setState('validating'); setScope(null); }}
              className="w-full font-body underline underline-offset-4"
              style={{ fontSize: '13px', color: '#737373' }}
            >
              Stop every email from the Society instead
            </button>
          )}
        </div>
      )}

      {state === 'confirming' && (
        <div className="flex items-center justify-center gap-2 py-4 font-body" style={{ color: '#737373', fontSize: '14px' }}>
          <Loader2 className="h-4 w-4 animate-spin" /> Processing…
        </div>
      )}

      {state === 'success' && scope && (
        <p className="font-body text-center" style={{ fontSize: '14.5px', color: '#141414', lineHeight: 1.6 }}>
          {TOPIC_WORDS[scope].done}
        </p>
      )}
      {state === 'success' && !scope && (
        <p className="font-body text-center" style={{ fontSize: '14.5px', color: '#141414', lineHeight: 1.6 }}>
          You have been unsubscribed. You will no longer receive emails from Minerva IMS at this address. If you change your mind, you can resubscribe from any future signup form on our website.
        </p>
      )}

      {state === 'already' && scope && (
        <p className="font-body text-center" style={{ fontSize: '14.5px', color: '#141414', lineHeight: 1.6 }}>
          This address already receives no event reminders or thank-you notes.
        </p>
      )}
      {state === 'already' && !scope && (
        <p className="font-body text-center" style={{ fontSize: '14.5px', color: '#141414', lineHeight: 1.6 }}>
          This address has already been unsubscribed. You will not receive further emails from Minerva IMS.
        </p>
      )}

      {state === 'invalid' && (
        <p className="font-body text-center" style={{ fontSize: '14.5px', color: '#b91c1c', lineHeight: 1.6 }}>
          This unsubscribe link is invalid or has expired. If you continue to receive unwanted emails, please contact us at as.minerva@unibocconi.it.
        </p>
      )}

      {state === 'error' && (
        <p className="font-body text-center" style={{ fontSize: '14.5px', color: '#b91c1c', lineHeight: 1.6 }}>
          {error || 'Something went wrong. Please try again.'}
        </p>
      )}
    </AuthLayout>
  );
}

import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { frameAllowed, guardsPath } from '@/lib/frame-guard';

// =====================================================================
// FrameGuard (Step 128): the workspace and the sign-in pages are drawn
// only on their own, never inside another site's frame (frame-guard.ts).
// In a foreign frame they say so and offer to open on their own, which
// shows the reader where they really are before they press anything.
// =====================================================================
export default function FrameGuard({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  if (!guardsPath(pathname) || frameAllowed()) return <>{children}</>;
  return (
    <div role="alert" className="flex min-h-screen items-center justify-center bg-background px-4 font-body" data-frame-guard>
      <div className="max-w-md text-center">
        <h1 className="font-serif text-2xl text-accent">Open the Workspace on its own</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          For your safety, the Minerva Workspace and its sign-in are never shown inside another website.
        </p>
        <a
          href={typeof window !== 'undefined' ? window.location.href : '/workspace'}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 inline-flex h-11 items-center rounded-md bg-accent px-5 text-sm text-accent-foreground"
        >
          Open in a new page
        </a>
      </div>
    </div>
  );
}

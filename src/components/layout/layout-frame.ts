// The page frame every public route is drawn in (Layout), named once so the
// homepage's first screen, which the build draws without React running
// (vite.prerender.ts, Step 102), sits in exactly the same frame.
export const LAYOUT_FRAME_CLASS = 'min-h-screen flex flex-col overflow-x-clip bg-background';
// `site-main` (Step 113): each section overlaps the one before by a pixel
// (index.css), so two dark sections never show a hairline of the white page
// between them where their edge falls between two pixels.
export const LAYOUT_MAIN_CLASS = 'site-main flex-1';

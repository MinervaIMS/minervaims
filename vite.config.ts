import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { keyNumbersPlugin } from "./vite.key-numbers";
import { staticPagesPlugin } from "./vite.static-pages";
import { prerenderPlugin } from "./vite.prerender";
import { cardCodePlugin } from "./vite.card-code";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    // The key numbers, embedded in the page at build time (Step 92).
    keyNumbersPlugin({ url: env.VITE_SUPABASE_URL ?? "", anonKey: env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "", root: __dirname }),
    // The reports, the archive, the funds, the divisions and the track
    // record as static HTML, with their data files (Step 93).
    staticPagesPlugin({ url: env.VITE_SUPABASE_URL ?? "", anonKey: env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "", root: __dirname }),
    // A card page's own code, fetched with the app's from the head of the
    // page instead of after the app has started (Step 131).
    cardCodePlugin(),
    // The homepage's first screen, drawn into its HTML so that it is on
    // screen before the app's scripts have arrived (Step 102).
    prerenderPlugin({ url: env.VITE_SUPABASE_URL ?? "", anonKey: env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "", root: __dirname }),
  ].filter(Boolean),
  resolve: {
    // Hooks and the renderer must always resolve through the same React module.
    // This also protects HMR after dependency graph changes from retaining a
    // second pre-bundled React identity with an empty hook dispatcher.
    dedupe: ["react", "react-dom"],
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  optimizeDeps: {
    // App.tsx and several pages contain lazy imports. Treat every source module
    // as a scan entry so Vite discovers their dependencies before serving the
    // first request instead of re-optimizing (and replacing React) mid-render.
    entries: ["index.html", "src/**/*.{ts,tsx}"],
    // Pin React into the first dependency generation. Without this a later
    // discovery can re-optimize React while react-dom keeps the old chunk,
    // which splits the hook dispatcher ("dispatcher.useState is null").
    // Step 132: the sign-in page's scene (three.js and its React renderer)
    // is fetched after the card. It belongs to the same first generation, so
    // opening that page in the preview never re-optimizes dependencies under
    // a page that is already on screen.
    include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime", "three", "@react-three/fiber"],
    // Do not publish an initial dependency generation while Vite is still
    // crawling the application; replacing it in an open tab can split React's
    // hook dispatcher from the renderer that owns it.
    holdUntilCrawlEnd: true,
  },

  build: {
    // Step 129: the Society's seal on the white cards (src/lib/card-lockup.ts)
    // travels inside the page's code, so it is drawn in the same frame as the
    // card; every other file keeps Vite's usual 4 kB rule.
    assetsInlineLimit: (file: string) => (/[\\/]card-lockup\.webp$/.test(file) ? true : undefined),
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-query': ['@tanstack/react-query'],
          'vendor-ui': ['@radix-ui/react-dialog', '@radix-ui/react-dropdown-menu', '@radix-ui/react-tooltip', '@radix-ui/react-tabs'],
          'vendor-supabase': ['@supabase/supabase-js'],
        },
      },
    },
  },
};
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json' with { type: 'json' };

/** Public build: no AI service, so no permission to contact one. */
const storeManifest = {
  ...manifest,
  description:
    'Fill Indian Visa and IVAC forms from your BGD Webfile PDF. Independent tool, not affiliated with any government.',
  host_permissions: manifest.host_permissions.filter(
    (host) => !host.includes('generativelanguage.googleapis.com')
  ),
};

export default defineConfig(({ mode }) => {
  const isStore = mode === 'store';
  return {
    // The store build must never read VITE_* values from .env: they end up in public files
    envPrefix: isStore ? 'VISADESK_PUBLIC_' : 'VITE_',
    define: { __PASSPORT_AI__: JSON.stringify(!isStore) },
    plugins: [
      react(),
      tailwindcss(),
      crx({
        manifest: isStore ? storeManifest : manifest,
        contentScripts: {
          standaloneFiles: ['src/content/index.ts'],
        },
      }),
    ],
    build: {
      outDir: isStore ? 'dist-store' : 'dist',
      emptyOutDir: true,
    },
  };
});

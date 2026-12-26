import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** The development server needs inline scripts and a connection; the built app keeps the strict policy. */
const developmentPolicy = (): Plugin => ({
  name: 'development-policy', apply: 'serve',
  transformIndexHtml: html => html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, ''),
});

/** Mode "bestand": everything in one HTML file that opens from disk. The policy then names the script by its hash. */
const singleFile = (): Plugin => ({
  name: 'single-file', apply: 'build', enforce: 'post',
  transformIndexHtml: { order: 'pre', handler: html => html.replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="data:,">').replace(/\s*<link rel="manifest"[^>]*>/, '') },
  async generateBundle(_, bundle) {
    const page = Object.values(bundle).find(f => f.fileName.endsWith('.html')), files = Object.values(bundle).filter(f => f !== page);
    if (page?.type !== 'asset') throw new Error('index.html ontbreekt');
    let html = String(page.source), script = '', style = '';
    for (const f of files) { if (f.type === 'chunk') script += f.code; else if (f.fileName.endsWith('.css')) style += String(f.source); delete bundle[f.fileName]; }
    script = script.trim().replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
    const hash = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(script)))));
    html = html.replace(/\s*<script type="module"[^>]*><\/script>/, '').replace(/\s*<link rel="stylesheet"[^>]*>/, '')
      .replace("script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; manifest-src 'self'; worker-src 'self'; connect-src https://api.github.com", `script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data:`)
      .replace('</head>', () => `<style>${style}</style>\n  </head>`)
      .replace('</body>', () => `<script type="module">${script}</script>\n  </body>`);
    page.source = html; page.fileName = 'rekenen-niveau-4.html';
  },
});

export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: mode === 'bestand' ? false as const : 'public',
  plugins: [react(), developmentPolicy(), ...(mode === 'bestand' ? [singleFile()] : [])],
  build: { outDir: mode === 'bestand' ? 'dist-bestand' : 'dist', emptyOutDir: true, ...(mode === 'bestand' ? { cssCodeSplit: false, modulePreload: false as const } : {}) },
  server: { host: '127.0.0.1', port: 5190, strictPort: true },
}));

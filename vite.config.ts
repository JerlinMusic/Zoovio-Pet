import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const PDF_RESOURCE_DIRS = ['cmaps', 'standard_fonts', 'wasm', 'iccs'] as const;
const pdfPackagePath = path.resolve(import.meta.dirname, 'node_modules/pdfjs-dist');

export default defineConfig(() => {
  return {
    define: {
      // Vercel previews must use the configured Firebase project so OAuth can
      // initialize with its authDomain. The emulator-only safety mode is
      // reserved for explicitly opted-in local development.
      'import.meta.env.VITE_ZOOVIO_PREVIEW_SAFE': JSON.stringify('0'),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        // Fetch the same chunk the bootstrap already imports, in parallel with
        // the entry script. This neither executes App nor changes its recovery path.
        name: 'preload-zoovio-app-entry',
        apply: 'build',
        writeBundle: {
          order: 'post',
          handler(output, bundle) {
            if (!output.dir || !bundle['index.html']) return;
            const manifestAsset = bundle['.vite/manifest.json'];
            if (manifestAsset?.type !== 'asset') throw new Error('Missing build manifest for Zoovio entry preload');
            const manifest = JSON.parse(typeof manifestAsset.source === 'string' ? manifestAsset.source : Buffer.from(manifestAsset.source).toString('utf8'));
            const app = manifest['src/App.tsx'];
            if (!app?.isDynamicEntry || typeof app.file !== 'string' ||
                !/^assets\/App-[A-Za-z0-9_-]+\.js$/.test(app.file) || bundle[app.file]?.type !== 'chunk') {
              throw new Error('Expected a built dynamic Zoovio App entry in the Vite manifest');
            }

            const indexPath = path.resolve(output.dir, 'index.html');
            const html = fs.readFileSync(indexPath, 'utf8');
            const entryPattern = /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']+)["'][^>]*>/i;
            const moduleEntry = html.match(entryPattern);
            if (!moduleEntry) throw new Error('Missing production entry script for Zoovio App preload');
            // Infer the generated base without introducing a cross-origin request.
            const base = moduleEntry[1].match(/^((?:\/(?!\/)|\.\/)(?:[A-Za-z0-9._~-]+\/)*)assets\/[^/]+\.js$/)?.[1];
            if (!base) return;
            const href = base + app.file;
            const existing = (source: string) => (source.match(/<link\b[^>]*>/gi) ?? []).filter((link) =>
              /\brel=["']modulepreload["']/i.test(link) && link.match(/\bhref=["']([^"']+)["']/i)?.[1] === href);
            const links = existing(html);
            if (links.length > 1) throw new Error('Duplicate Zoovio App entry preloads');
            if (links.length === 1) return;

            const result = html.replace(entryPattern, (entry) => `<link rel="modulepreload" crossorigin href="${href}">\n    ${entry}`);
            if (existing(result).length !== 1) throw new Error('Zoovio App preload must match its Vite manifest once');
            fs.writeFileSync(indexPath, result, 'utf8');
          },
        },
      },
      {
        // The renderer uses public font/decoder files from the same build;
        // clinical attachments are never sent to a PDF service.
        name: 'zoovio-pdf-resources',
        configureServer(server) {
          server.middlewares.use('/pdf-resources', (request, response, next) => {
            if (request.method !== 'GET' && request.method !== 'HEAD') return next();
            const match = /^\/(cmaps|standard_fonts|wasm|iccs)\/([a-z0-9_.-]+)$/i.exec(request.url || '');
            if (!match || /^\.+$/.test(match[2])) return next();
            const file = path.join(pdfPackagePath, match[1], match[2]);
            if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
            response.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' :
              file.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream');
            if (request.method === 'HEAD') return response.end();
            fs.createReadStream(file).pipe(response);
          });
        },
        writeBundle(output) {
          if (!output.dir) return;
          for (const directory of PDF_RESOURCE_DIRS) {
            fs.cpSync(path.join(pdfPackagePath, directory),
              path.resolve(output.dir, 'pdf-resources', directory), { recursive: true });
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: { manifest: true },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

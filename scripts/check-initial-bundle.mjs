import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const directory = resolve('dist');
const manifest = JSON.parse(readFileSync(resolve(directory, '.vite/manifest.json'), 'utf8'));
const seen = new Set();
const js = new Set();
const css = new Set();
function visit(key) {
  if (seen.has(key)) return;
  seen.add(key);
  const chunk = manifest[key];
  if (!chunk) throw new Error('Missing manifest entry: ' + key);
  if (chunk.file.endsWith('.js')) js.add(chunk.file);
  for (const file of chunk.css || []) css.add(file);
  for (const imported of chunk.imports || []) visit(imported);
}
const entries = Object.entries(manifest).filter(([, chunk]) => chunk.isEntry);
if (!entries.length) throw new Error('No entry point found');
for (const [key] of entries) visit(key);
// App is imported immediately by the recoverable bootstrap, so it remains part
// of the initial transfer budget even though it is technically a dynamic entry.
if (manifest['src/App.tsx']) visit('src/App.tsx');
const measure = (files) => [...files].reduce((result, file) => {
  const bytes = readFileSync(resolve(directory, file));
  result.rawBytes += bytes.length;
  result.gzipBytes += gzipSync(bytes).length;
  return result;
}, { count: files.size, rawBytes: 0, gzipBytes: 0 });
console.log('ZOOVIO_INITIAL_BUNDLE ' + JSON.stringify({ javascript: measure(js), css: measure(css), dynamicEntries: Object.values(manifest).filter(chunk=>chunk.isDynamicEntry).length }));
// The previous primary JS file alone was 3,307,360 bytes / 968,520 gzip bytes.
const initial = measure(js);
// RC2 production: 1,831,220 raw / 547,530 gzip bytes; allow a small evolution margin.
if (initial.rawBytes >= 1930000 || initial.gzipBytes >= 580000) {
  throw new Error('Initial static JavaScript graph exceeded the RC2 performance budget');
}

// The PDF exporter is not part of the role/login path. Prevent accidental re-import.
if ([...seen, ...js].some(key => /jspdf/i.test(key))) {
  throw new Error('PDF generator must remain outside the initial static graph');
}

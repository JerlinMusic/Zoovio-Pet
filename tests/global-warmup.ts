import fs from 'node:fs';
import path from 'node:path';
import type { FullConfig } from '@playwright/test';

// En CI el checkout es frio: Vite descubre dependencias a mitad de suite,
// re-optimiza y recarga paginas, rompiendo foco/animaciones. Pre-transformar
// todo src/ fuera de los timeouts de test elimina esa carrera.
export default async function globalSetup(config: FullConfig) {
  if (!process.env.CI) return;
  const base = config.projects[0].use.baseURL ?? 'http://127.0.0.1:3000';
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx|css)$/.test(e.name)) files.push(path.relative('.', p));
    }
  };
  walk('src');
  for (let i = 0; i < files.length; i += 8) {
    await Promise.all(files.slice(i, i + 8).map(async f => {
      try {
        const r = await fetch(`${base}/${f}`, { signal: AbortSignal.timeout(120_000) });
        await r.arrayBuffer();
      } catch (err) { console.warn('warmup', f, String(err)); }
    }));
  }
  const main = await fetch(`${base}/src/main.tsx`);
  if (!main.ok) throw new Error(`warmup main.tsx: ${main.status}`);
  await main.arrayBuffer();
}

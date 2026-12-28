import type { FullConfig } from '@playwright/test';

// Calienta solo la entrada de la aplicación. Vite resuelve sus imports estáticos
// y el navegador carga los módulos diferidos cuando cada prueba los necesita;
// recorrer todo src/ (más de 400 archivos) bloqueaba el inicio de la suite.
export default async function globalSetup(config: FullConfig) {
  if (!process.env.CI) return;
  const base = config.projects[0].use.baseURL ?? 'http://127.0.0.1:3000';
  const response = await fetch(`${base}/src/main.tsx`, {
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`warmup main.tsx: ${response.status}`);
  await response.arrayBuffer();
}

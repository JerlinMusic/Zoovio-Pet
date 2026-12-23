import assert from 'node:assert/strict';
const origins = ['https://petpass-uj54.onrender.com', 'https://zooviopetcolombia.vercel.app'];
const isSha = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
async function check(expected, fetcher = fetch) {
  if (!isSha(expected)) throw new Error('Indica el SHA completo de GitHub.');
  return Promise.all(origins.map(async origin => {
    try {
      const response = await fetcher(`${origin}/api/health`, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(30_000) });
      if (!response.ok) return { origin, ok: false, detail: `HTTP ${response.status}` };
      const data = await response.json();
      if (data.ok !== true || data.service !== 'zoovio-pet') return { origin, ok: false, detail: 'servicio no identificado' };
      if (!isSha(data.release)) return { origin, ok: false, detail: 'versión no informada' };
      return { origin, ok: data.release === expected, detail: data.release };
    } catch { return { origin, ok: false, detail: 'respuesta no verificable' }; }
  }));
}
if (process.argv[2] === '--self-test') {
  const a = 'a'.repeat(40), b = 'b'.repeat(40);
  let releases = [a, a];
  const mock = async url => new Response(JSON.stringify({ ok: true, service: 'zoovio-pet', release: releases[origins.findIndex(origin => url.startsWith(origin + '/'))] }));
  const both = rows => rows.every(row => row.ok);
  assert.ok(both(await check(a, mock)));
  releases = [b, a];
  assert.equal(both(await check(b, mock)), false);
  releases = [b, b];
  assert.ok(both(await check(b, mock)));
  releases = [a, a];
  assert.ok(both(await check(a, mock)));
  assert.equal(both(await check(b, mock)), false);
  releases = [null, null];
  assert.equal(both(await check(a, mock)), false);
  console.log('Simulacro OK: desfase, publicación, reversión y versión ausente. Sin tráfico externo.');
} else {
  try {
    const rows = await check(process.argv[2]);
    for (const row of rows) console.log(`${row.ok ? 'OK' : 'NO'} ${row.origin}: ${row.detail}`);
    if (rows.some(row => !row.ok)) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

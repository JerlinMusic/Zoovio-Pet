import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
function fail(message) {
  console.error(message);
  process.exit(1);
}
if (process.platform === 'win32') fail('En Windows ejecuta esta validación desde WSL.');
const dotenv = readdirSync(cwd).filter(name => /^\.env(?:\.|$)/.test(name) && name !== '.env.example');
if (dotenv.length) fail('Usa una copia limpia sin archivos .env para validar con datos sintéticos.');
const config = JSON.parse(readFileSync(new URL('../firebase.mobile-test.json', import.meta.url), 'utf8'));
for (const service of ['auth', 'firestore', 'storage']) {
  if (config.emulators?.[service]?.host !== '127.0.0.1') fail(`El emulador de ${service} debe limitarse a 127.0.0.1.`);
}

const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  ['PATH', 'HOME', 'TEMP', 'TMP', 'TMPDIR', 'JAVA_HOME', 'LANG', 'LC_ALL'].includes(key.toUpperCase()),
));
Object.assign(env, {
  CI: 'true',
  FIREBASE_CLI_DISABLE_USAGE: 'true',
  VITE_ZOOVIO_EMULATORS: '1',
  FIREBASE_PROJECT_ID: 'demo-zoovio-mobile',
});
let completed = 0;
const total = 8;
function run(command, args) {
  const label = `${command} ${args.join(' ')}`;
  const start = Date.now();
  console.log(`\n[${completed + 1}/${total}] ${label}`);
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit' });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) {
    console.error(`No pasó la etapa ${completed + 1}. Las etapas posteriores no se ejecutaron.`);
    process.exit(result.status ?? 1);
  }
  completed++;
  console.log(`Etapa completada en ${((Date.now() - start) / 1000).toFixed(1)} s.`);
}
const emulate = (project, step) => run('npm', [
  'exec', '--yes', '--package=firebase-tools@15.38.0', '--', 'firebase',
  'emulators:exec', '--non-interactive', '--config', 'firebase.mobile-test.json',
  '--project', project, '--only', 'auth,firestore,storage', step,
]);
run('bun', ['audit', '--audit-level=high']);
for (const script of ['lint', 'lint:rules', 'test', 'build']) run('npm', ['run', script]);
emulate('demo-zoovio-mobile', 'node --import tsx --test --test-concurrency=1 tests/emulator/*.emulator.test.ts');
emulate('demo-zoovio-mobile', 'npm run test:e2e');
emulate('demo-zoovio-mobile', 'npm exec -- playwright test --config playwright.mobile-emulator.config.ts');
console.log(`\nValidación local completa: ${completed}/${total} etapas.`);

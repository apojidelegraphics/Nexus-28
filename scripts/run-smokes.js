// 4.7.0: runs every Electron smoke test (the real app with a fake helper and mock servers), one after another.
// Used by .github/workflows/tests.yml on every push; locally: npm run smokes (Linux needs xvfb: xvfb-run -a npm run smokes).
const { spawnSync } = require('child_process');
const path = require('path');
const electron = require('electron');
const base = { NEXUS_HELPER: 'test/fake-helper.js' };
const SMOKES = [
  ['smoke', { NEXUS_TEST_ALLOW_PRIVATE: '1' }],
  ['orb-smoke', { NEXUS_TEST_ALLOW_PRIVATE: '1', FAKE_HIGHLIGHT: 'some highlighted words here', FAKE_HIGHLIGHT_DELAY: '1500', FAKE_HIGHLIGHT_AGAIN: '1' }],
  ['widgets-smoke', { PHASE: '1' }], ['widgets-smoke', { PHASE: '2' }],
  ['tasks-smoke', {}], ['hacker-smoke', {}], ['home-smoke', {}], ['command-smoke', { NEXUS_TEST_ALLOW_PRIVATE: '1' }]
].filter(([f]) => require('fs').existsSync(path.join(__dirname, '..', 'test', f + '.js')));
const only = process.argv.slice(2);
let failed = 0;
for (const [name, env] of SMOKES) {
  if (only.length && !only.includes(name)) continue;
  const t = Date.now();
  const args = [...(process.platform === 'linux' ? ['--no-sandbox'] : []), path.join('test', name + '.js')];
  const r = spawnSync(electron, args, { cwd: path.join(__dirname, '..'), env: { ...process.env, ...base, ...env }, encoding: 'utf8', timeout: 240e3 });
  const ok = r.status === 0 && !r.error;   // 4.8.1: a smoke that timed out is a failure
  if (!ok) { failed++; process.stdout.write((r.stdout || '').split('\n').slice(-25).join('\n') + (r.stderr || '').split('\n').slice(-10).join('\n') + '\n'); }
  console.log(`${ok ? '✓' : '✗'} ${name}${env.PHASE ? ' (phase ' + env.PHASE + ')' : ''} · ${((Date.now() - t) / 1000).toFixed(1)}s${ok ? '' : ` · exit ${r.status}${r.error ? ' ' + r.error.message : ''}`}`);
}
console.log(failed ? `\n${failed} smoke test${failed === 1 ? '' : 's'} failed` : '\nAll smoke tests passed');
process.exit(failed ? 1 : 0);

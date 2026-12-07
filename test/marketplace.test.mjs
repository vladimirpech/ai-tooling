import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { load as parseYaml } from 'js-yaml';
import { unzipSync } from 'fflate';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const json = file => JSON.parse(read(file));
const names = ['coding-orchestrator', 'debug-code', 'plan-feature', 'plan-with-user'];
const packageInfo = json('package.json');
const codexManifest = '.codex-plugin/plugin.json';

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-tooling-marketplace-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  return dir;
}

function run(bin, args, options) {
  const result = spawnSync(bin, args, { encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024, ...options });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return result.stdout;
}

test('all four manifests publish one release and their catalogs resolve to that plugin', () => {
  for (const host of ['codex', 'claude', 'cursor', 'antigravity']) {
    const manifest = json(`.${host}-plugin/plugin.json`);
    assert.equal(manifest.name, packageInfo.name);
    assert.equal(manifest.version, packageInfo.version);
    assert.equal(manifest.license, 'MIT');
    assert.equal(manifest.repository, packageInfo.homepage);
    if (host === 'antigravity') continue;
    const file = host === 'codex' ? '.agents/plugins/marketplace.json' : `.${host}-plugin/marketplace.json`;
    const { name, plugins } = json(file);
    assert.equal(name, manifest.name);
    assert.equal(plugins.length, 1);
    assert.equal(plugins[0].name, manifest.name);
    assert.deepEqual(plugins[0].source, host === 'codex' ? { source: 'local', path: './' } : './');
  }
});

test('each shipped skill requires explicit invocation and its relative references resolve', () => {
  assert.deepEqual(fs.readdirSync(path.join(root, 'skills')).sort(), names);
  for (const name of names) {
    const base = `skills/${name}`;
    const contents = read(`${base}/SKILL.md`).replaceAll('\r\n', '\n');
    const metadata = parseYaml(contents.split('---\n')[1]);
    assert.equal(metadata.name, name);
    assert.equal(metadata['disable-model-invocation'], true);
    assert.equal(parseYaml(read(`${base}/agents/openai.yaml`)).policy.allow_implicit_invocation, false);
    for (const [, ref] of contents.matchAll(/\]\((references\/[^)]+)\)/g)) {
      assert.ok(fs.statSync(path.join(root, base, ref)).isFile());
    }
  }
});

test('the upload ZIP contains the Codex manifest at its root and all referenced assets', t => {
  const dir = tempDir(t);
  for (const entry of ['scripts/marketplace.mjs', 'package.json', codexManifest, 'skills', 'assets', 'README.md', 'LICENSE']) {
    fs.cpSync(path.join(root, entry), path.join(dir, entry), { recursive: true });
  }
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  run(process.execPath, ['scripts/marketplace.mjs', 'zip'], { cwd: dir });
  const archive = unzipSync(fs.readFileSync(path.join(dir, 'dist', `ai-tooling-${packageInfo.version}-codex.zip`)));
  const manifest = json(codexManifest);
  const skillFiles = fs.readdirSync(path.join(root, 'skills'), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
  const assets = [manifest.interface.logo, manifest.interface.composerIcon].map(file => file.slice(2));
  const expected = new Set([codexManifest, 'README.md', 'LICENSE', ...assets, ...skillFiles]);
  assert.deepEqual(new Set(Object.keys(archive)), expected);
  for (const file of expected) assert.equal(Buffer.from(archive[file]).toString(), read(file).replaceAll('\r\n', '\n'), file);
});

test('Codex marketplace install loads each explicitly named skill and preserves ordinary chat inputs', async t => {
  const dir = tempDir(t);
  const project = path.join(dir, 'marketplace');
  const home = path.join(dir, 'codex-home');
  fs.mkdirSync(home);
  const options = { cwd: dir, env: { ...process.env, CODEX_HOME: home } };
  if (spawnSync('codex', ['--version'], options).error?.code === 'ENOENT') return t.skip('Codex CLI is not installed');
  for (const entry of ['.agents/plugins', '.codex-plugin', 'skills', 'assets', 'LICENSE', 'README.md']) {
    fs.cpSync(path.join(root, entry), path.join(project, entry), { recursive: true });
  }
  // Capture real turns locally. The debug prompt renderer stops before skill expansion.
  let request;
  const server = createServer(async (req, res) => {
    if (req.url !== '/v1/responses') {
      res.writeHead(404).end();
      return;
    }
    let body = '';
    for await (const chunk of req) body += chunk;
    request = JSON.parse(body);
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const event = { type: 'response.completed', response: { id: 'test', status: 'completed', output: [] } };
    res.end('event: response.completed\ndata: ' + JSON.stringify(event) + '\n\n');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  fs.writeFileSync(path.join(home, 'config.toml'), [
    'model_provider = "capture"', 'model = "gpt-6.2-sol"', '[model_providers.capture]', 'name = "Capture"',
    `base_url = "http://127.0.0.1:${server.address().port}/v1"`, 'wire_api = "responses"', '',
  ].join('\n'));
  async function capture(prompt) {
    request = undefined;
    const task = promisify(execFile)('codex', ['exec', '--ephemeral', '--skip-git-repo-check', prompt],
      { ...options, timeout: 30000 });
    task.child.stdin.end();
    await task;
    assert.ok(request, 'Codex must send a request to the local recorder');
    const input = request.input.map(({ type, role, content }) => ({ type, role, content }));
    return JSON.stringify({ instructions: request.instructions, input, tools: request.tools });
  }
  const prompts = ['Suggest a picnic menu.', 'Plan CSV export for the orders list.'];
  const digest = value => createHash('sha256').update(value).digest('hex');
  const before = [];
  for (const prompt of prompts) before.push(digest(await capture(prompt)));
  run('codex', ['plugin', 'marketplace', 'add', project], options);
  run('codex', ['plugin', 'add', 'ai-tooling@ai-tooling'], options);
  for (const [i, prompt] of prompts.entries()) assert.equal(digest(await capture(prompt)), before[i], prompt);
  for (const name of names) {
    const request = JSON.parse(await capture(`$ai-tooling:${name} Check the local preview.`));
    const blocks = request.input.flatMap(item => item.content ?? []);
    const loaded = names.filter(candidate => blocks.some(block => block.text?.includes(`<name>ai-tooling:${candidate}</name>`)));
    assert.deepEqual(loaded, [name], 'Only the explicitly selected skill should load');
    const skill = read(`skills/${name}/SKILL.md`).trim().replaceAll('\r\n', '\n');
    assert.ok(blocks.some(block => block.text?.replaceAll('\r\n', '\n').includes(skill)), `Codex must load the complete ${name} instructions`);
  }
});

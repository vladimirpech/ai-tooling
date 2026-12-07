import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { load as parseYaml } from 'js-yaml';

const source = fileURLToPath(new URL('../', import.meta.url));
const skill = 'skills/coding-orchestrator/SKILL.md';
const policy = 'skills/coding-orchestrator/agents/openai.yaml';
const reference = 'skills/coding-orchestrator/references/workers.md';
const role = 'agents/explorer.toml';
const manifest = '.ai-tooling.json';
const explicitPolicy = 'policy:\n  allow_implicit_invocation: false\n';
const digest = data => createHash('sha256').update(data).digest('hex');

function fixture(t, { generate = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-deploy-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = path.join(root, 'project');
  const home = path.join(root, 'home');
  function write(base, file, content) {
    const filename = path.join(base, file);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, content);
  }
  const generated = (file, content) => write(project, '.generated/.agents/' + file, content);
  write(project, 'scripts/codex.mjs', fs.readFileSync(path.join(source, 'scripts/codex.mjs')));
  fs.symlinkSync(path.join(source, 'node_modules'), path.join(project, 'node_modules'), 'junction');
  const env = { ...process.env, CODEX_HOME: home };
  if (generate) {
    fs.cpSync(path.join(source, '.rulesync'), path.join(project, '.rulesync'), { recursive: true });
    fs.copyFileSync(path.join(source, 'rulesync.jsonc'), path.join(project, 'rulesync.jsonc'));
    const cli = path.join(source, 'node_modules/rulesync/dist/cli/index.js');
    const r = spawnSync(process.execPath, [cli, 'generate', '--delete'], { cwd: project, env, encoding: 'utf8' });
    assert.ifError(r.error);
    assert.equal(r.status, 0, r.stderr);
  } else {
    generated(skill, 'Managed skill\n');
    generated(policy, explicitPolicy);
    generated(reference, 'Worker brief\n');
    // Older checkouts may already have these generated files.
    write(project, '.generated/AGENTS.md', 'Obsolete global instructions\n');
    write(project, '.generated/.codex/' + role, 'description = "Obsolete explorer"\n');
  }
  return {
    home, root, env, generated,
    removeGenerated: file => fs.unlinkSync(path.join(project, '.generated/.agents', file)),
    write: (file, text) => write(home, file, text),
    read: file => fs.readFileSync(path.join(home, file), 'utf8'),
    exists: file => fs.existsSync(path.join(home, file)),
    run(command, failure) {
      const r = spawnSync(process.execPath, [path.join(project, 'scripts/codex.mjs'), command], {
        cwd: root, env, encoding: 'utf8',
      });
      assert.ifError(r.error);
      if (failure) {
        assert.equal(r.status, 1, r.stderr);
        assert.match(r.stderr, failure);
      } else {
        assert.equal(r.status, 0, r.stderr);
      }
    },
  };
}

// An installation produced by the previous AI tooling installer. Its TOML is
// syntactically valid, but Codex treats the user's max_threads as a duplicate.
function earlierInstall(f, rulesRecord = {}) {
  const rules = '<!-- BEGIN AI TOOLING -->\nOld coding rule\n<!-- END AI TOOLING -->\n';
  const config = '# BEGIN AI TOOLING\n[agents]\nmax_concurrent_threads_per_session = 10\n'
    + 'default_subagent_model = "gpt-6.1-terra"\n# END AI TOOLING\n';
  const oldRole = 'name = "explorer"\n';
  const current = {
    assets: { [role]: digest(oldRole), [skill]: digest('Earlier skill\n') },
    directories: ['skills/coding-orchestrator'],
    rules: { digest: digest(rules), removeFile: false, ...rulesRecord },
    config: { digest: digest(config), table: true, keys: ['max_concurrent_threads_per_session', 'default_subagent_model'] },
  };
  f.write(skill, 'Earlier skill\n');
  f.write(role, oldRole);
  f.write('AGENTS.md', 'Above\n' + rules + 'Below\n');
  f.write('config.toml', 'model = "personal"\n' + config + 'max_threads = 3\n');
  f.write(manifest, JSON.stringify({ version: 1, current }));
  return { rules, config };
}

test('installs, updates and removes only skills while preserving personal files and settings', t => {
  const f = fixture(t);
  const settings = 'model = "personal"\r\n[agents]\r\nmax_threads = 3\r\n';
  const rules = '# My instructions\r\nPersonal note without a final newline';
  f.write('config.toml', settings);
  f.write('AGENTS.md', rules);
  f.write(role, 'Personal explorer\n');
  f.write('skills/.system/keep.txt', 'Built in\n');
  f.write('skills/coding-orchestrator/notes.md', 'Personal notes\n');
  const prev = ['config.toml', 'AGENTS.md'].map(name => fs.statSync(path.join(f.home, name)));
  f.run('install');
  assert.equal(f.read(skill), 'Managed skill\n');
  assert.equal(f.read(policy), explicitPolicy);
  const firstManifest = f.read(manifest);
  f.run('install');
  assert.equal(f.read(manifest), firstManifest);
  f.generated(skill, 'Updated skill\n');
  f.removeGenerated(reference);
  f.run('install');
  assert.equal(f.read(skill), 'Updated skill\n');
  assert.ok(!f.exists('skills/coding-orchestrator/references'));
  f.run('uninstall');
  f.run('uninstall');
  assert.equal(f.read('config.toml'), settings);
  assert.equal(f.read('AGENTS.md'), rules);
  for (const [i, name] of ['config.toml', 'AGENTS.md'].entries()) {
    assert.equal(fs.statSync(path.join(f.home, name)).mtimeMs, prev[i].mtimeMs);
  }
  assert.equal(f.read(role), 'Personal explorer\n');
  assert.equal(f.read('skills/.system/keep.txt'), 'Built in\n');
  assert.equal(f.read('skills/coding-orchestrator/notes.md'), 'Personal notes\n');
  assert.ok(!f.exists(skill));
  assert.ok(!f.exists(manifest));
});

test('a clean Rulesync generation ships both planners, the implementation and debug skills, and the linked worker briefs', t => {
  const f = fixture(t, { generate: true });
  f.run('install');
  const assets = Object.keys(JSON.parse(f.read(manifest)).current.assets).sort();
  assert.deepEqual(assets, [
    skill, policy, reference, 'skills/coding-orchestrator/references/codex.md',
    'skills/coding-orchestrator/references/dev-servers.md',
    'skills/debug-code/SKILL.md', 'skills/debug-code/agents/openai.yaml',
    'skills/plan-feature/SKILL.md', 'skills/plan-feature/agents/openai.yaml',
    'skills/plan-with-user/SKILL.md', 'skills/plan-with-user/agents/openai.yaml',
  ].sort());
  for (const file of assets.filter(name => name.endsWith('openai.yaml'))) {
    assert.equal(parseYaml(f.read(file)).policy.allow_implicit_invocation, false);
  }
  assert.match(f.read(skill), /\(references\/workers\.md\)/);
  assert.match(f.read(reference), /Independent reviewer/);
  assert.match(f.read(reference), /\]\(dev-servers\.md\)/);
  assert.ok(!f.exists('AGENTS.md'));
  assert.ok(!f.exists('config.toml'));
  assert.ok(!f.exists('agents'));
  f.run('uninstall');
  assert.ok(!f.exists('skills/plan-feature'));
  assert.ok(!f.exists('skills/plan-with-user'));
});

test('rejects a missing or implicit skill policy before publishing any changes', t => {
  const f = fixture(t);
  f.removeGenerated(policy);
  f.run('install', /allow_implicit_invocation/);
  assert.ok(!f.exists(skill));
  f.generated(policy, explicitPolicy);
  f.run('install');
  f.generated(skill, 'Updated skill\n');
  f.generated(policy, 'policy:\n  allow_implicit_invocation: true\n');
  f.run('install', /allow_implicit_invocation/);
  assert.equal(f.read(skill), 'Managed skill\n');
  assert.equal(f.read(policy), explicitPolicy);
});

test('the native Codex loader preserves coding and non-coding prompts without a skill mention', t => {
  const f = fixture(t, { generate: true });
  fs.mkdirSync(f.home);
  const prompts = ['Suggest a picnic menu.', 'Plan CSV export for the orders list.'];
  function capture(prompt) {
    const r = spawnSync('codex', ['debug', 'prompt-input', prompt], {
      cwd: f.root, env: f.env, encoding: 'utf8', timeout: 20000, maxBuffer: 16 * 1024 * 1024,
    });
    if (r.error?.code === 'ENOENT') return null;
    assert.ifError(r.error);
    assert.equal(r.status, 0, r.stderr);
    // Chat item IDs and creation timestamps vary on every capture.
    const input = JSON.parse(r.stdout).map(({ type, role, content, tools }) => ({ type, role, content, tools }));
    return digest(JSON.stringify(input));
  }
  const before = prompts.map(capture);
  if (before[0] === null) return t.skip('Codex CLI is not installed');
  f.run('install');
  for (const [i, prompt] of prompts.entries()) {
    assert.equal(capture(prompt), before[i], prompt);
  }
});

test('upgrades a managed installation, releases saved personal instructions and preserves the personal thread alias', t => {
  const f = fixture(t);
  earlierInstall(f, { restore: 'Personal preamble\r\n' });
  f.run('install');
  assert.equal(f.read('AGENTS.md'), 'Above\nPersonal preamble\r\nBelow\n');
  assert.equal(f.read('config.toml'), 'model = "personal"\n[agents]\nmax_threads = 3\n');
  assert.ok(!f.exists(role));
  assert.equal(f.read(skill), 'Managed skill\n');
  f.write('AGENTS.md', 'My later edit\n');
  f.run('install');
  f.run('uninstall');
  assert.equal(f.read('AGENTS.md'), 'My later edit\n');
  assert.equal(f.read('config.toml'), 'model = "personal"\n[agents]\nmax_threads = 3\n');
});

test('Codex strict startup accepts a personal max_threads on fresh install and after a duplicate-alias upgrade', t => {
  const f = fixture(t);
  const version = spawnSync('codex', ['--version'], { cwd: f.root, env: f.env, encoding: 'utf8' });
  if (version.error?.code === 'ENOENT') return t.skip('Codex CLI is not installed');
  assert.ifError(version.error);
  const check = () => spawnSync('codex', ['app-server', '--strict-config', '--print-startup-config'], {
    cwd: f.root, env: f.env, encoding: 'utf8', timeout: 15000,
  });
  f.write('config.toml', '[agents]\nmax_threads = 3\n');
  f.run('install');
  const fresh = check();
  assert.equal(fresh.status, 0, fresh.stdout + fresh.stderr);
  f.run('uninstall');
  earlierInstall(f);
  const broken = check();
  assert.notEqual(broken.status, 0);
  assert.match(broken.stdout + broken.stderr, /duplicate field.*max_concurrent_threads_per_session/);
  f.run('install');
  const repaired = check();
  assert.equal(repaired.status, 0, repaired.stdout + repaired.stderr);
});

test('removes only verified standalone legacy content and retains personal settings on both sides', t => {
  const f = fixture(t);
  const preamble = '# Personal instructions\n\n';
  const legacy = body => '# BEGIN CODEX ORCHESTRATOR\n' + body + '# END CODEX ORCHESTRATOR\n';
  const previous = preamble + legacy('# Legacy orchestration\n');
  f.write('.orchestrator-backup/AGENTS.md.orig', preamble);
  f.write('.orchestrator-backup/manifest.json', JSON.stringify({
    schema_version: 2, agents_md_existed: true,
    agents_md_orig_sha256: digest(preamble), agents_md_post_sha256: digest(previous),
    managed_agent_files: ['explorer.toml'], agent_files: { 'explorer.toml': { existed: false } },
  }));
  f.write(role, 'My replacement for the old role\n');
  f.write('AGENTS.md', previous + 'Personal note\n');
  f.write('config.toml', 'model = "personal"\n' + legacy('[agents]\nmax_threads = 10\n') + 'max_depth = 2\n');
  f.run('install');
  assert.equal(f.read('AGENTS.md'), preamble + 'Personal note\n');
  assert.equal(f.read('config.toml'), 'model = "personal"\n[agents]\nmax_depth = 2\n');
  assert.equal(f.read(role), 'My replacement for the old role\n');
  f.run('uninstall');
  const customized = legacy('[agents]\nmax_threads = 2\n');
  f.write('config.toml', customized);
  f.run('install');
  assert.equal(f.read('config.toml'), customized);
});

test('preserves untracked marked files and refuses to discard edits to formerly managed globals and roles', t => {
  const f = fixture(t);
  const manual = '# BEGIN CODEX ORCHESTRATOR\nMy instructions\n# END CODEX ORCHESTRATOR\n';
  f.write('AGENTS.md', manual);
  f.run('install');
  f.run('uninstall');
  assert.equal(f.read('AGENTS.md'), manual);
  earlierInstall(f);
  for (const [file, replace, failure] of [
    ['AGENTS.md', 'Old coding rule', /Managed block in AGENTS.md has changed/],
    ['config.toml', 'gpt-6.1-terra', /Managed block in config.toml has changed/],
    [role, 'explorer', /Modified managed file agents\/explorer.toml/],
  ]) {
    const original = f.read(file);
    const edited = original.replace(replace, 'my edit');
    f.write(file, edited);
    f.run('install', failure);
    f.run('uninstall', failure);
    assert.equal(f.read(file), edited);
    assert.equal(f.read(skill), 'Earlier skill\n');
    f.write(file, original);
  }
});

test('preserves separators added around managed rules and removes files created entirely by the old install', t => {
  const f = fixture(t);
  const { rules, config } = earlierInstall(f);
  const old = JSON.parse(f.read(manifest));
  Object.assign(old.current.rules, { leading: '\n', leadingPrefixDigest: digest('Original') });
  old.current.config.removeFile = true;
  f.write(manifest, JSON.stringify(old));
  f.write('AGENTS.md', 'Original\nAdditional personal rule\n' + rules);
  f.write('config.toml', config);
  f.run('install');
  assert.equal(f.read('AGENTS.md'), 'Original\nAdditional personal rule\n');
  assert.ok(!f.exists('config.toml'));
});

test('protects edited skills, unrelated collisions and symlink targets before changing any files', t => {
  const f = fixture(t);
  f.run('uninstall');
  assert.ok(!fs.existsSync(f.home));
  f.write(skill, 'Personal skill\n');
  f.run('install', /Untracked file skills\/coding-orchestrator\/SKILL.md/);
  assert.ok(!f.exists(policy));
  fs.unlinkSync(path.join(f.home, skill));
  f.write('outside/notes.md', 'Personal notes\n');
  fs.symlinkSync(path.join(f.home, 'outside'), path.join(f.home, 'skills/coding-orchestrator/agents'), 'junction');
  f.run('install', /Expected a real directory/);
  assert.ok(!f.exists(skill));
  assert.equal(f.read('outside/notes.md'), 'Personal notes\n');
  fs.unlinkSync(path.join(f.home, 'skills/coding-orchestrator/agents'));
  f.run('install');
  f.write(reference, 'Edited worker brief\n');
  f.run('install', /Modified managed file/);
  f.run('uninstall', /Modified managed file/);
  assert.equal(f.read(reference), 'Edited worker brief\n');
  assert.ok(f.exists(skill));
});

test('resumes a partially applied upgrade and rejects a concurrent writer', t => {
  const f = fixture(t);
  const { rules } = earlierInstall(f);
  const { current } = JSON.parse(f.read(manifest));
  f.run('install');
  const { current: pending } = JSON.parse(f.read(manifest));
  f.write(manifest, JSON.stringify({ version: 1, current, pending }));
  f.write('AGENTS.md', 'Above\n' + rules + 'Below\n');
  const lock = '.ai-tooling-lock-' + process.pid + '-bdb48cc8-bdc8-4ed9-ac76-c7a670197290';
  f.write(lock, '');
  f.run('install', /Another AI tooling deployment is running/);
  assert.match(f.read('AGENTS.md'), /Old coding rule/);
  fs.unlinkSync(path.join(f.home, lock));
  f.run('install');
  assert.equal(f.read('AGENTS.md'), 'Above\nBelow\n');
  assert.equal(f.read('config.toml'), 'model = "personal"\n[agents]\nmax_threads = 3\n');
  assert.deepEqual(JSON.parse(f.read(manifest)), { version: 1, current: pending });
  f.run('uninstall');
  assert.ok(!f.exists(manifest));
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { parse } from 'smol-toml';

const source = fileURLToPath(new URL('../', import.meta.url));
const role = 'agents/explorer.toml';
const skill = 'skills/coding-orchestrator/SKILL.md';
const defaults = '[agents]\nmax_concurrent_threads_per_session = 10\nmax_depth = 1\n'
  + 'default_subagent_model = "example-agent"\ndefault_subagent_reasoning_effort = "medium"\n';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-deploy-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = path.join(root, 'project');
  const home = path.join(root, 'home');
  function write(base, file, content) {
    const filename = path.join(base, file);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, content);
  }
  const generated = (file, content) => write(project, `.generated/${file}`, content);
  generated('AGENTS.md', 'Verify the changed behavior.\n');
  generated(`.codex/${role}`, 'description = "Generated role"\n');
  generated('.agents/skills/coding-orchestrator/SKILL.md', 'Managed skill\n');
  generated('.agents/skills/coding-orchestrator/agents/openai.yaml', 'allow_implicit_invocation: false\n');
  write(project, '.rulesync/codex/agent-defaults.toml', defaults);
  write(project, 'scripts/codex.mjs', fs.readFileSync(path.join(source, 'scripts/codex.mjs')));
  fs.symlinkSync(path.join(source, 'node_modules'), path.join(project, 'node_modules'), 'junction');
  return {
    home,
    generated,
    removeGenerated: file => fs.unlinkSync(path.join(project, '.generated', file)),
    write: (file, text) => write(home, file, text),
    read: file => fs.readFileSync(path.join(home, file), 'utf8'),
    exists: file => fs.existsSync(path.join(home, file)),
    run(command, failure) {
      const { status, stderr, error } = spawnSync(process.execPath, [path.join(project, 'scripts/codex.mjs'), command], {
        cwd: root,
        env: { ...process.env, CODEX_HOME: home },
        encoding: 'utf8',
      });
      assert.ifError(error);
      if (failure) {
        assert.equal(status, 1, stderr);
        assert.match(stderr, failure);
      } else {
        assert.equal(status, 0, stderr);
      }
    },
  };
}

test('installs, updates and removes native artifacts while preserving personal settings and files', t => {
  const f = fixture(t);
  const personalConfig = 'model = "custom"\nmodel_reasoning_effort = "high"\n\n'
    + '["agents"] # personal\nmax_depth = 7\ncustom_key = true\n\n[agents.custom]\nenabled = true\n';
  const personalRules = '# My instructions\r\nMy sentence has no final newline.';
  f.write('config.toml', personalConfig);
  f.write('AGENTS.md', personalRules);
  f.write('agents/personal.toml', 'Personal role.\n');
  f.write('skills/.system/keep.txt', 'Built in.\n');
  f.write('skills/coding-orchestrator/notes.md', 'Local notes.\n');
  const personalInode = fs.statSync(path.join(f.home, 'AGENTS.md')).ino;
  f.run('install');
  assert.equal(fs.statSync(path.join(f.home, 'AGENTS.md')).ino, personalInode);
  assert.ok(f.read('AGENTS.md').startsWith(personalRules + '\r\n<!-- BEGIN AI TOOLING -->'));
  assert.equal(f.read(role), 'description = "Generated role"\n');
  assert.equal(f.read(skill), 'Managed skill\n');
  const installed = f.read('config.toml');
  assert.equal(parse(installed).agents.default_subagent_model, 'example-agent');
  assert.equal(parse(installed).agents.max_depth, 7);
  assert.equal(parse(installed).model_reasoning_effort, 'high');
  f.run('install');
  assert.equal(f.read('config.toml'), installed);
  f.generated(`.codex/${role}`, 'description = "Updated role"\n');
  f.generated('.codex/agents/renamed.toml', 'description = "New role"\n');
  f.removeGenerated('.agents/skills/coding-orchestrator/agents/openai.yaml');
  f.run('install');
  assert.equal(f.read(role), 'description = "Updated role"\n');
  assert.ok(f.exists('agents/renamed.toml'));
  assert.ok(!f.exists('skills/coding-orchestrator/agents/openai.yaml'));
  assert.ok(!f.exists('skills/coding-orchestrator/agents'));
  f.run('uninstall');
  f.run('uninstall');
  assert.equal(f.read('config.toml'), personalConfig);
  assert.equal(f.read('AGENTS.md'), personalRules);
  assert.equal(f.read('agents/personal.toml'), 'Personal role.\n');
  assert.equal(f.read('skills/.system/keep.txt'), 'Built in.\n');
  assert.equal(f.read('skills/coding-orchestrator/notes.md'), 'Local notes.\n');
  assert.ok(!f.exists(role));
  assert.ok(!f.exists(skill));
  assert.ok(!f.exists('.ai-tooling.json'));
});

test('replaces a verified legacy block and keeps personal text on both sides during every operation', t => {
  const f = fixture(t);
  const preamble = '# Personal preferences\nUse the spelling in my existing notes.\n\n';
  const legacy = body => `# BEGIN CODEX ORCHESTRATOR\n${body}# END CODEX ORCHESTRATOR\n`;
  const previous = preamble + legacy('# Legacy orchestration\n');
  const hash = text => createHash('sha256').update(text).digest('hex');
  f.write('.orchestrator-backup/AGENTS.md.orig', preamble);
  f.write('.orchestrator-backup/manifest.json', JSON.stringify({
    schema_version: 2, agents_md_existed: true,
    agents_md_orig_sha256: hash(preamble), agents_md_post_sha256: hash(previous),
  }));
  f.write('AGENTS.md', previous + 'Personal note.\n');
  f.write('config.toml', 'model = "personal"\n\n' + legacy(defaults));
  f.run('install');
  assert.doesNotMatch(f.read('AGENTS.md'), /Legacy orchestration/);
  assert.ok(f.read('AGENTS.md').startsWith(preamble + '<!-- BEGIN AI TOOLING -->'));
  assert.ok(f.read('AGENTS.md').endsWith('<!-- END AI TOOLING -->\nPersonal note.\n'));
  assert.doesNotMatch(f.read('config.toml'), /CODEX ORCHESTRATOR/);
  f.write('AGENTS.md', f.read('AGENTS.md') + 'Added after install.\n');
  f.write('config.toml', f.read('config.toml') + 'extra = "personal"\n');
  f.run('install');
  f.run('uninstall');
  assert.equal(f.read('AGENTS.md'), preamble + 'Personal note.\nAdded after install.\n');
  assert.equal(f.read('config.toml'), 'model = "personal"\n\n[agents]\nextra = "personal"\n');
});

test('releases personal text held by an earlier installer on upgrade and retains subsequent edits', t => {
  const f = fixture(t);
  const personal = '# My preferences\r\nUse my original formatting.\r\n\r\n';
  const above = 'Written above the managed section.\n';
  const below = 'Written below the managed section.\n';
  f.write('AGENTS.md', '');
  f.run('install');
  const manifest = JSON.parse(f.read('.ai-tooling.json'));
  manifest.current.rules.restore = personal;
  f.write('.ai-tooling.json', JSON.stringify(manifest));
  f.write('AGENTS.md', above + f.read('AGENTS.md') + below);
  f.generated('AGENTS.md', 'New managed guidance.\n');
  f.run('install');
  const upgraded = f.read('AGENTS.md');
  assert.ok(upgraded.startsWith(above + personal + '<!-- BEGIN AI TOOLING -->'));
  assert.ok(upgraded.endsWith('<!-- END AI TOOLING -->\n' + below));
  assert.equal(JSON.parse(f.read('.ai-tooling.json')).current.rules.restore, undefined);
  const edit = personal.replace('original', 'updated');
  f.write('AGENTS.md', upgraded.replace(personal, edit));
  f.run('install');
  assert.equal(f.read('AGENTS.md'), upgraded.replace(personal, edit));
  f.run('uninstall');
  assert.equal(f.read('AGENTS.md'), above + edit + below);
});

test('appends alongside unverified legacy content and protects edits made inside its own section', t => {
  const f = fixture(t);
  const manual = '# BEGIN CODEX ORCHESTRATOR\nMy hand-written procedure.\n# END CODEX ORCHESTRATOR\n';
  f.write('AGENTS.md', manual);
  f.run('install');
  const initial = f.read('AGENTS.md');
  assert.ok(initial.startsWith(manual + '<!-- BEGIN AI TOOLING -->'));
  const edited = initial.replace('Verify the changed behavior.', 'Also check my local scenario.');
  f.write('AGENTS.md', edited);
  f.run('install', /Managed block in AGENTS.md has changed/);
  f.run('uninstall', /Managed block in AGENTS.md has changed/);
  assert.equal(f.read('AGENTS.md'), edited);
  f.write('AGENTS.md', initial);
  f.run('uninstall');
  assert.equal(f.read('AGENTS.md'), manual);
});

test('retains the newline of a personal rule added above a previously appended block', t => {
  const f = fixture(t);
  f.write('AGENTS.md', 'Existing text without a final newline');
  f.run('install');
  const content = f.read('AGENTS.md').replace('<!-- BEGIN AI TOOLING -->', 'A later personal rule.\n<!-- BEGIN AI TOOLING -->');
  f.write('AGENTS.md', content);
  f.run('install');
  f.run('uninstall');
  assert.equal(f.read('AGENTS.md'), 'Existing text without a final newline\nA later personal rule.\n');
});

test('passes an empty home through repeated install and uninstall and refuses changed assets', t => {
  const f = fixture(t);
  f.run('uninstall');
  assert.ok(!fs.existsSync(f.home));
  f.run('install');
  const initialRules = f.read('AGENTS.md');
  f.write(role, 'description = "User edit"\n');
  f.generated('AGENTS.md', 'Updated managed rule.\n');
  f.run('install', /Modified managed file agents\/explorer.toml/);
  f.run('uninstall', /Modified managed file agents\/explorer.toml/);
  assert.equal(f.read('AGENTS.md'), initialRules);
  assert.equal(f.read(role), 'description = "User edit"\n');
  f.write(role, 'description = "Generated role"\n');
  f.run('uninstall');
  assert.ok(!f.exists('AGENTS.md'));
  assert.ok(!f.exists('config.toml'));
  assert.ok(!f.exists(role));
  assert.ok(!f.exists(skill));
  assert.ok(!f.exists('skills/coding-orchestrator'));
});

test('rejects untracked role collisions and skill symlink targets before changing any files', t => {
  const f = fixture(t);
  f.write(role, 'description = "Generated role"\n');
  f.run('install', /Untracked file agents\/explorer.toml/);
  assert.ok(!f.exists('AGENTS.md'));
  fs.unlinkSync(path.join(f.home, role));
  f.write('other/notes.md', 'Personal notes.\n');
  fs.symlinkSync(path.join(f.home, 'other'), path.join(f.home, 'skills'), 'junction');
  f.run('install', /Expected a real directory/);
  assert.ok(!f.exists('AGENTS.md'));
  assert.equal(f.read('other/notes.md'), 'Personal notes.\n');
});

test('retries a partially written installation and rejects another active writer', t => {
  const f = fixture(t);
  const manifest = '.ai-tooling.json';
  f.run('install');
  const { current } = JSON.parse(f.read(manifest));
  const originalRules = f.read('AGENTS.md');
  f.generated('AGENTS.md', 'Updated managed rule.\n');
  f.generated(`.codex/${role}`, 'description = "Updated role"\n');
  f.run('install');
  const { current: pending } = JSON.parse(f.read(manifest));
  f.write(manifest, JSON.stringify({ version: 1, current, pending }));
  f.write('AGENTS.md', originalRules);

  const lock = `.ai-tooling-lock-${process.pid}-bdb48cc8-bdc8-4ed9-ac76-c7a670197290`;
  f.write(lock, '');
  f.run('install', /Another AI tooling deployment is running/);
  assert.equal(f.read('AGENTS.md'), originalRules);
  fs.unlinkSync(path.join(f.home, lock));

  f.run('install');
  assert.match(f.read('AGENTS.md'), /Updated managed rule/);
  assert.equal(f.read(role), 'description = "Updated role"\n');
  assert.deepEqual(JSON.parse(f.read(manifest)), { version: 1, current: pending });
  f.run('uninstall');
  assert.ok(!f.exists(role));
});

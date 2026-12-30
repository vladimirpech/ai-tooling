import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { load as parseYaml } from 'js-yaml';
import { parse } from 'smol-toml';

const project = fileURLToPath(new URL('../', import.meta.url));
const home = path.resolve(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'));
const manifestPath = '.ai-tooling.json';
const rulesPath = 'AGENTS.md';
const configPath = 'config.toml';
const markers = {
  [rulesPath]: ['<!-- BEGIN AI TOOLING -->', '<!-- END AI TOOLING -->'],
  [configPath]: ['# BEGIN AI TOOLING', '# END AI TOOLING'],
};
const legacyMarkers = ['# BEGIN CODEX ORCHESTRATOR', '# END CODEX ORCHESTRATOR'];
// Recognize the standalone installer's config by its marked, stock values.
const legacyAgentDefaults = {
  max_threads: 10, max_concurrent_threads_per_session: 10, max_depth: 1,
  default_subagent_model: 'gpt-6.1-terra', default_subagent_reasoning_effort: 'medium',
};
// v4.3 shipped these exact role files without ownership markers.
const legacyRoles = new Map(Object.entries({
  'explorer.toml': '22df26d364234101467dd9e96dded277abbec13dfcbce9ded8047e2afbd4c66f',
  'code_builder.toml': '9f2b2dbd40fc0b27fc6f97572da6ce4437f1ec87a5a2e99c693cc4361fe578dd',
  'ui_builder.toml': '1bb2f92eb35ef90ea0986895601791dfb0e351a0fa2e4ace23e78cb562f72e26',
  'code_builder_deep.toml': '1ad6fabfe0d82b9174f16c51f43834e39c0395e23a13e0f12efc26799d6e44ef',
}));

const digest = data => createHash('sha256').update(data).digest('hex');
const newline = text => /\r?\n/.exec(text)?.[0] ?? '\n';
const emptyState = () => ({ assets: {}, directories: [], rules: null, config: null });

function stat(filename) {
  return fs.lstatSync(filename, { throwIfNoEntry: false });
}

function verifiedDirectory(segments, strict = true) {
  let filename = home;
  for (const segment of ['', ...segments]) {
    filename = path.join(filename, segment);
    const entry = stat(filename);
    if (!entry) return null;
    if (!entry.isDirectory()) {
      if (strict) throw new Error(`Expected a real directory at ${filename}`);
      return null;
    }
  }
  return filename;
}

function readTarget(relativePath) {
  const segments = relativePath.split('/');
  const directory = verifiedDirectory(segments.slice(0, -1));
  if (!directory) return null;
  const filename = path.join(directory, segments.at(-1));
  const entry = stat(filename);
  if (!entry) return null;
  if (!entry.isFile()) throw new Error(`Expected a regular file at ${filename}`);
  return { data: fs.readFileSync(filename), mode: entry.mode & 0o777 };
}

function safeSegments(relativePath) {
  const segments = relativePath.split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..' || /[\\:\0]/.test(segment))) {
    return null;
  }
  return segments;
}

const isSkillPath = segments => segments[0] === 'skills' && segments.length >= 2 && !segments[1].startsWith('.');

function isAsset(relativePath) {
  const segments = safeSegments(relativePath);
  if (!segments) return false;
  if (segments[0] === 'agents') return segments.length === 2 && segments[1].endsWith('.toml');
  return segments.length >= 3 && isSkillPath(segments);
}

function collectAssets() {
  const directory = path.join(project, '.generated/.agents/skills');
  if (!stat(directory)?.isDirectory()) throw new Error('Missing generated Codex skills; run npm run generate');
  const assets = new Map();
  function collect(parent, relativePath) {
    for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
      const filename = path.join(parent, entry.name);
      const childPath = `${relativePath}/${entry.name}`;
      if (entry.isDirectory()) collect(filename, childPath);
      else if (entry.isFile() && isAsset(childPath)) assets.set(childPath, fs.readFileSync(filename));
      else throw new Error(`Unexpected generated asset ${childPath}`);
    }
  }
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const skill = `skills/${entry.name}`;
    if (!entry.isDirectory() || !isSkillPath(skill.split('/'))) throw new Error(`Unexpected generated skill ${skill}`);
    collect(path.join(directory, entry.name), skill);
    if (!assets.has(`${skill}/SKILL.md`)) throw new Error(`Missing ${skill}/SKILL.md`);
    const metadata = assets.get(`${skill}/agents/openai.yaml`);
    if (!metadata || parseYaml(metadata.toString('utf8'))?.policy?.allow_implicit_invocation !== false) {
      throw new Error(`${skill} must set policy.allow_implicit_invocation to false for user-level installation`);
    }
  }
  if (!assets.size) throw new Error('No generated Codex skills found');
  return assets;
}

function skillDirectories(assets) {
  const directories = new Set();
  for (const asset of assets) {
    for (let directory = path.posix.dirname(asset); directory !== 'skills'; directory = path.posix.dirname(directory)) {
      directories.add(directory);
    }
  }
  return directories;
}

function removeEmptyDirectories(directories) {
  for (const directory of [...directories].sort((a, b) => b.length - a.length)) {
    const filename = verifiedDirectory(directory.split('/'), false);
    if (!filename) continue;
    try {
      fs.rmdirSync(filename);
    } catch (error) {
      if (!['ENOTEMPTY', 'EEXIST', 'ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
    }
  }
}

function readBlock(text, tags, label, strict = true) {
  const markerLines = [];
  for (const line of text.matchAll(/[^\n]+(?:\n|$)/g)) {
    const tag = tags.indexOf(line[0].replace(/\r?\n$/, ''));
    if (tag !== -1) markerLines.push({ tag, start: line.index, end: line.index + line[0].length });
  }
  if (!markerLines.length) return null;
  const [begin, end] = markerLines;
  if (markerLines.length !== 2 || begin.tag !== 0 || end.tag !== 1) {
    if (!strict) return null;
    throw new Error(`Malformed ownership markers in ${label}`);
  }
  return {
    start: begin.start,
    end: end.end,
    body: text.slice(begin.end, end.start),
    digest: digest(text.slice(begin.start, end.end)),
  };
}

function replaceBlock(text, block, record, replacement = '') {
  const suffix = text.slice(block.end);
  let prefix = text.slice(0, block.start);
  if (record?.leading && prefix.endsWith(record.leading) && !suffix && !replacement) {
    const original = prefix.slice(0, -record.leading.length);
    if (digest(original) === record.leadingPrefixDigest) prefix = original;
  }
  return prefix + replacement + suffix;
}

function verifiedLegacyRules(text, block, previous) {
  const expected = previous.agents_md_post_sha256;
  if (!expected) return false;
  if (digest(text) === expected) return true;

  // Verify the old tool's section even when personal notes have changed around it.
  const section = text.slice(block.start, block.end);
  if (digest(section) === expected) return true;
  const original = readTarget('.orchestrator-backup/AGENTS.md.orig');
  if (!original || digest(original.data) !== previous.agents_md_orig_sha256) return false;
  const prefix = original.data.toString('utf8');
  const separator = newline(section);
  const prefixes = [prefix, prefix.trimEnd() + separator, prefix.trimEnd() + separator + separator];
  return prefixes.some(candidate => digest(candidate + section) === expected);
}

function removeRulesBlock(text, block, record) {
  // Some older manifests hold personal instructions that were displaced on install.
  const saved = record.restore ?? '';
  const alreadyPresent = text.slice(0, block.start).includes(saved) || text.slice(block.end).includes(saved);
  return replaceBlock(text, block, record, alreadyPresent ? '' : saved);
}

function configMatches(text, expected) {
  try {
    return isDeepStrictEqual(parse(text), expected);
  } catch {
    return false;
  }
}

function parseConfig(text) {
  try {
    return parse(text);
  } catch {
    throw new Error('config.toml contains invalid TOML');
  }
}

function removeConfigBlock(text, block, record) {
  const expected = parseConfig(text);
  for (const name of record.keys) delete expected.agents[name];
  if (record.table && !Object.keys(expected.agents).length) delete expected.agents;
  const withoutBlock = replaceBlock(text, block, record);
  if (configMatches(withoutBlock, expected)) return withoutBlock;
  // Keep the table header if personal entries after the managed block depend on it.
  if (record.table) {
    const withHeader = replaceBlock(text, block, record, `[agents]${newline(text)}`);
    expected.agents ??= Object.create(null);
    if (configMatches(withHeader, expected)) return withHeader;
  }
  throw new Error('Cannot remove the managed config.toml block without moving personal settings');
}

function legacyRecord(relativePath, text, block, previous) {
  const record = { digest: block.digest, legacy: true };
  if (relativePath === rulesPath) {
    return verifiedLegacyRules(text, block, previous) ? { ...record, removeFile: previous.agents_md_existed === false } : null;
  }
  const contents = parseConfig(block.body);
  const keys = Object.keys(contents.agents ?? {});
  const stock = keys.length > 0 && keys.every(key => contents.agents[key] === legacyAgentDefaults[key]);
  return Object.keys(contents).length === 1 && stock ? { ...record, table: true, keys } : null;
}

function planGlobalRemoval(relativePath, records, previous) {
  if (!records.length && !previous) return null;
  const before = readTarget(relativePath);
  const text = before?.data.toString('utf8') ?? '';
  const legacy = !records.length || records.some(record => record.legacy);
  const block = readBlock(text, legacy ? legacyMarkers : markers[relativePath], relativePath, records.length > 0);
  if (!block) {
    if (records.some(record => record.restore && !text.includes(record.restore))) {
      throw new Error('The earlier managed block is missing and its saved personal instructions could not be located');
    }
    return null;
  }
  let record = records.find(candidate => candidate.digest === block.digest);
  if (!record && records.length) throw new Error(`Managed block in ${relativePath} has changed or is untracked`);
  record ??= legacyRecord(relativePath, text, block, previous);
  if (!record) return null;
  if (!Buffer.from(text).equals(before.data)) throw new Error(`${relativePath} must use UTF-8`);
  const result = relativePath === rulesPath ? removeRulesBlock(text, block, record) : removeConfigBlock(text, block, record);
  const after = result === '' && record.removeFile ? null : Buffer.from(result);
  return { record, change: { relativePath, before, after } };
}

function atomicWrite(relativePath, data, mode = 0o600) {
  const filename = path.join(home, relativePath);
  fs.mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
  const temporary = path.join(path.dirname(filename), `.ai-tooling-${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporary, data, { mode, flag: 'wx' });
    fs.chmodSync(temporary, mode);
    fs.renameSync(temporary, filename);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function saveManifest(installation) {
  atomicWrite(manifestPath, `${JSON.stringify(installation, null, 2)}\n`);
}

function withLock(apply) {
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  if (!stat(home)?.isDirectory()) throw new Error(`Expected a real directory at ${home}`);
  const name = `.ai-tooling-lock-${process.pid}-${randomUUID()}`;
  const filename = path.join(home, name);
  fs.writeFileSync(filename, '', { flag: 'wx', mode: 0o600 });
  try {
    // Register before checking so two live writers cannot both proceed.
    for (const entry of fs.readdirSync(home)) {
      const owner = /^\.ai-tooling-lock-(\d+)-[a-f0-9-]{36}$/.exec(entry);
      if (!owner || entry === name) continue;
      try {
        process.kill(Number(owner[1]), 0);
      } catch (error) {
        if (error.code === 'ESRCH') continue;
        if (error.code !== 'EPERM') throw error;
      }
      throw new Error('Another AI tooling deployment is running; retry when it finishes');
    }
    apply();
  } finally {
    fs.unlinkSync(filename);
  }
}

function verifyTarget(relativePath, before) {
  const actual = readTarget(relativePath);
  if (before ? !actual?.data.equals(before.data) : actual) {
    throw new Error(`${relativePath} changed during deployment; retry the command`);
  }
}

function deploy(install) {
  const manifest = readTarget(manifestPath);
  if (!install && !manifest) return;
  const installation = manifest ? JSON.parse(manifest.data) : { version: 1, current: emptyState() };
  if (installation.version !== 1) throw new Error('Unrecognized AI tooling installation metadata');
  const states = [installation.current];
  if (installation.pending) states.push(installation.pending);
  const current = emptyState();
  const next = emptyState();
  const changes = [];

  const backup = !manifest && readTarget('.orchestrator-backup/manifest.json');
  const metadata = backup ? JSON.parse(backup.data) : null;
  const previous = metadata?.schema_version === 2 ? metadata : null;
  const previousRoles = new Map();
  for (const [name, hash] of legacyRoles) {
    if (previous?.managed_agent_files?.includes(name) && previous.agent_files?.[name]?.existed === false) {
      previousRoles.set(`agents/${name}`, hash);
    }
  }
  const generated = install ? collectAssets() : new Map();
  const paths = new Set([...states.flatMap(state => Object.keys(state.assets)), ...previousRoles.keys(), ...generated.keys()]);
  for (const relativePath of paths) {
    if (!isAsset(relativePath)) throw new Error(`Invalid managed asset path ${relativePath}`);
    const before = readTarget(relativePath);
    const after = generated.get(relativePath) ?? null;
    if (before) {
      const hash = digest(before.data);
      const tracked = states.some(state => Object.hasOwn(state.assets, relativePath));
      const known = states.some(state => state.assets[relativePath] === hash);
      if (previousRoles.has(relativePath)) {
        // Only retire stock v4.3 files. A user may now own a role with this name.
        if (previousRoles.get(relativePath) !== hash) continue;
      } else if (!known) throw new Error(`${tracked ? 'Modified managed file' : 'Untracked file'} ${relativePath}`);
      current.assets[relativePath] = hash;
    }
    if (after) next.assets[relativePath] = digest(after);
    if (before && after ? !before.data.equals(after) : Boolean(before || after)) {
      changes.push({ relativePath, before, after });
    }
  }

  current.directories = [...new Set(states.flatMap(state => state.directories ?? []))];
  for (const directory of current.directories) {
    const segments = safeSegments(directory);
    if (!segments || !isSkillPath(segments)) throw new Error(`Invalid managed skill directory ${directory}`);
  }
  next.directories = [...skillDirectories(generated.keys())].filter(directory =>
    current.directories.includes(directory) || !verifiedDirectory(directory.split('/')));
  const obsoleteDirectories = current.directories.filter(directory => !next.directories.includes(directory));

  for (const [relativePath, field] of [[rulesPath, 'rules'], [configPath, 'config']]) {
    const records = states.map(state => state[field]).filter(Boolean);
    const removal = planGlobalRemoval(relativePath, records, previous);
    if (removal) {
      current[field] = removal.record;
      changes.push(removal.change);
    }
  }

  const settled = install ? { version: 1, current: next } : null;
  if (!changes.length && (settled ? isDeepStrictEqual(installation, settled) : !manifest)) return;
  // Publish entry points after their policy and references. Withdraw them first on uninstall.
  function entrypointOrder({ relativePath, after }) {
    if (!relativePath.endsWith('/SKILL.md')) return 0;
    return after ? 1 : -1;
  }
  changes.sort((a, b) => entrypointOrder(a) - entrypointOrder(b));
  withLock(() => {
    verifyTarget(manifestPath, manifest);
    for (const { relativePath, before } of changes) verifyTarget(relativePath, before);
    if (changes.length) {
      // Record both generations before applying changes so an interrupted run can resume.
      saveManifest({ version: 1, current, pending: next });
      for (const { relativePath, before, after } of changes) {
        verifyTarget(relativePath, before);
        const filename = path.join(home, relativePath);
        if (!after) fs.unlinkSync(filename);
        else atomicWrite(relativePath, after, before?.mode);
      }
    }
    removeEmptyDirectories(obsoleteDirectories);
    if (settled) saveManifest(settled);
    else fs.unlinkSync(path.join(home, manifestPath));
  });
}

try {
  const [command, ...args] = process.argv.slice(2);
  if (args.length || !['install', 'uninstall'].includes(command)) {
    throw new Error('Usage: node scripts/codex.mjs install|uninstall');
  }
  deploy(command === 'install');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

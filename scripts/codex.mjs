import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { parse, stringify } from 'smol-toml';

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
  const assets = new Map();
  for (const [source, target] of [['.codex/agents', 'agents'], ['.agents/skills', 'skills']]) {
    const directory = path.join(project, '.generated', source);
    if (!stat(directory)?.isDirectory()) throw new Error(`Missing generated directory ${source}`);
    function collect(parent, relativePath) {
      for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
        const filename = path.join(parent, entry.name);
        const childPath = `${relativePath}/${entry.name}`;
        if (target === 'skills' && entry.isDirectory()) collect(filename, childPath);
        else if (entry.isFile() && isAsset(childPath)) assets.set(childPath, fs.readFileSync(filename));
        else throw new Error(`Unexpected generated asset ${childPath}`);
      }
    }
    collect(directory, target);
  }
  return assets;
}

function skillDirectories(assets) {
  const directories = new Set();
  for (const asset of assets) {
    if (!asset.startsWith('skills/')) continue;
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

function insertBlock(text, at, tags, body, record) {
  const eol = newline(text);
  const content = body.replace(/\r?\n/g, eol);
  const block = `${tags[0]}${eol}${content}${content.endsWith(eol) ? '' : eol}${tags[1]}${eol}`;
  const leading = at > 0 && text[at - 1] !== '\n' ? eol : '';
  const updated = { ...record, digest: digest(block), leading };
  if (leading) updated.leadingPrefixDigest = digest(text.slice(0, at));
  return {
    text: text.slice(0, at) + leading + block + text.slice(at),
    record: updated,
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

function matchRecord(block, states, field, label) {
  if (!block) return null;
  const match = states.map(state => state[field]).find(record => record?.digest === block.digest);
  if (!match) throw new Error(`Managed block in ${label} has changed or is untracked`);
  return match;
}

function verifiedLegacyRules(text) {
  const block = readBlock(text, legacyMarkers, rulesPath, false);
  if (!block) return null;
  const backup = readTarget('.orchestrator-backup/manifest.json');
  if (!backup) return null;
  const previous = JSON.parse(backup.data);
  const expected = previous.agents_md_post_sha256;
  if (previous.schema_version !== 2 || !expected) return null;
  if (digest(text) === expected) return block;

  // Verify the old tool's section even when personal notes have changed around it.
  const section = text.slice(block.start, block.end);
  if (digest(section) === expected) return block;
  const original = readTarget('.orchestrator-backup/AGENTS.md.orig');
  if (!original || digest(original.data) !== previous.agents_md_orig_sha256) return null;
  const prefix = original.data.toString('utf8');
  const separator = newline(section);
  const prefixes = [prefix, prefix.trimEnd() + separator, prefix.trimEnd() + separator + separator];
  return prefixes.some(candidate => digest(candidate + section) === expected) ? block : null;
}

function planRules(text, fileExists, states, generated) {
  const owned = readBlock(text, markers[rulesPath], rulesPath);
  const old = matchRecord(owned, states, 'rules', rulesPath);
  if (!owned && states.some(state => state.rules?.restore && !text.includes(state.rules.restore))) {
    throw new Error('The earlier managed block is missing and its saved personal instructions could not be located');
  }
  if (generated !== null && (!generated.trim() || readBlock(generated, markers[rulesPath], rulesPath))) {
    throw new Error('Invalid generated AGENTS.md');
  }
  if (owned) {
    const before = text.slice(0, owned.start);
    const after = text.slice(owned.end);
    // Older installs held a personal preamble in the manifest. Release it once.
    const saved = old.restore ?? '';
    const release = saved && !before.includes(saved) && !after.includes(saved) ? saved : '';
    if (generated === null) {
      return { text: replaceBlock(text, owned, old, release), record: null, removeFile: old.removeFile };
    }
    const prefix = before + release;
    const result = insertBlock(prefix + after, prefix.length, markers[rulesPath], generated, { removeFile: old.removeFile });
    if (!release && old.leading) {
      result.record.leading = old.leading;
      if (old.leadingPrefixDigest) result.record.leadingPrefixDigest = old.leadingPrefixDigest;
    }
    return result;
  }
  if (generated === null) return { text, record: null };
  const legacy = verifiedLegacyRules(text);
  const at = legacy?.start ?? text.length;
  const personal = legacy ? text.slice(0, at) + text.slice(legacy.end) : text;
  return insertBlock(personal, at, markers[rulesPath], generated, { removeFile: !fileExists });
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

function planConfig(text, fileExists, states, defaults) {
  const owned = readBlock(text, markers[configPath], configPath);
  const old = matchRecord(owned, states, 'config', configPath);
  if (owned) text = removeConfigBlock(text, owned, old);
  if (defaults === null) return { text, record: null, removeFile: old?.removeFile };

  const legacy = readBlock(text, legacyMarkers, configPath);
  if (legacy) {
    const legacyDefaults = parse(legacy.body).agents;
    if (!legacyDefaults || Object.keys(legacyDefaults).some(key => !Object.hasOwn(defaults, key))) {
      throw new Error('The previous orchestrator config block contains unexpected settings');
    }
    text = removeConfigBlock(text, legacy, { table: true, keys: Object.keys(legacyDefaults) });
  }

  const expected = parseConfig(text);
  const personal = expected.agents ?? Object.create(null);
  if (typeof personal !== 'object' || Object.getPrototypeOf(personal) !== null) {
    throw new Error('config.toml must define agents as a table');
  }
  const missing = Object.fromEntries(Object.entries(defaults).filter(([name]) => !Object.hasOwn(personal, name)));
  const keys = Object.keys(missing);
  const removeFile = old?.removeFile ?? !fileExists;
  if (!keys.length) return { text, record: null, removeFile };
  expected.agents = Object.assign(Object.create(null), personal, missing);

  const candidates = [{ at: text.length, body: stringify({ agents: missing }), table: true }];
  const agentsHeader = parse('[agents]');
  for (const header of text.matchAll(/^[ \t]*\[(?!\[)[^\n]*(?:\n|$)/gm)) {
    if (configMatches(header[0], agentsHeader)) {
      candidates.push({ at: header.index + header[0].length, body: stringify(missing), table: false });
    }
  }
  const dotted = stringify(missing).trimEnd().split('\n').map(line => `agents.${line}`).join('\n');
  candidates.push({ at: 0, body: dotted, table: false });
  for (const { at, body, table } of candidates) {
    const result = insertBlock(text, at, markers[configPath], body, { keys, table, removeFile });
    if (configMatches(result.text, expected)) return result;
  }
  throw new Error('Cannot add installer defaults to the existing agents table without moving personal settings');
}

function readDefaults() {
  const filename = path.join(project, '.rulesync/codex/agent-defaults.toml');
  const { agents } = parse(fs.readFileSync(filename, 'utf8'));
  if (!agents || !Object.keys(agents).length || Object.values(agents).some(value =>
    !['string', 'number', 'boolean'].includes(typeof value) || /[\r\n]/.test(String(value)))) {
    throw new Error('Expected scalar values in agent-defaults.toml [agents]');
  }
  return agents;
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

  const generated = install ? collectAssets() : new Map();
  const paths = new Set([...states.flatMap(state => Object.keys(state.assets)), ...generated.keys()]);
  for (const relativePath of paths) {
    if (!isAsset(relativePath)) throw new Error(`Invalid managed asset path ${relativePath}`);
    const before = readTarget(relativePath);
    const after = generated.get(relativePath) ?? null;
    if (before) {
      const hash = digest(before.data);
      const tracked = states.some(state => Object.hasOwn(state.assets, relativePath));
      const known = states.some(state => state.assets[relativePath] === hash);
      const name = relativePath.split('/').at(-1);
      let legacy = false;
      if (!tracked && relativePath === `agents/${name}` && legacyRoles.get(name) === hash) {
        const backup = readTarget('.orchestrator-backup/manifest.json');
        const previous = backup && JSON.parse(backup.data);
        legacy = previous?.schema_version === 2 && previous?.managed_agent_files?.includes(name)
          && previous?.agent_files?.[name]?.existed === false;
      }
      if (!known && !legacy) throw new Error(`${tracked ? 'Modified managed file' : 'Untracked file'} ${relativePath}`);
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
    const before = readTarget(relativePath);
    const text = before?.data.toString('utf8') ?? '';
    if (before && !Buffer.from(text).equals(before.data)) throw new Error(`${relativePath} must use UTF-8`);
    const block = readBlock(text, markers[relativePath], relativePath);
    current[field] = matchRecord(block, states, field, relativePath);
    const result = field === 'rules'
      ? planRules(text, Boolean(before), states, install ? fs.readFileSync(path.join(project, '.generated/AGENTS.md'), 'utf8') : null)
      : planConfig(text, Boolean(before), states, install ? readDefaults() : null);
    next[field] = result.record;
    if (result.text !== text || (before && result.removeFile && !result.text)) {
      const after = result.text || !result.removeFile ? Buffer.from(result.text) : null;
      changes.push({ relativePath, before, after });
    }
  }

  const installed = next.rules || next.config || Object.keys(next.assets).length;
  const settled = installed ? { version: 1, current: next } : null;
  if (!changes.length && (settled ? isDeepStrictEqual(installation, settled) : !manifest)) return;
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
        else if (relativePath === rulesPath && before && after.subarray(0, before.data.length).equals(before.data)) {
          fs.appendFileSync(filename, after.subarray(before.data.length), { flag: fs.constants.O_WRONLY | fs.constants.O_APPEND | fs.constants.O_NOFOLLOW });
        } else atomicWrite(relativePath, after, before?.mode);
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

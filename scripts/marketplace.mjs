import * as fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const { name, version, description, author, homepage, license } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const displayName = 'AI Tooling';
const logo = './assets/logo.svg';
const shared = { name, version, description, author: { name: author }, homepage, repository: homepage, license };
const catalog = {
  name, owner: { name: author }, metadata: { description }, plugins: [{ name, source: './', description }],
};
const codexManifest = '.codex-plugin/plugin.json';
const generatedSkills = '.generated/.agents/skills';

const manifests = {
  '.agents/plugins/marketplace.json': {
    name,
    interface: { displayName },
    plugins: [{ name, source: { source: 'local', path: './' }, policy: { installation: 'AVAILABLE' } }],
  },
  [codexManifest]: {
    ...shared,
    skills: './skills/',
    interface: {
      displayName,
      shortDescription: 'Plan, build and debug code',
      longDescription: 'For developers who want to clarify a feature, implement an agreed change or diagnose a regression. Invoke each skill explicitly. Delegation and web research use the tools available in your session.',
      developerName: author,
      category: 'Developer Tools',
      capabilities: ['Read', 'Write'],
      websiteURL: homepage,
      composerIcon: logo,
      logo,
    },
  },
  '.claude-plugin/marketplace.json': catalog,
  '.claude-plugin/plugin.json': { ...shared, displayName },
  '.cursor-plugin/marketplace.json': catalog,
  '.cursor-plugin/plugin.json': { ...shared, logo },
  '.antigravity-plugin/plugin.json': {
    ...shared, displayName, logo,
    suggestedPrompts: [
      '/plan-feature Plan CSV export for an orders list.',
      '/coding-orchestrator Implement the accepted plan.',
      '/debug-code Find why page two repeats the first page.',
    ],
  },
};

function filesUnder(dir) {
  if (!fs.lstatSync(dir).isDirectory()) throw new Error(`Expected directory: ${dir}`);
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) files.push(...filesUnder(file));
    else if (entry.isFile()) files.push(file);
    else throw new Error(`Expected regular file or directory: ${file}`);
  }
  return files.sort();
}

function packageBytes(file) {
  const contents = fs.readFileSync(file);
  if (/\.(md|ya?ml|json|svg)$/i.test(file) || file === 'LICENSE') {
    return Buffer.from(contents.toString('utf8').replaceAll('\r\n', '\n'));
  }
  return contents;
}

function syncPackage(checkOnly) {
  const expected = new Map(Object.entries(manifests).map(([file, manifest]) =>
    [file, Buffer.from(JSON.stringify(manifest, null, 2) + '\n')]));
  for (const source of filesUnder(generatedSkills)) {
    const file = 'skills/' + path.posix.relative(generatedSkills, source);
    expected.set(file, packageBytes(source));
  }
  const stale = [];
  for (const file of fs.existsSync('skills') ? filesUnder('skills') : []) {
    if (expected.has(file)) continue;
    stale.push(file);
    if (!checkOnly) {
      fs.unlinkSync(file);
      let dir = path.posix.dirname(file);
      while (dir !== 'skills' && fs.readdirSync(dir).length === 0) {
        fs.rmdirSync(dir);
        dir = path.posix.dirname(dir);
      }
    }
  }
  for (const [file, contents] of expected) {
    if (fs.existsSync(file) && fs.readFileSync(file).equals(contents)) continue;
    stale.push(file);
    if (!checkOnly) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, contents);
    }
  }
  if (checkOnly && stale.length) throw new Error('Run npm run generate for:\n' + stale.join('\n'));
  console.log(`Marketplace files ${checkOnly ? 'verified' : 'generated'} for ${name} ${version}.`);
}

function packageCodex() {
  const bundle = {};
  for (const file of [codexManifest, logo.slice(2), 'LICENSE', 'README.md', ...filesUnder('skills')]) {
    bundle[file] = packageBytes(file);
  }
  const output = `dist/${name}-${version}-codex.zip`;
  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync(output, zipSync(bundle, { level: 9, mtime: new Date(2000, 0, 1) }));
  console.log(output);
}

switch (process.argv[2]) {
  case 'generate': syncPackage(false); break;
  case 'check': syncPackage(true); break;
  case 'zip': packageCodex(); break;
  default: throw new Error('Expected generate, check or zip');
}

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));

// Rulesync renders frontmatter per target but copies skill bodies verbatim, and
// its own inputRoots overlay replaces a whole skill directory. Merging file by
// file first lets a host override one file and share the rest.
const hosts = [
  // Host-neutral skills for Cursor and Antigravity, which both load the repository root.
  { target: 'antigravity-plugin', output: '.generated/shared' },
  { target: 'claudecode-plugin', output: '.generated/claude', overlay: '.rulesync.claude' },
  { target: 'codexcli', output: '.generated', overlay: '.rulesync.codex' },
];

for (const { target, output, overlay } of hosts) {
  const input = `.generated/input/${target}`;
  fs.rmSync(input, { recursive: true, force: true });
  fs.cpSync('.rulesync', input, { recursive: true });
  if (overlay) fs.cpSync(overlay, input, { recursive: true });
  fs.mkdirSync(output, { recursive: true });
  const { error, status } = spawnSync(process.execPath, [
    'node_modules/rulesync/dist/cli/index.js', 'generate', '--delete',
    '--targets', target, '--features', 'skills', '--input-roots', input, '--output-roots', output,
  ], { stdio: 'inherit' });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}

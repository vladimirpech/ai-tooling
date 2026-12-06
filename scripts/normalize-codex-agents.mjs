import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parse } from 'smol-toml';

// Rulesync 43.20.1 appends instructions after TOML tables, placing them
// inside the last table. Move only that generated assignment to the root.
const directory = '.generated/.codex/agents';
for (const name of await readdir(directory)) {
  if (!name.endsWith('.toml')) continue;
  const path = join(directory, name);
  const text = await readFile(path, 'utf8');
  const before = parse(text);
  if (typeof before.developer_instructions === 'string') continue;
  if (typeof before.features?.developer_instructions !== 'string') {
    throw new Error(`${path}: missing root developer_instructions`);
  }
  const table = /^\[features\]\s*$/m.exec(text);
  const assignment = /^developer_instructions\s*=/m.exec(text);
  if (!table || !assignment || assignment.index < table.index) {
    throw new Error(`${path}: unexpected Rulesync TOML layout`);
  }
  const fixed = text.slice(0, table.index) + text.slice(assignment.index).trimEnd() + '\n\n' +
    text.slice(table.index, assignment.index).trimEnd() + '\n';
  const after = parse(fixed);
  const expected = before;
  expected.developer_instructions = expected.features.developer_instructions;
  delete expected.features.developer_instructions;
  if (!isDeepStrictEqual(after, expected)) {
    throw new Error(`${path}: normalization changed other fields`);
  }
  await writeFile(path, fixed);
}

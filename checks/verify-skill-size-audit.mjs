import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const npmArguments = [
  'exec', '--yes', '--ignore-scripts', '--registry=https://registry.npmjs.org/',
  '--package=@ordokind/cli@0.1.0', '--', 'ordokind', 'skills', 'audit',
];
const mebibyte = 1024 ** 2;
const skillDirectory = process.env.ORDOKIND_SKILL_DIR;
assert.ok(skillDirectory, 'Set ORDOKIND_SKILL_DIR to the installed skill folder');
const instructions = readFileSync(join(skillDirectory, 'SKILL.md'), 'utf8');
assert.ok(instructions.includes(`npm ${npmArguments.join(' ')} "$scan_root" --json --max-mib 50 --top 5`));

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'ordokind-skill-size-'));
  t.after(() => rmSync(root, { recursive: true }));
  return root;
}

function addSkill(root, name) {
  const directory = join(root, name);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'SKILL.md'), '');
  return directory;
}

function audit(root, ...options) {
  const result = spawnSync('npm', [...npmArguments, root, '--json', ...options], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
  });
  assert.ifError(result.error);
  return result;
}

function report(root, expectedStatus, ...options) {
  const result = audit(root, ...options);
  assert.equal(result.status, expectedStatus, result.stderr);
  return JSON.parse(result.stdout);
}

test('clean skill counts CSV files and bytes', (t) => {
  const root = fixture(t);
  const directory = addSkill(root, 'clean');
  writeFileSync(join(directory, 'sample.csv'), 'column\nvalue\n');
  const result = report(root, 0);
  assert.equal(result.skills.length, 1);
  assert.equal(result.skills[0].csvFiles, 1);
  assert.equal(result.skills[0].csvBytes, 13);
  assert.deepEqual(result.findings, []);
});

test('oversized sparse CSV is measured and listed first', (t) => {
  const root = fixture(t);
  const directory = addSkill(root, 'oversize');
  const filename = join(directory, 'big.CSV');
  writeFileSync(filename, '');
  truncateSync(filename, 51 * mebibyte);
  const result = report(root, 1, '--top', '1');
  assert.equal(result.skills[0].csvBytes, 51 * mebibyte);
  assert.deepEqual(result.largest, [{ path: 'oversize/big.CSV', bytes: 51 * mebibyte }]);
  assert.deepEqual(result.findings, [{ type: 'oversize', path: 'oversize' }]);
});

test('nested assets count once and case-insensitive names are flagged', (t) => {
  const root = fixture(t);
  addSkill(root, 'Outer');
  const nested = addSkill(root, 'Outer/outer');
  writeFileSync(join(nested, 'asset.txt'), '123');
  const result = report(root, 1);
  assert.deepEqual(result.skills.map(({ bytes }) => bytes), [3, 0]);
  assert.deepEqual(result.findings.map(({ type }) => type), ['duplicate-folder']);
});

test('a skill at the exact limit passes', (t) => {
  const root = fixture(t);
  const directory = addSkill(root, 'at-limit');
  truncateSync(join(directory, 'SKILL.md'), mebibyte);
  assert.equal(report(root, 0, '--max-mib', '1').skills[0].bytes, mebibyte);
});

test('private folders, Git data, and directory symlinks are skipped', (t) => {
  const root = fixture(t);
  const directory = addSkill(root, 'visible');
  addSkill(directory, '.private');
  addSkill(directory, '.git');
  symlinkSync(root, join(directory, 'loop'), 'dir');
  const result = report(root, 0);
  assert.deepEqual(result.skills.map(({ path }) => path), ['visible']);
  assert.equal(result.skippedLinks, 1);
});

test('missing skills and invalid limits fail explicitly', (t) => {
  const root = fixture(t);
  assert.deepEqual(report(root, 2).errors, [{ path: '.', code: 'NO_SKILLS' }]);
  const invalid = audit(root, '--top', '0');
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /Invalid value for --top/);
});

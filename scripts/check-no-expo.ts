/// <reference types="node" />
// Inga skript i scripts/ får dra in Expo (brief 145b). Expo-paketen kräver
// Metro och globala värden som __DEV__, så db:verify kraschade när den läste
// lib/guidelines.ts (expo-web-browser). Skriptet följer alla relativa importer
// från scripts/ (även via lib/, data/ och theme/) och stannar med fel om någon
// fil importerar expo eller expo-*. Typimporter räknas inte (de försvinner).
// react-native och lib/supabase ersätts i Node (scripts/lib/node-hooks.ts,
// scripts/lib/app-queries.ts) och räknas inte heller.
//
// Kör: npm run check:no-expo
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');
const IMPORT =
  /^\s*(?:import|export)\s+(?!type\b)([^;]*?)\s+from\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]|require\(['"]([^'"]+)['"]\)/gm;
const EXPO = /^(expo|expo-.+|@expo\/.+)$/;

function resolveFile(from: string, spec: string): string | null {
  const base = path.resolve(path.dirname(from), spec);
  for (const candidate of [`${base}.ts`, `${base}.tsx`, `${base}.js`, base, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function onlyTypes(names: string): boolean {
  const inner = names.trim();
  if (!inner.startsWith('{')) return false;
  const parts = inner.replace(/[{}]/g, '').split(',').map((p) => p.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((p) => p.startsWith('type '));
}

function walk(file: string, seen: Set<string>, chain: string[], found: string[]) {
  if (seen.has(file) || !/\.(ts|tsx|js|mjs)$/.test(file)) return;
  seen.add(file);
  const source = readFileSync(file, 'utf8');
  for (const m of source.matchAll(IMPORT)) {
    const spec = m[2] ?? m[3] ?? m[4];
    if (!spec || (m[1] && onlyTypes(m[1]))) continue;
    if (spec.startsWith('.')) {
      const next = resolveFile(file, spec);
      if (next) walk(next, seen, [...chain, next], found);
    } else if (EXPO.test(spec)) {
      found.push(`${spec} ← ${chain.map((c) => path.relative(root, c)).join(' › ')}`);
    }
  }
}

function scripts(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? scripts(full) : /\.(ts|tsx|js|mjs)$/.test(name) ? [full] : [];
  });
}

const problems: string[] = [];
for (const file of scripts(path.join(root, 'scripts'))) {
  const found: string[] = [];
  walk(file, new Set(), [file], found);
  problems.push(...found);
}
if (problems.length) {
  console.error(`❌ Skript drar in Expo (${problems.length}):\n${[...new Set(problems)].join('\n')}`);
  process.exit(1);
}
console.log('✅ Inga skript i scripts/ drar in Expo');

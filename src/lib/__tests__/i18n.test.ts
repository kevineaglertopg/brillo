import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasEnglish } from '../i18n/dict';

/** Texts the server writes in Spanish and the pages translate with tr(): each one needs its English. */
const SOURCES: RegExp[] = [
  /new (?:DomainError|PaymentError)\(\s*'((?:[^'\\]|\\.)+)'/g,
  /events\.push\(\s*'((?:[^'\\]|\\.)+)'/g,
  /\btext: '((?:[^'\\]|\\.)+)'/g,
  /\bforbid\([^\n]*, '((?:[^'\\]|\\.)+)'\)/g,
  /encodeURIComponent\('((?:[^'\\]|\\.)+)'\)/g,
  /\bback\('((?:[^'\\]|\\.)+)'/g,
];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name === '__tests__' ? [] : e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );
}

describe('English for texts written by the server', () => {
  it('covers errors, history and notifications', () => {
    const src = path.resolve(import.meta.dirname, '../..');
    const found = new Set<string>();
    for (const f of files(src)) {
      const code = readFileSync(f, 'utf8');
      for (const re of SOURCES) for (const m of code.matchAll(re)) found.add(m[1].replace(/\\'/g, "'"));
    }
    expect(found.size).toBeGreaterThan(80);
    expect([...found].filter((x) => !hasEnglish(x))).toEqual([]);
  });
});

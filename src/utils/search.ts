import type { DesktopItem } from '../types';

export function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function parseSizeValue(raw: string): number | null {
  const m = raw.trim().match(/^(\d+(?:[.,]\d+)?)\s*(b|kb|mb|gb|tb)?$/i);
  if (!m) return null;
  const num = parseFloat(m[1].replace(',', '.'));
  const unit = (m[2] || 'b').toLowerCase();
  const mult: Record<string, number> = {
    b: 1,
    kb: 1024,
    mb: 1024 ** 2,
    gb: 1024 ** 3,
    tb: 1024 ** 4,
  };
  return num * (mult[unit] ?? 1);
}

function wildcardToRegex(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(escaped, 'i');
}

interface ParsedToken {
  negated: boolean;
  kind: 'text' | 'phrase' | 'ext' | 'size' | 'wildcard';
  value: string;
  op?: '>' | '>=' | '<' | '<=' | '=';
  bytes?: number;
  exts?: string[];
}

export function tokenizeQuery(rawQuery: string): ParsedToken[] {
  const tokens: ParsedToken[] = [];
  const regex = /(-?"[^"]+"|\S+)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(rawQuery)) !== null) {
    let tok = match[1];
    let negated = false;

    // Exact quoted string (e.g. "-nhap" searches literal -nhap; -"nhap" negates)
    if (tok.startsWith('-"') && tok.endsWith('"') && tok.length > 3) {
      negated = true;
      tok = tok.slice(2, -1);
      tokens.push({ negated, kind: 'phrase', value: stripDiacritics(tok) });
      continue;
    }
    if (tok.startsWith('"') && tok.endsWith('"') && tok.length > 2) {
      tok = tok.slice(1, -1);
      tokens.push({ negated: false, kind: 'phrase', value: stripDiacritics(tok) });
      continue;
    }

    if (tok.startsWith('-') && tok.length > 1) {
      negated = true;
      tok = tok.slice(1);
    }

    const lower = tok.toLowerCase();
    if (lower.startsWith('ext:')) {
      const exts = lower
        .slice(4)
        .split(',')
        .map((e) => e.trim().replace(/^\./, ''))
        .filter(Boolean);
      if (exts.length > 0) {
        tokens.push({ negated, kind: 'ext', value: lower, exts });
        continue;
      }
    }

    if (lower.startsWith('size:')) {
      const rest = lower.slice(5);
      const m = rest.match(/^(>=|<=|>|<|=)?(.+)$/);
      if (m) {
        const op = (m[1] || '=') as '>' | '>=' | '<' | '<=' | '=';
        const bytes = parseSizeValue(m[2]);
        if (bytes !== null) {
          tokens.push({ negated, kind: 'size', value: lower, op, bytes });
          continue;
        }
      }
    }

    if (tok.includes('*') || tok.includes('?')) {
      tokens.push({ negated, kind: 'wildcard', value: stripDiacritics(tok) });
      continue;
    }

    tokens.push({ negated, kind: 'text', value: stripDiacritics(tok) });
  }

  return tokens;
}

export function matchesSmartQuery(item: DesktopItem, rawQuery: string): boolean {
  const q = rawQuery.trim();
  if (!q) return true;

  const tokens = tokenizeQuery(q);
  const targetName = stripDiacritics(item.name);
  const itemExt = item.ext.replace(/^\./, '').toLowerCase();

  for (const t of tokens) {
    let matched = false;

    if (t.kind === 'text' || t.kind === 'phrase') {
      matched = targetName.includes(t.value);
    } else if (t.kind === 'wildcard') {
      matched = wildcardToRegex(t.value).test(targetName);
    } else if (t.kind === 'ext' && t.exts) {
      matched = !item.isDir && t.exts.includes(itemExt);
    } else if (t.kind === 'size' && t.bytes !== undefined && t.op) {
      // Directories do not participate in size filtering (per GlassWidgets guide)
      if (item.isDir) return false;
      const sz = item.size;
      if (t.op === '>') matched = sz > t.bytes;
      else if (t.op === '>=') matched = sz >= t.bytes;
      else if (t.op === '<') matched = sz < t.bytes;
      else if (t.op === '<=') matched = sz <= t.bytes;
      else matched = sz === t.bytes;
    }

    if (t.negated ? matched : !matched) {
      return false;
    }
  }

  return true;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val < 10 && idx > 0 ? val.toFixed(1) : Math.round(val)} ${units[idx]}`;
}

export function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

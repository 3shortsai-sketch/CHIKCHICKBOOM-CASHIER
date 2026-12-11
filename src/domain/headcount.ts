import type { Headcount, HeadcountRow, Settings } from './types';

/**
 * The booth's own count of what sold each day ("headcount"), pasted on the
 * Dashboard from a table like:
 *
 *   Product            | Nov 23 | Nov 24 | Nov 25 | Nov 27 | Total
 *   Mango Slushie      | 31     | 43     | 27     | 33     | 134
 *
 * Rows may be separated by tabs (copied from a sheet or a chat), pipes
 * (a Markdown table) or commas. Names are matched to today's menu, also by
 * the older names the booth used (Regular Fries, Mango Slushie...).
 */

/** Older names, and other ways of writing them, for each menu item and combo. */
const ALIASES: Record<string, string[]> = {
  'bowl-original': ['Regular Chicken Rice Bowl', 'Regular (Original) Chicken Rice Bowl', 'Original Chicken Rice Bowl', 'OG Bowl', 'Regular Bowl'],
  'bowl-alaking': ['Ala King Chicken Rice Bowl', 'Ala King Bowl', 'Chicken Ala King'],
  'bowl-soygarlic': ['Soy Garlic Bowl'],
  'bowl-garlicbutter': ['Garlic Butter Bowl'],
  'fries-reg': ['Regular Fries', 'Fries', 'Fries and Dip'],
  'fries-overload': ['Overload Fries'],
  'slush-mango': ['Mango Slushie', 'Mango'],
  'slush-watermelon': ['Watermelon Slushie', 'Watermelon Shake', 'Watermelon'],
  water: ['Water'],
  'cookie-choco': ['Choco Chip Cookie', 'Chocolate Chip Cookie'],
  'cookie-monster': ['Cookie Monster Velvet Cookie', 'Cookie Monster'],
  'cookie-biscoff': ['Biscoff'],
  'extra-sauce': ['Extra sauce (wheel prize)', 'Free sauce', 'Free extra sauce'],
  comboA: ['Combo A'],
  comboB: ['Combo B'],
};

/** Lower case, letters and digits only, no plural "s": "Overload Fries" and "overload fry" read the same. */
function key(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    .join(' ');
}

type Candidate = { id: string; name: string; price: number; keys: string[] };

function candidates(s: Settings): Candidate[] {
  const list: Candidate[] = [];
  for (const m of s.menu) list.push({ id: m.id, name: m.name, price: m.price, keys: [m.name, m.id, ...(ALIASES[m.id] ?? [])].map(key) });
  for (const c of s.combos) list.push({ id: c.id, name: c.name, price: c.price, keys: [c.name, c.id, ...(ALIASES[c.id] ?? [])].map(key) });
  return list;
}

/** A wheel prize or anything marked free sells for nothing. */
const isFree = (name: string) => /\b(prize|free)\b/i.test(name);

/** "1,250" or "₱1,250.00" -> 1250. NaN when it is not a number. */
function num(cell: string): number {
  const t = cell.replace(/[₱\s]/g, '').replace(/,(?=\d{3}\b)/g, '');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

function cellsOf(line: string): string[] {
  // Bold and code marks from a chat's Markdown table.
  let t = line.replace(/\*\*|__|`/g, '').trim();
  if (t.includes('|')) {
    t = t.replace(/^\|/, '').replace(/\|$/, '');
    return t.split('|').map((c) => c.trim());
  }
  if (t.includes('\t')) return t.split('\t').map((c) => c.trim());
  if (/\s{2,}/.test(t) && !t.includes(',')) return t.split(/\s{2,}/).map((c) => c.trim());
  return t.split(',').map((c) => c.trim());
}

export type HeadcountProblem = { line: number; text: string; message: string };

/**
 * Read a pasted table. The first row whose cells after the name are not
 * numbers is the header (day names); a "Total" column and a "Total" row are
 * checked and left out. Without a header the bazaar days from Setup are used.
 */
export function parseHeadcount(text: string, s: Settings): { days: string[]; rows: HeadcountRow[]; problems: HeadcountProblem[] } {
  const all = candidates(s);
  const problems: HeadcountProblem[] = [];
  const rows: HeadcountRow[] = [];
  let days: string[] | null = null;
  let hasTotalColumn = false;

  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim() || /^\s*\|?\s*:?-{2,}/.test(raw)) return; // blank, or the |---| line of a Markdown table
    const cells = cellsOf(raw).filter((c, j, arr) => c !== '' || j < arr.length - 1);
    const [name, ...rest] = cells;
    if (!name) return;
    const values = rest.filter((c) => c !== '');
    // Header: the cells after the name are words (Nov 23, Total...).
    if (!days && values.length && values.every((c) => Number.isNaN(num(c)))) {
      hasTotalColumn = /^total/i.test(values[values.length - 1]);
      days = hasTotalColumn ? values.slice(0, -1) : values;
      return;
    }
    if (/^total/i.test(name)) return; // the total row: worked out again below
    const numbers = values.map(num);
    if (numbers.some((n) => Number.isNaN(n))) return void problems.push({ line, text: raw.trim(), message: 'Some of the counts are not numbers.' });
    const dayCount = days?.length ?? (hasTotalColumn ? numbers.length - 1 : numbers.length);
    if (!days) days = (s.sellingDays ?? []).length === numbers.length ? [...(s.sellingDays ?? [])] : numbers.map((_, j) => `Day ${j + 1}`);
    const units = numbers.slice(0, dayCount);
    if (units.length < dayCount) return void problems.push({ line, text: raw.trim(), message: `Expected ${dayCount} days of counts, found ${units.length}.` });
    if (units.some((n) => n < 0 || !Number.isInteger(n))) return void problems.push({ line, text: raw.trim(), message: 'Counts must be whole numbers, 0 or more.' });
    const total = hasTotalColumn ? numbers[dayCount] : undefined;
    if (total !== undefined && !Number.isNaN(total) && total !== units.reduce((a, b) => a + b, 0)) {
      problems.push({ line, text: raw.trim(), message: `The days add up to ${units.reduce((a, b) => a + b, 0)}, but the Total column says ${total}. The days are used.` });
    }
    const k = key(name);
    const hit = all.find((c) => c.keys.includes(k));
    const free = isFree(name);
    if (!hit) problems.push({ line, text: raw.trim(), message: `"${name}" is not on the menu. It is counted in units, at ₱0.` });
    const existing = hit && rows.find((r) => r.itemId === hit.id && !!r.free === free);
    if (existing) {
      problems.push({ line, text: raw.trim(), message: `${hit!.name} is listed twice. The two lines are added together.` });
      existing.units = existing.units.map((u, j) => u + (units[j] ?? 0));
      return;
    }
    rows.push({ name, itemId: hit?.id, menuName: hit?.name, price: free || !hit ? 0 : hit.price, units, ...(free ? { free: true } : {}) });
  });
  return { days: days ?? [], rows, problems };
}

export type HeadcountTotals = {
  unitsByDay: number[];
  salesByDay: number[];
  units: number;
  sales: number;
  rows: (HeadcountRow & { totalUnits: number; sales: number })[];
};

/** Units and sales (units × price) per day and in total. */
export function headcountTotals(h: Pick<Headcount, 'days' | 'rows'>): HeadcountTotals {
  const n = h.days.length;
  const unitsByDay = Array.from({ length: n }, () => 0);
  const salesByDay = Array.from({ length: n }, () => 0);
  const rows = h.rows.map((r) => {
    let totalUnits = 0;
    for (let j = 0; j < n; j++) {
      const u = r.units[j] ?? 0;
      unitsByDay[j] += u;
      salesByDay[j] += u * r.price;
      totalUnits += u;
    }
    return { ...r, totalUnits, sales: totalUnits * r.price };
  });
  return { unitsByDay, salesByDay, units: unitsByDay.reduce((a, b) => a + b, 0), sales: salesByDay.reduce((a, b) => a + b, 0), rows };
}

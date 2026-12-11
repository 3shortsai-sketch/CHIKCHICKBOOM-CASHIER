import type { Headcount, HeadcountLine, HeadcountRow, Settings } from './types';

/**
 * The booth's own record of each bazaar day ("headcount"), pasted on the
 * Dashboard. Two tables can be pasted, each with a product per line and a
 * column per day:
 *
 *  - units sold:  Product | Nov 23 | Nov 24 | … | Total
 *  - sales in ₱:  Product | Day 1 – Nov 23 | … | Total, plus lines such as
 *                 "Extra sides and sauces", "Gross sales",
 *                 "Less: discounts and wheel paybacks" and "Net sales".
 *
 * Recorded sales are shown exactly as written. Without them, sales are
 * units × menu price. Rows may be separated by tabs (a sheet or a chat),
 * pipes (a Markdown table) or commas. Names are matched to today's menu,
 * also by the older names the booth used (Regular Fries, Mango Slushie...).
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
  const t = cell.replace(/[₱P\s]/g, '').replace(/,(?=\d{3}\b)/g, '');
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
  // Commas: "₱1,250.00" keeps its thousands comma (a comma followed by 3 digits and a point or the end of the cell).
  return t.split(/,(?!\d{3}(?:\.\d+)?(?:\s*,|\s*$))/).map((c) => c.trim());
}

export type HeadcountProblem = { line: number; text: string; message: string };

type TableRow = { line: number; raw: string; name: string; values: number[] };

/**
 * A pasted table: the header (day names) and one row per line with its
 * numbers. A "Total" column is checked and left out.
 */
function readTable(text: string, s: Settings, problems: HeadcountProblem[], money: boolean): { days: string[]; rows: TableRow[] } {
  let days: string[] | null = null;
  let hasTotalColumn = false;
  const rows: TableRow[] = [];
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim() || /^\s*\|?\s*:?-{2,}/.test(raw)) return; // blank, or the |---| line of a Markdown table
    const cells = cellsOf(raw);
    const [name, ...rest] = cells;
    if (!name) return;
    const values = rest.filter((c) => c !== '');
    // Header: the cells after the name are words (Nov 23, Total...).
    if (!days && values.length && values.every((c) => Number.isNaN(num(c)))) {
      hasTotalColumn = /^total/i.test(values[values.length - 1]);
      days = (hasTotalColumn ? values.slice(0, -1) : values).map((d) => d.replace(/^day\s*\d+\s*[–-]\s*/i, '').trim() || d);
      return;
    }
    const numbers = values.map(num);
    if (numbers.some((n) => Number.isNaN(n))) return void problems.push({ line, text: raw.trim(), message: 'Some of the numbers could not be read.' });
    const dayCount = days?.length ?? (hasTotalColumn ? numbers.length - 1 : numbers.length);
    if (!days) days = (s.sellingDays ?? []).length === numbers.length ? [...(s.sellingDays ?? [])] : numbers.map((_, j) => `Day ${j + 1}`);
    const per = numbers.slice(0, dayCount);
    if (per.length < dayCount) {
      // A line with only a total ("Net sales ₱78,976") is fine for the summary lines.
      if (!money || per.length !== 1) return void problems.push({ line, text: raw.trim(), message: `Expected ${dayCount} days, found ${per.length}.` });
    }
    const total = hasTotalColumn ? numbers[dayCount] : undefined;
    const sum = per.reduce((a, b) => a + b, 0);
    if (total !== undefined && !Number.isNaN(total) && Math.abs(total - sum) > 0.005) {
      problems.push({ line, text: raw.trim(), message: `The days add up to ${round(sum)}, but the Total column says ${total}. The days are used.` });
    }
    rows.push({ line, raw: raw.trim(), name, values: per });
  });
  return { days: days ?? [], rows };
}

const round = (n: number) => Math.round(n * 100) / 100;

function match(name: string, all: Candidate[]): Candidate | undefined {
  const k = key(name);
  return all.find((c) => c.keys.includes(k));
}

/** Read the units table. A "Total" line is worked out again, so it is left out. */
export function parseHeadcount(text: string, s: Settings): { days: string[]; rows: HeadcountRow[]; problems: HeadcountProblem[] } {
  const all = candidates(s);
  const problems: HeadcountProblem[] = [];
  const t = readTable(text, s, problems, false);
  const rows: HeadcountRow[] = [];
  for (const r of t.rows) {
    if (/^total/i.test(r.name)) continue;
    if (r.values.some((n) => n < 0 || !Number.isInteger(n))) {
      problems.push({ line: r.line, text: r.raw, message: 'Counts must be whole numbers, 0 or more.' });
      continue;
    }
    const hit = match(r.name, all);
    const free = isFree(r.name);
    if (!hit) problems.push({ line: r.line, text: r.raw, message: `"${r.name}" is not on the menu. It is counted in units, at ₱0.` });
    const existing = hit && rows.find((x) => x.itemId === hit.id && !!x.free === free);
    if (existing) {
      problems.push({ line: r.line, text: r.raw, message: `${hit!.name} is listed twice. The two lines are added together.` });
      existing.units = existing.units.map((u, j) => u + (r.values[j] ?? 0));
      continue;
    }
    rows.push({ name: r.name, itemId: hit?.id, menuName: hit?.name, price: free || !hit ? 0 : hit.price, units: r.values, ...(free ? { free: true } : {}) });
  }
  return { days: t.days, rows, problems: problems.sort((a, b) => a.line - b.line) };
}

/** Does this pasted text look like the sales table (pesos) rather than the units table? */
export function looksLikeSales(text: string): boolean {
  return /₱|\.\d\d\b|^\s*\|?\s*\**\s*(gross|net|less)\b/im.test(text);
}

export type SalesRecord = {
  days: string[];
  /** Product lines: recorded sales per day. */
  products: { name: string; itemId?: string; menuName?: string; free?: boolean; amounts: number[] }[];
  extras: HeadcountLine[];
  deductions: HeadcountLine[];
  /** What the table itself says gross and net are, to check the sum. */
  statedGross?: number[];
  statedNet?: number[];
  problems: HeadcountProblem[];
};

/** Read the sales table in pesos: products, extra lines, gross, "Less:" lines and net. */
export function parseSales(text: string, s: Settings): SalesRecord {
  const all = candidates(s);
  const problems: HeadcountProblem[] = [];
  const t = readTable(text, s, problems, true);
  const out: SalesRecord = { days: t.days, products: [], extras: [], deductions: [], problems };
  const n = t.days.length;
  const fill = (v: number[]) => (v.length === n ? v : Array.from({ length: n }, (_, j) => v[j] ?? 0));
  for (const r of t.rows) {
    const name = r.name.replace(/\s+/g, ' ').trim();
    if (/^gross/i.test(name)) out.statedGross = fill(r.values);
    else if (/^net/i.test(name) || /^total/i.test(name)) out.statedNet = fill(r.values);
    else if (/^less\b|discount|payback|refund/i.test(name)) out.deductions.push({ label: name, amounts: fill(r.values.map(Math.abs)) });
    else {
      const hit = match(name, all);
      if (hit) out.products.push({ name, itemId: hit.id, menuName: hit.name, amounts: fill(r.values), ...(isFree(name) ? { free: true } : {}) });
      else out.extras.push({ label: name, amounts: fill(r.values) });
    }
  }
  return out;
}

/**
 * Put a sales record onto the saved headcount: each product line's recorded
 * sales go on its row (a product only in the sales table gets a row with no
 * units), and the extra and "Less:" lines replace the old ones.
 */
export function withSales(h: Headcount | undefined, rec: SalesRecord, by: string, now: number): Headcount {
  const days = h?.days.length === rec.days.length ? h.days : rec.days;
  const rows: HeadcountRow[] = (h?.rows ?? []).map((r) => ({ ...r, salesByDay: undefined }));
  for (const p of rec.products) {
    const row = rows.find((r) => r.itemId === p.itemId && !!r.free === !!p.free) ?? rows.find((r) => key(r.name) === key(p.name));
    if (row) row.salesByDay = p.amounts;
    else rows.push({ name: p.name, itemId: p.itemId, menuName: p.menuName, price: 0, units: days.map(() => 0), salesByDay: p.amounts, ...(p.free ? { free: true } : {}) });
  }
  return { ...(h ?? { revenue: days.map(() => null) }), days, rows, extras: rec.extras, deductions: rec.deductions, savedAt: now, by };
}

/** A new units table keeps the sales already recorded for the same products. */
export function withUnits(h: Headcount | undefined, parsed: { days: string[]; rows: HeadcountRow[] }, by: string, now: number): Headcount {
  const rows = parsed.rows.map((r) => {
    const old = h?.rows.find((o) => o.itemId === r.itemId && !!o.free === !!r.free && o.salesByDay);
    return old?.salesByDay && old.salesByDay.length === parsed.days.length ? { ...r, salesByDay: old.salesByDay } : r;
  });
  for (const o of h?.rows ?? []) if (o.salesByDay && !rows.some((r) => r.itemId === o.itemId && !!r.free === !!o.free)) rows.push(o);
  const revenue = parsed.days.map((d) => {
    const j = h?.days.indexOf(d) ?? -1;
    return j >= 0 ? (h?.revenue?.[j] ?? null) : null;
  });
  return { ...h, days: parsed.days, rows, revenue, savedAt: now, by };
}

export type HeadcountTotals = {
  unitsByDay: number[];
  units: number;
  /** Product sales per day: recorded where given, otherwise units × price. */
  salesByDay: number[];
  extrasByDay: number[];
  grossByDay: number[];
  deductionsByDay: number[];
  netByDay: number[];
  gross: number;
  net: number;
  /** True when any line comes from the booth's recorded sales. */
  recorded: boolean;
  rows: (HeadcountRow & { totalUnits: number; sales: number; daySales: number[] })[];
};

const sumAll = (v: number[]) => round(v.reduce((a, b) => a + b, 0));

/** Units and pesos per day and in total, the way the booth's record adds them up. */
export function headcountTotals(h: Pick<Headcount, 'days' | 'rows' | 'extras' | 'deductions'>): HeadcountTotals {
  const n = h.days.length;
  const zero = () => Array.from({ length: n }, () => 0);
  const unitsByDay = zero();
  const salesByDay = zero();
  const rows = h.rows.map((r) => {
    const daySales = h.days.map((_, j) => (r.salesByDay ? (r.salesByDay[j] ?? 0) : (r.units[j] ?? 0) * r.price));
    let totalUnits = 0;
    for (let j = 0; j < n; j++) {
      unitsByDay[j] += r.units[j] ?? 0;
      salesByDay[j] = round(salesByDay[j] + daySales[j]);
      totalUnits += r.units[j] ?? 0;
    }
    return { ...r, totalUnits, daySales, sales: sumAll(daySales) };
  });
  const extrasByDay = zero();
  for (const e of h.extras ?? []) e.amounts.forEach((a, j) => j < n && (extrasByDay[j] = round(extrasByDay[j] + a)));
  const deductionsByDay = zero();
  for (const d of h.deductions ?? []) d.amounts.forEach((a, j) => j < n && (deductionsByDay[j] = round(deductionsByDay[j] + a)));
  const grossByDay = salesByDay.map((v, j) => round(v + extrasByDay[j]));
  const netByDay = grossByDay.map((v, j) => round(v - deductionsByDay[j]));
  return {
    unitsByDay,
    units: unitsByDay.reduce((a, b) => a + b, 0),
    salesByDay,
    extrasByDay,
    grossByDay,
    deductionsByDay,
    netByDay,
    gross: sumAll(grossByDay),
    net: sumAll(netByDay),
    recorded: h.rows.some((r) => r.salesByDay) || !!h.extras?.length || !!h.deductions?.length,
    rows,
  };
}

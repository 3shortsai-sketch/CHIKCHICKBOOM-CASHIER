import { describe, expect, it } from 'vitest';
import { defaultSettings } from './defaults';
import { headcountTotals, looksLikeSales, parseHeadcount, parseSales, withSales, withUnits } from './headcount';

const s = defaultSettings();

// The booth's real table, as a chat or sheet copies it (tabs).
const TABLE = [
  'Product\tNov 23\tNov 24\tNov 25\tNov 27\tTotal',
  'Regular Chicken Rice Bowl\t7\t5\t4\t13\t29',
  'Ala King Chicken Rice Bowl\t13\t12\t10\t21\t56',
  'Soy Garlic Chicken Rice Bowl\t13\t9\t14\t21\t57',
  'Garlic Butter Chicken Rice Bowl\t5\t3\t7\t7\t22',
  'Regular Fries\t9\t8\t16\t7\t40',
  'Overload Fries\t29\t35\t32\t28\t124',
  'Watermelon Slushie\t15\t15\t15\t19\t64',
  'Mango Slushie\t31\t43\t27\t33\t134',
  'Bottled Water\t1\t0\t2\t2\t5',
  'Choco Chip Cookie\t5\t4\t9\t5\t23',
  'Cookie Monster Velvet\t3\t3\t2\t6\t14',
  'Biscoff Cookie\t4\t4\t1\t7\t16',
  'Boom Combo A\t2\t2\t3\t1\t8',
  'Boom Combo B\t2\t1\t2\t2\t7',
  'Extra sauce (wheel prize)\t0\t0\t1\t0\t1',
  'Total units\t139\t144\t145\t172\t600',
].join('\n');

describe('headcount (sales counted by the booth)', () => {
  it('reads the real table: every product matched, the days, units and sales', () => {
    const r = parseHeadcount(TABLE, s);
    expect(r.problems).toEqual([]);
    expect(r.days).toEqual(['Nov 23', 'Nov 24', 'Nov 25', 'Nov 27']);
    expect(r.rows).toHaveLength(15);
    expect(r.rows.every((x) => x.itemId)).toBe(true);
    expect(r.rows.find((x) => x.name === 'Regular Chicken Rice Bowl')).toMatchObject({ menuName: 'OG Chicken Rice Bowl', price: 139 });
    expect(r.rows.find((x) => x.name === 'Mango Slushie')).toMatchObject({ menuName: 'Mango Shake', price: 129 });
    expect(r.rows.find((x) => x.name === 'Boom Combo B')).toMatchObject({ itemId: 'comboB', price: 359 });
    expect(r.rows.find((x) => x.name.startsWith('Extra sauce'))).toMatchObject({ free: true, price: 0 });
    const t = headcountTotals(r);
    expect(t.unitsByDay).toEqual([139, 144, 145, 172]);
    expect(t.units).toBe(600);
    expect(t.salesByDay).toEqual([18466, 18836, 18736, 22888]);
    expect(t.gross).toBe(78926);
    expect(t.recorded).toBe(false);
  });

  it('reads a Markdown table with pipes and peso signs', () => {
    const md = ['| Product | Nov 23 | Nov 24 | Total |', '|---|---|---|---|', '| Mango Slushie | 31 | 43 | 74 |', '| **Total units** | 31 | 43 | 74 |'].join('\n');
    const r = parseHeadcount(md, s);
    expect(r.problems).toEqual([]);
    expect(r.days).toEqual(['Nov 23', 'Nov 24']);
    expect(r.rows).toEqual([expect.objectContaining({ itemId: 'slush-mango', units: [31, 43] })]);
  });

  it('flags what does not add up, names not on the menu, and bad counts, without losing the rest', () => {
    const text = ['Product, Day 1, Day 2, Total', 'Mango Slushie, 1, 2, 4', 'Halo-halo, 3, 3, 6', 'Biscoff Cookie, x, 2, 2', 'Mango Slushie, 1, 1, 2'].join('\n');
    const r = parseHeadcount(text, s);
    expect(r.problems.map((p) => p.line)).toEqual([2, 3, 4, 5]);
    expect(r.rows.find((x) => x.itemId === 'slush-mango')!.units).toEqual([2, 3]);
    expect(r.rows.find((x) => x.name === 'Halo-halo')).toMatchObject({ price: 0, itemId: undefined });
    expect(r.rows.some((x) => x.name === 'Biscoff Cookie')).toBe(false);
  });

  it('uses the bazaar days from Setup when the table has no header', () => {
    const r = parseHeadcount('Mango Slushie, 1, 2, 3, 4', s);
    expect(r.days).toEqual(s.sellingDays);
    expect(r.rows[0].units).toEqual([1, 2, 3, 4]);
  });
});

// The booth's recorded sales per day, in pesos, as in their screenshot.
const SALES = [
  'Product, Day 1 – Nov 23, Day 2 – Nov 24, Day 3 – Nov 25, Day 4 – Nov 27, Total',
  'Regular Chicken Rice Bowl, ₱973.00, ₱695.00, ₱556.00, ₱1,807.00, ₱4,031.00',
  'Ala King Chicken Rice Bowl, 2197, 2028, 1710, 3549, 9484',
  'Soy Garlic Chicken Rice Bowl, 1937, 1351, 2086, 3139, 8513',
  'Garlic Butter Chicken Rice Bowl, 745, 447, 1043, 1043, 3278',
  'Regular Fries, 711, 632, 1264, 553, 3160',
  'Overload Fries, 3451, 4165, 3808, 3332, 14756',
  'Watermelon Slushie, 1935, 1935, 1935, 2451, 8256',
  'Mango Slushie, 3999, 5547, 3483, 4257, 17286',
  'Bottled Water, 24, 0, 48, 24, 96',
  'Choco Chip Cookie, 445, 356, 801, 445, 2047',
  'Cookie Monster Velvet Cookie, 297, 297, 198, 594, 1386',
  'Biscoff Cookie, 356, 356, 89, 623, 1424',
  'Boom Combo A, 678, 678, 1017, 339, 2712',
  'Boom Combo B, 718, 359, 718, 738, 2533',
  'Extra sauce (wheel prize), 0, 0, 0, 0, 0',
  'Extra sides and sauces (Nov 23), 34, 0, 0, 0, 34',
  'Gross sales, 18500, 18846, 18756, 22894, 78996',
  'Less: discounts and wheel paybacks, 0, 0, 0, 20, 20',
  'Net sales, 18500, 18846, 18756, 22874, 78976',
].join('\n');

describe('headcount: recorded sales in pesos', () => {
  it('shows the booth\'s own amounts exactly: gross ₱78,996 and net ₱78,976', () => {
    expect(looksLikeSales(SALES)).toBe(true);
    expect(looksLikeSales(TABLE)).toBe(false);
    const rec = parseSales(SALES, s);
    expect(rec.problems).toEqual([]);
    expect(rec.days).toEqual(['Nov 23', 'Nov 24', 'Nov 25', 'Nov 27']);
    expect(rec.products).toHaveLength(15);
    expect(rec.extras).toEqual([{ label: 'Extra sides and sauces (Nov 23)', amounts: [34, 0, 0, 0] }]);
    expect(rec.deductions).toEqual([{ label: 'Less: discounts and wheel paybacks', amounts: [0, 0, 0, 20] }]);
    const units = parseHeadcount(TABLE, s);
    const h = withSales(withUnits(undefined, units, 'Ana', 1), rec, 'Ana', 2);
    const t = headcountTotals(h);
    expect(t.recorded).toBe(true);
    expect(t.units).toBe(600);
    expect(t.grossByDay).toEqual([18500, 18846, 18756, 22894]);
    expect(t.gross).toBe(78996);
    expect(t.netByDay).toEqual([18500, 18846, 18756, 22874]);
    expect(t.net).toBe(78976);
    expect(t.grossByDay).toEqual(rec.statedGross);
    expect(t.netByDay).toEqual(rec.statedNet);
    expect(t.rows.find((r) => r.itemId === 'bowl-alaking')!.sales).toBe(9484);
    // Pasting the units again keeps the recorded sales.
    const again = withUnits(h, units, 'Ana', 3);
    expect(headcountTotals(again).net).toBe(78976);
  });

  it('reads the sales table copied from a sheet (tabs, peso signs, thousands commas)', () => {
    const tabbed = ['Product\tDay 1 – Nov 23\tTotal', 'Mango Slushie\t₱3,999.00\t₱3,999.00', 'Net sales\t₱3,999.00\t₱3,999.00'].join('\n');
    const rec = parseSales(tabbed, s);
    expect(rec.problems).toEqual([]);
    expect(rec.products[0]).toMatchObject({ itemId: 'slush-mango', amounts: [3999] });
  });
});

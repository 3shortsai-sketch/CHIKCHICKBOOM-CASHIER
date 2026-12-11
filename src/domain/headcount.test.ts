import { describe, expect, it } from 'vitest';
import { defaultSettings } from './defaults';
import { headcountTotals, parseHeadcount } from './headcount';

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
    expect(t.sales).toBe(78926);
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

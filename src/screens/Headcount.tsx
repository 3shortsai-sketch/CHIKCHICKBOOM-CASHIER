import { useMemo, useState } from 'react';
import { headcountTotals, parseHeadcount } from '../domain/headcount';
import { peso } from '../domain/pricing';
import type { Headcount, Settings } from '../domain/types';
import { buildXlsx, XLSX_MIME, type XCell } from '../domain/xlsx';
import { saveSettings, useDevice } from '../data/store';
import { download, Modal } from '../ui/ui';

/**
 * "Bazaar sales (headcount)": the booth's own count of what sold each day,
 * pasted in once. It is the official record when the app's orders are
 * incomplete; the app's orders are not changed.
 */
export function HeadcountPanel({ s }: { s: Settings }) {
  const h = s.headcount;
  const [pasting, setPasting] = useState(false);
  const totals = useMemo(() => (h ? headcountTotals(h) : null), [h]);

  const setRevenue = (j: number, v: string) => {
    if (!h) return;
    const n = v.trim() === '' ? null : Number(v.replace(/[^\d.]/g, ''));
    const revenue = h.days.map((_, k) => (k === j ? (n !== null && Number.isFinite(n) ? Math.round(n) : null) : (h.revenue?.[k] ?? null)));
    saveSettings({ headcount: { ...h, revenue } });
  };

  const exportXlsx = () => {
    if (!h || !totals) return;
    const head = (...c: string[]): XCell[] => c.map((v) => ({ v, s: 'header' }));
    const bytes = buildXlsx([
      {
        name: 'Headcount',
        widths: [34, 30, ...h.days.map(() => 10), 10, 10, 12],
        freezeHeader: true,
        rows: [
          head('Product (as counted)', 'On the menu as', ...h.days, 'Total', 'Price', 'Sales'),
          ...totals.rows.map((r): XCell[] => [r.name, r.menuName ?? 'not on the menu', ...h.days.map((_, j) => r.units[j] ?? 0), r.totalUnits, r.price, r.sales]),
          [{ v: 'Total', s: 'header' }, '', ...totals.unitsByDay, totals.units, '', totals.sales],
          ['Sales at menu price', '', ...totals.salesByDay, '', '', totals.sales],
          ['Real revenue (typed)', '', ...h.days.map((_, j) => h.revenue?.[j] ?? ''), '', '', ''],
        ],
      },
    ]);
    download('chick-chick-boom-headcount.xlsx', bytes, XLSX_MIME);
  };

  return (
    <section className="panel wide headcount">
      <div className="row">
        <h2 style={{ margin: 0 }}>Bazaar sales (headcount)</h2>
        <span className="spacer" />
        {h && (
          <button className="btn small" onClick={exportXlsx}>
            Download Excel
          </button>
        )}
        <button className="btn small" onClick={() => setPasting(true)}>
          {h ? 'Replace the table' : 'Paste your sales table'}
        </button>
      </div>
      {!h || !totals ? (
        <p className="muted">
          Paste the count you made of what sold each day (product, then one column per day). It is shown here as the official record. The orders in the app are not changed.
        </p>
      ) : (
        <>
          <p className="muted small">
            Your own count, pasted {new Date(h.savedAt).toLocaleDateString()} by {h.by}. Sales = units × menu price, before prizes, vouchers and discounts. Free wheel prizes count as units, not sales.
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  {h.days.map((d) => (
                    <th key={d} className="num">
                      {d}
                    </th>
                  ))}
                  <th className="num">Total</th>
                  <th className="num">Price</th>
                  <th className="num">Sales</th>
                </tr>
              </thead>
              <tbody>
                {totals.rows.map((r, i) => (
                  <tr key={i}>
                    <td>
                      {r.menuName ?? r.name}
                      {r.free && <span className="muted small"> (free prize)</span>}
                      {!r.itemId && <span className="muted small"> (not on the menu)</span>}
                    </td>
                    {h.days.map((_, j) => (
                      <td key={j} className="num">
                        {r.units[j] ?? 0}
                      </td>
                    ))}
                    <td className="num">
                      <b>{r.totalUnits}</b>
                    </td>
                    <td className="num">{peso(r.price)}</td>
                    <td className="num">{peso(r.sales)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>Total units</th>
                  {totals.unitsByDay.map((u, j) => (
                    <th key={j} className="num">
                      {u}
                    </th>
                  ))}
                  <th className="num">{totals.units}</th>
                  <th />
                  <th />
                </tr>
                <tr>
                  <th>Sales at menu price</th>
                  {totals.salesByDay.map((v, j) => (
                    <th key={j} className="num">
                      {peso(v)}
                    </th>
                  ))}
                  <th />
                  <th />
                  <th className="num">{peso(totals.sales)}</th>
                </tr>
                <tr>
                  <th>Real revenue (type it)</th>
                  {h.days.map((_, j) => (
                    <th key={j} className="num">
                      <input
                        key={`${h.savedAt}-${j}`}
                        className="input revenue-input"
                        inputMode="numeric"
                        aria-label={`Real revenue ${h.days[j]}`}
                        defaultValue={h.revenue?.[j] ?? ''}
                        placeholder="₱"
                        onBlur={(e) => setRevenue(j, e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                      />
                    </th>
                  ))}
                  <th />
                  <th />
                  <th className="num">{h.revenue?.some((v) => v !== null && v !== undefined) ? peso(h.revenue.reduce<number>((a, v) => a + (v ?? 0), 0)) : ''}</th>
                </tr>
                {h.revenue?.some((v) => v !== null && v !== undefined) && (
                  <tr>
                    <th>Difference</th>
                    {h.days.map((_, j) => {
                      const r = h.revenue?.[j];
                      return (
                        <th key={j} className="num">
                          {r === null || r === undefined ? '' : peso(r - totals.salesByDay[j])}
                        </th>
                      );
                    })}
                    <th />
                    <th />
                    <th />
                  </tr>
                )}
              </tfoot>
            </table>
          </div>
          <p className="muted small">
            Difference = real revenue − sales at menu price. Below 0 usually means prizes, vouchers and discounts; above 0 usually means paid extras (extra sauce, sides).
          </p>
        </>
      )}
      {pasting && <PasteHeadcount s={s} onClose={() => setPasting(false)} />}
    </section>
  );
}

function PasteHeadcount({ s, onClose }: { s: Settings; onClose: () => void }) {
  const device = useDevice();
  const [text, setText] = useState('');
  const parsed = useMemo(() => (text.trim() ? parseHeadcount(text, s) : null), [text, s]);
  const totals = parsed ? headcountTotals(parsed) : null;
  const ok = !!parsed && parsed.rows.length > 0 && parsed.days.length > 0;

  const save = () => {
    if (!parsed || !ok) return;
    const old = s.headcount;
    // Keep revenue already typed for days with the same name.
    const revenue = parsed.days.map((d) => {
      const j = old?.days.indexOf(d) ?? -1;
      return j >= 0 ? (old?.revenue?.[j] ?? null) : null;
    });
    const h: Headcount = { days: parsed.days, rows: parsed.rows, revenue, savedAt: Date.now(), by: device.cashier.trim() || 'Dashboard' };
    saveSettings({ headcount: h });
    onClose();
  };

  return (
    <Modal title="Paste your sales table" onClose={onClose} wide>
      <div className="stack">
        <p className="muted small">
          One line per product: the name, then the count for each day. The first line can name the days (Product, Nov 23, Nov 24…). A Total column and a Total line are checked and left out. Copy it straight from a sheet, a chat or a table.
        </p>
        <textarea className="input headcount-text" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Product\tNov 23\tNov 24\tNov 25\tNov 27\tTotal\nMango Slushie\t31\t43\t27\t33\t134\nOverload Fries\t29\t35\t32\t28\t124'} autoFocus />
        {parsed && totals && (
          <>
            <p>
              <b>{parsed.rows.length}</b> products, <b>{parsed.days.length}</b> days ({parsed.days.join(', ')}), <b>{totals.units}</b> units, <b>{peso(totals.sales)}</b> at menu price.
            </p>
            {parsed.problems.length > 0 && (
              <ul className="error small">
                {parsed.problems.map((p, i) => (
                  <li key={i}>
                    Line {p.line}: {p.message}
                  </li>
                ))}
              </ul>
            )}
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>You wrote</th>
                    <th>On the menu as</th>
                    <th className="num">Units</th>
                    <th className="num">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {totals.rows.map((r, i) => (
                    <tr key={i}>
                      <td>{r.name}</td>
                      <td>{r.menuName ?? <span className="error">not on the menu</span>}</td>
                      <td className="num">{r.totalUnits}</td>
                      <td className="num">{r.free ? 'free' : peso(r.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="row">
          <button className="btn primary" disabled={!ok} onClick={save}>
            {s.headcount ? 'Replace the saved table' : 'Save'}
          </button>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          {s.headcount && (
            <button
              className="btn ghost danger-text"
              onClick={() => {
                if (confirm('Remove the pasted sales table from the dashboard? The orders in the app are not touched.')) {
                  saveSettings({ headcount: undefined });
                  onClose();
                }
              }}
            >
              Remove the table
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

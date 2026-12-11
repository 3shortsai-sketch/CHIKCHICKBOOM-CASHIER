import { useMemo, useState } from 'react';
import { headcountTotals, looksLikeSales, parseHeadcount, parseSales, withSales, withUnits } from '../domain/headcount';
import { peso } from '../domain/pricing';
import type { Settings } from '../domain/types';
import { buildXlsx, XLSX_MIME, type XCell } from '../domain/xlsx';
import { saveSettings, useDevice } from '../data/store';
import { download, Modal } from '../ui/ui';

/** Pesos with centavos only when there are any. */
const money = (n: number) => peso(Math.round(n * 100) / 100);

/**
 * "Bazaar sales (headcount)": the booth's own record of each bazaar day,
 * pasted in. Two tables: units sold, and sales in pesos exactly as the booth
 * recorded them (with extras, discounts, gross and net). The app's own orders
 * are not changed.
 */
export function HeadcountPanel({ s }: { s: Settings }) {
  const h = s.headcount;
  const [pasting, setPasting] = useState(false);
  const t = useMemo(() => (h ? headcountTotals(h) : null), [h]);

  const setRevenue = (j: number, v: string) => {
    if (!h) return;
    const n = v.trim() === '' ? null : Number(v.replace(/[^\d.]/g, ''));
    const revenue = h.days.map((_, k) => (k === j ? (n !== null && Number.isFinite(n) ? Math.round(n) : null) : (h.revenue?.[k] ?? null)));
    saveSettings({ headcount: { ...h, revenue } });
  };

  const exportXlsx = () => {
    if (!h || !t) return;
    const head = (...c: string[]): XCell[] => c.map((v) => ({ v, s: 'header' }));
    const name = (r: (typeof t.rows)[number]) => r.menuName ?? r.name;
    const bytes = buildXlsx([
      {
        name: 'Units sold',
        widths: [34, ...h.days.map(() => 12), 10],
        freezeHeader: true,
        rows: [head('Product', ...h.days, 'Total'), ...t.rows.map((r): XCell[] => [name(r), ...h.days.map((_, j) => r.units[j] ?? 0), r.totalUnits]), ['Total units', ...t.unitsByDay, t.units]],
      },
      {
        name: 'Sales',
        widths: [34, ...h.days.map(() => 12), 12],
        freezeHeader: true,
        rows: [
          head('Product', ...h.days, 'Total'),
          ...t.rows.map((r): XCell[] => [name(r), ...r.daySales, r.sales]),
          ...(h.extras ?? []).map((e): XCell[] => [e.label, ...h.days.map((_, j) => e.amounts[j] ?? 0), e.amounts.reduce((a, b) => a + b, 0)]),
          ['Gross sales', ...t.grossByDay, t.gross],
          ...(h.deductions ?? []).map((d): XCell[] => [d.label, ...h.days.map((_, j) => d.amounts[j] ?? 0), d.amounts.reduce((a, b) => a + b, 0)]),
          ['Net sales', ...t.netByDay, t.net],
          ['Real revenue (typed)', ...h.days.map((_, j) => h.revenue?.[j] ?? '')],
        ],
      },
    ]);
    download('chick-chick-boom-headcount.xlsx', bytes, XLSX_MIME);
  };

  const hasRevenue = !!h?.revenue?.some((v) => v !== null && v !== undefined);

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
          {h ? 'Paste a table' : 'Paste your sales table'}
        </button>
      </div>
      {!h || !t ? (
        <p className="muted">
          Paste your own count of what sold each day (product, then one column per day): units sold, and sales in pesos if you have them. It is shown here as the official record. The orders in the app are not changed.
        </p>
      ) : (
        <>
          <p className="muted small">
            Your own record, last pasted {new Date(h.savedAt).toLocaleDateString()} by {h.by}.{' '}
            {t.recorded ? 'Sales are shown exactly as you recorded them.' : 'Sales = units × menu price, before prizes, vouchers and discounts. Paste your sales table in pesos to show your own amounts.'}
          </p>

          <h3>Units sold</h3>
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
                </tr>
              </thead>
              <tbody>
                {t.rows.map((r, i) => (
                  <tr key={i}>
                    <td>
                      {r.menuName ?? r.name}
                      {r.free && <span className="muted small"> (free prize)</span>}
                    </td>
                    {h.days.map((_, j) => (
                      <td key={j} className="num">
                        {r.units[j] ?? 0}
                      </td>
                    ))}
                    <td className="num">
                      <b>{r.totalUnits}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>Total units</th>
                  {t.unitsByDay.map((u, j) => (
                    <th key={j} className="num">
                      {u}
                    </th>
                  ))}
                  <th className="num">{t.units}</th>
                </tr>
              </tfoot>
            </table>
          </div>

          <h3>Sales (₱)</h3>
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
                </tr>
              </thead>
              <tbody>
                {t.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.menuName ?? r.name}</td>
                    {r.daySales.map((v, j) => (
                      <td key={j} className="num">
                        {money(v)}
                      </td>
                    ))}
                    <td className="num">
                      <b>{money(r.sales)}</b>
                    </td>
                  </tr>
                ))}
                {(h.extras ?? []).map((e, i) => (
                  <tr key={`x${i}`}>
                    <td>{e.label}</td>
                    {h.days.map((_, j) => (
                      <td key={j} className="num">
                        {money(e.amounts[j] ?? 0)}
                      </td>
                    ))}
                    <td className="num">
                      <b>{money(e.amounts.reduce((a, b) => a + b, 0))}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>Gross sales</th>
                  {t.grossByDay.map((v, j) => (
                    <th key={j} className="num">
                      {money(v)}
                    </th>
                  ))}
                  <th className="num">{money(t.gross)}</th>
                </tr>
                {(h.deductions ?? []).map((d, i) => (
                  <tr key={`d${i}`}>
                    <th>{d.label}</th>
                    {h.days.map((_, j) => (
                      <th key={j} className="num">
                        {money(d.amounts[j] ?? 0)}
                      </th>
                    ))}
                    <th className="num">{money(d.amounts.reduce((a, b) => a + b, 0))}</th>
                  </tr>
                ))}
                <tr className="net-row">
                  <th>Net sales</th>
                  {t.netByDay.map((v, j) => (
                    <th key={j} className="num">
                      {money(v)}
                    </th>
                  ))}
                  <th className="num">{money(t.net)}</th>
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
                  <th className="num">{hasRevenue ? money(h.revenue!.reduce<number>((a, v) => a + (v ?? 0), 0)) : ''}</th>
                </tr>
                {hasRevenue && (
                  <tr>
                    <th>Difference from net sales</th>
                    {h.days.map((_, j) => {
                      const r = h.revenue?.[j];
                      return (
                        <th key={j} className="num">
                          {r === null || r === undefined ? '' : money(r - t.netByDay[j])}
                        </th>
                      );
                    })}
                    <th />
                  </tr>
                )}
              </tfoot>
            </table>
          </div>
        </>
      )}
      {pasting && <PasteHeadcount s={s} onClose={() => setPasting(false)} />}
    </section>
  );
}

type Kind = 'units' | 'sales';

function PasteHeadcount({ s, onClose }: { s: Settings; onClose: () => void }) {
  const device = useDevice();
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<Kind | null>(null);
  const kind: Kind = chosen ?? (looksLikeSales(text) ? 'sales' : 'units');
  const by = device.cashier.trim() || 'Dashboard';

  const units = useMemo(() => (text.trim() && kind === 'units' ? parseHeadcount(text, s) : null), [text, s, kind]);
  const sales = useMemo(() => (text.trim() && kind === 'sales' ? parseSales(text, s) : null), [text, s, kind]);
  const next = useMemo(() => {
    if (units && units.rows.length && units.days.length) return withUnits(s.headcount, units, by, Date.now());
    if (sales && (sales.products.length || sales.extras.length) && sales.days.length) return withSales(s.headcount, sales, by, Date.now());
    return null;
  }, [units, sales, s.headcount, by]);
  const t = next ? headcountTotals(next) : null;
  const problems = (units?.problems ?? sales?.problems ?? []).slice();
  if (sales && t && sales.statedNet && sales.statedNet.some((v, j) => Math.abs(v - t.netByDay[j]) > 0.005)) {
    problems.push({ line: 0, text: '', message: `Your Net sales line says ${sales.statedNet.map(money).join(' / ')}, but the lines above add up to ${t.netByDay.map(money).join(' / ')}. The lines above are shown.` });
  }
  if (sales && t && sales.statedGross && sales.statedGross.some((v, j) => Math.abs(v - t.grossByDay[j]) > 0.005)) {
    problems.push({ line: 0, text: '', message: `Your Gross sales line says ${sales.statedGross.map(money).join(' / ')}, but the lines above add up to ${t.grossByDay.map(money).join(' / ')}. The lines above are shown.` });
  }

  const save = () => {
    if (!next) return;
    saveSettings({ headcount: next });
    onClose();
  };

  return (
    <Modal title="Paste a table" onClose={onClose} wide>
      <div className="stack">
        <p className="muted small">
          One line per product: the name, then one number for each day. The first line names the days (Product, Nov 23, Nov 24…). Paste the <b>units sold</b> table, or the <b>sales in pesos</b> table with its extra, Gross, "Less:" and Net lines. Copy it straight from a sheet, a chat or a table.
        </p>
        <textarea className="input headcount-text" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Product, Nov 23, Nov 24, Nov 25, Nov 27, Total\nRegular Chicken Rice Bowl, 7, 5, 4, 13, 29\nMango Slushie, 31, 43, 27, 33, 134\nExtra sauce (wheel prize), 0, 0, 1, 0, 1\nTotal units, 139, 144, 145, 172, 600'} autoFocus />
        <div className="segmented" role="radiogroup" aria-label="Which table is this">
          <button className={kind === 'units' ? 'selected' : ''} onClick={() => setChosen('units')}>
            Units sold
          </button>
          <button className={kind === 'sales' ? 'selected' : ''} onClick={() => setChosen('sales')}>
            Sales in pesos
          </button>
        </div>
        {t && next && (
          <p>
            {kind === 'units' ? (
              <>
                Units: <b>{units!.rows.length}</b> products, <b>{next.days.length}</b> days ({next.days.join(', ')}), <b>{t.units}</b> units.
              </>
            ) : (
              <>
                Sales: <b>{sales!.products.length}</b> products{sales!.extras.length ? `, ${sales!.extras.length} extra line${sales!.extras.length > 1 ? 's' : ''}` : ''}. Gross <b>{money(t.gross)}</b>, net <b>{money(t.net)}</b>.
              </>
            )}
          </p>
        )}
        {problems.length > 0 && (
          <ul className="error small">
            {problems.map((p, i) => (
              <li key={i}>
                {p.line ? `Line ${p.line}: ` : ''}
                {p.message}
              </li>
            ))}
          </ul>
        )}
        {kind === 'units' && units && units.rows.length > 0 && (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>You wrote</th>
                  <th>On the menu as</th>
                  <th className="num">Units</th>
                </tr>
              </thead>
              <tbody>
                {units.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.name}</td>
                    <td>{r.menuName ?? <span className="error">not on the menu</span>}</td>
                    <td className="num">{r.units.reduce((a, b) => a + b, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {kind === 'sales' && sales && (sales.products.length > 0 || sales.extras.length > 0) && (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>You wrote</th>
                  <th>Shown as</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {sales.products.map((p, i) => (
                  <tr key={i}>
                    <td>{p.name}</td>
                    <td>{p.menuName}</td>
                    <td className="num">{money(p.amounts.reduce((a, b) => a + b, 0))}</td>
                  </tr>
                ))}
                {sales.extras.map((e, i) => (
                  <tr key={`x${i}`}>
                    <td>{e.label}</td>
                    <td>extra line (added to gross)</td>
                    <td className="num">{money(e.amounts.reduce((a, b) => a + b, 0))}</td>
                  </tr>
                ))}
                {sales.deductions.map((d, i) => (
                  <tr key={`d${i}`}>
                    <td>{d.label}</td>
                    <td>taken off gross</td>
                    <td className="num">−{money(d.amounts.reduce((a, b) => a + b, 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="row">
          <button className="btn primary" disabled={!next} onClick={save}>
            Save
          </button>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          {s.headcount && (
            <button
              className="btn ghost danger-text"
              onClick={() => {
                if (confirm('Remove the pasted tables from the dashboard? The orders in the app are not touched.')) {
                  saveSettings({ headcount: undefined });
                  onClose();
                }
              }}
            >
              Remove the tables
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

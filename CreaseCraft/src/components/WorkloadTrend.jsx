import { useEffect, useRef, useState } from 'react';
import { weeklyTrend, ACWR_LOW } from '../lib/workload';

// Chart tokens for the app's dark surface (validated: series vs #020617 passes
// lightness, chroma and 3:1 contrast).
const C = {
  series: '#338ced',
  surface: '#020617',
  grid: '#1e293b',
  baseline: '#475569',
  textPrimary: '#f1f5f9',
  textSecondary: '#94a3b8',
  zone: 'rgba(148, 163, 184, 0.12)',
};
const WEEKS = 8;
const PAD_L = 34;
const PAD_R = 14;

const shortDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};
// Focus from the keyboard (Tab) shows a week; focus caused by a tap or click
// is handled by the pointer handlers instead.
const isKeyboardFocus = (el) => {
  try { return el.matches(':focus-visible'); } catch { return true; }
};

const STATUS_TEXT = { Spike: '▲ Spike', Underprepared: '▼ Underprepared', Safe: '● Safe' };

const niceMax = (v) => {
  if (v <= 0) return 10;
  const steps = [10, 20, 25, 50, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000];
  return steps.find(s => s >= v) || Math.ceil(v / 500) * 500;
};

/**
 * Last 8 weeks of workload: the acute:chronic ratio at the end of each week
 * against the safe zone, and balls bowled per week. Two charts on one shared
 * week axis (never one chart with two scales).
 * Props: logs (the player's), today ('YYYY-MM-DD'), isSpin
 */
export default function WorkloadTrend({ logs, today, isSpin }) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState(null);
  const [asTable, setAsTable] = useState(false);

  const weeks = weeklyTrend(logs, today, isSpin, WEEKS);
  const spikeLimit = weeks[0].spikeLimit;
  const hasData = weeks.some(w => w.sessions > 0);
  const latest = weeks[WEEKS - 1];

  // Measure the chart area (re-attaches whenever the chart is shown again).
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(260, Math.floor(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasData, asTable]);

  const plotW = width - PAD_L - PAD_R;
  const band = plotW / WEEKS;
  const x = (i) => PAD_L + band * (i + 0.5);

  // Ratio chart geometry
  const RH = 170, R_TOP = 14, R_BOTTOM = 8;
  const rMax = Math.max(2.5, Math.ceil(Math.max(...weeks.map(w => w.ratio)) * 1.15 * 2) / 2);
  const ry = (v) => R_TOP + (RH - R_TOP - R_BOTTOM) * (1 - v / rMax);
  const rTicks = Array.from({ length: Math.round(rMax / 0.5) + 1 }, (_, i) => i * 0.5);

  // Balls chart geometry
  const BH = 130, B_TOP = 16, B_BOTTOM = 26;
  const bMax = niceMax(Math.max(...weeks.map(w => w.balls)));
  const by = (v) => B_TOP + (BH - B_TOP - B_BOTTOM) * (1 - v / bMax);
  const barW = Math.min(24, band * 0.55);
  const barPath = (i, v) => {
    const x0 = x(i) - barW / 2, x1 = x(i) + barW / 2, yb = by(0), yt = by(v);
    const r = Math.min(4, (yb - yt) / 2, barW / 2);
    return `M${x0},${yb} L${x0},${yt + r} Q${x0},${yt} ${x0 + r},${yt} L${x1 - r},${yt} Q${x1},${yt} ${x1},${yt + r} L${x1},${yb} Z`;
  };

  // Mouse: hover shows a week, leaving the chart hides it. Touch/pen: a tap
  // toggles the week (touch has no hover, and lifting the finger "leaves").
  const pointerType = useRef('mouse');
  const hit = (i) => ({
    onPointerDown: (e) => { pointerType.current = e.pointerType; },
    onPointerEnter: (e) => { if (e.pointerType === 'mouse') setActive(i); },
    onPointerMove: (e) => { if (e.pointerType === 'mouse') setActive(i); },
    onClick: () => setActive(a => (pointerType.current === 'mouse' ? i : a === i ? null : i)),
  });
  const weekLabel = (w) => `Week to ${shortDate(w.weekEnd)}: ratio ${w.ratio}, ${w.status}, ${w.balls} balls in ${w.sessions} session${w.sessions === 1 ? '' : 's'}`;

  const tip = active === null ? null : weeks[active];
  // Beside the active point, on whichever side has room, so it never covers it.
  const TIP_W = 180;
  const tipLeft = active === null ? 0
    : x(active) + 12 + TIP_W <= width ? x(active) + 12
      : Math.max(0, x(active) - 12 - TIP_W);

  return (
    <section aria-label="Workload trend" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap justify-between items-start gap-2">
        <div>
          <h3 className="font-bold text-sm text-slate-200">Workload trend · last 8 weeks</h3>
          <p className="text-[11px] text-slate-400">
            Shaded band = safe zone {ACWR_LOW}–{spikeLimit} ({isSpin ? 'spin' : 'pace'} limits). Each point is your ratio at the end of that week.
          </p>
        </div>
        {hasData && (
          <button type="button" onClick={() => setAsTable(t => !t)} className="text-[11px] font-bold text-sky-300 hover:text-sky-200 bg-sky-500/10 border border-sky-500/20 px-3 py-1.5 rounded-lg">
            {asTable ? 'Show as chart' : 'Show as table'}
          </button>
        )}
      </div>

      {!hasData ? (
        <p className="text-xs text-slate-400 bg-slate-950 border border-slate-800 rounded-xl p-4">
          No sessions in the last 8 weeks. Log sessions with <strong className="text-slate-200">+ Log Session</strong> to see your trend.
        </p>
      ) : asTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left" aria-label="Weekly workload, last 8 weeks">
            <thead>
              <tr className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <th className="py-2 pr-3 font-bold">Week</th>
                <th className="py-2 pr-3 font-bold text-right">Sessions</th>
                <th className="py-2 pr-3 font-bold text-right">Balls</th>
                <th className="py-2 pr-3 font-bold text-right">Ratio</th>
                <th className="py-2 font-bold">Status</th>
              </tr>
            </thead>
            <tbody>
              {[...weeks].reverse().map(w => (
                <tr key={w.weekEnd} className="border-b border-slate-800/60">
                  <td className="py-2 pr-3 text-slate-200 whitespace-nowrap">{shortDate(w.weekStart)} – {shortDate(w.weekEnd)}</td>
                  <td className="py-2 pr-3 text-right text-slate-300">{w.sessions}</td>
                  <td className="py-2 pr-3 text-right text-slate-300">{w.balls}</td>
                  <td className="py-2 pr-3 text-right text-slate-100 font-bold">{w.ratio}</td>
                  <td className="py-2 text-slate-300">{STATUS_TEXT[w.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={wrapRef} className="relative bg-slate-950 border border-slate-800 rounded-xl p-2" onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }}>
          <p className="text-[11px] font-bold text-slate-300 px-1">Workload ratio (ACWR)</p>
          <svg width={width} height={RH} role="img" aria-label={`Workload ratio over the last 8 weeks. Latest week ${latest.ratio}, ${latest.status}.`} className="block">
            <rect x={PAD_L} y={ry(Math.min(spikeLimit, rMax))} width={plotW} height={ry(ACWR_LOW) - ry(Math.min(spikeLimit, rMax))} fill={C.zone} />
            {rTicks.map(t => (
              <g key={t}>
                <line x1={PAD_L} x2={PAD_L + plotW} y1={ry(t)} y2={ry(t)} stroke={t === 0 ? C.baseline : C.grid} strokeWidth="1" />
                <text x={PAD_L - 6} y={ry(t) + 3} fontSize="10" textAnchor="end" fill={C.textSecondary}>{t.toFixed(1)}</text>
              </g>
            ))}
            <text x={PAD_L + 6} y={ry(Math.min(spikeLimit, rMax)) + 12} fontSize="10" fill={C.textSecondary} stroke={C.surface} strokeWidth="3" paintOrder="stroke" strokeLinejoin="round">Safe zone</text>
            {active !== null && <line x1={x(active)} x2={x(active)} y1={R_TOP} y2={RH - R_BOTTOM} stroke={C.baseline} strokeWidth="1" />}
            <polyline points={weeks.map((w, i) => `${x(i)},${ry(w.ratio)}`).join(' ')} fill="none" stroke={C.series} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {weeks.map((w, i) => (
              <circle key={w.weekEnd} cx={x(i)} cy={ry(w.ratio)} r={active === i ? 5.5 : 4} fill={C.series} stroke={C.surface} strokeWidth="2" />
            ))}
            <text x={Math.min(x(WEEKS - 1) + 8, width - 2)} y={ry(latest.ratio) - 8} fontSize="11" fontWeight="700" textAnchor="end" fill={C.textPrimary}>{latest.ratio}</text>
            {weeks.map((w, i) => (
              <rect
                key={`hit-${w.weekEnd}`}
                data-testid={`trend-week-${i}`}
                x={PAD_L + band * i} y={0} width={band} height={RH} fill="transparent"
                tabIndex={0} role="button" aria-label={weekLabel(w)}
                className="outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                onFocus={(e) => { if (isKeyboardFocus(e.currentTarget)) setActive(i); }}
                onBlur={(e) => { if (isKeyboardFocus(e.currentTarget)) setActive(null); }}
                {...hit(i)}
              />
            ))}
          </svg>

          <p className="text-[11px] font-bold text-slate-300 px-1 mt-1">Balls bowled per week</p>
          <svg width={width} height={BH} role="img" aria-label={`Balls bowled per week over the last 8 weeks. Latest week ${latest.balls}.`} className="block">
            {[0, bMax / 2, bMax].map(t => (
              <g key={t}>
                <line x1={PAD_L} x2={PAD_L + plotW} y1={by(t)} y2={by(t)} stroke={t === 0 ? C.baseline : C.grid} strokeWidth="1" />
                <text x={PAD_L - 6} y={by(t) + 3} fontSize="10" textAnchor="end" fill={C.textSecondary}>{t}</text>
              </g>
            ))}
            {active !== null && <rect x={PAD_L + band * active} y={B_TOP - 6} width={band} height={BH - B_TOP - B_BOTTOM + 6} fill="rgba(148,163,184,0.08)" />}
            {weeks.map((w, i) => w.balls > 0 && <path key={w.weekEnd} d={barPath(i, w.balls)} fill={C.series} />)}
            {latest.balls > 0 && <text x={x(WEEKS - 1)} y={by(latest.balls) - 5} fontSize="11" fontWeight="700" textAnchor="middle" fill={C.textPrimary}>{latest.balls}</text>}
            {weeks.map((w, i) => (
              <text key={`lbl-${w.weekEnd}`} x={x(i)} y={BH - 8} fontSize="10" textAnchor="middle" fill={C.textSecondary}>
                {band < 38 && i % 2 === 1 && i !== WEEKS - 1 ? '' : shortDate(w.weekEnd)}
              </text>
            ))}
            {weeks.map((w, i) => (
              <rect key={`bhit-${w.weekEnd}`} x={PAD_L + band * i} y={0} width={band} height={BH} fill="transparent" aria-hidden="true" {...hit(i)} />
            ))}
          </svg>

          {tip && (
            <div role="status" data-testid="trend-tooltip" className="pointer-events-none absolute z-10 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 shadow-xl text-[11px] text-slate-300" style={{ left: tipLeft + 8, top: 24, width: TIP_W }}>
              <p className="font-bold text-slate-100">Week to {shortDate(tip.weekEnd)}</p>
              <p>Ratio <strong className="text-slate-100">{tip.ratio}</strong> · {STATUS_TEXT[tip.status]}</p>
              <p>{tip.balls} balls · {tip.sessions} session{tip.sessions === 1 ? '' : 's'}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

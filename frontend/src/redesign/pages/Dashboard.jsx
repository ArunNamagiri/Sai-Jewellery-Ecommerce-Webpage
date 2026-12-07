import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useRates, useCountUp, inr } from "../hooks";

function RateCard({ label, sub, value, tone, loading, delay }) {
  const shown = useCountUp(value);
  return (
    <div className={`rate-card ${tone} rise`} style={{ "--d": `${delay}ms` }}>
      <div className="rate-top">
        <span className="rate-label">{label}</span>
        <span className="rate-sub">{sub}</span>
      </div>
      <div className="rate-val">{loading || !Number.isFinite(Number(value)) ? <span className="shimmer">------</span> : `\u20B9${inr(shown)}`}</div>
      <div className="rate-unit">per gram</div>
    </div>
  );
}

function Trend({ points }) {
  if (points.length < 2) {
    return <div className="trend-empty">Trend appears once a few days of rates are recorded.</div>;
  }
  const w = 360, h = 110, pad = 8;
  const min = Math.min(...points), max = Math.max(...points);
  const span = max - min || 1;
  const xy = points.map((p, i) => [pad + (i * (w - pad * 2)) / (points.length - 1), max === min ? h / 2 : h - pad - ((p - min) / span) * (h - pad * 2)]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="trend" role="img" aria-label="24K gold rate trend this session">
      <defs>
        <linearGradient id="tf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9a24d" stopOpacity=".45" />
          <stop offset="1" stopColor="#c9a24d" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${xy[xy.length - 1][0]} ${h} L${xy[0][0]} ${h} Z`} fill="url(#tf)" />
      <path d={d} className="trend-line" pathLength="1" fill="none" stroke="#c9a24d" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r="4.5" fill="#f6e3a1" className="pulse-dot" />
    </svg>
  );
}

export default function Dashboard() {
  const { gold, silver, loading, error, history, daily, secondsLeft, reload } = useRates();

  const items = useMemo(
    () => [
      { key: "g24", metal: "Gold 24K", rate: Number(gold?.rate_24k) },
      { key: "g22", metal: "Gold 22K", rate: Number(gold?.rate_22k) },
      { key: "g18", metal: "Gold 18K", rate: Number(gold?.rate_18k) },
      { key: "s999", metal: "Silver 999", rate: Number(silver?.rate_999) },
      { key: "s925", metal: "Silver 925", rate: Number(silver?.rate_925) },
    ],
    [gold, silver]
  );

  const [sel, setSel] = useState("g22");
  const [grams, setGrams] = useState("10");
  const chosen = items.find((i) => i.key === sel);
  const total = Number.isFinite(chosen?.rate) ? chosen.rate * (Number(grams) || 0) : NaN;
  const totalShown = useCountUp(total, 500);

  const goldMax = Math.max(...items.slice(0, 3).map((i) => i.rate || 0), 1);
  const silverMax = Math.max(...items.slice(3).map((i) => i.rate || 0), 1);
  const mm = String(Math.floor(secondsLeft / 60));
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <section className="dash">
      <header className="page-head rise" style={{ "--d": "0ms" }}>
        <div>
          <p className="eyebrow">DASHBOARD</p>
          <h2>Today's Gold and Silver Rates</h2>
          <p className="muted">
            <span className="live-dot" /> {gold?.source ? `Source: ${gold.source}` : "Live market-linked prices"}
            {gold?.synced_at ? ` | Synced ${gold.synced_at}` : ""} | Next refresh {mm}:{ss}
          </p>
        </div>
        <button className="sx-btn ghost" onClick={reload} disabled={loading}>{loading ? "Refreshing..." : "Refresh"}</button>
      </header>

      {error && <div className="alert" role="alert">{error}</div>}

      <h3 className="group-title gold-t rise" style={{ "--d": "60ms" }}>Gold</h3>
      <div className="rate-grid">
        <RateCard label="24K" sub="999 pure" value={items[0].rate} tone="gold" loading={loading && !gold} delay={100} />
        <RateCard label="22K" sub="916" value={items[1].rate} tone="gold" loading={loading && !gold} delay={200} />
        <RateCard label="18K" sub="750" value={items[2].rate} tone="gold" loading={loading && !gold} delay={300} />
      </div>

      <h3 className="group-title silver-t rise" style={{ "--d": "380ms" }}>Silver</h3>
      <div className="rate-grid two">
        <RateCard label="999 Fine" sub="pure silver" value={items[3].rate} tone="silver" loading={loading && !silver} delay={420} />
        <RateCard label="925 Sterling" sub="jewellery grade" value={items[4].rate} tone="silver" loading={loading && !silver} delay={520} />
      </div>

      <div className="panels">
        <div className="panel rise" style={{ "--d": "600ms" }}>
          <h4>Purity comparison</h4>
          {items.map((i) => {
            const max = i.key.startsWith("g") ? goldMax : silverMax;
            const pct = Number.isFinite(i.rate) ? Math.max(6, (i.rate / max) * 100) : 0;
            return (
              <div className="bar-row" key={i.key}>
                <span>{i.metal}</span>
                <div className="bar"><i className={i.key.startsWith("g") ? "g" : "s"} style={{ width: `${pct}%` }} /></div>
                <b>{Number.isFinite(i.rate) ? `\u20B9${inr(i.rate, 0)}` : "-"}</b>
              </div>
            );
          })}
        </div>

        <div className="panel rise" style={{ "--d": "700ms" }}>
          <h4>{daily.length >= 2 ? "24K gold trend (last 30 days)" : "24K gold trend (this visit)"}</h4>
          <Trend points={(daily.length >= 2 ? daily.map((d) => d.rate) : history)} />
          {daily.length >= 2 && (
            <div className="muted small" style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{daily[0].day}</span><span>{daily[daily.length - 1].day}</span>
            </div>
          )}
        </div>

        <div className="panel calc rise" style={{ "--d": "800ms" }}>
          <h4>Quick value calculator</h4>
          <div className="calc-row">
            <select value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Metal and purity">
              {items.map((i) => <option key={i.key} value={i.key}>{i.metal}</option>)}
            </select>
            <input type="number" min="0" max="10000" step="0.01" value={grams} onChange={(e) => setGrams(Number(e.target.value) > 10000 ? "10000" : e.target.value)} aria-label="Weight in grams" />
            <span>grams</span>
          </div>
          <div className="calc-out">{Number.isFinite(total) ? `\u20B9${inr(totalShown)}` : "-"}</div>
          <p className="muted small">Metal value only. Making charges and GST are extra.</p>
        </div>
      </div>

      <div className="panel cta rise" style={{ "--d": "900ms" }}>
        <div>
          <h4>Ready to buy at today's rate?</h4>
          <p className="muted">Every piece in the shop is priced from these live rates.</p>
        </div>
        <Link className="sx-btn" to="/shop?metal=gold">Shop gold</Link>
        <Link className="sx-btn ghost" to="/shop?metal=silver">Shop silver</Link>
      </div>
    </section>
  );
}

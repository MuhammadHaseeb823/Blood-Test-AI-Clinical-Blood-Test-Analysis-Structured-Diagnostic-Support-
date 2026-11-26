/* Tiny dependency-free SVG chart kit used by the dashboard, results and QC pages.
   Colours come from CSS variables so every chart follows the theme (light/dark/custom). */
(function (root) {
  "use strict";
  const BTI = root.BTI, esc = BTI.esc;
  const C = { ok: "var(--ok)", mild: "var(--warn)", sig: "var(--high)", crit: "var(--crit)", low: "var(--low)", na: "var(--muted)", brand: "var(--brand)", accent: "var(--accent)" };
  const nf = n => (Math.round(n * 10) / 10).toString();
  const viz = (BTI.viz = { C });

  /* donut: segs [{v,color,label}], centre {big, small} */
  viz.donut = function (segs, o) {
    o = o || {}; const R = 54, r = 36, cx = 70, cy = 70, tot = segs.reduce((a, s) => a + s.v, 0);
    let ang = -Math.PI / 2, paths = "";
    const live = segs.filter(s => s.v > 0);
    if (!tot) paths = `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="var(--line)" stroke-width="${R - r}"/>`;
    else if (live.length === 1) paths = `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="${live[0].color}" stroke-width="${R - r}"/>`;
    else live.forEach(s => { const a2 = ang + s.v / tot * Math.PI * 2, big = a2 - ang > Math.PI ? 1 : 0, g = .012; const p = (a, rr) => `${cx + rr * Math.cos(a)} ${cy + rr * Math.sin(a)}`; paths += `<path d="M${p(ang + g, R)} A${R} ${R} 0 ${big} 1 ${p(a2 - g, R)} L${p(a2 - g, r)} A${r} ${r} 0 ${big} 0 ${p(ang + g, r)}Z" fill="${s.color}"><title>${esc(s.label)}: ${s.v}</title></path>`; ang = a2; });
    const leg = segs.map(s => `<li><i style="background:${s.color}"></i><span>${esc(s.label)}</span><b>${s.v}</b>${tot ? `<em>${Math.round(s.v / tot * 100)}%</em>` : ""}</li>`).join("");
    return `<div class="donut"><svg viewBox="0 0 140 140" role="img" aria-label="${esc(o.label || "Distribution")}">${paths}<text x="70" y="68" text-anchor="middle" class="d-big">${esc(o.big != null ? o.big : tot)}</text><text x="70" y="84" text-anchor="middle" class="d-small">${esc(o.small || "total")}</text></svg><ul class="legend">${leg}</ul></div>`;
  };

  /* horizontal bars: items [{label,v,color,sub, parts:[{v,color}]}] */
  viz.hbars = function (items, o) {
    o = o || {}; const max = Math.max(1, ...items.map(i => i.v));
    if (!items.length) return `<p class="mini">${esc(o.empty || "Nothing to show yet.")}</p>`;
    return `<div class="hbars">${items.map(i => `<div class="hb"><span class="hb-l" title="${esc(i.label)}">${esc(i.label)}</span><span class="hb-t">${(i.parts || [{ v: i.v, color: i.color || C.brand }]).map(p => `<s style="width:${p.v / max * 100}%;background:${p.color}"></s>`).join("")}</span><b>${i.v}</b></div>`).join("")}</div>`;
  };

  /* sparkline from numeric array */
  viz.spark = function (vals, color) {
    if (!vals || vals.length < 2) return "";
    const w = 90, h = 28, mx = Math.max(...vals), mn = Math.min(...vals), rng = mx - mn || 1;
    const pts = vals.map((v, i) => [i / (vals.length - 1) * w, h - 3 - (v - mn) / rng * (h - 6)]);
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="M${pts.map(p => p.join(",")).join(" L")} L${w},${h} L0,${h}Z" fill="${color || C.brand}" opacity=".12"/><polyline points="${pts.map(p => p.join(",")).join(" ")}" fill="none" stroke="${color || C.brand}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="2.4" fill="${color || C.brand}"/></svg>`;
  };

  /* area chart: points [{label,v}] */
  viz.area = function (pts, o) {
    o = o || {}; const W = 640, H = o.h || 190, m = { l: 34, r: 26, t: 14, b: 26 };
    if (!pts.length) return `<p class="mini">No data yet.</p>`;
    const mx = Math.max(1, ...pts.map(p => p.v)), top = Math.ceil(mx / (mx > 8 ? 2 : 1)) * (mx > 8 ? 2 : 1) || 1;
    const X = i => m.l + (pts.length === 1 ? (W - m.l - m.r) / 2 : i / (pts.length - 1) * (W - m.l - m.r)), Y = v => H - m.b - v / top * (H - m.t - m.b);
    const id = "g" + Math.random().toString(36).slice(2, 7), line = pts.map((p, i) => `${X(i)},${Y(p.v)}`).join(" ");
    const grid = [0, .5, 1].map(f => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(top * f)}" y2="${Y(top * f)}" stroke="var(--line)" stroke-dasharray="3 4"/><text x="${m.l - 6}" y="${Y(top * f) + 3}" text-anchor="end" class="ax">${nf(top * f)}</text>`).join("");
    const step = Math.max(1, Math.ceil(pts.length / 6)), xl = pts.map((p, i) => i % step === 0 || i === pts.length - 1 ? `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" class="ax">${esc(p.label)}</text>` : "").join("");
    return `<svg class="area" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || "Trend")}"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${o.color || C.brand}" stop-opacity=".35"/><stop offset="1" stop-color="${o.color || C.brand}" stop-opacity="0"/></linearGradient></defs>${grid}<polygon points="${X(0)},${H - m.b} ${line} ${X(pts.length - 1)},${H - m.b}" fill="url(#${id})"/><polyline points="${line}" fill="none" stroke="${o.color || C.brand}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>${pts.map((p, i) => p.v ? `<circle cx="${X(i)}" cy="${Y(p.v)}" r="3" fill="var(--card)" stroke="${o.color || C.brand}" stroke-width="2"><title>${esc(p.label)}: ${p.v}</title></circle>` : "").join("")}${xl}</svg>`;
  };

  /* range gauge tile for one result */
  viz.gauge = function (p, v, rg, st) {
    const lo = rg ? rg[0] : null, hi = rg ? rg[1] : null; let pos = 50, band = "";
    if (rg) { const span = hi - lo, a = lo - span * .6, b = hi + span * .6; pos = Math.max(2, Math.min(98, (v - a) / (b - a) * 100)); band = `<i class="g-band" style="left:${(lo - a) / (b - a) * 100}%;width:${span / (b - a) * 100}%"></i>`; }
    const col = st.k === "normal" ? C.ok : st.k === "mild" ? C.mild : st.k === "sig" ? C.sig : st.k === "crit" ? C.crit : C.na;
    return `<div class="gauge"><div class="g-top"><span>${esc(p.n || p.f)}</span><b style="color:${col}">${esc(BTI.fmt(v))}<small> ${esc(p.u)}</small></b></div><div class="g-bar">${band}<u style="left:${pos}%;background:${col}"></u></div><div class="g-foot"><span>${rg ? BTI.fmt(lo) + "–" + BTI.fmt(hi) : "no interval"}</span><em style="color:${col}">${esc(st.t)}</em></div></div>`;
  };

  /* KPI tile */
  viz.kpi = function (o) {
    return `<div class="kpi ${o.tone || ""}" ${o.go ? `data-go="${o.go}" tabindex="0" role="link"` : ""}><div class="k-top"><span class="k-ico">${o.icon || ""}</span><span class="k-l">${esc(o.label)}</span></div><div class="k-v">${o.value}</div><div class="k-foot"><span class="k-sub">${esc(o.sub || "")}</span>${o.spark || ""}</div></div>`;
  };
})(typeof window !== "undefined" ? window : globalThis);

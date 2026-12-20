// Golden Hour: the next golden hour where the person is, with a live countdown, and the day's light windows.
// The sun is worked out on the phone (NOAA solar equations). No request leaves the phone.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

// The sun. sunAt: its declination (rad) and the equation of time (minutes) at a moment.
const RAD = Math.PI / 180;
const sunAt = ms => {
  const T = (ms / DAY + 2440587.5 - 2451545) / 36525, s = Math.sin, c = Math.cos;
  const L0 = (280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360, M = 357.52911 + T * (35999.05029 - 0.0001537 * T), e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = s(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + s(2 * M * RAD) * (0.019993 - 0.000101 * T) + s(3 * M * RAD) * 0.000289;
  const om = 125.04 - 1934.136 * T, lam = L0 + C - 0.00569 - 0.00478 * s(om * RAD);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * c(om * RAD), y = Math.tan(eps * RAD / 2) ** 2;
  const eqt = 4 / RAD * (y * s(2 * L0 * RAD) - 2 * e * s(M * RAD) + 4 * e * y * s(M * RAD) * c(2 * L0 * RAD) - 0.5 * y * y * s(4 * L0 * RAD) - 1.25 * e * e * s(2 * M * RAD));
  return { decl: Math.asin(s(eps * RAD) * s(lam * RAD)), eqt };
};
// The moment (ms) when the sun stands at `alt` degrees on that day. dir: -1 in the morning, 1 in the evening. null: it never does.
const cross = (day, lat, lon, alt, dir) => {
  let t = day * DAY + (720 - 4 * lon) * 60000;
  for (let i = 0; i < 3; i++) {
    const sun = sunAt(t), c = (Math.sin(alt * RAD) - Math.sin(lat * RAD) * Math.sin(sun.decl)) / (Math.cos(lat * RAD) * Math.cos(sun.decl));
    if (c > 1 || c < -1) return null;
    t = day * DAY + (720 - 4 * lon - sun.eqt + dir * 4 * Math.acos(c) / RAD) * 60000;
  }
  return t;
};
// Golden hour: the sun between 6 degrees over and 4 under the horizon. Blue hour: 4 to 6 under.
const lightOf = (day, lat, lon) => {
  const c = (alt, dir) => cross(day, lat, lon, alt, dir);
  const e = { day, blueAM: [c(-6, -1), c(-4, -1)], goldAM: [c(-4, -1), c(6, -1)], rise: c(-0.833, -1), goldPM: [c(6, 1), c(-4, 1)], set: c(-0.833, 1), bluePM: [c(-4, 1), c(-6, 1)] };
  return [...e.blueAM, e.goldAM[1], e.rise, e.goldPM[0], e.set, ...e.bluePM].every(v => v != null) ? e : null;
};

const GROUND = "#1A2556", INK = "#FFFFFF", GOLD = "#FFBA3A", BLUE = "#8FB2FF", NIGHT = "#FFFFFF26", DAYLIGHT = "#FFFFFF52", HOUR = 3600000;
const S = system({ ground: GROUND, well: "#FFFFFF1F", ink: INK, gray: "#FFFFFFC7", accent: GOLD, muted: "#FFFFFF99" }), { t, second, round } = S;
const LEFT = { maxWidth: "infinity", frameAlign: "leading" }, DIGITS = { monospacedDigit: true };
const hm = (ctx, ms) => { const [h, m] = formatOf("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ctx.timeZone }).format(new Date(Math.round(ms / 60000) * 60000)).split(":").map(Number); return { h: h % 24, m }; };
const clock = (ctx, ms, period = true) => { const { h, m } = hm(ctx, ms), mm = String(m).padStart(2, "0"); return ctx.units?.hours === 24 ? h + ":" + mm : ((h % 12) || 12) + ":" + mm + (period ? (h < 12 ? " AM" : " PM") : ""); };
const span = (ctx, r, period = true) => clock(ctx, r[0], false) + "–" + clock(ctx, r[1], period);

const model = ctx => {
  const s = ctx.state;
  if (s.lat == null) return null;
  const today = dayOf(ctx.now, ctx.timeZone), days = [today, today + 1].map(d => lightOf(d, s.lat, s.lon));
  if (!days[0] || !days[1]) return { none: true };
  const wins = days.flatMap((e, i) => [{ k: "blue", r: e.blueAM, am: true, i }, { k: "gold", r: e.goldAM, am: true, i }, { k: "gold", r: e.goldPM, am: false, i }, { k: "blue", r: e.bluePM, am: false, i }]);
  const now = ctx.now, cur = wins.find(w => w.r[0] <= now && now < w.r[1]), next = wins.find(w => w.k === "gold" && w.r[0] > now), on = cur && (cur.k === "gold" || !cur.am) ? cur : null;
  const shown = now < days[0].bluePM[1] ? days[0] : days[1], gold = on?.k === "gold";
  return { wins, on, gold, shown, tomorrow: shown !== days[0], win: on || next, target: on ? on.r[1] : next.r[0],
    label: on ? (gold ? "Golden hour ends in" : "Blue hour ends in") : "Golden hour in", short: on ? (gold ? "Golden ends in" : "Blue ends in") : "Golden hour in",
    quiet: on ? "Until " + clock(ctx, on.r[1]) : next.i ? "Tomorrow morning" : next.am ? "This morning" : "This evening" };
};

// The motif: the 24 hours of the day as 1 band. Night is faint, daylight paler, blue hour blue, golden hour amber. The needle is now.
const strip = (ctx, e, w, h, needle) => {
  const x = ms => { const { h: hh, m } = hm(ctx, ms); return (hh * 60 + m) / 1440 * w; };
  const seg = (r, fill) => Rectangle({ fill, width: Math.max(3, x(r[1]) - x(r[0])), height: h, offset: { x: Math.min(x(r[0]), w - 3), y: 0 } });
  return ZStack({ align: "topLeading", width: w, height: h + 8, label: "Light through the day" },
    ZStack({ align: "topLeading", width: w, height: h, cornerRadius: 6, offset: { x: 0, y: 4 } }, Rectangle({ fill: NIGHT, width: w, height: h }),
      e ? [seg([e.blueAM[0], e.bluePM[1]], DAYLIGHT), seg(e.blueAM, BLUE), seg(e.goldAM, GOLD), seg(e.goldPM, GOLD), seg(e.bluePM, BLUE)] : null),
    needle ? Capsule({ fill: INK, width: 3, height: h + 8, offset: { x: Math.max(0, Math.min(w - 3, x(ctx.now) - 1.5)), y: 0 } }) : null);
};

widget = {
  layout: 2,
  initialState: { lat: null, lon: null, at: 0 },
  refreshMinutes: 60,
  async load(ctx) {
    let here;
    try { here = await location.current({ maxAge: 900 }); } catch (e) { if (ctx.state.lat == null) throw e; ctx.state.lat = null; ctx.state.lon = null; ctx.state.at = 0; return; }
    ctx.state.lat = Math.round(here.latitude * 100) / 100; ctx.state.lon = Math.round(here.longitude * 100) / 100; ctx.state.at = here.timestamp;
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"], medium: ["refresh"] },
  // A picture each hour for the needle, and one at each start and end of a window.
  timeline(ctx) {
    const m = model(ctx);
    if (!m || m.none) return midnights(ctx.now, 1);
    const first = Math.ceil((ctx.now + 1000) / HOUR) * HOUR, at = new Set(Array.from({ length: 10 }, (_, i) => first + i * HOUR));
    for (const w of m.wins) { at.add(w.r[0]); at.add(w.r[1]); if (w.k === "gold") at.add(w.r[0] - HOUR / 2); }
    return [...at].filter(a => a > ctx.now + 1000 && a < ctx.now + 30 * HOUR).sort((a, b) => a - b).slice(0, 24).map(a => ({ at: Math.ceil(a / 1000) * 1000 + 1000, state: {} }));
  },
  relevantNow(ctx) { const m = model(ctx); return !!m && !m.none && m.wins.some(w => w.r[0] - HOUR / 2 <= ctx.now && ctx.now < w.r[1]); },
  lockScreen: {
    circular: ctx => { const m = model(ctx), ok = m && !m.none; return VStack({ spacing: 0 }, Icon("sun-horizon", { font: 17, label: "Golden hour" }), Text(ok ? clock(ctx, m.target, false) : "–", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const m = model(ctx), ok = m && !m.none; return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text(ok && m.on ? (m.gold ? "Golden hour now" : "Blue hour now") : "Golden hour", { font: 15, weight: "semibold", lineLimit: 1 }),
      Text(ok ? span(ctx, m.win.r) : m ? "None here today" : "Waiting for location", { font: 15, lineLimit: 1, minScale: 0.6 }),
      ok ? HStack({ spacing: 4 }, Text(m.on ? "Ends in" : "Starts in", { font: 15, color: "secondary" }), Text({ date: m.target, style: "timer", font: 15, color: "secondary" })) : null); },
    inline: ctx => { const m = model(ctx), ok = m && !m.none; return Text(!ok ? "Golden hour" : m.on ? (m.gold ? "Golden until " : "Blue until ") + clock(ctx, m.target) : "Golden hour " + clock(ctx, m.target)); },
  },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, W = ctx.width - 40, m = model(ctx), ok = !!m && !m.none, small = f === "small", big = small || f === "medium" ? 28 : 34, s = ctx.state;
    const value = ok ? Text({ date: m.target, style: "timer", font: big, weight: "bold", color: m.gold ? GOLD : INK, lineLimit: 1, minScale: 0.85, accentable: true, ...DIGITS, ...LEFT }) : t("–", big, "bold", LEFT);
    const hero = VStack({ align: "leading", spacing: 2, ...LEFT }, t(ok ? (big === 28 ? m.short : m.label) : "Golden hour", 15, small ? "semibold" : "regular", { color: small ? INK : S.gray }), value);
    const quiet = second(ok ? (small ? span(ctx, m.win.r) : m.quiet) : m ? "None here today" : small ? "Needs location" : "Waiting for your location", 13, { ...LEFT, ...DIGITS, minScale: 0.8 });
    const band = (w, h) => strip(ctx, ok ? m.shown : null, w, h, ok && !m.tomorrow);
    if (small) return VStack({ ...S.root, align: "leading", spacing: 0 }, hero, Spacer({ height: 4 }), quiet, Spacer({ minLength: 0 }), band(W, 16));
    const e = ok ? m.shown : null, past = r => ok && !m.tomorrow && r[1] <= ctx.now;
    if (f === "medium") {
      const row = (name, r, fill) => HStack({ spacing: 6, height: 16, maxWidth: "infinity" }, Capsule({ fill, width: 4, height: 12 }), t(name, 13, "semibold", { width: 48, frameAlign: "leading", color: past(r) ? S.muted : INK }),
        Spacer({ minLength: 0 }), t(span(ctx, r, false), 13, "regular", { color: past(r) ? S.muted : S.gray, ...DIGITS }));
      return VStack({ ...S.root, align: "leading", spacing: 0 }, HStack({ align: "top", spacing: 12, maxWidth: "infinity" }, VStack({ align: "leading", spacing: 6, width: e ? 136 : W }, hero, quiet),
        e ? VStack({ spacing: 4, maxWidth: "infinity" }, row("Blue", e.blueAM, BLUE), row("Golden", e.goldAM, GOLD), row("Golden", e.goldPM, GOLD), row("Blue", e.bluePM, BLUE)) : null), Spacer({ minLength: 0 }), band(W, 18));
    }
    // Large: the hero, the day's band, then morning and evening side by side.
    const wide = f === "extraWide", colW = wide ? (W - 32) / 2 : W, name = m?.tomorrow ? sayDay(e.day, ctx.locale, { weekday: "short" }) + " " : "";
    const item = (label, time, fill, gone) => HStack({ spacing: 8, height: 38 }, Capsule({ fill, width: 4, height: 34 }), VStack({ align: "leading", spacing: 6 }, t(label, 13, "semibold", { color: gone ? S.muted : INK }), t(time, 13, "regular", { color: gone ? S.muted : S.gray, ...DIGITS })));
    const col = (title, rows) => VStack({ align: "leading", spacing: 6, ...LEFT }, t(title, 15, "semibold"), rows);
    const cols = e ? HStack({ align: "top", spacing: 16, maxWidth: "infinity" },
      col(name ? name + "morning" : "Morning", [item("Blue hour", span(ctx, e.blueAM), BLUE, past(e.blueAM)), item("Golden hour", span(ctx, e.goldAM), GOLD, past(e.goldAM)), item("Sunrise", clock(ctx, e.rise), DAYLIGHT, past([0, e.rise]))]),
      col(name ? name + "evening" : "Evening", [item("Golden hour", span(ctx, e.goldPM), GOLD, past(e.goldPM)), item("Sunset", clock(ctx, e.set), DAYLIGHT, past([0, e.set])), item("Blue hour", span(ctx, e.bluePM), BLUE, past(e.bluePM))]))
      : VStack({ spacing: 8, height: 150, maxWidth: "infinity" }, Icon("sun-horizon", { font: 48, style: "duotone", color: INK, fill: GOLD, label: "Sun on the horizon" }), second("Times show once your place is known", 13));
    const stale = HStack({ spacing: 4, height: 16, hidden: !(ok && ctx.now - s.at > 2 * HOUR), ...LEFT }, second("Location age", 13, { color: S.muted }), Text({ date: s.at || ctx.now, style: "relative", font: 13, color: S.muted }));
    const again = round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "topTrailing" }), gap = () => Spacer({ minLength: 0 });
    const top = [HStack({ align: "top", maxWidth: "infinity" }, VStack({ align: "leading", spacing: 6, ...LEFT }, hero, quiet), wide ? null : again), gap(), band(colW, 24), gap(), cols, gap(), stale];
    if (f === "large") return VStack({ ...S.root, align: "leading", spacing: 0 }, top);
    // Extra large adds the days to come: when golden hour starts, morning and evening.
    const room = wide ? ctx.height - 40 : ctx.height - 40 - 308 - 8, n = Math.max(1, Math.min(wide ? 8 : 5, Math.floor((room - 32) / 32))), rowH = Math.max(32, Math.min(56, Math.floor((room - 32) / n)));
    const next = ok ? Array.from({ length: n }, (_, i) => lightOf(m.shown.day + 1 + i, s.lat, s.lon)).filter(Boolean) : [];
    const days = next.length ? List({ id: "days", spacing: 0 }, Header({ height: 32, padding: { trailing: wide ? 32 : 0 } }, Text("Golden hour starts", { font: 17, weight: "semibold", color: INK, lineLimit: 1, minScale: 0.8, ...LEFT })),
      next.map(d => HStack({ spacing: 8, height: rowH, maxWidth: "infinity" }, t(sayDay(d.day, ctx.locale), 15, "semibold", LEFT), second(clock(ctx, d.goldAM[0]), 15, { width: 76, frameAlign: "trailing", ...DIGITS }), t(clock(ctx, d.goldPM[0]), 15, "regular", { width: 76, frameAlign: "trailing", ...DIGITS }))))
      : VStack({ ...FULL }, second("The days ahead show here", 15));
    if (wide) return HStack({ ...S.root, align: "top", spacing: 32 }, VStack({ align: "leading", spacing: 0, width: colW, maxHeight: "infinity" }, top), ZStack({ align: "topTrailing", width: colW, maxHeight: "infinity" }, days, again));
    return VStack({ ...S.root, align: "leading", spacing: 0 }, VStack({ align: "leading", spacing: 0, height: 308, maxWidth: "infinity" }, top), Spacer({ height: 8 }), days);
  },
};

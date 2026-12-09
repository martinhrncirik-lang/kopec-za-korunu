import { SPORT_GROUPS, sportGroup } from './config.js';

const km = (m) => Number(m) / 1000;
export const fmtKm = (v) => v.toLocaleString('cs-CZ', { maximumFractionDigits: 1 });
const fmtInt = (v) => (Math.round(v) || 0).toLocaleString('cs-CZ'); // || 0: žádné „-0 °C"
const dayOf = (startLocal) => startLocal.slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400e3);
// „v 5:42“, ale „ve 3:15“, „ve 22:10“ (vyslovuje se dvě, tři, čtyři, dvanáct, třináct, čtrnáct, dvacet…)
const atTime = (hhmm) => { const h = Number(hhmm.slice(0, 2)); return `${[2, 3, 4, 12, 13, 14, 20, 21, 22, 23].includes(h) ? 've' : 'v'} ${hhmm.replace(/^0/, '')}`; };
// Konec = start + čas v pohybu (Strava v řádku nedává celkový čas; zastávky se nepočítají)
const endOf = (a) => new Date(Date.parse(a.start_local + 'Z') + (Number(a.moving_time_s) || 0) * 1000).toISOString().slice(0, 16);
export function timeOfDay(a) {
  const start = a.start_local.slice(11, 16);
  if (start >= '03:00' && start < '06:00') return 'early';
  const end = endOf(a);
  if (start < '03:00' || end.slice(11, 16) >= '22:00' || end.slice(0, 10) > dayOf(a.start_local)) return 'night';
  return null;
}
const czDate = (d) => { const [, m, day] = d.split('-').map(Number); return `${day}. ${m}.`; };

// Pochvala jen z tvrdých čísel (podmínky Stravy zakazují používat data v AI).
// Každá jízda dostane NEJVÝŠ JEDNU pochvalu: tu nejsilnější podle pořadí níže.
// strong = posílá se notifikace „Tohle byl švih!"; slabší pochvaly jen v aplikaci.
//
// ctx = {
//   prev12w:   předchozí aktivity stejného druhu za 12 týdnů   [{distance_m, elevation_m}]
//   prevDays:  data (YYYY-MM-DD) všech započítaných aktivit před touto, aspoň 15 dní zpět
//   lastBefore: datum poslední započítané aktivity před touto (nebo null = žádná historie)
//   ytdBeforeM: započítané metry letos před touto aktivitou (null = neznámo)
//   hundredsBefore: počet letošních stovek (u běhu půlmaratonů) před touto
//   allTimeBiggestRideM: nejdelší jízda všech dob ze Stravy (null = neznámo)
//   prev7:     všechny započítané aktivity za předchozích 7 dní [{start_local, moving_time_s}] (skřivan/sova 1× týdně)
// }
export function judge(a, ctx = {}) {
  const group = sportGroup(a.sport_type);
  if (!group) return null;
  const isRun = group === 'run';
  const d = km(a.distance_m);
  const e = Number(a.elevation_m) || 0;
  const today = dayOf(a.start_local);
  const prev12 = ctx.prev12w || [];

  // 1) Nejdelší jízda všech dob (jen kolo – Strava jinou statistiku nedává)
  const big = ctx.allTimeBiggestRideM;
  if (!isRun && big != null && Number(a.distance_m) >= big - 50 && d >= 20) {
    const text = Number(a.distance_m) > big + 50
      ? `Nejdelší jízda v historii: ${fmtKm(d)} km, o ${fmtKm(d - big / 1000)} km víc než dosavadní osobní maximum (${fmtKm(big / 1000)} km).`
      : `Nejdelší jízda, jakou máš na Stravě: ${fmtKm(d)} km. Osobní rekord.`;
    return { text, strong: true, kind: 'alltime' };
  }

  // 2) Každá stovka (u běhu půlmaraton)
  const limit = isRun ? 21.0975 : 100;
  if (d >= limit) {
    const n = (ctx.hundredsBefore ?? 0) + 1;
    const nth = ctx.hundredsBefore != null && n > 1 ? ` Už ${n}. letos.` : '';
    const text = isRun ? `Půlmaraton: ${fmtKm(d)} km.${nth}` : `Gran Fondo! ${fmtKm(d)} km v jednom zátahu.${nth}`;
    return { text, strong: true, kind: 'hundred' };
  }

  // 3) Každá jízda nad 1 000 m převýšení
  if (e >= 1000) {
    return { text: `Přes tisíc výškových metrů: ${fmtInt(e)} m na jedné ${isRun ? 'trase' : 'jízdě'}.`, strong: true, kind: 'climb1000' };
  }

  // 4) a 5) Rekordy za 12 týdnů – až s aspoň 5 předchozími aktivitami, jinak by byl rekord každý druhý den
  if (prev12.length >= 5) {
    const maxD = Math.max(...prev12.map((x) => km(x.distance_m)));
    if (d > maxD) {
      return { text: `Nejdelší ${isRun ? 'běh' : 'jízda'} za posledních 12 týdnů: ${fmtKm(d)} km, o ${fmtKm(d - maxD)} km víc než dosavadní maximum (${fmtKm(maxD)} km).`, strong: true, kind: 'long12' };
    }
    const maxE = Math.max(...prev12.map((x) => Number(x.elevation_m) || 0));
    if (e >= 300 && e > maxE) {
      return { text: `Největší převýšení za posledních 12 týdnů: ${fmtInt(e)} m, o ${fmtInt(e - maxE)} m víc než dosud (${fmtInt(maxE)} m).`, strong: true, kind: 'climb12' };
    }
  }

  // 6) Série dní v řadě: 3, 5, 10 – jen u první aktivity dne
  const days = new Set(ctx.prevDays || []);
  if (!days.has(today)) {
    let streak = 1;
    let cursor = today;
    for (;;) {
      const prev = new Date(Date.parse(cursor + 'T00:00:00Z') - 86400e3).toISOString().slice(0, 10);
      if (!days.has(prev)) break;
      streak++; cursor = prev;
    }
    if ([3, 5, 10].includes(streak)) {
      return { text: `${streak} dní v řadě ${isRun ? 'v běžeckých botách' : 'na kole'}. Série trvá od ${czDate(cursor)}`, strong: true, kind: 'streak' };
    }
  }

  // 7) Roční milník po každých 1 000 km (to, co se počítá do darů)
  if (ctx.ytdBeforeM != null) {
    const before = Math.floor(ctx.ytdBeforeM / 1e6);
    const after = Math.floor((ctx.ytdBeforeM + Number(a.distance_m)) / 1e6);
    if (after > before) {
      const k = fmtInt(after * 1000);
      return { text: `Letos už ${k} km. To je ${k} Kč na dobrou věc.`, strong: true, kind: 'milestone' };
    }
  }

  // 8) Zima: průměrná teplota pod 5 °C (měří zařízení, ne předpověď) – s notifikací (Martin 23. 11.)
  if (a.avg_temp != null && Number(a.avg_temp) < 5) {
    return { text: `${isRun ? 'Běh' : 'Jízda'} při ${fmtInt(a.avg_temp)} °C. Tohle se počítá dvakrát, aspoň morálně.`, strong: true, kind: 'winter' };
  }

  // 9) Skřivan: start mezi 3:00 a 6:00; 10) Sova: konec po 22:00 (i přes půlnoc) nebo start 0–3 h.
  // S notifikací (Martin 9. 12.), ale nejvýš jednou za 7 dní pro každý druh – jinak by se z pochvaly
  // stal budík pro ty, kdo jezdí do práce. Další v témže týdnu = stejná pochvala, jen v aplikaci.
  const prev7 = ctx.prev7 || [];
  const tod = timeOfDay(a);
  if (tod === 'early') {
    const strong = !prev7.some((x) => timeOfDay(x) === 'early');
    return { text: `Start ${atTime(a.start_local.slice(11, 16))}. Kilometry před snídaní.`, strong, kind: 'early' };
  }
  if (tod === 'night') {
    const strong = !prev7.some((x) => timeOfDay(x) === 'night');
    return { text: `${isRun ? 'Doběh' : 'Dojezd'} ${atTime(endOf(a).slice(11, 16))}. Noční směna.`, strong, kind: 'night' };
  }

  // 11) Slabší pochvala: jen v aplikaci, bez samostatné notifikace
  if (ctx.lastBefore) {
    const gap = dayDiff(today, ctx.lastBefore);
    if (gap >= 14) {
      return { text: `Zpátky ${isRun ? 'v botách' : 'v sedle'} po ${gap} dnech. Vítej zpět.`, strong: false, kind: 'comeback' };
    }
  }
  return null;
}

// Sestaví kontext z historie (živě ze Stravy, viz lib/history.js) a vyhodnotí aktivitu.
// history = započítané aktivity sportovce (řádky z toRow) aspoň od začátku roku / 12 týdnů zpět;
//           když chybí, načte se ze Stravy. Mohou obsahovat i pozdější jízdy, filtrují se.
// stats = výsledek GET /athletes/{id}/stats, nebo null.
export function praiseContext(row, history, stats = null) {
  const group = sportGroup(row.sport_type);
  const types = SPORT_GROUPS[group];
  const start = Date.parse(row.start_local + 'Z');
  const iso = (ms) => new Date(ms).toISOString().slice(0, 19);
  const yearStart = `${row.start_local.slice(0, 4)}-01-01T00:00:00`;
  const before = history.filter((x) => String(x.strava_id) !== String(row.strava_id) && x.start_local < row.start_local);
  const since12 = iso(start - 84 * 86400e3);
  const since15 = iso(start - 15 * 86400e3);
  const yearRows = before.filter((x) => x.start_local >= yearStart);
  const last = before[before.length - 1] || null;
  const limitM = group === 'run' ? 21097.5 : 100000;
  return {
    prev12w: before.filter((x) => types.includes(x.sport_type) && x.start_local >= since12),
    prevDays: [...new Set(before.filter((x) => x.start_local >= since15).map((x) => dayOf(x.start_local)))],
    lastBefore: last ? dayOf(last.start_local) : null,
    ytdBeforeM: yearRows.reduce((s, x) => s + Number(x.distance_m), 0),
    hundredsBefore: yearRows.filter((x) => types.includes(x.sport_type) && Number(x.distance_m) >= limitM).length,
    allTimeBiggestRideM: stats?.biggest_ride_distance ?? null,
    prev7: before.filter((x) => x.start_local >= iso(start - 7 * 86400e3)),
  };
}

export async function evaluateActivity(row, { stats = null, history = null, athlete = null } = {}) {
  if (!sportGroup(row.sport_type)) return null;
  if (!history) {
    const { fetchPraiseHistory } = await import('./history.js');
    const { getAthlete } = await import('./db.js');
    history = await fetchPraiseHistory(athlete || (await getAthlete(row.athlete_id)), row.start_local);
  }
  history = [...history].sort((a, b) => a.start_local.localeCompare(b.start_local));
  return judge(row, praiseContext(row, history, stats));
}

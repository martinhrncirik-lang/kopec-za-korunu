import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSpayd, variableSymbol } from '../lib/spayd.js';
import { judge } from '../lib/stats.js';
import { previousMonth } from '../lib/months.js';

test('IBAN účtu 663939/0300 má platný kontrolní součet', () => {
  const iban = 'CZ7103000000000000663939';
  const r = iban.slice(4) + iban.slice(0, 4);
  const num = r.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  assert.equal(BigInt(num) % 97n, 1n);
});

test('VS = RRMM + ID na 6 míst', () => {
  assert.equal(variableSymbol('2026-10', 1), '2610000001');
  assert.equal(variableSymbol('2027-01', 42), '2701000042');
});

test('SPAYD řetězec', () => {
  const s = buildSpayd({ iban: 'CZ7103000000000000663939', amount: 347, vs: '2610000001', message: 'Kopec za korunu 2026-10' });
  assert.equal(s, 'SPD*1.0*ACC:CZ7103000000000000663939*AM:347.00*CC:CZK*X-VS:2610000001*MSG:Kopec za korunu 2026-10');
});

test('předchozí měsíc přes přelom roku', () => {
  assert.equal(previousMonth('2027-01'), '2026-12');
});

const ride = (km, elev = 0, start = '2026-10-20T08:00:00', extra = {}) => ({ sport_type: 'Ride', distance_m: km * 1000, elevation_m: elev, start_local: start, ...extra });
const hist = [ride(40), ride(55), ride(60, 500), ride(30), ride(45)];

test('málo historie a nic zvláštního = žádná pochvala', () => {
  assert.equal(judge(ride(30), { prev12w: [ride(20)] }), null);
});

test('nejdelší jízda všech dob má přednost před stovkou', () => {
  const p = judge(ride(150), { prev12w: hist, allTimeBiggestRideM: 140000 });
  assert.equal(p.kind, 'alltime'); assert.ok(p.strong); assert.match(p.text, /o 10 km víc.*140 km/);
  // Strava už jízdu započítala → rovnost je taky rekord
  assert.equal(judge(ride(150), { allTimeBiggestRideM: 150000 }).kind, 'alltime');
  // kratší než rekord → ne
  assert.notEqual(judge(ride(150), { allTimeBiggestRideM: 200000 }).kind, 'alltime');
});

test('každá stovka, s pořadím v roce', () => {
  const p = judge(ride(104), { prev12w: hist, hundredsBefore: 2 });
  assert.equal(p.kind, 'hundred'); assert.match(p.text, /Gran Fondo! 104 km.*Už 3\. letos/);
});

test('tisíc výškových metrů', () => {
  assert.equal(judge(ride(70, 1200), { prev12w: hist }).kind, 'climb1000');
});

test('nejdelší za 12 týdnů a převýšení za 12 týdnů', () => {
  assert.match(judge(ride(72), { prev12w: hist }).text, /Nejdelší jízda.*72 km.*o 12 km.*60 km/);
  assert.match(judge(ride(50, 900), { prev12w: hist }).text, /převýšení.*900 m.*o 400 m/);
});

test('série dní v řadě: 3, 5, 10 a jen první aktivita dne', () => {
  const days = ['2026-10-18', '2026-10-19'];
  assert.match(judge(ride(20, 0, '2026-10-20T08:00:00'), { prevDays: days }).text, /^3 dní v řadě.*od 18\. 10\./);
  assert.equal(judge(ride(20, 0, '2026-10-20T08:00:00'), { prevDays: [...days, '2026-10-20'] }), null);
  assert.equal(judge(ride(20, 0, '2026-10-20T08:00:00'), { prevDays: ['2026-10-19'] }), null); // 2 dny = nic
});

test('roční milník po 1000 km', () => {
  const p = judge(ride(30), { ytdBeforeM: 2985000 });
  assert.equal(p.kind, 'milestone'); assert.match(p.text, /Letos už 3\s000 km.*3\s000 Kč/);
  assert.equal(judge(ride(10), { ytdBeforeM: 2985000 }), null);
});

test('zima pod 5 °C – silná pochvala s notifikací', () => {
  const w = judge(ride(20, 0, '2026-11-20T08:00:00', { avg_temp: 4 }), {});
  assert.equal(w.kind, 'winter'); assert.equal(w.strong, true);
  assert.equal(judge(ride(20, 0, '2026-11-20T08:00:00', { avg_temp: 5 }), {}), null);
  assert.equal(judge(ride(20, 0, '2026-11-20T08:00:00', { avg_temp: null }), {}), null); // zařízení teplotu neměří
});

test('skřivan a sova – s notifikací (jízda i běh)', () => {
  const e = judge(ride(20, 0, '2026-10-20T05:42:00'), {});
  assert.equal(e.kind, 'early'); assert.equal(e.strong, true); assert.match(e.text, /^Start v 5:42/);
  assert.equal(judge(ride(20, 0, '2026-10-20T06:00:00'), {}), null);
  assert.match(judge(ride(20, 0, '2026-10-20T04:05:00'), {}).text, /^Start ve 4:05/);
  const late = (start, s, type = 'Ride') => judge({ ...ride(20, 0, start), sport_type: type, moving_time_s: s }, {});
  const n = late('2026-10-20T21:10:00', 3600);
  assert.equal(n.kind, 'night'); assert.equal(n.strong, true); assert.match(n.text, /^Dojezd ve 22:10/);
  assert.match(late('2026-10-20T21:30:00', 1800, 'Run').text, /^Doběh ve 22:00/);
  assert.equal(late('2026-10-20T21:00:00', 3540), null); // 21:59
  assert.match(late('2026-10-20T23:30:00', 3600).text, /^Dojezd v 0:30/); // přes půlnoc
  assert.equal(late('2026-10-20T01:15:00', 1800).kind, 'night'); // start po půlnoci = sova, ne skřivan
});

test('skřivan a sova s notifikací nejvýš jednou za 7 dní', () => {
  const early = ride(20, 0, '2026-10-15T05:10:00');
  const night = { ...ride(20, 0, '2026-10-15T21:30:00'), moving_time_s: 3600 };
  assert.equal(judge(ride(20, 0, '2026-10-20T05:42:00'), { prev7: [early] }).strong, false);
  assert.equal(judge(ride(20, 0, '2026-10-20T05:42:00'), { prev7: [night] }).strong, true); // sova skřivana neblokuje
  const n = judge({ ...ride(20, 0, '2026-10-20T21:30:00'), moving_time_s: 3600 }, { prev7: [night] });
  assert.equal(n.kind, 'night'); assert.equal(n.strong, false);
  const ctx = praiseContext({ ...ride(20, 0, '2026-10-20T05:42:00'), strava_id: 9 }, [{ ...early, strava_id: 1 }, { ...ride(20, 0, '2026-10-12T05:10:00'), strava_id: 2 }]);
  assert.equal(ctx.prev7.length, 1); // 12. 10. je víc než 7 dní zpět
});

test('slabší pochvala: návrat – bez notifikace', () => {
  const c = judge(ride(20, 0, '2026-10-20T08:00:00'), { lastBefore: '2026-10-01' });
  assert.equal(c.kind, 'comeback'); assert.match(c.text, /po 19 dnech/);
});

test('silná pochvala vyhraje nad slabou (žádná inflace)', () => {
  const p = judge(ride(104, 0, '2026-11-20T05:30:00', { avg_temp: 0 }), { lastBefore: '2026-10-01' });
  assert.equal(p.kind, 'hundred');
});

import { vocative } from '../lib/vocative.js';
test('oslovení v 5. pádě', () => {
  const cases = { Martin: 'Martine', Jakub: 'Jakube', Lukáš: 'Lukáši', Jiří: 'Jiří', Pavel: 'Pavle', Petr: 'Petře',
    Marek: 'Marku', Jan: 'Jane', Michal: 'Michale', Ondřej: 'Ondřeji', Jana: 'Jano', Lucie: 'Lucie', Karel: 'Karle', Daniel: 'Danieli' };
  for (const [k, v] of Object.entries(cases)) assert.equal(vocative(k), v, k);
});

import { decodePolyline } from '../lib/polyline.js';
test('dekódování polyline (příklad z dokumentace Googlu)', () => {
  assert.deepEqual(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@'), [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
});

import { RECIPIENTS } from '../lib/recipients.js';
test('IBANy všech příjemců mají platný kontrolní součet a sedí s číslem účtu', () => {
  for (const r of RECIPIENTS.filter((x) => x.iban)) {
    const num = (r.iban.slice(4) + r.iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
    assert.equal(BigInt(num) % 97n, 1n, r.id);
    const [acc, bank] = r.account.split('/');
    const [pre, base] = acc.includes('-') ? acc.split('-') : ['0', acc];
    assert.equal(r.iban.slice(4), bank + pre.padStart(6, '0') + base.padStart(10, '0'), r.id);
  }
});

import { donationMessage } from '../lib/spayd.js';
test('QR: jméno plátce ve zprávě, jméno příjemce v RN, bez diakritiky', () => {
  const s = buildSpayd({ iban: 'CZ7603000000000076327632', amount: 63, message: donationMessage('2026-10-23', 'Martin Hrnčiřík'), recipientName: 'Člověk v tísni' });
  assert.equal(s, 'SPD*1.0*ACC:CZ7603000000000076327632*AM:63.00*CC:CZK*RN:Clovek v tisni*MSG:Kopec za korunu 2026-10-23, Martin Hrncirik');
  assert.ok(s.length < 200);
});

import { monthVerdict } from '../lib/monthly.js';
const M = (month, km, elev = 0, days = 5) => ({ month, km, elev, days });
test('měsíční věta: nejlepší měsíc', () => {
  assert.equal(monthVerdict(M('2026-10', 700), [M('2026-07', 616), M('2026-08', 500), M('2026-09', 400)], '2026-01'),
    'Nejvíc kilometrů od ledna. Říjen překonal dosavadní maximum z července o 84 km.');
});
test('měsíční věta: pořadí', () => {
  assert.equal(monthVerdict(M('2026-10', 550), [M('2026-06', 300), M('2026-07', 700), M('2026-08', 600), M('2026-09', 400)], '2026-01'),
    'Třetí nejlepší měsíc od ledna, za červencem a srpnem.');
});
test('měsíční věta: nad průměrem', () => {
  const o = [M('2026-03', 100), M('2026-04', 900), M('2026-05', 800), M('2026-06', 700), M('2026-07', 650), M('2026-08', 50), M('2026-09', 500)];
  assert.match(monthVerdict(M('2026-10', 600), o, '2026-01'), /^O 14 % víc, než je tvůj měsíční průměr od ledna \(529 km\)\.$/);
});
test('měsíční věta: víc než minulý měsíc, zima', () => {
  const o = [M('2026-01', 300), M('2026-02', 400), M('2026-07', 900), M('2026-08', 900), M('2026-09', 800), M('2026-10', 100)];
  assert.equal(monthVerdict(M('2026-11', 350), o, '2026-01'), 'O 250 km víc než v říjnu. Zima tě nezastavila.');
});
test('měsíční věta: nejlepší zimní měsíc', () => {
  const o = [M('2026-01', 300), M('2026-02', 400), M('2026-07', 900), M('2026-08', 900), M('2026-09', 800), M('2026-10', 500)];
  assert.match(monthVerdict(M('2026-11', 450), o, '2026-01'), /^Nejlepší zimní měsíc od ledna: o 50 km víc/);
});
test('měsíční věta: převýšení a pravidelnost', () => {
  const o = [M('2026-07', 900, 6000, 10), M('2026-08', 900, 6000, 10), M('2026-09', 800, 5000, 10)];
  assert.match(monthVerdict(M('2026-10', 500, 7240, 9), o, '2026-01'), /Nejvíc nastoupaných metrů od ledna: 7\s240 m, to je 1,5× Mont Blanc/);
  assert.equal(monthVerdict(M('2026-10', 500, 100, 14), o, '2026-01'), 'Aktivní 14 dní z 31. Nejčastěji od ledna.');
});
test('měsíční věta: poctivý pokles a bez historie', () => {
  const o = [M('2026-07', 900, 6000, 10), M('2026-08', 900, 6000, 10), M('2026-09', 532, 5000, 10)];
  assert.match(monthVerdict(M('2026-10', 412, 100, 5), o, '2026-01'), /^O 120 km méně než v září\. Ale 412 Kč je pořád 412 Kč, které by jinak nebyly\.$/);
  assert.equal(monthVerdict(M('2026-10', 412), [], '2026-10'), '412 km = 412 Kč, které by jinak nebyly.');
});
test('měsíční věta: rok jiný než začátek historie', () => {
  assert.match(monthVerdict(M('2027-01', 900), [M('2026-11', 300), M('2026-12', 200)], '2026-11'), /od listopadu 2026/);
});

import { kindFromText, introTexts, SCENES, ALL_QUIPS } from '../lib/praise-fun.js';

test('druh pochvaly z textu sedí s judge() pro všechny druhy', () => {
  const run = (km, start = '2026-10-20T08:00:00') => ({ sport_type: 'Run', distance_m: km * 1000, elevation_m: 0, start_local: start });
  const days = ['2026-10-18', '2026-10-19'];
  const cases = [
    judge(ride(150), { allTimeBiggestRideM: 140000 }),
    judge(ride(150), { allTimeBiggestRideM: 150000 }),
    judge(ride(104), { hundredsBefore: 2 }),
    judge(run(21.5), {}),
    judge(ride(70, 1200), { prev12w: hist }),
    judge(ride(72), { prev12w: hist }),
    judge(run(15), { prev12w: [run(5), run(6), run(7), run(8), run(9)] }),
    judge(ride(50, 900), { prev12w: hist }),
    judge(ride(20), { prevDays: days }),
    judge(ride(30), { ytdBeforeM: 2985000 }),
    judge(ride(20, 0, '2026-11-20T08:00:00', { avg_temp: -2 }), {}),
    judge(ride(20, 0, '2026-10-20T05:42:00'), {}),
    judge({ ...ride(20, 0, '2026-10-20T21:30:00'), moving_time_s: 3600 }, {}),
    judge({ ...run(10, '2026-10-20T21:30:00'), moving_time_s: 3600 }, {}),
    judge(ride(20), { lastBefore: '2026-10-01' }),
  ];
  for (const p of cases) assert.equal(kindFromText(p.text), p.kind, p.text);
  assert.equal(kindFromText(null), 'none');
  // staré texty uložené v databázi (vykání, „Stovka!")
  assert.equal(kindFromText('Stovka! 104 km v jednom zátahu.'), 'hundred');
  assert.equal(kindFromText('Nejdelší jízda, jakou máte na Stravě: 150 km. Osobní rekord.'), 'alltime');
  assert.equal(kindFromText('Zpátky v sedle po 19 dnech. Vítejte zpět.'), 'comeback');
});

test('texty animace existují pro každý druh, kolo i běh', () => {
  for (const kind of Object.keys(SCENES)) assert.ok(ALL_QUIPS[kind]?.length, kind);
  for (const isRun of [false, true]) {
    const t = introTexts({ praise: '5 dní v řadě na kole. Série trvá od 1. 11.', isRun, seed: '123' });
    assert.equal(t.kind, 'streak'); assert.equal(t.streak, 5); assert.ok(t.quip && t.gratitude && t.headline);
  }
  assert.equal(introTexts({ praise: 'Letos už 3 000 km. To je 3 000 Kč na dobrou věc.', seed: 1 }).milestone, '3 000');
  // stejná aktivita = stejný vtip
  assert.equal(introTexts({ praise: null, seed: 'a' }).quip, introTexts({ praise: null, seed: 'a' }).quip);
  // zima: mráz se sněhem, nad nulou bez sněhu
  const frost = introTexts({ praise: 'Jízda při -2 °C. Tohle se počítá dvakrát, aspoň morálně.', seed: 1 });
  assert.equal(frost.headline, 'Mráz nemráz!'); assert.equal(frost.scene.mood, 'snow');
  const chill = introTexts({ praise: 'Jízda při 4 °C. Tohle se počítá dvakrát, aspoň morálně.', seed: 1 });
  assert.equal(chill.headline, 'Zima nezima!'); assert.equal(chill.scene.mood, 'chill');
});

import { averageTemp } from '../lib/weather.js';
test('teplota z počasí: průměr hodin během jízdy, jinak nejbližší hodina', () => {
  const hourly = { time: ['2026-11-23T06:00', '2026-11-23T07:00', '2026-11-23T08:00', '2026-11-23T09:00'], temperature_2m: [-2, -1, 0, 1] };
  const t = (s) => Date.parse(s + 'Z');
  assert.equal(averageTemp(hourly, t('2026-11-23T07:00'), t('2026-11-23T08:00')), -0.5);
  assert.equal(averageTemp(hourly, t('2026-11-23T12:00'), t('2026-11-23T13:00')), 1);
  assert.equal(averageTemp({ time: [], temperature_2m: [] }, 0, 1), null);
});

import { sportGroup, isIndoor } from '../lib/config.js';
import { toRow } from '../lib/strava.js';
test('trenažér se počítá, ale bez teploty', () => {
  assert.equal(sportGroup('VirtualRide'), 'ride');
  assert.equal(sportGroup('VirtualRun'), 'run');
  assert.equal(sportGroup('EBikeRide'), null);
  assert.ok(isIndoor({ sport_type: 'VirtualRide' }));
  assert.ok(isIndoor({ sport_type: 'Ride', trainer: true }));
  assert.ok(!isIndoor({ sport_type: 'Ride', trainer: false }));
  const row = toRow(1, { id: 5, sport_type: 'VirtualRide', start_date_local: '2026-11-24T18:00:00Z', distance: 30500, average_temp: 2 });
  assert.equal(row.distance_m, 30500);
  assert.equal(row.avg_temp, null);
});

// 26. 11. 2026: pochvaly z živé historie (lib/history.js) místo databáze
import { praiseContext } from '../lib/stats.js';
import { monthVerdictFor } from '../lib/monthly.js';
const H = (id, start, km, type = 'Ride', elev = 0) => ({ strava_id: id, start_local: start, month: start.slice(0, 7), distance_m: km * 1000, elevation_m: elev, sport_type: type });

test('praiseContext: vyřadí hodnocenou i pozdější jízdy, běh nemíchá do 12 týdnů kola', () => {
  const row = H(5, '2026-11-20T10:00:00', 30);
  const hist = [H(1, '2026-11-10T10:00:00', 40), H(2, '2026-11-19T10:00:00', 10, 'Run'), row, H(6, '2026-11-25T10:00:00', 99)];
  const ctx = praiseContext(row, hist);
  assert.deepEqual(ctx.prev12w.map((x) => x.strava_id), [1]);
  assert.equal(ctx.lastBefore, '2026-11-19');
  assert.equal(ctx.ytdBeforeM, 50000);
});

test('praiseContext: série přes Nový rok se spojí', () => {
  const row = H(3, '2027-01-01T10:00:00', 20);
  const ctx = praiseContext(row, [H(1, '2026-12-30T10:00:00', 20), H(2, '2026-12-31T10:00:00', 20), row]);
  assert.equal(judge(row, ctx)?.kind, 'streak');
  assert.equal(ctx.ytdBeforeM, 0); // roční součet začíná od 1. 1.
});

test('monthVerdictFor: z předaných řádků, měsíce před první jízdou se nesrovnávají', async () => {
  const rows = [H(1, '2026-09-05T10:00:00', 300), H(2, '2026-10-05T10:00:00', 200), H(3, '2026-11-05T10:00:00', 500)];
  const v = await monthVerdictFor({ id: 1 }, '2026-11', rows);
  assert.match(v, /od září/);
  assert.equal(await monthVerdictFor({ id: 1 }, '2026-08', rows), null);
});

// 8. 12. 2026: systém zařízení pro Přehled autora
import { deviceFromUA, deviceFromEndpoint, devicesFor } from '../lib/device.js';
test('deviceFromUA rozpozná iPhone, Android a počítač', () => {
  assert.equal(deviceFromUA('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'), 'iPhone');
  assert.equal(deviceFromUA('Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'), 'Android');
  assert.equal(deviceFromUA('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131'), 'počítač');
  assert.equal(deviceFromUA('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605'), 'počítač');
  assert.equal(deviceFromUA(''), null);
});
test('devicesFor: přesný údaj má přednost před odhadem z notifikací', () => {
  assert.equal(deviceFromEndpoint('https://web.push.apple.com/abc'), 'Apple');
  assert.equal(deviceFromEndpoint('https://fcm.googleapis.com/fcm/send/x'), 'Chrome');
  assert.deepEqual(devicesFor('iPhone', [{ endpoint: 'https://web.push.apple.com/a' }]), ['iPhone']);
  assert.deepEqual(devicesFor(null, [{ endpoint: 'https://web.push.apple.com/a' }]), ['Apple?']);
  assert.deepEqual(devicesFor(null, [{ endpoint: 'https://fcm.googleapis.com/x', device: 'Android' }]), ['Android']);
  assert.deepEqual(devicesFor(null, []), []);
});

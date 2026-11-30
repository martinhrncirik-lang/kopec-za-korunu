import Link from 'next/link';
import BackLink from '@/app/components/BackLink';
import { notFound, redirect } from 'next/navigation';
import { db, getAthlete } from '@/lib/db';
import { currentAthleteId } from '@/lib/session';
import { RATE_CZK_PER_KM } from '@/lib/config';
import { variableSymbol, donationMessage } from '@/lib/spayd';
import { fmtKm } from '@/lib/stats';
import { validToken, getActivity, toRow } from '@/lib/strava';
import DonationCard from '@/app/components/DonationCard';
import ShareButton from '@/app/components/ShareButton';
import { pickRecipientId, getRecipient } from '@/lib/recipients';
import RideIntro from '@/app/components/RideIntro';

export const dynamic = 'force-dynamic';

function duration(sec) {
  const t = Math.round(Number(sec) || 0);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
}
const SPORT = { Ride: 'Jízda', GravelRide: 'Gravel', MountainBikeRide: 'MTB', Run: 'Běh', TrailRun: 'Trailový běh' };

// Detail aktivity: data se při zobrazení načtou živě ze Stravy (nic navíc se neukládá),
// pochvala za švih a QR na dar za tuto jízdu.
export default async function Svih({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^\d+$/.test(id)) notFound();
  const athleteId = await currentAthleteId();
  if (!athleteId) redirect('/');

  const { data: cached } = await db()
    .from('activities')
    .select('*')
    .eq('strava_id', id)
    .eq('athlete_id', athleteId) // cizí aktivity neukazujeme
    .maybeSingle();

  // Živá data ze Stravy; když Strava neodpoví, ukážeme aspoň to, co je v mezipaměti.
  const athlete = await getAthlete(athleteId);
  if (!athlete) redirect('/');
  let s = null;
  try {
    s = await getActivity(await validToken(athlete), id);
  } catch (e) {
    console.error('activity detail', e);
  }
  // Mezipaměť drží jen posledních ~7 dní (podmínky Stravy). Starší jízda se ukáže živě, jen už bez pochvaly.
  // Strava vrací aktivitu jen vlastníkovi tokenu; pro jistotu kontrolujeme i ID sportovce.
  const live = s && String(s.athlete?.id) === String(athlete.strava_id) ? toRow(athleteId, s) : null;
  const a = cached || live;
  if (!a) notFound();

  const distance = s?.distance ?? Number(a.distance_m);
  const elevation = s?.total_elevation_gain ?? Number(a.elevation_m);
  const isRun = ['Run', 'TrailRun', 'VirtualRun'].includes(a.sport_type);

  // Záměrně jen vzdálenost (km → Kč) a čas (Martin 30. 11.). Mapa, tempo, tep, výkon, převýšení
  // jsou na Stravě – Kopec ji má doplňovat, ne kopírovat (důležité i pro review kapacity u Stravy).
  const stats = [
    ['Vzdálenost', `${fmtKm(distance / 1000)} km`],
    ['Čas', duration(s?.moving_time ?? a.moving_time_s)],
  ];

  const date = new Date(a.start_local + 'Z').toLocaleDateString('cs-CZ', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  const time = a.start_local.slice(11, 16);

  const km = distance / 1000;
  const isDouble = sp?.x === '2';
  const amount = Math.round(km * RATE_CZK_PER_KM) * (isDouble ? 2 : 1);

  const recipientId = pickRecipientId(sp?.pro, athlete);

  return (
    <>
      {['1', '2'].includes(sp?.intro) && (
        <RideIntro
          key={`${id}-${sp.intro}-${Date.now()}`}
          km={Math.round(km * 10) / 10}
          elevation={Math.round(elevation)}
          praise={a.praise}
          strong={a.praise_strong !== false && !!a.praise}
          amount={amount}
          forWhom={getRecipient(recipientId).forWhom}
          isRun={isRun}
          seed={id}
          always={sp.intro === '2'}
        />
      )}
      <p className="muted small activity-meta">{SPORT[a.sport_type] || a.sport_type} · {date}, {time}</p>
      <h1 className="activity-title">{s?.name || 'Aktivita'}</h1>

      {a.praise && (
        <section className={`card praise-card${a.praise_strong === false ? ' soft' : ''}`}>
          <p className="praise">{a.praise_strong === false ? '👍' : '⭐'} {a.praise}</p>
        </section>
      )}

      <h2 className="donation-title first">Dar za tuto jízdu: {amount.toLocaleString('cs-CZ')} Kč</h2>
      <p className="muted small">Navíc k měsíčnímu výpisu. Měsíční výpis ho neodečítá.</p>
      <DonationCard
        amount={amount}
        vs={variableSymbol(a.month, athleteId)}
        message={donationMessage(a.start_local.slice(0, 10), athlete?.payer_name)}
        basePath={`/svih/${id}`}
        isDouble={isDouble}
        recipientId={recipientId}
        defaultId={pickRecipientId(null, athlete)}
      />

      <h2 className="section-title">Jízda</h2>
      <section className="card activity-card">
        <dl className="stats-grid">
          {stats.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        <a className="strava-link" href={`https://www.strava.com/activities/${id}`} target="_blank" rel="noopener">
          View on Strava
        </a>
        {/^garmin/i.test(s?.device_name || '') && <p className="device-credit muted small">{s.device_name}</p>}
      </section>

      <ShareButton text={`${a.praise ? a.praise + ' ' : `${fmtKm(km)} km na kole. `}Každý kilometr = koruna na dobrou věc.`} />
      <p><BackLink /> · <a className="link" href={`/svih/${id}?intro=2`}>▶ Přehrát animaci</a></p>
    </>
  );
}

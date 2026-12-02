import Link from 'next/link';
import { Suspense } from 'react';
import { currentMonth } from '@/lib/months';
import { monthLabel } from '@/lib/months';
import { RATE_CZK_PER_KM } from '@/lib/config';
import { fmtKm } from '@/lib/stats';
import { vocative } from '@/lib/vocative';
import { avatarUrl } from '@/lib/avatar';
import { getRecipient } from '@/lib/recipients';
import PushButton from './PushButton';
import ShareButton from './ShareButton';
import MoreList from './MoreList';

export const INVITE_TEXT = 'Jezdím, dělám radost sobě a občas i ostatním. Přidej se!';

// Hlavní stránka po přihlášení. Kostra (fotka, jméno, dar, pozvánka) se ukáže hned;
// části s daty ze Stravy (data = Promise z app/page.js) se dotáhnou přes Suspense.
// Pořadí (Martin 24. 11.): fotka, dar, Poslední aktivity, Přizvi kámoše, Výpisy.
export default function HomeView({ athlete, data }) {
  const month = currentMonth();
  return (
    <>
      <section className="photo-hero home">
        <div className="photo-top with-avatar">
          {avatarUrl(athlete) && <img className="avatar" src={avatarUrl(athlete)} alt="" />}
          <h1>Ahoj{athlete.firstname ? ` ${vocative(athlete.firstname)}` : ''}</h1>
          <Link className="gear" href="/nastaveni" aria-label="Nastavení">⚙</Link>
        </div>
        <div className="photo-bottom">
          <p className="photo-label">{monthLabel(month)} zatím</p>
          <Suspense fallback={<><p className="photo-km loading">… km</p><p className="photo-sub">načítám ze Stravy</p></>}>
            <HeroNumbers athlete={athlete} data={data} />
          </Suspense>
        </div>
      </section>

      <Suspense fallback={null}><Statement data={data} /></Suspense>

      <Link className="btn block" href={`/vypis/${month}`}>Darovat už teď</Link>

      <Suspense fallback={null}><Recent data={data} /></Suspense>

      <section className="card invite-card">
        <div className="invite-text">
          <h2>Přizvi kámoše</h2>
          <p className="small">Nejde o počet. Pozvi toho, kdo to má stejně jako ty, jezdí rád a občas pomůže.</p>
        </div>
        <ShareButton label="Poslat pozvánku" className="btn ghost invite-btn" text={INVITE_TEXT} />
      </section>

      <PushButton compact />

      <Suspense fallback={null}><Statements data={data} /></Suspense>
    </>
  );
}

async function HeroNumbers({ athlete, data }) {
  const d = await data;
  if (!d) return <><p className="photo-km">– km</p><p className="photo-sub">Strava teď neodpovídá, zkus to za chvíli</p></>;
  const { km, count, czk } = d;
  return (
    <>
      <p className="photo-km">{fmtKm(km)} km</p>
      <p className="photo-sub">{count} {count === 1 ? 'aktivita' : count >= 2 && count <= 4 ? 'aktivity' : 'aktivit'} · {czk.toLocaleString('cs-CZ')} Kč pro {getRecipient(athlete.default_recipient).forWhom}</p>
    </>
  );
}

async function Statement({ data }) {
  const d = await data;
  if (!d?.last || !(d.last.count > 0)) return null;
  const { last, lastMonth, verdict } = d;
  return (
    <Link className="card statement-ready" href={`/vypis/${lastMonth}`}>
      <span className="statement-title">Výpis za {monthLabel(lastMonth).toLowerCase()} je připravený</span>
      <span>{fmtKm(last.km)} km = {Math.round(last.km * RATE_CZK_PER_KM).toLocaleString('cs-CZ')} Kč · otevřít QR kód</span>
      {verdict && <span className="statement-verdict">{verdict}</span>}
    </Link>
  );
}

async function Recent({ data }) {
  const d = await data;
  if (!d?.recent?.length) return null;
  return (
    <section className="card">
      <h2>Poslední aktivity</h2>
      <MoreList>
        {d.recent.map((r) => (
          <li key={r.strava_id}>
            <Link href={`/svih/${r.strava_id}?intro=1`}>
              {new Date(r.start_local + 'Z').toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: 'UTC' })}
              {' · '}{fmtKm(r.distance_m / 1000)} km{r.praise ? (r.praise_strong === false ? ' · 👍' : ' · ⭐ švih') : ''}
            </Link>
          </li>
        ))}
      </MoreList>
    </section>
  );
}

async function Statements({ data }) {
  const d = await data;
  if (!d?.months?.length) return null;
  return (
    <section className="card">
      <h2>Výpisy</h2>
      <MoreList>
        {d.months.map((m) => <li key={m}><Link href={`/vypis/${m}`}>{monthLabel(m)}</Link></li>)}
      </MoreList>
    </section>
  );
}

import BackLink from '@/app/components/BackLink';
import { getRecipient } from '@/lib/recipients';
import { STRAVA_ATHLETE_LIMIT } from '@/lib/config';
import { deviceLabel } from '@/lib/device';

const fmtDate = (d, utc) => d ? new Date(utc ? d + 'Z' : d).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: utc ? 'UTC' : 'Europe/Prague' }) : '–';

export default function OverviewView({ data, limit = STRAVA_ATHLETE_LIMIT }) {
  const { rows, lastCron } = data;
  const welcomed = rows.filter((r) => r.welcomed).length;
  const withPush = rows.filter((r) => r.push > 0).length;
  // Souhrn systémů: kdo má víc zařízení, počítá se v každém z nich; „?“ = jen odhad z notifikací.
  const counts = {};
  for (const r of rows) for (const d of r.devices || []) counts[d] = (counts[d] || 0) + 1;
  const unknown = rows.filter((r) => !(r.devices || []).length).length;
  const summary = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([d, n]) => `${deviceLabel(d)} ${n}`);
  if (unknown) summary.push(`❔ zatím nevím ${unknown}`);
  return (
    <>
      <h1>Přehled</h1>
      <section className="ov-tiles">
        <div className="card"><span className="ov-big">{rows.length}/{limit}</span><span className="muted small">sportovců</span></div>
        <div className="card"><span className="ov-big">{welcomed}</span><span className="muted small">klepli „Jdu do toho“</span></div>
      </section>

      <section className="card ov-list">
        <h2>Sportovci</h2>
        {rows.map((r) => (
          <div key={r.no} className="ov-row">
            <div className="ov-name">
              <span className="muted">#{r.no}</span> <strong>{r.name}</strong>
              <span className="muted small"> od {fmtDate(r.joined)}{r.welcomed ? '' : ' · ⏳ uvítání zatím ne'}</span>
            </div>
            <div className="ov-meta muted small">
              🔔 {r.push > 0 ? r.notify : 'notifikace vypnuté'} · ★ {getRecipient(r.recipient).short}
              {' · '}{(r.devices || []).length ? r.devices.map(deviceLabel).join(', ') : '❔ systém zatím nevím'}
            </div>
          </div>
        ))}
      </section>

      <p className="muted small">
        Systémy: {summary.join(' · ')}.
        {' '}Zjišťuje se při otevření aplikace a při zapnutí notifikací; „?“ = jen odhad podle notifikací (Apple = iPhone nebo Mac, Chrome = Android nebo počítač).
      </p>
      <p className="muted small">
        Notifikace zapnuté: {withPush}/{rows.length}.
        {' '}Poslední měsíční výpis: {lastCron ? `${fmtDate(lastCron.received_at)} – ${lastCron.result || 'bez výsledku'}` : 'za posledních 7 dní žádný'}.
      </p>
      <p className="muted small">Přehled vidíš jen ty. Kilometry ostatních tu nejsou (podmínky Stravy: data sportovce smí vidět jen on) a peníze taky ne – appka neví, kdo co poslal.</p>
      <p><BackLink /></p>
    </>
  );
}

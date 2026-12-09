import { db } from './db.js';
import { ensureLastname } from './strava.js';
import { notifyAthlete } from './push.js';
import { STRAVA_ATHLETE_LIMIT } from './config.js';
import { devicesFor } from './device.js';

// Přehled je jen pro autora: Strava ID z proměnné ADMIN_STRAVA_ID (ve Vercelu).
export function isAdmin(athlete) {
  const id = String(process.env.ADMIN_STRAVA_ID || '').trim();
  return !!id && !!athlete && String(athlete.strava_id) === id;
}

const NOTIFY = { svih: 'jen švihy', all: 'každá jízda', monthly: 'jen výpis' };

export async function overviewData() {
  // Kdo ještě nemá příjmení (přihlášení před 10. 11.), tomu ho rovnou doplníme ze Stravy.
  const { data: missing } = await db().from('athletes').select('*').is('lastname', null);
  await Promise.all((missing || []).map(ensureLastname));

  const [{ data: athletes }, { data: subs }, { data: crons }] = await Promise.all([
    db().from('athletes').select('*').order('id'),
    db().from('push_subscriptions').select('*'),
    db().from('webhook_events').select('received_at, result, payload').eq('payload->>type', 'cron').order('received_at', { ascending: false }).limit(1),
  ]);

  const rows = (athletes || []).map((a) => {
    const mine = (subs || []).filter((s) => s.athlete_id === a.id);
    return {
      no: a.id, // pořadové číslo podle prvního propojení (stejné jako konec VS); s mezerami po odpojených
      name: [a.firstname, a.lastname].filter(Boolean).join(' ') || `#${a.id}`,
      joined: a.created_at,
      welcomed: !!a.welcomed_at,
      notify: NOTIFY[a.notify_mode] || a.notify_mode,
      push: mine.length,
      devices: devicesFor(a.last_device, mine),
      recipient: a.default_recipient,
    };
  });
  return { rows, lastCron: crons?.[0] || null };
}

// Push jen autorovi: nový sportovec poprvé propojil Stravu.
export async function notifyAdminNewAthlete(athlete) {
  if (isAdmin(athlete)) return 0;
  const adminStrava = String(process.env.ADMIN_STRAVA_ID || '').trim();
  if (!adminStrava) return 0;
  const { data: admin } = await db().from('athletes').select('id').eq('strava_id', adminStrava).maybeSingle();
  if (!admin) return 0;
  const { count } = await db().from('athletes').select('id', { count: 'exact', head: true });
  const name = [athlete.firstname, athlete.lastname].filter(Boolean).join(' ') || `#${athlete.id}`;
  return notifyAthlete(admin.id, {
    title: `Nový sportovec #${athlete.id} v Kopci 🚴`,
    body: `${name} – Strava propojena. Sportovců: ${count ?? '?'} / ${STRAVA_ATHLETE_LIMIT}`,
    url: '/prehled',
  });
}

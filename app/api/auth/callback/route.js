import { NextResponse, after } from 'next/server';
import { cookies } from 'next/headers';
import { APP_URL } from '@/lib/config';
import { db } from '@/lib/db';
import { exchangeCode } from '@/lib/strava';
import { syncRecent } from '@/lib/sync';
import { cleanStravaUrl } from '@/lib/avatar';
import { notifyAdminNewAthlete, assignPoradi } from '@/lib/admin';
import { SESSION_COOKIE, SESSION_MAX_AGE, sessionCookieValue } from '@/lib/session';

export async function GET(req) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const scope = url.searchParams.get('scope') || '';
  const jar = await cookies();

  if (url.searchParams.get('error') || !code) return NextResponse.redirect(`${APP_URL}/?chyba=zamitnuto`);
  if (!state || state !== jar.get('kzk_oauth_state')?.value) return NextResponse.redirect(`${APP_URL}/?chyba=state`);
  if (!scope.includes('activity:read')) return NextResponse.redirect(`${APP_URL}/?chyba=opravneni`);

  let t;
  try {
    t = await exchangeCode(code);
  } catch (e) {
    // Nad limitem sportovců Strava výměnu kódu odmítne (403 „Limit of connected athletes exceeded“).
    console.error('token exchange', e);
    const full = /\b403\b/.test(e.message) && /limit/i.test(e.message);
    return NextResponse.redirect(`${APP_URL}/?chyba=${full ? 'plno' : 'strava'}`);
  }
  // Je to první propojení? (Po odpojení se data mažou, takže návrat se počítá jako nový.)
  const { data: existing } = await db().from('athletes').select('id').eq('strava_id', t.athlete.id).maybeSingle();
  const fields = {
    strava_id: t.athlete.id,
    firstname: t.athlete.firstname,
    lastname: t.athlete.lastname || '',
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: t.expires_at,
    strava_avatar_url: cleanStravaUrl(t.athlete.profile),
    strava_avatar_checked: true,
  };
  // Stávajícího jen aktualizovat, nového vložit. (Dřív upsert – ten v Postgresu spotřeboval
  // číslo z řady `id` i při pouhé aktualizaci, proto díry v ID.)
  let { data: athlete, error } = existing
    ? await db().from('athletes').update(fields).eq('id', existing.id).select().single()
    : await db().from('athletes').insert(fields).select().single();
  if (error?.code === '23505') {
    // Souběžné první přihlášení téhož sportovce (dvě záložky) – druhý pokus jen aktualizuje.
    ({ data: athlete, error } = await db().from('athletes').update(fields).eq('strava_id', t.athlete.id).select().single());
  }
  if (error) throw error;

  // Posledních pár dní s pochvalami do mezipaměti na pozadí; historie se jinak čte živě ze Stravy.
  after(() => syncRecent(athlete).catch((e) => console.error('sync', e)));
  // Nový sportovec: pořadové číslo (1, 2, 3… bez děr) a pak push autorovi. Chyba nesmí shodit přihlášení.
  if (!existing) {
    after(async () => {
      const poradi = await assignPoradi(athlete).catch((e) => { console.error('poradi', e); return null; });
      await notifyAdminNewAthlete({ ...athlete, poradi }).catch((e) => console.error('admin notify', e));
    });
  }

  const res = NextResponse.redirect(`${APP_URL}/`);
  res.cookies.set(SESSION_COOKIE, sessionCookieValue(athlete.id), {
    httpOnly: true, secure: true, sameSite: 'lax', maxAge: SESSION_MAX_AGE, path: '/',
  });
  res.cookies.delete('kzk_oauth_state');
  return res;
}

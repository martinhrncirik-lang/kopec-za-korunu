import { db } from '@/lib/db';
import { currentAthleteId } from '@/lib/session';
import { deviceFromUA } from '@/lib/device';

export async function POST(req) {
  const athleteId = await currentAthleteId();
  if (!athleteId) return new Response('Unauthorized', { status: 401 });
  const sub = await req.json();
  if (!sub?.endpoint || !sub?.keys) return new Response('Bad request', { status: 400 });
  const row = { endpoint: sub.endpoint, athlete_id: athleteId, subscription: sub };
  const device = deviceFromUA(req.headers.get('user-agent'));
  let { error } = await db().from('push_subscriptions').upsert(device ? { ...row, device } : row, { onConflict: 'endpoint' });
  // Pojistka: kdyby v DB ještě nebyl sloupec device, notifikace se zapnou i bez něj.
  if (error && device) ({ error } = await db().from('push_subscriptions').upsert(row, { onConflict: 'endpoint' }));
  if (error) return new Response('DB error', { status: 500 });
  return Response.json({ ok: true });
}

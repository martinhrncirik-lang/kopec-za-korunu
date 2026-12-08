'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { detectPush, enablePush } from '@/lib/push-client';
import InstallGuide from './InstallGuide';

// Jednorázová výzva k notifikacím na švihy (po uvítání; i stávajícím bez notifikací).
// „Teď ne" ji schová na 30 dní (cookie, čte ji server v app/page.js).
const LATER_COOKIE = 'kzk-notif-later';

export default function NotifyStep({ demo = false }) {
  const router = useRouter();
  const [state, setState] = useState(demo ? 'off' : 'loading');
  const [busy, setBusy] = useState(false);

  const later = () => {
    document.cookie = `${LATER_COOKIE}=1; Max-Age=${30 * 24 * 3600}; Path=/; SameSite=Lax`;
    router.refresh();
  };

  useEffect(() => {
    if (demo) return;
    detectPush().then((s) => {
      // Na tomhle zařízení už zapnuté, nebo to prohlížeč neumí → neotravovat.
      if (s === 'on' || s === 'unsupported') later();
      else setState(s);
    }).catch(() => later());
  }, []);

  async function enable() {
    setBusy(true);
    const s = await enablePush();
    if (s === 'on') {
      await fetch('/api/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notify_mode: 'svih' }) });
      router.refresh();
      return;
    }
    setBusy(false);
    setState(s);
  }

  if (state === 'loading') return null;

  return (
    <section className="welcome notify-step">
      <div className="notify-bell" aria-hidden="true">🔔</div>
      <h1>Chceš vědět, když ujedeš švih?</h1>
      <p className="welcome-lead">Po rekordu, Gran Fondu nebo jízdě v zimě ti přijde krátká pochvala. Nic dalšího, žádný spam.</p>
      {state === 'ios-install' ? (
        <InstallGuide />
      ) : state === 'denied' ? (
        <p className="muted">Notifikace máš zablokované. Povolit je jde v nastavení telefonu u aplikace Kopec (nebo u prohlížeče).</p>
      ) : (
        <>
          <button className="btn block" onClick={enable} disabled={busy}>{busy ? 'Zapínám…' : 'Zapnout jen na švihy'}</button>
          {state === 'error' && <p className="error small">Zapnutí se nepovedlo, zkus to znovu.</p>}
        </>
      )}
      <p className="welcome-leave muted small"><button className="link" onClick={later}>Teď ne</button></p>
    </section>
  );
}

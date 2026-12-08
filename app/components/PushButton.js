'use client';
import { useEffect, useState } from 'react';
import { detectPush, enablePush } from '@/lib/push-client';
import InstallGuide from './InstallGuide';

export default function PushButton({ compact = false }) {
  const [state, setState] = useState('loading'); // loading | unsupported | ios-install | off | on | denied | error

  useEffect(() => {
    detectPush().then(setState).catch(() => setState('unsupported'));
  }, []);

  async function enable() {
    setState(await enablePush());
  }

  const msg = {
    loading: null,
    unsupported: 'Tento prohlížeč notifikace neumí.',
    'ios-install': 'Na iPhonu: Sdílet → Přidat na plochu, pak aplikaci otevři z plochy a notifikace půjdou zapnout.',
    denied: 'Notifikace jsou zablokované v nastavení prohlížeče.',
    on: 'Notifikace jsou zapnuté na tomto zařízení.',
    error: 'Zapnutí se nepovedlo, zkus to znovu.',
  }[state];

  if (compact) {
    if (state === 'loading' || state === 'on' || state === 'unsupported') return null;
    return (
      <section className="card">
        <h2>Notifikace</h2>
        {(state === 'off' || state === 'error') && <button className="btn" onClick={enable}>Zapnout notifikace</button>}
        {state === 'ios-install' ? <InstallGuide compact /> : msg && <p className="muted small">{msg}</p>}
      </section>
    );
  }

  return (
    <div className="push">
      {(state === 'off' || state === 'error') && (
        <button className="btn" onClick={enable}>Zapnout notifikace</button>
      )}
      {state === 'ios-install' ? <InstallGuide /> : msg && <p className="muted small">{msg}</p>}
    </div>
  );
}

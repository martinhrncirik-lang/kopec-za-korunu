'use client';
// Sdílené zjišťování a zapínání notifikací v prohlížeči (PushButton, NotifyStep).

function keyToBytes(base64) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

// → 'unsupported' | 'ios-install' | 'off' | 'on' | 'denied'
export async function detectPush() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return ios && !standalone ? 'ios-install' : 'unsupported';
  }
  const reg = await navigator.serviceWorker.register('/sw.js');
  if (Notification.permission === 'denied') return 'denied';
  const sub = await reg.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

// → 'on' | 'denied' | 'error'
export async function enablePush() {
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return 'denied';
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyToBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
    });
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sub),
    });
    return res.ok ? 'on' : 'error';
  } catch (e) {
    console.error(e);
    return 'error';
  }
}

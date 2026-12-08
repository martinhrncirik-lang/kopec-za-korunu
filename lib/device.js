// Jaký systém sportovec používá – jen pro Přehled autora (8. 12. 2026).
// Zdroje: hlavička prohlížeče (user-agent) při otevření aplikace a při zapnutí notifikací;
// u starších odběrů notifikací bez uloženého zařízení aspoň odhad podle adresy odběru.

export function deviceFromUA(ua) {
  const s = String(ua || '');
  if (!s) return null;
  if (/iPhone|iPod/i.test(s)) return 'iPhone';
  if (/iPad/i.test(s)) return 'iPad';
  if (/Android/i.test(s)) return 'Android';
  if (/Macintosh|Windows|Linux|CrOS|X11/i.test(s)) return 'počítač';
  return null;
}

// Adresa odběru prozradí jen push službu, ne přesně zařízení:
// Apple = iPhone/iPad/Mac v Safari, Google (FCM) = Chrome na Androidu i na počítači.
export function deviceFromEndpoint(endpoint) {
  const s = String(endpoint || '');
  if (s.includes('push.apple.com')) return 'Apple';
  if (s.includes('fcm.googleapis.com') || s.includes('android.googleapis.com')) return 'Chrome';
  if (s.includes('mozilla.com')) return 'Firefox';
  return null;
}

const ICON = { iPhone: '📱', iPad: '📱', Android: '🤖', 'počítač': '💻', Apple: '🍏', Chrome: '🌐', Firefox: '🦊' };

// Seznam systémů sportovce: přesné (z user-agentu) mají přednost před odhadem z adresy odběru.
export function devicesFor(lastDevice, subs) {
  const exact = new Set();
  const guess = new Set();
  if (lastDevice) exact.add(lastDevice);
  for (const s of subs || []) {
    if (s.device) exact.add(s.device);
    else {
      const g = deviceFromEndpoint(s.endpoint);
      if (g) guess.add(g);
    }
  }
  // Odhad zahodit, když ho přesný údaj už pokrývá (Apple ~ iPhone/iPad, Chrome ~ Android/počítač).
  const covers = { Apple: ['iPhone', 'iPad'], Chrome: ['Android', 'počítač'] };
  for (const g of [...guess]) if ((covers[g] || []).some((d) => exact.has(d))) guess.delete(g);
  return [...exact, ...[...guess].map((g) => `${g}?`)];
}

export function deviceLabel(d) {
  const base = d.replace(/\?$/, '');
  return `${ICON[base] || '❔'} ${d}`;
}

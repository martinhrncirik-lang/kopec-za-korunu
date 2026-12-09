import test from 'node:test';
import assert from 'node:assert/strict';
import { assignPoradi } from '../lib/admin.js';

// Napodobenina dotazů Supabase: tabulka v paměti, unique na poradi
function fakeDb(rows, { raceOnce = false } = {}) {
  let raced = !raceOnce;
  const q = (op, patch) => {
    const f = [];
    const api = {
      select() { return api; }, not() { return api; }, order() { return api; }, limit() { return api; },
      eq(k, v) { f.push((r) => r[k] === v); return api; },
      is(k, v) { f.push((r) => (r[k] ?? null) === v); return api; },
      async maybeSingle() {
        if (op === 'top') {
          const max = rows.filter((r) => r.poradi != null).sort((a, b) => b.poradi - a.poradi)[0];
          return { data: max ? { poradi: max.poradi } : null, error: null };
        }
        if (!raced) { raced = true; rows.push({ id: 999, poradi: patch.poradi }); } // někdo nás předběhl
        if (rows.some((r) => r.poradi === patch.poradi)) return { data: null, error: { code: '23505' } };
        const row = rows.find((r) => f.every((fn) => fn(r)));
        if (!row) return { data: null, error: null };
        row.poradi = patch.poradi;
        return { data: { poradi: row.poradi }, error: null };
      },
    };
    return api;
  };
  return { from: () => ({ select: () => q('top'), update: (patch) => q('upd', patch) }) };
}

test('pořadové číslo: další v řadě bez děr', async () => {
  const rows = [{ id: 1, poradi: 1 }, { id: 7, poradi: 2 }, { id: 21, poradi: null }];
  assert.equal(await assignPoradi({ id: 21 }, fakeDb(rows)), 3);
  assert.equal(rows[2].poradi, 3);
});

test('pořadové číslo: první sportovec = 1; souběh = zkusí další číslo', async () => {
  assert.equal(await assignPoradi({ id: 1 }, fakeDb([{ id: 1, poradi: null }])), 1);
  const rows = [{ id: 1, poradi: 1 }, { id: 30, poradi: null }];
  assert.equal(await assignPoradi({ id: 30 }, fakeDb(rows, { raceOnce: true })), 3);
});

test('pořadové číslo: kdo už číslo má, nedostane nové', async () => {
  const rows = [{ id: 1, poradi: 1 }, { id: 5, poradi: 2 }];
  assert.equal(await assignPoradi({ id: 5 }, fakeDb(rows)), null);
  assert.equal(rows[1].poradi, 2);
});

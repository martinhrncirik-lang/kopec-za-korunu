-- Kopec za korunu – databázové schéma.
-- Spusťte jednou v Supabase: SQL Editor → New query → vložit → Run.

create table if not exists athletes (
  id            bigint generated always as identity primary key,  -- interní ID, jde do VS
  strava_id     bigint unique not null,
  firstname     text,
  access_token  text not null,
  refresh_token text not null,
  expires_at    bigint not null,
  created_at    timestamptz not null default now()
);

create table if not exists activities (
  strava_id     bigint primary key,
  athlete_id    bigint not null references athletes(id) on delete cascade,
  sport_type    text not null,
  start_local   timestamp not null,      -- místní čas začátku aktivity
  month         text not null,           -- 'YYYY-MM' podle místního času
  distance_m    numeric not null,
  elevation_m   numeric not null default 0,
  moving_time_s integer not null default 0,
  praise        text,                    -- pochvala za mimořádný švih, pokud byla
  created_at    timestamptz not null default now()
);
create index if not exists activities_athlete_start on activities (athlete_id, start_local);
create index if not exists activities_athlete_month on activities (athlete_id, month);

create table if not exists push_subscriptions (
  endpoint      text primary key,
  athlete_id    bigint not null references athletes(id) on delete cascade,
  subscription  jsonb not null,
  created_at    timestamptz not null default now()
);

-- Row Level Security zapnuté bez jakýchkoli pravidel = z prohlížeče nikdo nic nepřečte.
-- Aplikace přistupuje jen ze serveru se secret klíčem.
alter table athletes enable row level security;
alter table activities enable row level security;
alter table push_subscriptions enable row level security;

-- v0.2: deník zpráv od Stravy (pro ladění webhooku)
create table if not exists webhook_events (
  id          bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  payload     jsonb not null,
  result      text
);
alter table webhook_events enable row level security;

-- v0.3: profilový obrázek
alter table athletes add column if not exists strava_avatar_url text;
alter table athletes add column if not exists strava_avatar_checked boolean not null default false;
alter table athletes add column if not exists avatar_url text;
alter table athletes add column if not exists avatar_source text not null default 'strava';

-- v0.3: primární příjemce daru
alter table athletes add column if not exists default_recipient text not null default 'nrv';

-- v0.4: pochvaly
alter table activities add column if not exists avg_temp numeric;
alter table activities add column if not exists praise_strong boolean not null default true;
alter table athletes add column if not exists history_since date;

-- v0.5: jméno plátce do zprávy pro příjemce
alter table athletes add column if not exists payer_name text;

-- v0.6: režim notifikací ('svih' = jen švih, 'all' = po každé jízdě, 'monthly' = jen měsíční výpis)
alter table athletes add column if not exists notify_mode text not null default 'svih';

-- 10. 11. 2026: uvítání s filozofií Kopce (kdy sportovec klepl na „Platí“)
alter table athletes add column if not exists welcomed_at timestamptz;

-- 10. 11. 2026: příjmení (jen pro přehled autora)
alter table athletes add column if not exists lastname text;

-- 8. 12. 2026: systém zařízení (iPhone / Android / počítač) – jen pro přehled autora
alter table athletes add column if not exists last_device text;
alter table athletes add column if not exists last_device_at timestamptz;
alter table push_subscriptions add column if not exists device text;

-- 9. 12. 2026: pořadové číslo sportovce (1, 2, 3… podle prvního propojení, bez děr; id a VS beze změny)
alter table athletes add column if not exists poradi int unique;
update athletes a set poradi = s.n
from (select id, row_number() over (order by created_at, id) as n from athletes) s
where a.id = s.id and a.poradi is null;

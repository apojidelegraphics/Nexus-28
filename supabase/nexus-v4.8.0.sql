-- Nexus '28 4.8.0 "Jarvis": eight new orb skins for the Cirkts shop.
-- Run once in the Supabase SQL editor (project yzbnxpkuhlxsuwzbjifx). Safe to run again.
-- The app has the same list built in (renderer/cosmetics.js), so the skins show before this runs; buying one needs this row,
-- because the price here is the one that counts.
insert into public.cosmetics (id, kind, name, price, sort) values
  ('skin:halo', 'skin', 'Halo', 150, 17),
  ('skin:sonar', 'skin', 'Sonar', 400, 18),
  ('skin:gyro', 'skin', 'Gyroscope', 800, 19),
  ('skin:globe', 'skin', 'Holo Globe', 1100, 20),
  ('skin:neural', 'skin', 'Neural', 1600, 21),
  ('skin:arc', 'skin', 'Arc Reactor', 2000, 22),
  ('skin:storm', 'skin', 'Storm', 2400, 23),
  ('skin:singularity', 'skin', 'Singularity', 3500, 24)
on conflict (id) do update set name = excluded.name, price = excluded.price, sort = excluded.sort, active = true;

-- check: should list 8 rows
select id, name, price from public.cosmetics where id in ('skin:halo','skin:sonar','skin:gyro','skin:globe','skin:neural','skin:arc','skin:storm','skin:singularity') order by sort;

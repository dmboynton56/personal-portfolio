-- Apply once to a fresh, disposable database with migrations 001, 004 and 008.
insert into games(id, league, season, week, game_time_utc, home_team, away_team, home_score, away_score)
select md5(league || i::text)::uuid, league, 2025,
       case when league = 'NFL' then 1 + (i - 1) / 16 end,
       '2025-01-01'::timestamptz + (i - 1) * interval '1 day', 'Home', 'Away', 30, 20
from (values ('NFL', 272), ('NBA', 1230)) as leagues(league, games)
cross join lateral generate_series(1, games) i;

insert into model_predictions(id, game_id, model_name, model_version, my_spread, asof_ts)
select md5(g.id::text || n::text)::uuid, g.id, 'fixture', n::text,
       case when n = 1 then -11 else -9 end, g.game_time_utc + n * interval '1 minute'
from games g cross join generate_series(1, 2) n
where g.id <> md5('NBA1230')::uuid;

-- Three predicates that previously conflated an absent forecast, null spread and a push.
update model_predictions set my_spread = null where game_id = md5('NBA1229')::uuid and model_version = '2';
update model_predictions set my_spread = -10 where game_id = md5('NBA1228')::uuid and model_version = '2';
analyze games;
analyze model_predictions;

insert into games(id, league, season, game_time_utc, home_team, away_team)
values (md5('MLB')::uuid, 'MLB', 2025, '2025-01-01', 'H', 'A');
insert into model_predictions(game_id, model_name, model_version, asof_ts, my_home_win_prob)
values (md5('MLB')::uuid, 'earlier', 'a', '2024-12-30', 0.6),
       (md5('MLB')::uuid, 'later', 'b', '2024-12-31', 0.7);

-- Simulate the telemetry table documented in docs/warehouse-schema.txt.
create table mancala_stats(id int primary key, p1_wins int, p2_wins int, ties int);
insert into mancala_stats values (1, 0, 0, 0);
grant select, update on mancala_stats to anon;
notify pgrst, 'reload schema';

-- Page break inside a single kickoff. Only the last UUID has a usable forecast.
insert into games(id, league, season, game_time_utc, home_team, away_team, home_score, away_score)
select md5('tie' || i::text)::uuid, 'NFL', 2024, '2024-10-01', 'H', 'A', 10, 0
from generate_series(1, 1001) i;
insert into model_predictions(game_id, model_name, model_version, my_spread)
select id, 'fixture', '2', 0 from games where season = 2024 order by id desc limit 1;

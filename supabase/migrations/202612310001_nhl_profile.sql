alter table public.hq_profiles add column if not exists favorite_nhl_team text;
update public.hq_profiles set favorite_nhl_team=substring(bio from 5)
 where favorite_nhl_team is null and bio ~ '^nhl:[A-Z]{3}$';
alter table public.hq_profiles drop constraint if exists hq_profiles_favorite_nhl_team_check;
alter table public.hq_profiles add constraint hq_profiles_favorite_nhl_team_check
 check (favorite_nhl_team is null or favorite_nhl_team in
 ('ANA','BOS','BUF','CAR','CBJ','CGY','CHI','COL','DAL','DET','EDM','FLA','LAK','MIN','MTL','NJD','NSH','NYI','NYR','OTT','PHI','PIT','SEA','SJS','STL','TBL','TOR','UTA','VAN','VGK','WPG','WSH'));

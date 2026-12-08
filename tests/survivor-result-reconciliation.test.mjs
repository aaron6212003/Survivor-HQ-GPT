import assert from 'node:assert/strict';
import test from 'node:test';
import {createLeague,savePicks,standings} from '../lib/hq/rules.mjs';

const user={id:'player'};
const profile={display_name:'Player'};

test('a finalized Eagles loss eliminates the Survivor life even when a legacy saved pick has a mismatched game ID',()=>{
 const league=createLeague({name:'Sunday Survivor',season:2026,startWeek:13,format:'survivor',maxEntries:1,entryCount:1},user,profile);
 const life=league.entries[0];
 // Arizona 39, Philadelphia 38 in the finalized Week 13 matchup.
 league.picks=[{entryId:life.id,week:13,gameId:'legacy-event-id',teamId:'PHI'}];
 const schedules={13:[{id:'401873104',status:'final',home:{id:'22',code:'ARI'},away:{id:'21',code:'PHI'},homeScore:39,awayScore:38,winner:'22'}]};
 const row=standings(league,schedules,13).find(entry=>entry.id===life.id);
 assert.equal(row.alive,false);
 assert.equal(row.lifeStatus,'eliminated');
 assert.equal(row.losses,1);
 assert.equal(row.eliminatedWeek,13);
});

test('an eliminated Survivor life cannot save another pick',()=>{
 const league=createLeague({name:'Sunday Survivor',season:2026,startWeek:13,format:'survivor',maxEntries:1,entryCount:1},user,profile);
 const life=league.entries[0];
 league.picks=[{entryId:life.id,week:13,gameId:'eagles-game',teamId:'PHI'}];
 const schedules={
  13:[{id:'eagles-game',status:'final',home:{id:'ARI',code:'ARI'},away:{id:'PHI',code:'PHI'},homeScore:39,awayScore:38,winner:'ARI'}],
  14:[{id:'next-game',status:'scheduled',kickoff:'2026-12-10T18:00:00.000Z',home:{id:'BUF',code:'BUF'},away:{id:'MIA',code:'MIA'}}]
 };
 assert.throws(()=>savePicks(league,{entryId:life.id,week:14,picks:[{gameId:'next-game',teamId:'BUF'}]},user,schedules,14,Date.parse('2026-12-09T12:00:00.000Z')),/has been eliminated/);
});

test('a past commissioner revival does not revive a life after a later loss',()=>{
 const league=createLeague({name:'Sunday Survivor',season:2026,startWeek:1,format:'survivor',maxEntries:1,entryCount:1},user,profile);
 const life=league.entries[0];
 life.reviveFromWeek=9;
 league.picks=[
  {entryId:life.id,week:8,gameId:'old-loss',teamId:'PHI'},
  {entryId:life.id,week:9,gameId:'week-nine',teamId:'BUF'},
  {entryId:life.id,week:13,gameId:'eagles-loss',teamId:'PHI'}
 ];
 const schedules={
  8:[{id:'old-loss',status:'final',home:{id:'DAL',code:'DAL'},away:{id:'PHI',code:'PHI'},homeScore:24,awayScore:10,winner:'DAL'}],
  9:[{id:'week-nine',status:'final',home:{id:'BUF',code:'BUF'},away:{id:'MIA',code:'MIA'},homeScore:21,awayScore:14,winner:'BUF'}],
  13:[{id:'eagles-loss',status:'final',home:{id:'ARI',code:'ARI'},away:{id:'PHI',code:'PHI'},homeScore:39,awayScore:38,winner:'ARI'}],
  14:[{id:'week-fourteen',status:'scheduled',kickoff:'2026-12-13T18:00:00.000Z',home:{id:'CLE',code:'CLE'},away:{id:'BUF',code:'BUF'}}]
 };
 const row=standings(league,schedules,14).find(entry=>entry.id===life.id);
 assert.equal(row.alive,false);
 assert.equal(row.eliminatedWeek,13);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreboard,hockeyDate} from '../lib/hq/nhl.mjs';
import {linesForGame} from '../lib/hq/nhlOdds.mjs';
import {iceWeekOffsets,nextIceWeekKey} from '../lib/hq/iceFormat.mjs';

test('NHL pick navigation stays within the current Monday–Sunday week',()=>{
 assert.deepEqual(iceWeekOffsets('2026-12-30'),[-2,-1,0,1,2,3,4]);
 assert.deepEqual(iceWeekOffsets('2027-01-03'),[-6,-5,-4,-3,-2,-1,0]);
 assert.deepEqual(iceWeekOffsets('2027-01-04'),[0,1,2,3,4,5,6]);
});
test('a commissioner can change format now or schedule it after current picks',async()=>{
 const {iceAction,activeFormat}=await import('../lib/hq/ice.mjs');
 const today=hockeyDate();
 const state={sport:'nhl',id:'ice',code:'ABCDEF',name:'Ice Club',format:'weekly-five',points:1,ownerId:'owner',members:[{userId:'owner',name:'Owner'}],games:{}};
 const db={from(){return {select(){return this},eq(){return this},update(){return this},maybeSingle(){return {data:{id:'ice',revision:1,state}}}}}};
 const edit={action:'iceSettings',leagueId:'ice',name:'Ice Club',points:1,limit:0,closed:false,format:'saturday'};
 const immediate=await iceAction(db,{id:'owner'},null,edit);
 assert.equal(immediate.format,'saturday');
 assert.equal(immediate.nextFormat,null);
 state.games[10]={date:today,choices:{owner:'PIT'}};
 const deferred=await iceAction(db,{id:'owner'},null,{...edit,format:'daily',formatTiming:'next'});
 assert.equal(deferred.format,'saturday');
 assert.deepEqual(deferred.nextFormat,{format:'daily',effectiveWeek:nextIceWeekKey(today)});
 assert.equal(activeFormat(state,nextIceWeekKey(today)),'daily');
 assert.equal(state.games[10].choices.owner,'PIT');
 await assert.rejects(iceAction(db,{id:'owner'},null,{...edit,format:'daily'}),/Confirm clearing/);
 const changed=await iceAction(db,{id:'owner'},null,{...edit,format:'daily',confirmReset:true});
 assert.equal(changed.format,'daily');
 assert.equal(changed.nextFormat,null);
 assert.equal(changed.currentWeekPickCount,0);
 assert.equal(state.games[10],undefined);
 const renamed=await iceAction(db,{id:'owner'},null,{action:'iceRename',leagueId:'ice',name:'Saturday Crew'});
 assert.equal(renamed.name,'Saturday Crew');
 assert.equal(renamed.format,'daily');
});

test('NHL odds match the right game and keep one sportsbook together',()=>{
 const game={start:Date.parse('2026-12-31T19:00:00Z'),away:{name:'Penguins'},home:{name:'Senators'}};
 const event={commence_time:'2026-12-31T19:00:00Z',away_team:'Pittsburgh Penguins',home_team:'Ottawa Senators',bookmakers:[
  {title:'Sample Book',markets:[
   {key:'spreads',outcomes:[{name:'Pittsburgh Penguins',point:+1.5},{name:'Ottawa Senators',point:-1.5}]},
   {key:'totals',outcomes:[{name:'Over',point:6.5},{name:'Under',point:6.5}]},
   {key:'h2h',outcomes:[{name:'Pittsburgh Penguins',price:+130},{name:'Ottawa Senators',price:-150}]}
  ]}
 ]};
 assert.deepEqual(linesForGame(game,[event]),{awayLine:'+1.5',homeLine:'-1.5',total:'6.5',awayMoneyline:'+130',homeMoneyline:'-150',book:'Sample Book',updatedAt:null});
 assert.equal(linesForGame(game,[{...event,commence_time:'2027-01-02T19:00:00Z'}]),null);
 assert.equal(linesForGame(game,[{...event,home_team:'Toronto Maple Leafs'}]),null);
});

test('Eastern hockey date stays on the previous day after midnight UTC',()=>{
  assert.equal(hockeyDate(0,new Date('2026-12-21T02:00Z')),'2026-12-20');
});
test('NHL feed distinguishes live, postponed, overtime and shootout games',async t=>{
  const date='2026-12-20';
  const base={gameScheduleState:'OK',startTimeUTC:'2026-12-20T22:00Z',awayTeam:{abbrev:'PIT',score:0},homeTeam:{abbrev:'NYR',score:2}};
  const games=[
    {gameState:'LIVE',periodDescriptor:{number:2},clock:{timeRemaining:'11:05'}},
    {gameState:'FUT',gameScheduleState:'PPD'},
    {gameState:'OFF',periodDescriptor:{periodType:'OT'}},
    {gameState:'FINAL',periodDescriptor:{periodType:'SO'}}
  ].map((g,id)=>({...base,...g,id}));
  t.mock.method(globalThis,'fetch',async()=>Response.json({currentDate:date,games}));
  const result=await scoreboard(date);
  assert.equal(result.games[0].away.score,0);
  assert.equal(result.games[0].away.logo,'https://assets.nhle.com/logos/nhl/svg/PIT_light.svg');
  assert.deepEqual(result.games.map(g=>g.status),['Live · P2 · 11:05','Postponed','Final / OT','Final / SO']);
  await assert.rejects(scoreboard('2026-12-21'));
});

import {pick,unpick,settle,view} from '../lib/hq/ice.mjs';
test('NHL picks can be cleared before puck drop and no longer use a weekly slot',()=>{
 const state={format:'weekly-five',members:[{userId:'a',name:'A'}],games:{}};
 const board={date:'2026-12-21',games:[{id:11,start:1000,status:'Scheduled',away:{code:'PIT'},home:{code:'NYR'}}]};
 pick(state,'a',board,11,'PIT',1);
 unpick(state,'a',board,11,2);
 assert.deepEqual(view(state,'a').picks,{});
 assert.deepEqual(view(state,'a').pickDates,{});
 pick(state,'a',board,11,'NYR',3);
 assert.throws(()=>unpick(state,'a',board,11,1000),/locked/);
 assert.equal(view(state,'a').picks[11],'NYR');
});
test('NHL formats enforce daily, weekly, and Saturday pick rules',()=>{
 const make=(id,date)=>({date,games:[{id,start:1000,status:'Scheduled',away:{code:'PIT'},home:{code:'NYR'}}]});
 const daily={format:'daily',members:[],games:{}};
 pick(daily,'a',make(1,'2026-12-21'),1,'PIT',1);
 pick(daily,'a',make(2,'2026-12-21'),2,'NYR',1);
 assert.equal(daily.games[1],undefined);
 assert.equal(daily.games[2].choices.a,'NYR');
 const weekly={format:'weekly-five',members:[],games:{}};
 for(let i=0;i<5;i++)pick(weekly,'a',make(i+1,`2026-12-${21+i}`),i+1,'PIT',1);
 assert.throws(()=>pick(weekly,'a',make(6,'2026-12-26'),6,'PIT',1),/five/);
 pick(weekly,'a',make(7,'2026-12-28'),7,'PIT',1);
 const saturday={format:'saturday',members:[],games:{}};
 assert.throws(()=>pick(saturday,'a',make(1,'2026-12-25'),1,'PIT',1),/Saturday/);
 pick(saturday,'a',make(2,'2026-12-26'),2,'PIT',1);
});
test('league picks stay private, lock at puck drop and count finals once',()=>{
 const s={members:[{userId:'a',name:'A'},{userId:'b',name:'B'}],games:{}};
 const game={id:10,start:50,status:'Scheduled',away:{code:'PIT',score:3},home:{code:'NYR',score:2}};
 const board={date:'2026-12-21',games:[game]};
 pick(s,'a',board,10,'NYR',10);
 pick(s,'a',board,10,'PIT',20);
 assert.deepEqual(view(s,'b').picks,{});
 assert.throws(()=>pick(s,'b',board,10,'TOR',20));
 assert.throws(()=>pick(s,'b',board,10,'NYR',50));
 assert.equal(settle(s,board),false);
 game.status='Final / SO';
 assert.equal(settle(s,board),true);
 assert.equal(settle(s,board),false);
 assert.equal(view(s,'a').ranks[0].points,1);
 assert.equal(view(s,'a').picks[10],'PIT');
});

test('NHL commissioner manages registration and locks scoring after picks',async()=>{
 const {iceAction}=await import('../lib/hq/ice.mjs');
 const state={sport:'nhl',id:'test',name:'Hockey',ownerId:'a',members:[{userId:'a',name:'Owner'},{userId:'b',name:'Guest'}],games:{}};
 const db={from(){return {select(){return this},eq(){return this},update(){return this},maybeSingle(){return {data:{id:'test',revision:1,state}}}}}};
 const edit={action:'iceSettings',leagueId:'test',name:'Ice Club',points:2,limit:10,closed:true};
 await assert.rejects(iceAction(db,{id:'b'},null,edit),/commissioner/);
 const saved=await iceAction(db,{id:'a'},null,edit);
 assert.equal(saved.name,'Ice Club');
 assert.equal(saved.limit,10);
 await assert.rejects(iceAction(db,{id:'c'},{display_name:'Guest'},{action:'iceJoin',code:'ABCDEF'}),/closed/);
 state.games[10]={winner:'PIT',choices:{a:'PIT'}};
 assert.equal(view(state,'a').ranks[0].points,2);
 await assert.rejects(iceAction(db,{id:'a'},null,{...edit,points:3}),/locks/);
});

test('paid NHL join stays pending until commissioner activates the player',async()=>{
 const {iceAction}=await import('../lib/hq/ice.mjs');
 const state={sport:'nhl',id:'ice',code:'ABCDEF',name:'Ice Club',entryFee:'5',ownerId:'owner',members:[{userId:'owner',name:'Owner'}],games:{}};
 const db={from(){return {select(){return this},eq(){return this},update(){return this},maybeSingle(){return {data:{id:'ice',revision:1,state}}}}}};
 const preview=await iceAction(db,{id:'friend'},null,{action:'icePreview',code:'ABCDEF'});
 assert.equal(preview.entryFee,'5');
 const joined=await iceAction(db,{id:'friend'},{display_name:'Friend'},{action:'iceJoin',code:'ABCDEF'});
 assert.equal(joined.pending,true);
 assert.equal(joined.ranks.some(r=>r.name==='Friend'),false);
 await assert.rejects(iceAction(db,{id:'friend'},null,{action:'icePick',leagueId:'ice',date:'2026-12-30',gameId:1,team:'PIT'}),/activate/);
 const activated=await iceAction(db,{id:'owner'},null,{action:'iceApprove',leagueId:'ice',memberId:'friend'});
 assert.equal(activated.requests.length,0);
 assert.equal(view(state,'friend').pending,false);
});

test('an NHL league pick saves through the action and returns its date for format limits',async t=>{
 const {iceAction}=await import('../lib/hq/ice.mjs');
 const date=hockeyDate();
 const start=new Date(Date.now()+36*60*60_000).toISOString();
 const state={sport:'nhl',format:'weekly-five',id:'ice',name:'Ice Club',code:'ABCDEF',ownerId:'owner',members:[{userId:'owner',name:'Owner'}],games:{}};
 const db={from(){return {select(){return this},eq(){return this},update(){return this},maybeSingle(){return {data:{id:'ice',revision:1,state}}}}}};
 t.mock.method(globalThis,'fetch',async()=>Response.json({currentDate:date,games:[{id:123,gameState:'FUT',gameScheduleState:'OK',startTimeUTC:start,awayTeam:{abbrev:'PIT'},homeTeam:{abbrev:'OTT'}}]}));
 const saved=await iceAction(db,{id:'owner'},null,{action:'icePick',leagueId:'ice',date,gameId:123,team:'PIT'});
 assert.equal(saved.picks[123],'PIT');
 assert.equal(saved.pickDates[123],date);
 assert.equal(state.games[123].choices.owner,'PIT');
 assert.equal(saved.pickDetails[123].away.code,'PIT');
 assert.equal(saved.pickDetails[123].home.code,'OTT');
 const nextWeek=new Date(Date.parse(hockeyDate())+7*86400000).toISOString().slice(0,10);
 await assert.rejects(iceAction(db,{id:'owner'},null,{action:'icePick',leagueId:'ice',date:nextWeek,gameId:123,team:'PIT'}),/this week/);
 const cleared=await iceAction(db,{id:'owner'},null,{action:'iceUnpick',leagueId:'ice',date,gameId:123});
 assert.deepEqual(cleared.picks,{});
 assert.deepEqual(cleared.pickDates,{});
 assert.equal(state.games[123],undefined);
});

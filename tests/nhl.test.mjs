import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreboard,hockeyDate} from '../lib/hq/nhl.mjs';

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
  assert.deepEqual(result.games.map(g=>g.status),['Live · P2 · 11:05','Postponed','Final / OT','Final / SO']);
  await assert.rejects(scoreboard('2026-12-21'));
});

import {pick,settle,view} from '../lib/hq/ice.mjs';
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

import test from 'node:test';
import assert from 'node:assert/strict';
import {leagueSchedules,activeWeek,seasonWeeks} from '../lib/hq/espn.mjs';

function fixture(){
 const reads=[];
 const row=week=>({week,season:2026,updated_at:new Date(Date.now()-(week<17?600000:0)).toISOString(),
  games:[{status:week<17?'final':'scheduled',kickoff:'2026-01-01T00:00:00Z'}]});
 const client={from(){
  let week;
  return {select(){return this},eq(k,v){if(k==='week')week=v;return this},
   maybeSingle(){reads.push([week]);return {data:row(week)}},
   in(k,ids){reads.push([...ids]);return {data:ids.map(row).reverse()}}};
 }};
 return {reads,client};
}
test('League home and picks share current week reads and batch finished history',async()=>{
 const {client,reads}=fixture();
 const league={season:2026,startWeek:1},meta={season:2026,week:17};
 const weeks=await Promise.all(Array.from({length:8},()=>activeWeek(client,league,meta)));
 assert.deepEqual(weeks,Array(8).fill(17));
 const data=await leagueSchedules(client,league,meta,17);
 assert.equal(reads.length,3);
 assert.equal(data.snapshots.length,17);
 assert.ok(data.snapshots.every((s,i)=>s.week===i+1&&!s.stale));
 assert.equal(data.schedules[17][0].status,'scheduled');
});
test('Matrix reads 18 cached weeks in one ordered batch',async()=>{
 const {client,reads}=fixture();
 const ids=Array.from({length:18},(_,i)=>i+1);
 const results=await seasonWeeks(client,2026,ids);
 assert.deepEqual(results.map(r=>r.week),ids);
 assert.equal(reads.length,1);
});

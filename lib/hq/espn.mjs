let metaCache;
const base='https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard';
async function fetchJson(url) {
 const res=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!res.ok) throw new Error('ESPN is temporarily unavailable.');
 return res.json();
}
let refreshingMeta;
export function currentNfl() {
 return refreshingMeta ??= loadMeta().finally(()=>{refreshingMeta=undefined});
}
async function loadMeta() {
 if(metaCache&&Date.now()-metaCache.at<60000) return metaCache.value;
 try {
  const data=await fetchJson(base);
  const season=Number(data.season?.year); const week=Number(data.week?.number);
  if(!Number.isInteger(season)||!Number.isInteger(week)) throw new Error('ESPN did not provide the current NFL week.');
  const value={season,week:data.season?.type===3?18:data.season?.type===1?1:Math.min(18,Math.max(1,week)),seasonType:data.season?.type};
  metaCache={at:Date.now(),value};return value;
 } catch(error) {
  if(metaCache) return {...metaCache.value,warning:'Current NFL week could not refresh.'};
  throw error;
 }
}
const team=c=>({id:String(c.team.id),code:c.team.abbreviation,name:c.team.displayName,logo:c.team.logo,record:c.records?.find(r=>r.type==='total')?.summary||''});
// Each HQ request creates its own client. Reuse its week reads across
// league summaries, active-week detection and the full season view.
const reads=new WeakMap();
function weekReads(client){
 if(!reads.has(client)) reads.set(client,new Map());
 return reads.get(client);
}
export function nflWeek(client,season,week) {
 const cache=weekReads(client), key=season+'-'+week;
 if(!cache.has(key)) cache.set(key,loadWeek(client,season,week));
 return cache.get(key);
}
async function loadWeek(client,season,week) {
 const {data,error}=await client.from('hq_nfl_weeks').select('*').eq('season',season).eq('week',week).maybeSingle();
 if(error) throw new Error('NFL schedule storage is not configured.');
 return refreshWeek(client,season,week,data);
}
export async function seasonWeeks(client,season,weeks){
 const cache=weekReads(client);
 const missing=weeks.filter(w=>!cache.has(season+'-'+w));
 if(missing.length){
  const {data,error}=await client.from('hq_nfl_weeks').select('*').eq('season',season).in('week',missing);
  if(error) throw new Error('NFL schedule storage is not configured.');
  const rows=new Map(data.map(row=>[row.week,row]));
  const workers=Array.from({length:Math.min(4,missing.length)},async()=>{
   while(missing.length){
    const week=missing.shift(),key=season+'-'+week;
    if(!cache.has(key))cache.set(key,refreshWeek(client,season,week,rows.get(week)));
    await cache.get(key);
   }
  });
  await Promise.all(workers);
 }
 return Promise.all(weeks.map(w=>nflWeek(client,season,w)));
}
async function refreshWeek(client,season,week,cached){
 const settled=isComplete(cached)&&cached.games.every(g=>g.status==='final'&&Date.parse(g.kickoff)<Date.now()-86400000);
 if(cached&&Date.now()-Date.parse(cached.updated_at)<(settled?3600000:60000))return {...cached,stale:false};
 const fetchedAt=new Date().toISOString();
 try {
  const data=await fetchJson(`${base}?dates=${season}&seasontype=2&week=${week}`);
  if(Number(data.season?.year)!==season||Number(data.week?.number)!==week||Number(data.season?.type)!==2||!Array.isArray(data.events)) throw new Error('ESPN returned a different season or week.');
  const games=data.events.map(event=>{
   const home=event.competitions?.[0]?.competitors?.find(c=>c.homeAway==='home');
   const away=event.competitions?.[0]?.competitors?.find(c=>c.homeAway==='away');
   if(!home||!away||!event.id||!Number.isFinite(Date.parse(event.date))) throw new Error('ESPN returned an incomplete matchup.');
   const type=event.status?.type||{};
   const status=type.name==='STATUS_CANCELED'?'canceled':type.name==='STATUS_POSTPONED'?'postponed':type.completed?'final':type.state==='in'?'live':'scheduled';
   const homeScore=Number(home.score);const awayScore=Number(away.score);
   if(status==='final'&&(!Number.isFinite(homeScore)||!Number.isFinite(awayScore))) throw new Error('A final score is incomplete.');
   return {id:String(event.id),season,week,kickoff:event.date,home:team(home),away:team(away),homeScore:Number.isFinite(homeScore)?homeScore:0,awayScore:Number.isFinite(awayScore)?awayScore:0,status,detail:type.detail||type.description||'',winner:status==='final'&&homeScore!==awayScore?String(homeScore>awayScore?home.team.id:away.team.id):null};
  }).sort((a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff));
  if(!games.length) throw new Error('ESPN has not published games for this week.');
  const row={season,week,games,updated_at:fetchedAt};
  const saved=cached?await client.from('hq_nfl_weeks').update(row).eq('season',season).eq('week',week).lt('updated_at',fetchedAt):await client.from('hq_nfl_weeks').insert(row);
  if(saved.error&&saved.error.code!=='23505') throw new Error('The NFL schedule could not be saved.');
  return {...row,stale:false};
 } catch(error) {
  if(cached) return {...cached,stale:true,warning:'ESPN could not refresh. Showing the last saved schedule; new picks are paused until it reconnects.'};
  return {season,week,games:[],updated_at:null,stale:true,warning:error instanceof Error?error.message:'NFL schedule unavailable.'};
 }
}
function isComplete(snapshot) { return Array.isArray(snapshot?.games)&&snapshot.games.length>0&&snapshot.games.every(game=>['final','canceled'].includes(game.status)); }
export async function activeWeek(client,league,meta) {
 const base=Math.max(league.resumeWeek||1,league.startWeek,league.season<meta.season?18:league.season>meta.season?league.startWeek:meta.week);
 if(league.season!==meta.season) return base;
 // ESPN can move its labeled week before Monday night finishes, or a little after it does.
 // The actual schedule decides the league's active pick week.
 const current=await nflWeek(client,league.season,base);
 if(isComplete(current)&&base<18) return base+1;
 if(base>league.startWeek) { const previous=await nflWeek(client,league.season,base-1); if(!isComplete(previous)) return base-1; }
 return base;
}
export async function leagueSchedules(client,league,meta,selectedWeek) {
 const active=await activeWeek(client,league,meta);const weeks=[...new Set([...Array(active-league.startWeek+1)].map((_,i)=>league.startWeek+i).concat(selectedWeek))];
 const snapshots=await seasonWeeks(client,league.season,weeks);
 return {active,schedules:Object.fromEntries(snapshots.map(s=>[s.week,s.games])),snapshots};
}

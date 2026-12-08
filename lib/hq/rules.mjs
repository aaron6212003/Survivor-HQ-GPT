import { randomBytes, randomUUID } from 'node:crypto';
export const avatars = ['🏈','🛡️','🏆','⚡','🎯','🦅','🐅','⭐'];
export function fail(message) { throw new Error(message); }
export function label(value, field='Name', max=60) {
 if(typeof value!=='string'||value.trim().length<2||value.trim().length>max) fail(`${field} must contain 2–${max} characters.`);
 return value.trim();
}
export function integer(value,min,max,field) {
 if(!Number.isInteger(value)||value<min||value>max) fail(`${field} must be between ${min} and ${max}.`); return value;
}
export function settings(input) {
 if(!['survivor','pickem'].includes(input.format)) fail('Choose Survivor or Straight Pick’em.');
 const maxEntries=input.format==='survivor'?integer(input.maxEntries,1,100,'Maximum lives per member'):1;
 const entryFee=String(input.entryFee??'').trim();if(entryFee&&(!/^\d{1,5}(?:\.\d{1,2})?$/.test(entryFee))) fail('Enter a valid per-life amount.');
 const venmoLink=String(input.venmoLink??'').trim();if(venmoLink&&!/^https:\/\//i.test(venmoLink)) fail('Use a secure Venmo link beginning with https://.');
 const zelleContact=String(input.zelleContact??'').trim();if(zelleContact.length>120) fail('Zelle instructions must be 120 characters or fewer.');
 return {format:input.format,maxEntries,deadlineMode:input.format==='pickem'?'first-game':'per-game',tiebreaker:input.format==='pickem'?'monday-total':'shared',tiesLose:input.format==='survivor' ? input.tiesLose!==false : true,entryFee,venmoLink,zelleContact};
}
export function normalizeLeagueConfig(league) {
 if(!league?.config) return league;
 // Lock behavior is format-specific and is repaired for older saved leagues on every load.
 league.config.deadlineMode=league.config.format==='pickem'?'first-game':'per-game';
 return league;
}
export function createLeague(input,user,profile) {
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 const code=[...randomBytes(6)].map(b=>alphabet[b%alphabet.length]).join('');
 const league={id:randomUUID(),code,name:label(input.name,'League name'),season:integer(input.season,2025,2030,'Season'),startWeek:integer(input.startWeek,1,18,'Starting week'),ownerId:user.id,coOwnerIds:[],coOwnerOf:{},config:settings(input),members:[{userId:user.id,name:profile.display_name}],entries:[],picks:[],deadlines:{},archives:[],audit:[],archived:false};
 if(league.config.format==='pickem') addEntry(league,user,{name:profile.display_name});
 if(league.config.format==='survivor') {const count=integer(Number(input.entryCount??1),1,league.config.maxEntries,'Number of entries');for(let index=0;index<count;index++){const created=addEntry(league,user,{name:`Life ${index+1}`});created.joinedWeek=league.startWeek;created.activeFromWeek=league.startWeek;created.lifeState='active';}}
 return league;
}
export function addEntry(league,user,input) {
 if(league.entries.filter(e=>e.userId===user.id).length>=league.config.maxEntries) fail('You have reached this league’s entry limit.');
 const name=label(input.name,'Entry name',40);
 if(league.entries.some(e=>e.userId===user.id&&e.name.toLowerCase()===name.toLowerCase()))fail('You already have an entry with that name.');
 const entry={id:randomUUID(),userId:user.id,name,entryNumber:league.config.format==='survivor'?league.entries.filter(e=>e.userId===user.id).length+1:1};
 league.entries.push(entry);return entry;
}
export function liveGames(games) { return games.filter(g=>g.status!=='canceled'); }
export function mondayNightGame(games=[]) {
 const weekday=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'America/New_York'});
 return [...games].filter(game=>weekday.format(new Date(game.kickoff))==='Mon').sort((a,b)=>Date.parse(b.kickoff)-Date.parse(a.kickoff))[0]||null;
}
function tiebreakerKey(entryId,week) { return `${entryId}:${week}`; }
function tiebreakerStats(league,entry,schedules,activeWeek) {
 let distance=0,resolved=0;
 for(let week=Math.max(league.startWeek,entry.joinedWeek||league.startWeek);week<=activeWeek;week++) {
  const prediction=league.tiebreakers?.[tiebreakerKey(entry.id,week)];const game=mondayNightGame(schedules[week]||[]);
  if(Number.isInteger(prediction)&&game?.status==='final') {distance+=Math.abs(prediction-(Number(game.homeScore)+Number(game.awayScore)));resolved++;}
 }
 return {tiebreakerDistance:distance,tiebreakerResolved:resolved};
}
export function weekDeadline(league,week,games) {
 // Survivor locks team-by-team. Straight Pick’em locks the entire weekly card at the first kickoff.
 if(league.config.format!=='pickem') return Infinity;
 const firstKickoff=liveGames(games).map(game=>Date.parse(game.kickoff)).filter(Number.isFinite).sort((a,b)=>a-b)[0];
 return Number.isFinite(firstKickoff)?firstKickoff:Infinity;
}
export function gameLocked(league,week,game,games,now=Date.now()) {
 return !game || game.status!=='scheduled' || !Number.isFinite(Date.parse(game.kickoff)) || now>=Math.min(Date.parse(game.kickoff),weekDeadline(league,week,games));
}
export function tiebreakerLocked(league,week,games,now=Date.now()) {
 const firstKickoff=liveGames(games).map(game=>Date.parse(game.kickoff)).filter(Number.isFinite).sort((a,b)=>a-b)[0];
 return !Number.isFinite(firstKickoff)||now>=Math.min(firstKickoff,weekDeadline(league,week,games));
}
export function outcome(pick,game) {
 if(pick.week===1&&['win','loss'].includes(pick.historicalResult)) return pick.historicalResult;
 if(!game || !['final','canceled'].includes(game.status)) return 'pending';
 if(game.status==='canceled') return 'void';
 if(game.homeScore===game.awayScore) return 'tie';
 const chosen=String(pick.teamId); const home=String(game.home.id); const away=String(game.away.id);
 const winnerCode=game.winner===home?String(game.home.code):game.winner===away?String(game.away.code):null;
 return game.winner===chosen||winnerCode===chosen?'win':'loss';
}
// ESPN event IDs are stable in normal use, but earlier app builds could save an
// ID with a different primitive type. A team appears in only one NFL game per
// week, so the team is a safe fallback when reconciling an older saved pick.
export function gameForPick(games=[],pick={}) {
 const savedId=String(pick.gameId??'');const teamId=String(pick.teamId??'');
 return games.find(game=>String(game.id)===savedId)
  ||games.find(game=>String(game.home?.id)===teamId||String(game.away?.id)===teamId||String(game.home?.code)===teamId||String(game.away?.code)===teamId)
  ||null;
}
export function standings(league,schedules,activeWeek) {
 return league.entries.map(entry=>{
  // Legacy reserve lives are now simply alive. They begin in the current week
  // so historical missed picks do not eliminate them on conversion.
  const activeFromWeek=Math.max(league.startWeek,entry.lifeState==='not_started'?activeWeek:Number(entry.activeFromWeek)||entry.joinedWeek||league.startWeek);
  let wins=0,losses=0,ties=0,points=0,eliminatedWeek=null;
  // Do not coerce null to 0: an empty revival field must never revive a life.
  const reviveFromWeek=Number.isInteger(entry.reviveFromWeek)?entry.reviveFromWeek:null;
  const manualEliminatedWeek=Number.isInteger(entry.manualEliminatedWeek)?entry.manualEliminatedWeek:null;
  for(let week=activeFromWeek;week<=activeWeek;week++) {
   if(Number.isInteger(manualEliminatedWeek)&&week===manualEliminatedWeek) eliminatedWeek=week;
   if(eliminatedWeek) {
    // A commissioner revival applies only to the elimination that happened
    // before that revival week. A later loss must eliminate the life again.
    if(Number.isInteger(reviveFromWeek)&&eliminatedWeek<reviveFromWeek&&week>=reviveFromWeek) eliminatedWeek=null;
    else continue;
   }
   const games=schedules[week]||[];const picks=league.picks.filter(p=>p.entryId===entry.id&&p.week===week);
   for(const p of picks) {
    const result=outcome(p,gameForPick(games,p));
    if(result==='win'){wins++;points++;}
    if(result==='loss') losses++;
    if(result==='tie') ties++;
    if(league.config.format==='survivor'&&(result==='loss'||(result==='tie'&&league.config.tiesLose))) eliminatedWeek=week;
   }
   const relevant=liveGames(games);
   const complete=games.length>0&&games.every(g=>['final','canceled'].includes(g.status));
   const required=Math.min(1,relevant.length);
   // A canceled selection is void and satisfies its slot. No retroactive substitute is required.
   if(league.config.format==='survivor'&&complete&&relevant.length&&picks.length<required) eliminatedWeek=week;
  }
  const lifeStatus=league.config.format==='survivor'?(eliminatedWeek?'eliminated':'active'):undefined;
  return {...entry,wins,losses,ties,points,eliminatedWeek,alive:!eliminatedWeek,lifeStatus,...(league.config.format==='pickem'?tiebreakerStats(league,entry,schedules,activeWeek):{})};
 }).sort((a,b)=>league.config.format==='survivor' ? Number(b.alive)-Number(a.alive)||(b.eliminatedWeek||99)-(a.eliminatedWeek||99)||b.wins-a.wins : b.points-a.points||((b.tiebreakerResolved||0)&&(a.tiebreakerResolved||0)?a.tiebreakerDistance-b.tiebreakerDistance:0)||b.wins-a.wins);
}
export function savePicks(league,input,user,schedules,activeWeek,now=Date.now()) {
 const entry=league.entries.find(e=>e.id===input.entryId);
 const managedOwnerId=league.ownerId===user.id?user.id:(league.coOwnerOf||{})[user.id]||((league.coOwnerIds||[]).includes(user.id)?league.ownerId:user.id);
 if(!entry||entry.userId!==managedOwnerId) fail('You can only change entries you manage.');
 if(input.week!==activeWeek) fail('Only the active week is open for picks.');
 const games=schedules[input.week]||[];
 if(!games.length) fail('The NFL schedule is unavailable. Please retry later.');
 const standing=standings(league,schedules,activeWeek).find(e=>e.id===entry.id);
 if(league.config.format==='survivor'&&!standing.alive) fail('This Survivor entry has been eliminated.');
 if(!Array.isArray(input.picks)||input.picks.length>games.length) fail('Invalid picks.');
 const old=league.picks.filter(p=>p.entryId===entry.id&&p.week===input.week);
 const proposed=input.picks.map(p=>({entryId:entry.id,week:input.week,gameId:String(p.gameId),teamId:String(p.teamId),confidence:1,updatedAt:new Date(now).toISOString()}));
 const monday=league.config.format==='pickem'?mondayNightGame(games):null;
 const tiebreakerPrediction=input.tiebreakerPrediction===undefined||input.tiebreakerPrediction===''?undefined:Number(input.tiebreakerPrediction);
 const key=tiebreakerKey(entry.id,input.week);const priorPrediction=league.tiebreakers?.[key];
 if(monday) {
  const value=tiebreakerPrediction===undefined?priorPrediction:tiebreakerPrediction;
  if(!Number.isInteger(value)||value<0||value>150) fail('Enter a whole-number total from 0 to 150 for Monday Night Football.');
  if(tiebreakerLocked(league,input.week,games,now)&&value!==priorPrediction) fail('The Monday Night tiebreaker is locked once the week begins.');
  league.tiebreakers={...(league.tiebreakers||{}),[key]:value};
 }
 if(new Set(proposed.map(p=>p.gameId)).size!==proposed.length) fail('Choose only one winner per game.');
 if(league.config.format==='survivor') {
  const required=1;
  if(proposed.length!==required) fail('Choose exactly one Survivor team.');
  for(const p of proposed) if(league.picks.some(other=>other.entryId===entry.id&&other.week!==input.week&&other.teamId===p.teamId&&outcome(other,gameForPick(schedules[other.week]||[],other))!=='void')) fail('This life already used that team in another week.');
 } else {
  const lockedSaved=old.filter(p=>gameLocked(league,input.week,games.find(g=>g.id===p.gameId),games,now)).length;
  const selectable=games.filter(game=>!gameLocked(league,input.week,game,games,now)).length;
  if(proposed.length!==lockedSaved+selectable) fail('Choose a winner for every game that is still open before saving your Pick’em card.');
 }
 for(const p of old) {
  const game=games.find(g=>g.id===p.gameId);const replacement=proposed.find(q=>q.gameId===p.gameId);
  if(gameLocked(league,input.week,game,games,now)&&(!replacement||replacement.teamId!==p.teamId||replacement.confidence!==p.confidence)) fail('A locked pick cannot be changed or removed.');
 }
 for(const p of proposed) {
  const g=games.find(g=>g.id===p.gameId);const previous=old.find(q=>q.gameId===p.gameId);
  if(!g||![g.home.id,g.away.id].includes(p.teamId)) fail('Choose a team playing in this game.');
  const unchanged=previous&&previous.teamId===p.teamId&&previous.confidence===p.confidence;
  if(!unchanged&&gameLocked(league,input.week,g,games,now)) fail('The game or league deadline has passed. Refresh to see the current locks.');
 }
 league.picks=[...league.picks.filter(p=>p.entryId!==entry.id||p.week!==input.week),...proposed];
}
export function commissionerLatePick(league,input,schedules,activeWeek,now=Date.now()) {
 if(league.config.format!=='survivor') fail('Late-pick overrides are only available in Survivor leagues.');
 if(input.confirmation!=='LATE PICK') fail('Type LATE PICK to confirm this commissioner override.');
 const reason=label(String(input.reason||''),'Reason',140);
 const week=integer(Number(input.week),1,18,'Week');
 if(week!==activeWeek) fail('Late-pick overrides are only available for the active week.');
 const entry=league.entries.find(item=>item.id===String(input.entryId||''));
 if(!entry) fail('Choose a current Survivor life.');
 const games=schedules[week]||[];
 const game=games.find(item=>item.id===String(input.gameId||''));
 if(!game||game.status==='canceled') fail('Choose a scheduled game from the active week.');
 const teamId=String(input.teamId||'');
 if(![String(game.home.id),String(game.away.id)].includes(teamId)) fail('Choose one of the teams in the selected game.');
 const standing=standings(league,schedules,activeWeek).find(item=>item.id===entry.id);
 if(!standing?.alive) fail('This Survivor life has already been eliminated and cannot receive a late pick.');
 const reused=league.picks.some(pick=>pick.entryId===entry.id&&pick.week!==week&&pick.teamId===teamId&&outcome(pick,gameForPick(schedules[pick.week]||[],pick))!=='void');
 if(reused) fail('This life already used that team in another week.');
 league.picks=[...league.picks.filter(pick=>pick.entryId!==entry.id||pick.week!==week),{entryId:entry.id,week,gameId:game.id,teamId,confidence:1,updatedAt:new Date(now).toISOString(),commissionerOverride:true}];
 return {entry,game,teamId,reason,week};
}
export function manageLife(league,input,activeWeek) {
 if(league.config.format!=='survivor') fail('Life management is only available in Survivor leagues.');
 const entry=league.entries.find(item=>item.id===String(input.entryId||''));
 if(!entry) fail('Choose a Survivor life.');
 const action=String(input.lifeAction||'');
 const effectiveWeek=integer(Number(input.effectiveWeek),league.startWeek,18,'Effective week');
 if(action==='eliminate') {
  entry.lifeState='active';entry.activeFromWeek=entry.activeFromWeek||league.startWeek;entry.manualEliminatedWeek=effectiveWeek;entry.reviveFromWeek=null;
 } else if(action==='revive') {
  entry.lifeState='active';entry.activeFromWeek=entry.activeFromWeek||league.startWeek;entry.reviveFromWeek=effectiveWeek;
  if(Number(entry.manualEliminatedWeek)&&effectiveWeek<=Number(entry.manualEliminatedWeek)) entry.manualEliminatedWeek=null;
 } else fail('Choose whether this life is alive or eliminated.');
 return {entry,action,effectiveWeek};
}
export function commissionerBackfillPick(league,input,schedules,activeWeek,now=Date.now()) {
 if(league.config.format!=='survivor') fail('Historical corrections are only available in Survivor leagues.');
 const reason=label(String(input.reason||''),'Reason',140);
 const week=integer(Number(input.week),league.startWeek,activeWeek,'Week');
 const entry=league.entries.find(item=>item.id===String(input.entryId||''));
 if(!entry) fail('Choose a Survivor life.');
 const firstWeek=Math.max(league.startWeek,Number(entry.activeFromWeek)||entry.joinedWeek||league.startWeek);
 if(week<firstWeek) fail(`This life starts in Week ${firstWeek}.`);
 const games=schedules[week]||[];const game=games.find(item=>item.id===String(input.gameId||''));
 if(!game||game.status==='canceled') fail('Choose a valid matchup from that week.');
 const teamId=String(input.teamId||'');
 if(![String(game.home.id),String(game.away.id)].includes(teamId)) fail('Choose one of the teams in the selected matchup.');
 const reused=league.picks.some(pick=>pick.entryId===entry.id&&pick.week!==week&&pick.teamId===teamId&&outcome(pick,gameForPick(schedules[pick.week]||[],pick))!=='void');
 if(reused) fail('This life already used that team in another week.');
 league.picks=[...league.picks.filter(pick=>pick.entryId!==entry.id||pick.week!==week),{entryId:entry.id,week,gameId:game.id,teamId,confidence:1,updatedAt:new Date(now).toISOString(),commissionerOverride:true,backfilled:true}];
 return {entry,game,teamId,reason,week};
}
export function commissionerBackfillPicks(league,input,schedules,activeWeek,now=Date.now()) {
 const picks=Array.isArray(input.picks)?input.picks:[];
 if(!picks.length) fail('Choose at least one week to correct.');
 if(picks.length>18) fail('Too many historical corrections.');
 const weeks=new Set();const teams=new Set();
 for(const pick of picks) {
  const week=Number(pick.week);
  if(weeks.has(week)) fail('Choose only one team per week.');
  weeks.add(week);
  if(teams.has(String(pick.teamId))) fail('This life can use each team only once.');
  teams.add(String(pick.teamId));
 }
 // Remove all selected weeks first so commissioners can correct two weeks in one save.
 const original=league.picks;league.picks=league.picks.filter(pick=>pick.entryId!==String(input.entryId)||!weeks.has(Number(pick.week)));
 try { return picks.map(pick=>commissionerBackfillPick(league,{...pick,entryId:input.entryId,reason:input.reason||'Commissioner historical correction'},schedules,activeWeek,now)); }
 catch(error) {league.picks=original;throw error;}
}
export function viewLeague(league,user,schedules,activeWeek,selectedWeek,profileMap={},now=Date.now()) {
 const isCommissioner=league.ownerId===user.id;const coOwnerOf=(league.coOwnerOf||{})[user.id]||((league.coOwnerIds||[]).includes(user.id)?league.ownerId:null);const isCoOwner=!!coOwnerOf;
 const managedEntryIds=league.entries.filter(e=>e.userId===(isCommissioner?user.id:(coOwnerOf||user.id))).map(e=>e.id);
 const perUser=new Map();
 if(league.config.format==='survivor') for(const e of league.entries){const n=(perUser.get(e.userId)||0)+1;perUser.set(e.userId,n);e.name=`Life ${e.entryNumber||n}`;}
 const rows=standings(league,schedules,activeWeek).map(e=>({...e,playerName:profileMap[e.userId]?.display_name||league.members.find(m=>m.userId===e.userId)?.name||'Former member',avatar:profileMap[e.userId]?.avatar||'🏈'}));
 const visibleTiebreakers=Object.fromEntries(Object.entries(league.tiebreakers||{}).filter(([key])=>{
  const split=key.lastIndexOf(':');const entryId=key.slice(0,split);const week=Number(key.slice(split+1));
  if(managedEntryIds.includes(entryId)) return true;
  const game=mondayNightGame(schedules[week]||[]);
  return !!game&&gameLocked(league,week,game,schedules[week]||[],now);
 }));
 const picks=league.picks.filter(p=>{
  if(managedEntryIds.includes(p.entryId)) return true;
  const games=schedules[p.week]||[];const game=gameForPick(games,p);
  return !!game&&gameLocked(league,p.week,game,games,now);
 }).map(p=>{
  const game=gameForPick(schedules[p.week]||[],p);
  return {...p,team:game?(game.home.id===p.teamId?game.home:game.away):null,result:outcome(p,game)};
 });
 const historyGames=isCommissioner&&league.config.format==='survivor'?Object.fromEntries(Object.entries(schedules).filter(([week])=>Number(week)>=league.startWeek&&Number(week)<=activeWeek).map(([week,games])=>[week,games])):undefined;
 return {...league,tiebreakers:visibleTiebreakers,tiebreakerLocked:league.config.format==='pickem'&&tiebreakerLocked(league,selectedWeek,schedules[selectedWeek]||[],now),members:league.members.map(m=>({...m,name:profileMap[m.userId]?.display_name||m.name})),commissioner:profileMap[league.ownerId]?.display_name||league.members.find(m=>m.userId===league.ownerId)?.name||'Commissioner',coOwners:Object.entries(league.coOwnerOf||{}).map(([id,ownerId])=>({userId:id,name:profileMap[id]?.display_name||league.members.find(m=>m.userId===id)?.name||'Co-owner',ownerId})).concat((league.coOwnerIds||[]).filter(id=>!(league.coOwnerOf||{})[id]).map(id=>({userId:id,name:profileMap[id]?.display_name||league.members.find(m=>m.userId===id)?.name||'Co-owner',ownerId:league.ownerId}))),isCommissioner,isCoOwner,coOwnerOf,managedEntryIds,archives:league.archives.map(a=>({at:a.at,season:a.season,startWeek:a.startWeek,reason:a.reason,pickCount:a.picks.length})),entries:rows,picks,activeWeek,selectedWeek,games:(schedules[selectedWeek]||[]).map(g=>({...g,locked:gameLocked(league,selectedWeek,g,schedules[selectedWeek]||[],now)})),historyGames,submissions:league.entries.map(e=>({entryId:e.id,count:league.picks.filter(p=>p.entryId===e.id&&p.week===selectedWeek).length})),me:user.id};
}

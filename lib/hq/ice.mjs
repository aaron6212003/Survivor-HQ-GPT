import {randomInt,randomUUID} from 'node:crypto';
import {scoreboard,hockeyDate} from './nhl.mjs';
import {reserveLeagueCreationPurchase,releaseLeagueCreationPurchase} from '../appStoreServer.mjs';
import {ICE_FORMATS,iceWeekKey,nextIceWeekKey} from './iceFormat.mjs';

function settings(input,previous){
 const name=String(input.name??'').trim();
 if(name.length<2||name.length>40)throw Error('Enter a league name with 2–40 characters.');
 const points=input.points??1;
 const limit=input.limit??0;
 if(![1,2,3].includes(points)||![0,10,20,50,100].includes(limit))throw Error('Check league settings.');
 if(limit&&limit<(previous?.members.length??1))throw Error('Choose a limit that fits your current members.');
 if(previous&&Object.keys(previous.games).length&&points!==(previous.points??1))throw Error('Scoring locks after the first pick.');
 const format=String(input.format??previous?.format??'every-game');
 if(!Object.hasOwn(ICE_FORMATS,format))throw Error('Choose a valid NHL format.');
 const entryFee=String(input.entryFee??previous?.entryFee??'').trim();
 const venmoLink=String(input.venmoLink??previous?.venmoLink??'').trim();
 const zelleContact=String(input.zelleContact??previous?.zelleContact??'').trim();
 if(entryFee&&!/^\d{1,5}(?:\.\d{1,2})?$/.test(entryFee))throw Error('Enter a valid buy-in amount.');
 if(venmoLink&&!/^https:\/\//i.test(venmoLink))throw Error('Venmo link must begin with https://.');
 if(zelleContact.length>120)throw Error('Zelle details are too long.');
 return {name,points,limit,closed:input.closed===true,format,entryFee,venmoLink,zelleContact};
}

export function weekKey(date){
 return iceWeekKey(date);
}
export function activeFormat(state,today=hockeyDate()){
 return state.nextFormat&&iceWeekKey(today)>=state.nextFormat.effectiveWeek?state.nextFormat.format:state.format??'every-game';
}

export function pick(state,userId,board,id,team,now=Date.now()){
 const game=board.games.find(g=>g.id===id);
 if(!game||game.status!=='Scheduled'||game.start<=now)throw Error('This game is locked.');
 if(![game.away.code,game.home.code].includes(team))throw Error('Choose a team in this matchup.');
 const format=activeFormat(state,board.date);
 if(format==='saturday'&&new Date(board.date+'T12:00:00Z').getUTCDay()!==6)throw Error('This league only picks Saturday games.');
 const other=Object.entries(state.games).filter(([key,entry])=>String(key)!==String(id)&&entry.choices[userId]);
 if(format==='daily')for(const [key,entry] of other){
  if(entry.date===board.date){
   if(now>=Number(entry.start??0)&&entry.start)throw Error('Your pick for today is locked.');
   delete entry.choices[userId];
   if(!Object.keys(entry.choices).length&&!entry.winner)delete state.games[key];
  }
 }
 if(format==='weekly-five'&&other.filter(([,entry])=>weekKey(entry.date)===weekKey(board.date)).length>=5)throw Error('You have made all five picks this week.');
 const entry=state.games[id]??={choices:{}};
 if(entry.winner)throw Error('This game is final.');
 entry.date=board.date;
 entry.start=game.start;
 entry.matchup={away:game.away,home:game.home,venue:game.venue||''};
 entry.choices[userId]=team;
}

export function unpick(state,userId,board,id,now=Date.now()){
 const game=board.games.find(g=>g.id===id);
 if(!game||game.status!=='Scheduled'||game.start<=now)throw Error('This game is locked.');
 const entry=state.games[id];
 if(!entry?.choices?.[userId])throw Error('This pick is no longer saved.');
 if(entry.winner)throw Error('This game is final.');
 delete entry.choices[userId];
 if(!Object.keys(entry.choices).length)delete state.games[id];
}

export function settle(state,board){
 let changed=false;
 for(const game of board.games){
  const entry=state.games[game.id];
  if(!entry||entry.winner||!game.status.startsWith('Final'))continue;
  const {away,home}=game;
  if(away.score==null||home.score==null||away.score===home.score)continue;
  entry.winner=away.score>home.score?away.code:home.code;
  changed=true;
 }
 return changed;
}

export function view(state,uid){
 const picks={};
 const pickDates={};
 const pickDetails={};
 const ranks=state.members.filter(({userId})=>!state.pending?.[userId]).map(({userId,name})=>{
  let points=0,played=0;
  for(const [id,g] of Object.entries(state.games)){
   const team=g.choices[userId];
   if(!team)continue;
   if(userId===uid){picks[id]=team;pickDates[id]=g.date;pickDetails[id]={...g.matchup,date:g.date,start:g.start??null,winner:g.winner??null}}
   if(g.winner){played++;if(g.winner===team)points+=state.points??1}
  }
  return {name,points,played,me:userId===uid};
 }).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
 const today=hockeyDate();
 return {id:state.id,name:state.name,code:state.code,picks,pickDates,pickDetails,ranks,owner:state.ownerId===uid,points:state.points??1,limit:state.limit??0,closed:!!state.closed,locked:Object.keys(state.games).length>0,currentWeekPickCount:Object.values(state.games).filter(game=>game.date&&iceWeekKey(game.date)===iceWeekKey(today)).reduce((count,game)=>count+Object.keys(game.choices??{}).length,0),format:activeFormat(state,today),nextFormat:state.nextFormat?.effectiveWeek>iceWeekKey(today)?state.nextFormat:null,entryFee:state.entryFee??'',venmoLink:state.venmoLink??'',zelleContact:state.zelleContact??'',pending:!!state.pending?.[uid],requests:state.ownerId===uid?Object.entries(state.pending??{}).map(([userId,name])=>({userId,name})):[]};
}

export async function iceAction(db,user,profile,input){
 const uid=user.id,member=profile?{userId:uid,name:profile.display_name}:null;
 const leagues=()=>db.from('hq_leagues');
 if(input.action==='iceReady'){
  const {data,error}=await db.rpc('hq_ice_ready');
  if(error||data!==true)throw Error('NHL league creation is not available yet.');
  return {ready:true};
 }
 if(input.action==='iceList'){
  const {data,error}=await leagues().select('id,state').contains('member_ids',[uid]).eq('state->>sport','nhl').order('created_at',{ascending:false});
  if(error)throw Error('Cannot load hockey leagues.');
  return {leagues:data.filter(({state})=>!state.archived).map(({state})=>({id:state.id,name:state.name,count:state.members.length}))};
 }
 if(input.action==='icePreview'){
  const {data:row,error}=await leagues().select('state').eq('code',String(input.code||'').trim().toUpperCase()).maybeSingle();
  if(error||row?.state?.sport!=='nhl')throw Error('Check the NHL invite code.');
  const s=row.state;
  return {name:s.name,format:s.format??'every-game',entryFee:s.entryFee??'',venmoLink:s.venmoLink??'',zelleContact:s.zelleContact??'',closed:!!s.closed};
 }
 let id=input.leagueId;
 if(input.action==='iceCreate'){
  const options=settings(input);
  const transaction=String(input.transactionId||'');
  const claim=await reserveLeagueCreationPurchase(db,user,transaction);
  if(claim.existingLeagueId)id=claim.existingLeagueId;
  else {
   const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
   const code=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');
   const state={id:randomUUID(),code,...options,sport:'nhl',ownerId:uid,members:[member],games:{},entries:[],audit:[]};
   const {error}=await db.rpc('hq_create_ice',{tx:transaction,token:claim.reservation,owner_id:uid,league:state});
   if(error){
    await releaseLeagueCreationPurchase(db,transaction,claim.reservation);
    throw Error('Couldn’t save your league. Tap Finish creating league to try again.');
   }
   return view(state,uid);
  }
 }
 const join=input.action==='iceJoin';
 for(let attempt=0;attempt<4;attempt++){
  const {data:row,error}=await leagues().select('*').eq(join?'code':'id',join?String(input.code).trim().toUpperCase():id).maybeSingle();
  const s=row?.state;
  if(error||s?.sport!=='nhl'||s.archived)throw Error('Check your NHL league or invite code.');
  let changed=false;
  if(!s.members.some(m=>m.userId===uid)){
   if(!join)throw Error('Join this league first.');
   if(s.closed)throw Error('The commissioner closed registration.');
   if(s.limit&&s.members.length>=s.limit)throw Error('This league is full.');
   s.members.push(member);
   if(Number(s.entryFee)>0)(s.pending??={})[uid]=member.name;
   changed=true;
  }
  let delayed=false;
  if(input.action==='iceArchive'){
   if(s.ownerId!==uid)throw Error('Only the commissioner can delete this league.');
   if(input.confirmation!==s.name)throw Error('Enter the league name to confirm deletion.');
   s.archived=true;changed=true;
  }else if(input.action==='iceRename'){
   if(s.ownerId!==uid)throw Error('Only the commissioner can rename this league.');
   const name=String(input.name??'').trim();
   if(name.length<2||name.length>40)throw Error('Enter a league name with 2–40 characters.');
   s.name=name;changed=true;
  }else if(input.action==='iceSettings'){
   if(s.ownerId!==uid)throw Error('Only the commissioner can edit this league.');
   if(s.nextFormat&&s.nextFormat.effectiveWeek<=iceWeekKey(hockeyDate())){
    s.format=s.nextFormat.format;
    delete s.nextFormat;
   }
   const options=settings(input,s);
   const today=hockeyDate(),current=activeFormat(s,today),requested=options.format;
   const picksThisWeek=Object.values(s.games).some(game=>game.date&&iceWeekKey(game.date)===iceWeekKey(today)&&Object.keys(game.choices??{}).length>0);
   if(requested!==current&&picksThisWeek&&input.formatTiming==='next'){
    options.format=s.format??'every-game';
    s.nextFormat={format:requested,effectiveWeek:nextIceWeekKey(today)};
   }else if(requested!==current&&picksThisWeek){
    if(input.confirmReset!==true)throw Error('Confirm clearing this week’s NHL picks to change the format now.');
    for(const [gameId,game] of Object.entries(s.games))if(game.date&&iceWeekKey(game.date)===iceWeekKey(today))delete s.games[gameId];
    options.format=requested;
    delete s.nextFormat;
   }else{
    options.format=requested;
    delete s.nextFormat;
   }
   Object.assign(s,options);
   changed=true;
  }else if(input.action==='iceApprove'){
   if(s.ownerId!==uid)throw Error('Only the commissioner can activate players.');
   if(!s.pending?.[input.memberId])throw Error('This join request is no longer pending.');
   delete s.pending[input.memberId];changed=true;
  }else if(input.action==='icePick'||input.action==='iceUnpick'){
   if(s.pending?.[uid])throw Error('Your commissioner must activate your entry after payment.');
   const today=hockeyDate();
   if(input.date<today||weekKey(input.date)!==weekKey(today))throw Error('Only this week’s upcoming games are open for picks.');
   const board=await scoreboard(input.date);
   if(input.action==='iceUnpick')unpick(s,uid,board,input.gameId);
   else pick(s,uid,board,input.gameId,input.team);
   changed=true;
  }else if(input.action==='iceView'){
   const dates=[...new Set(Object.values(s.games).filter(g=>!g.winner&&g.date<=hockeyDate()).map(g=>g.date))];
   const results=await Promise.allSettled(dates.slice(-10).map(scoreboard));
   for(const result of results){
    if(result.status==='fulfilled')changed=settle(s,result.value)||changed;
    else delayed=true;
   }
   delayed ||= dates.length>10;
  }
  if(changed){
   const write=await leagues().update({state:s,member_ids:s.members.map(m=>m.userId),revision:row.revision+1}).eq('id',row.id).eq('revision',row.revision).select('id').maybeSingle();
   if(write.error)throw Error('Could not save. Please try again.');
   if(!write.data)continue;
  }
  return input.action==='iceArchive'?{archived:true}:{...view(s,uid),delayed};
 }
 throw Error('League changed. Please retry.');
}

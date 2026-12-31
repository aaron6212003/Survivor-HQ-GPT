import {iceAction} from './ice.mjs';
import {nhlTeamCodes} from '../nhlTeams.mjs';
import { createClient } from '@supabase/supabase-js';
import {avatars,label,integer,settings,fail,createLeague,addEntry,savePicks,commissionerLatePick,commissionerBackfillPick,commissionerBackfillPicks,manageLife,viewLeague,normalizeLeagueConfig,standings} from './rules.mjs';
import {currentNfl,nflWeek,seasonWeeks,leagueSchedules,activeWeek} from './espn.mjs';
import {checkLeagueCheckout,reserveLeagueCreationPurchase,completeLeagueCreationPurchase,releaseLeagueCreationPurchase} from '../appStoreServer.mjs';
const teamCodes=new Set(['ARI','ATL','BAL','BUF','CAR','CHI','CIN','CLE','DAL','DEN','DET','GB','HOU','IND','JAX','KC','LV','LAC','LAR','MIA','MIN','NE','NO','NYG','NYJ','PHI','PIT','SEA','SF','TB','TEN','WAS','WSH']);
export function adminClient() {
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key) fail('The app’s database connection is not configured.');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
export async function profileFor(client,user) {
 const {data,error}=await client.from('hq_profiles').select('*').eq('user_id',user.id).maybeSingle();
 if(error) fail('Profile storage is unavailable.');
 if(data) return {...data,favorite_nhl_team:data.favorite_nhl_team||(/^nhl:[A-Z]{3}$/.test(data.bio||'')?data.bio.slice(4):null)};
 const name=String(user.user_metadata?.full_name||'NFL Fan').trim().slice(0,40);
 const row={user_id:user.id,display_name:name.length>=2?name:'NFL Fan',avatar:'🏈',favorite_team:null,jersey_number:null,bio:null};
 const saved=await client.from('hq_profiles').upsert(row,{onConflict:'user_id',ignoreDuplicates:true});
 if(saved.error) fail('Your profile could not be created.');
 return (await client.from('hq_profiles').select('*').eq('user_id',user.id).single()).data||row;
}
async function memberLeagues(client,user,all=false) {
 const {data,error}=await client.from('hq_leagues').select('id,code,state').contains('member_ids',[user.id]).order('created_at',{ascending:false});
 if(error) fail('Your leagues could not be loaded.');
 return (data||[]).filter(r=>all||r.state.sport!=='nhl');
}
async function summary(client,row,user,meta) {
 const s=row.state;return {id:row.id,code:row.code,name:s.name,season:s.season,format:s.config.format,memberCount:s.members.length,entryCount:s.entries.filter(e=>e.userId===user.id).length,owner:s.ownerId===user.id,coOwner:!!((s.coOwnerOf||{})[user.id]||(s.coOwnerIds||[]).includes(user.id)),activeWeek:meta?await activeWeek(client,s,meta):null,archived:s.archived};
}
async function publicView(client,league,user,meta,week) {
 const [loaded,profiles]=await Promise.all([leagueSchedules(client,league,meta,week),
 client.from('hq_profiles').select('user_id,display_name,avatar').in('user_id',league.members.map(m=>m.userId))]);
 if(profiles.error) fail('Member profiles could not be loaded.');
 const map=Object.fromEntries((profiles.data||[]).map(p=>[p.user_id,p]));
 return {...viewLeague(league,user,loaded.schedules,loaded.active,week,map),updatedAt:loaded.snapshots.find(s=>s.week===week)?.updated_at,warnings:[...new Set(loaded.snapshots.filter(s=>s.warning).map(s=>`Week ${s.week}: ${s.warning}`))],feedStale:loaded.snapshots.some(s=>s.stale),meta};
}
export async function hqAction(client,user,input) {
 const action=input.action||'bootstrap';
 if(action==='bootstrap'){
  const [profile,rows,meta]=await Promise.all([profileFor(client,user),memberLeagues(client,user),currentNfl().catch(()=>null)]);
  const leagues=await Promise.all(rows.map(row=>summary(client,row,user,meta)));
  return {profile,user:{id:user.id,email:user.email},meta,leagues,...(!meta?{warning:'ESPN is unavailable. Your account and saved leagues are still accessible.'}:{})};
 }
 const profile=['create','join','iceCreate','iceJoin'].includes(action)?await profileFor(client,user):null;
 if(action==='profile') {
  const nhlLogo=/^https:\/\/assets\.nhle\.com\/logos\/nhl\/svg\/[A-Z]{3}_light\.svg$/.test(String(input.avatar||''));
  if(!avatars.includes(input.avatar)&&!String(input.avatar||'').startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/profile-photos/${user.id}/`)&&!/^https:\/\/a\.espncdn\.com\/i\/teamlogos\/nfl\/500\/[a-z]{2,3}\.png$/.test(String(input.avatar||''))&&!nhlLogo) fail('Choose an available avatar.');
  const favoriteTeam=input.favoriteTeam?String(input.favoriteTeam):null;
  if(favoriteTeam&&!teamCodes.has(favoriteTeam)) fail('Choose an NFL team.');
  const favoriteNhlTeam=input.favoriteNhlTeam?String(input.favoriteNhlTeam):null;
  if(favoriteNhlTeam&&!nhlTeamCodes.has(favoriteNhlTeam))fail('Choose an NHL team.');
  const row={user_id:user.id,display_name:label(input.displayName,'Display name',40),avatar:input.avatar,favorite_team:favoriteTeam,favorite_nhl_team:favoriteNhlTeam,jersey_number:null,bio:favoriteNhlTeam?`nhl:${favoriteNhlTeam}`:null,updated_at:new Date().toISOString()};
  const result=await client.from('hq_profiles').upsert(row);
  if(result.error){
   if(!/favorite_nhl_team/.test(result.error.message||''))fail('Your profile could not be saved.');
   const {favorite_nhl_team,...legacyRow}=row;
   const legacy=await client.from('hq_profiles').upsert(legacyRow);
   if(legacy.error)fail('Your profile could not be saved.');
  }
  return {profile:row};
 }
 if(action==='checkoutReady')return checkLeagueCheckout();
 if(action==='iceReady')checkLeagueCheckout();
 if(['iceReady','iceList','iceView','icePick','iceUnpick','iceSettings','iceRename','iceCreate','iceJoin','icePreview','iceApprove','iceArchive'].includes(action))return iceAction(client,user,profile,input);
 const meta=await currentNfl();
 if(action==='schedule') return {...await nflWeek(client,integer(input.season,2025,2030,'Season'),integer(input.week,1,18,'Week')),meta};
 if(action==='create') {
  const purchaseTransactionId=String(input.purchaseTransactionId||'').trim();
  if(!purchaseTransactionId) fail('Purchase league creation in the Pickem HQ iPhone app to continue.');
  let reservation=null;
  try {
   for(let attempt=0;attempt<5;attempt++) {
    const league=createLeague(input,user,profile);
    if(league.season!==meta.season) fail('Create your league for the current NFL season. Use season rollover for future seasons.');
    if(league.startWeek<meta.week) fail('Choose this week or a future week for a new league.');
    const opening=await nflWeek(client,league.season,league.startWeek);
    if(opening.stale||!opening.games.length) fail('A verified schedule is required before opening this league.');
    if(opening.games.some(g=>g.status!=='scheduled'||Date.parse(g.kickoff)<=Date.now())) fail('Games have started in this week. Start the league next week so everyone has the same opportunity.');
    reservation=await reserveLeagueCreationPurchase(client,user,purchaseTransactionId);
    if(reservation.existingLeagueId) {
     const existing=await client.from('hq_leagues').select('*').eq('id',reservation.existingLeagueId).maybeSingle();
     if(existing.data?.state.sport==='nhl') fail('Open your NHL league under NHL.');if(existing.data) return {league:await publicView(client,normalizeLeagueConfig(existing.data.state),user,meta,league.startWeek),alreadyCreated:true};
     fail('This purchase was already used. Please contact support if you cannot find your league.');
    }
    const result=await client.from('hq_leagues').insert({id:league.id,code:league.code,member_ids:[user.id],state:league,revision:1});
    if(!result.error) {
     await completeLeagueCreationPurchase(client,purchaseTransactionId,reservation.reservation,league.id);
     return {league:await publicView(client,league,user,meta,league.startWeek)};
    }
    await releaseLeagueCreationPurchase(client,purchaseTransactionId,reservation.reservation);reservation=null;
    if(result.error.code!=='23505') fail('The league could not be created.');
   } fail('Could not allocate an invite code. Please retry.');
  } catch(error) {
   if(reservation?.reservation) await releaseLeagueCreationPurchase(client,purchaseTransactionId,reservation.reservation);
   throw error;
  }
 }
 if(action==='deleteAccount') {
  if(input.confirmation!=='DELETE MY ACCOUNT') fail('Type DELETE MY ACCOUNT to confirm.');
  const leagues=await memberLeagues(client,user,true);
  if(leagues.some(r=>r.state.sport!=='nhl'&&r.state.ownerId===user.id&&r.state.members.length>1)) fail('Transfer commissioner ownership in your leagues before deleting your account.');
  for(const row of leagues) {
   let done=false;
   for(let i=0;i<5;i++) {
    const fresh=await client.from('hq_leagues').select('*').eq('id',row.id).single();if(fresh.error) fail('Could not update league membership. Account has not been deleted.');
    const s=fresh.data.state;
    if(s.sport==='nhl'){
     for(const game of Object.values(s.games))delete game.choices[user.id];
     if(s.ownerId===user.id&&s.members.length>1)s.ownerId=s.members.find(m=>m.userId!==user.id).userId;
    }
    if(s.ownerId===user.id&&s.members.length>1) fail('Transfer commissioner ownership before deleting your account.');
    s.members=s.members.filter(m=>m.userId!==user.id);s.entries=s.entries.map(e=>e.userId===user.id?{...e,userId:null,name:'Deleted player'}:e);
    for(const a of s.archives||[]) {a.members=(a.members||[]).filter(m=>m.userId!==user.id);a.entries=(a.entries||[]).map(e=>e.userId===user.id?{...e,userId:null,name:'Deleted player'}:e);}
    if(s.ownerId===user.id) {s.ownerId=null;s.archived=true;}
    s.audit=s.audit.map(a=>a.actor===user.id?{...a,actor:null}:a);
    const write=await client.from('hq_leagues').update({state:s,member_ids:s.members.map(m=>m.userId),revision:fresh.data.revision+1}).eq('id',row.id).eq('revision',fresh.data.revision).select('id').maybeSingle();
    if(write.error) fail('Could not update league membership. Account has not been deleted.');if(write.data){done=true;break;}
   } if(!done) fail('League membership changed. Retry account deletion.');
  }
  const deleted=await client.auth.admin.deleteUser(user.id);if(deleted.error) fail('Account deletion could not finish. Please retry.');return {deleted:true};
 }
 for(let attempt=0;attempt<5;attempt++) {
  let query=client.from('hq_leagues').select('*');
  if(action==='join'||action==='joinPreview') query=query.eq('code',String(input.code||'').trim().toUpperCase());else query=query.eq('id',String(input.leagueId||''));
  const {data:row,error}=await query.maybeSingle();if(error||!row) fail('League not found. Check your invite code or league link.');
  if(row.state.sport==='nhl')fail('Switch to NHL to open this league.');
  const league=normalizeLeagueConfig(structuredClone(row.state));
  if(league.archived) fail('This league is archived.');
  if(!['join','joinPreview'].includes(action)&&!league.members.some(m=>m.userId===user.id)) fail('Join this league before viewing it.');
  const week=integer(input.week??await activeWeek(client,league,meta),1,18,'Week');
  if(action==='joinPreview') return {league:{id:league.id,name:league.name,season:league.season,startWeek:league.startWeek,format:league.config.format,maxEntries:league.config.maxEntries,entryFee:league.config.entryFee||'',venmoLink:league.config.venmoLink||'',zelleContact:league.config.zelleContact||'',commissioner:league.members.find(m=>m.userId===league.ownerId)?.name||'Commissioner',memberCount:league.members.length,members:league.members.map(m=>({userId:m.userId,name:m.name}))}};
  if(action==='view') return {league:await publicView(client,league,user,meta,week)};
  if(action==='matrix') {
   const snapshots=await seasonWeeks(client,league.season,Array.from({length:18},(_,i)=>i+1));
   const schedules=Object.fromEntries(snapshots.map(s=>[s.week,s.games])); const active=await activeWeek(client,league,meta);
   const managedId=league.ownerId===user.id?user.id:((league.coOwnerOf||{})[user.id]||user.id);
   const managed=league.entries.filter(e=>e.userId===managedId); const standingById=new Map(standings(league,schedules,active).map(item=>[item.id,item]));
   const entries=managed.map(entry=>({...entry,...standingById.get(entry.id)})).filter(entry=>entry.alive);
   const plans=Object.fromEntries(entries.map(entry=>[entry.id,league.matrixPlans?.[`${user.id}:${entry.id}`]||{}]));
   return {leagueId:league.id,activeWeek:active,lives:{alive:entries.length,total:managed.length},entries:entries.map(e=>({id:e.id,name:e.name,entryNumber:e.entryNumber,alive:e.alive})),schedules,picks:league.picks,plans};
  }
  if(action==='saveMatrixPlans') {
   const managedId=league.ownerId===user.id?user.id:((league.coOwnerOf||{})[user.id]||user.id);
   const entry=league.entries.find(item=>item.id===input.entryId&&item.userId===managedId);
   if(!entry) fail('Choose one of your active Survivor entries.');
   if(!input.plans||typeof input.plans!=='object'||Array.isArray(input.plans)) fail('Invalid Matrix plans.');
   const plans={};
   for(const [week,team] of Object.entries(input.plans)) {
    const number=Number(week);const code=String(team);
    if(!Number.isInteger(number)||number<1||number>18||!teamCodes.has(code)) fail('Invalid Matrix plan.');
    plans[number]=code;
   }
   if(new Set(Object.values(plans)).size!==Object.keys(plans).length) fail('Plan each team only once.');
   league.matrixPlans={...(league.matrixPlans||{}),[`${user.id}:${entry.id}`]:plans};
  } else if(action==='archive') {
   const archive=league.archives[integer(input.index,0,league.archives.length-1,'Archive')];
   const safe={...archive,picks:archive.picks.filter(p=>archive.entries.some(e=>e.id===p.entryId&&e.userId===user.id))};
   return {archive:safe};
  }
  if(['settings','payment','paymentDetails','deadline','reset','rollover','setLives','commissionerLatePick','commissionerBackfillPick','commissionerBackfillPicks','manageLife'].includes(action)&&league.ownerId!==user.id) fail('Only the commissioner can change league settings.');
  if(action==='paymentDetails') {
   const payment=settings({...league.config,...input});
   league.config={...league.config,entryFee:payment.entryFee,venmoLink:payment.venmoLink,zelleContact:payment.zelleContact};
   league.audit.push({action:'Payment details updated',actor:user.id,at:new Date().toISOString()});
   const write=await client.from('hq_leagues').update({state:league,member_ids:league.members.map(member=>member.userId),revision:row.revision+1}).eq('id',league.id).eq('revision',row.revision).select('id').maybeSingle();
   if(write.error) fail('Payment details could not be saved. Please retry.');
   if(write.data) return {paymentDetails:{entryFee:payment.entryFee,venmoLink:payment.venmoLink,zelleContact:payment.zelleContact}};
   fail('The league changed while saving. Please retry.');
  }
  const loaded=await leagueSchedules(client,league,meta,week);
  const opening=await nflWeek(client,league.season,league.startWeek);
  const started=opening.stale||opening.games.some(g=>g.status!=='scheduled'||Date.parse(g.kickoff)<=Date.now());
  if(action==='join') {
   if(league.members.some(m=>m.userId===user.id)) return {league:await publicView(client,league,user,meta,week)};
   const coOwnerOfId=String(input.coOwnerOfId||'').trim();
   if(coOwnerOfId&&league.config.format!=='survivor') fail('Co-ownership is only available in Survivor leagues.');
   if(coOwnerOfId&&!league.members.some(m=>m.userId===coOwnerOfId)) fail('Choose a current league member to co-own.');
   if(started&&!coOwnerOfId) fail('This league has started. Join as a Survivor co-owner, or ask the commissioner about a future league.');
   league.members.push({userId:user.id,name:profile.display_name});
   if(coOwnerOfId){league.coOwnerOf={...(league.coOwnerOf||{}),[user.id]:coOwnerOfId};if(coOwnerOfId===league.ownerId)league.coOwnerIds=[...(league.coOwnerIds||[]),user.id];}
   else if(league.config.format==='pickem') {const created=addEntry(league,user,{name:profile.display_name});created.joinedWeek=league.startWeek;}
   else {const count=integer(Number(input.entryCount??1),1,league.config.maxEntries,'Number of entries');const member=league.members.find(item=>item.userId===user.id);member.pending=true;member.requestedLives=count;member.requestedAt=new Date().toISOString();league.audit.push({action:'Join request',actor:user.id,at:new Date().toISOString(),detail:`Requested ${count} ${count===1?'life':'lives'}`});}
  } else if(action==='payment') {
   if(league.config.format!=='survivor') fail('Payment tracking is only used in Survivor leagues.');
   const memberId=String(input.memberId||'');
   if(!league.members.some(member=>member.userId===memberId)) fail('Choose a current league member.');
   const status=String(input.status||'');if(!['paid','unpaid'].includes(status)) fail('Choose paid or unpaid.');
   const amount=String(input.amount||'').trim();if(amount&&(!/^\d{1,5}(?:\.\d{1,2})?$/.test(amount))) fail('Enter a valid amount, such as 25 or 25.00.');
   const note=String(input.note||'').trim();if(note.length>100) fail('Payment note must be 100 characters or fewer.');
   league.payments={...(league.payments||{}),[memberId]:{status,amount,note,updatedAt:new Date().toISOString()}};
  } else if(action==='setLives') {
   if(league.config.format!=='survivor') fail('Lives are only used in Survivor leagues.');
   const memberId=String(input.memberId||'');
   if(!league.members.some(member=>member.userId===memberId)) fail('Choose a current league member.');
   const count=integer(Number(input.count),0,league.config.maxEntries,'Number of lives');
   const member=league.members.find(item=>item.userId===memberId);
   const current=league.entries.filter(entry=>entry.userId===memberId).sort((a,b)=>(a.entryNumber||0)-(b.entryNumber||0));
   const removed=current.slice(count);
   if(removed.some(entry=>league.picks.some(pick=>pick.entryId===entry.id))) fail('A life with saved picks cannot be removed. Keep it in the league and use the life status or backfill tools instead.');
   if(current.length>count) league.entries=league.entries.filter(entry=>entry.userId!==memberId||current.slice(0,count).some(keep=>keep.id===entry.id));
   if(current.length<count) {
    const member=league.members.find(item=>item.userId===memberId);
    for(let index=current.length;index<count;index++) {const created=addEntry(league,{id:memberId},{name:`Life ${index+1}`});created.joinedWeek=started||league.picks.length?loaded.active:league.startWeek;created.lifeState='active';created.activeFromWeek=created.joinedWeek;}
   }
   const lives=league.entries.filter(entry=>entry.userId===memberId).sort((a,b)=>(a.entryNumber||0)-(b.entryNumber||0));
   lives.forEach((entry,index)=>{entry.entryNumber=index+1;entry.name=`Life ${index+1}`;if(!entry.joinedWeek)entry.joinedWeek=league.startWeek;});
   if(member){member.pending=false;delete member.requestedLives;delete member.requestedAt;}
  } else if(action==='renameEntry') {
   const entry=league.entries.find(e=>e.id===input.entryId&&e.userId===user.id);if(!entry) fail('Choose one of your entries.');entry.name=label(input.name,'Entry name',40);
  } else if(action==='savePicks') {
   if(loaded.snapshots.some(s=>s.stale)) fail('The NFL feed is unavailable. Picks will reopen when the schedule is verified.');
   savePicks(league,input,user,loaded.schedules,loaded.active);
  } else if(action==='commissionerLatePick') {
   if(loaded.snapshots.some(s=>s.stale)) fail('The NFL feed is unavailable. Try again once the schedule reconnects.');
   const override=commissionerLatePick(league,{...input,week},loaded.schedules,loaded.active);
   const chosen=override.game.home.id===override.teamId?override.game.home:override.game.away;
   league.audit.push({action:'Late-pick override',actor:user.id,at:new Date().toISOString(),detail:`${override.entry.name} · W${override.week} · ${chosen.code} · ${override.reason}`});
  } else if(action==='manageLife') {
   const managed=manageLife(league,input,loaded.active);
   const names={eliminate:'Marked eliminated',revive:'Marked alive'};
   league.audit.push({action:'Life management',actor:user.id,at:new Date().toISOString(),detail:`${managed.entry.name} · ${names[managed.action]||managed.action} in W${managed.effectiveWeek}`});
  } else if(action==='commissionerBackfillPick') {
   const override=commissionerBackfillPick(league,input,loaded.schedules,loaded.active);
   const chosen=override.game.home.id===override.teamId?override.game.home:override.game.away;
   league.audit.push({action:'Historical pick correction',actor:user.id,at:new Date().toISOString(),detail:`${override.entry.name} · W${override.week} · ${chosen.code} · ${override.reason}`});
  } else if(action==='commissionerBackfillPicks') {
   const overrides=commissionerBackfillPicks(league,input,loaded.schedules,loaded.active);
   league.audit.push({action:'Historical pick corrections',actor:user.id,at:new Date().toISOString(),detail:`${overrides[0].entry.name} · ${overrides.map(override=>`W${override.week} ${override.game.home.id===override.teamId?override.game.home.code:override.game.away.code}`).join(', ')}`});
  } else if(action==='settings') {
   const config=settings(input);
   if(config.format!==league.config.format) fail('A league’s format is fixed. Create another league for a different format.');
   const prior={...league.config};delete prior.buyIn;delete prior.maxEntries;delete prior.doublePickWeeks;delete prior.entryFee;delete prior.venmoLink;delete prior.zelleContact;prior.deadlineMode=league.config.format==='pickem'?'first-game':'per-game';
   const fixed={...config};delete fixed.maxEntries;delete fixed.entryFee;delete fixed.venmoLink;delete fixed.zelleContact;
   if((started||league.picks.length)&&JSON.stringify(fixed)!==JSON.stringify(prior)) fail('Competition rules are fixed once picks are submitted or the league starts.');
   if(league.members.some(m=>league.entries.filter(e=>e.userId===m.userId).length>config.maxEntries)) fail('The entry limit cannot be lower than a member’s current entries.');
   league.name=label(input.name,'League name');league.config=config;
  } else if(action==='deadline') {
   fail(league.config.format==='pickem'?'Straight Pick’em locks every game at the week’s first kickoff.':'Survivor locks each game at its own kickoff.');
  } else if(action==='transfer') {
   fail('The commissioner is always the person who created this league. Add co-owners instead.');
  } else if(action==='reset'||action==='rollover') {
   if(input.confirmation!==league.name) fail('Type the league name exactly to confirm.');
   const season=action==='rollover'?integer(input.season,league.season+1,2030,'New season'):league.season;
   const startWeek=integer(input.startWeek,1,18,'Starting week');
   if(season<meta.season||(season===meta.season&&startWeek<meta.week)) fail('Choose the current or a future NFL week.');
   const schedule=await nflWeek(client,season,startWeek);
   if(schedule.stale||!schedule.games.length||schedule.games.some(g=>g.status!=='scheduled'||Date.parse(g.kickoff)<=Date.now())) fail('Choose an unstarted week with a verified schedule.');
   league.archives.push({reason:action,at:new Date().toISOString(),season:league.season,startWeek:league.startWeek,picks:league.picks,entries:league.entries,members:league.members,config:league.config});
   league.picks=[];league.deadlines={};league.season=season;league.startWeek=startWeek;
  } else fail('Unknown league action.');
  if(!['saveMatrixPlans','commissionerLatePick','commissionerBackfillPick','commissionerBackfillPicks','manageLife'].includes(action)) league.audit.push({action,actor:user.id,at:new Date().toISOString()});
  const write=await client.from('hq_leagues').update({state:league,member_ids:league.members.map(m=>m.userId),revision:row.revision+1}).eq('id',league.id).eq('revision',row.revision).select('id').maybeSingle();
  if(write.error) fail('Your change could not be saved.');
  if(write.data) return action==='saveMatrixPlans'?{plans:league.matrixPlans?.[`${user.id}:${input.entryId}`]||{}}:{league:await publicView(client,league,user,meta,action==='reset'||action==='rollover'?league.startWeek:week)};
 }
 fail('The league changed while saving. Please retry.');
}

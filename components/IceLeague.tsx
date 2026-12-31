'use client';
import AppLoader from './AppLoader';
import {ChevronRight} from 'lucide-react';
import {useEffect,useState,useRef} from 'react';
import {hq} from '@/lib/hq/client';
import {buyLeagueCreation,finishLeagueCreation,unfinishedLeagueCreations} from '@/lib/leaguePurchases';
import {useAccount} from './AccountProvider';
import HockeyBoard from './HockeyBoard';
import {ICE_FORMATS,iceFormat,iceWeekKey} from '@/lib/hq/iceFormat.mjs';
import {hockeyDate} from '@/lib/hq/nhl.mjs';
import {isNativeApp} from '@/lib/supabaseClient';
import {iceRemindersEnabled,setIceRemindersEnabled,syncIceReminders} from '@/lib/iceReminders';
import s from './SportHome.module.css';

type Summary={id:string;name:string;count:number};
type League={owner?:boolean;points?:number;limit?:number;closed?:boolean;locked?:boolean;currentWeekPickCount?:number;pending?:boolean;requests?:{userId:string;name:string}[];format?:string;nextFormat?:{format:string;effectiveWeek:string}|null;entryFee?:string;venmoLink?:string;zelleContact?:string;id:string;name:string;code:string;picks:Record<number,string>;pickDates?:Record<number,string>;pickDetails?:Record<number,{away?:{code:string;name:string;logo:string};home?:{code:string;name:string;logo:string};venue?:string;date:string;start?:number|null;winner?:string|null}>;delayed?:boolean;ranks:{name:string;points:number;played:number;me:boolean}[]};
export default function IceLeague({tab,go,preview=false}:{preview?:boolean;tab:string;go:(tab:string)=>void}){
 const {session}=useAccount();
 const [sample,setSample]=useState<Record<number,string>>({});
 const [list,setList]=useState<Summary[]>();
 const [league,setLeague]=useState<League>();
 const [form,setForm]=useState('');
 const [value,setValue]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [points,setPoints]=useState(1);
 const [limit,setLimit]=useState(0);
 const [closed,setClosed]=useState(false);
 const [format,setFormat]=useState('every-game');
 const [formatTiming,setFormatTiming]=useState('now');
 const [confirmReset,setConfirmReset]=useState(false);
 const [deleteName,setDeleteName]=useState('');
 const [entryFee,setEntryFee]=useState('');
 const [venmoLink,setVenmoLink]=useState('');
 const [zelleContact,setZelleContact]=useState('');
 const [notice,setNotice]=useState('');
 const running=useRef(false);
 const [checkout,setCheckout]=useState('');
 const [inviteOpen,setInviteOpen]=useState(false);
 const [remindersOn,setRemindersOn]=useState(false);
 const [reminderMessage,setReminderMessage]=useState('');
 const [joinDetails,setJoinDetails]=useState<{name:string;format:string;entryFee:string;venmoLink:string;zelleContact:string;closed:boolean}>();
 function rules(locked=false){
   return <>
     <label>Pick format<select value={format} onChange={e=>setFormat(e.target.value)}>{Object.entries(ICE_FORMATS).map(([key,item])=><option key={key} value={key}>{item.label}</option>)}</select></label>
     <p>{iceFormat(format).rule}</p>
     {locked&&<p>Scoring stays the same when you change the pick format.</p>}
     <label>Points per correct pick<select disabled={locked} value={points} onChange={e=>setPoints(Number(e.target.value))}>
       {[1,2,3].map(n=><option key={n} value={n}>{n}</option>)}
     </select></label>
     <p>{locked?'Scoring locked after the first pick.':'Scoring locks after the first pick.'}</p>
     <label>Player limit<select value={limit} onChange={e=>setLimit(Number(e.target.value))}>
       {[0,10,20,50,100].map(n=><option key={n} value={n}>{n||'Unlimited'}</option>)}
     </select></label>
     <label>Registration<select value={closed?'closed':'open'} onChange={e=>setClosed(e.target.value==='closed')}>
       <option value="open">Invite code</option><option value="closed">Closed</option>
     </select></label>
     <label>Buy-in per player (optional)<input inputMode="decimal" placeholder="0.00" value={entryFee} onChange={e=>setEntryFee(e.target.value)}/></label>
     <label>Venmo payment link (optional)<input type="url" placeholder="https://venmo.com/..." value={venmoLink} onChange={e=>setVenmoLink(e.target.value)}/></label>
     <label>Zelle instructions (optional)<input maxLength={120} placeholder="Email or phone number" value={zelleContact} onChange={e=>setZelleContact(e.target.value)}/></label>
     <p>Players pay the commissioner directly. Joining is free in the app.</p>
   </>
 }
 const seq=useRef(0);
 useEffect(()=>{
  if(preview){setList([{id:'preview',name:'Frozen Fridays',count:3}]);return}
  let active=true;
  hq({action:'iceList'}).then(r=>{if(active)setList(r.leagues)}).catch(e=>{if(active)setError(e.message)});
  return ()=>{active=false};
 },[league?.id,tab]);
 useEffect(()=>{
  if(preview){
   if(tab!=='Leagues')setLeague({id:'preview',name:'Frozen Fridays',code:'DEMO',picks:sample,ranks:[
    {name:'Ice Crew',points:14,played:19,me:false},{name:'You',points:12,played:19,me:true},{name:'Puck Club',points:9,played:18,me:false}
   ]});
   return;
  }
  if(!league)return;
  const interval=setInterval(async()=>{
   if(document.hidden||busy)return;
   const stamp=++seq.current;
   try{
    const data=await hq({action:'iceView',leagueId:league.id});
    if(seq.current===stamp)setLeague(data);
   }catch{if(seq.current===stamp)setError('Standings may be delayed.')}
  },30000);
  return ()=>{clearInterval(interval);seq.current++};
 },[tab,league?.id,busy,sample,preview]);
 useEffect(()=>{if(!isNativeApp||!league?.id||preview)return;setRemindersOn(iceRemindersEnabled(league.id));if(iceRemindersEnabled(league.id))void syncIceReminders(league).catch(()=>setReminderMessage('Could not refresh reminders. Open this league again to retry.'));},[league?.id,league?.format,JSON.stringify(league?.pickDates),preview]);
 async function toggleReminders(){if(!league)return;try{setReminderMessage('');const next=!remindersOn;if(next){const {LocalNotifications}=await import('@capacitor/local-notifications');if((await LocalNotifications.requestPermissions()).display!=='granted')throw Error('Allow notifications in iPhone Settings first.');}setIceRemindersEnabled(league.id,next);setRemindersOn(next);const count=await syncIceReminders(league);setReminderMessage(next?count?`${count} NHL pick reminders scheduled for this week.`:'Reminders are on. New games will schedule when you reopen the league.':'NHL pick reminders are off.');}catch(error){setReminderMessage(error instanceof Error?error.message:'Could not update reminders.')}}
 async function run(action:string,input:Record<string,unknown>={}){
  if(preview){go('Picks');return true}
  if(running.current)return 'Please wait for the current pick to save.';
  running.current=true;setNotice('');
  seq.current++;setBusy(true);setError('');
  try{
   let transactionId:string|undefined;

   if(action==='iceCreate'){
    if(!session||value.trim().length<2)throw Error('Enter your league name.');
    await hq({action:'iceReady'});
    transactionId=checkout;
    if(!transactionId){
      const transactions=await unfinishedLeagueCreations();
      transactionId=transactions[0]?.transactionId;
    }
    if(!transactionId){
      const purchase=await buyLeagueCreation(session.user.id);
      transactionId=purchase.transactionId;
    }
    if(!transactionId)throw Error('Apple did not return a transaction ID.');
    setCheckout(transactionId);
    input={name:value.trim(),points,limit,closed,format,entryFee,venmoLink,zelleContact};
    setNotice('Creating your league…');
   }
   const submit=()=>hq({action,leagueId:league?.id,...input,transactionId});
   let data;
   try{
     data=await submit();
   }catch(reason){
     // Apple can take a moment to index a new sandbox transaction.
     if(!transactionId||!(reason instanceof Error)||!reason.message.includes('Apple could not find this purchase'))throw reason;
     await new Promise(resolve=>setTimeout(resolve,1500));
     data=await submit();
   }
   if(action==='iceArchive'){setLeague(undefined);setList(old=>old?.filter(item=>item.id!==league?.id));setForm('');go('Leagues');setNotice('League removed from your list.');return true;}
   setLeague(data);setForm('');setError('');
   if(action==='iceSettings')setNotice(data.nextFormat?`${iceFormat(data.nextFormat.format).label} starts Monday, ${new Date(data.nextFormat.effectiveWeek+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})}.`:`Rules updated: ${iceFormat(data.format).label}.`);
   if(action==='iceRename')setNotice('League name saved.');
   else if(action==='iceView'||action==='iceCreate'||action==='iceJoin')go('Leagues');
   if(transactionId){
     setNotice('League ready · Invite code '+data.code);
     try{await finishLeagueCreation(transactionId);setCheckout('')}
     catch{setNotice('League ready. Apple confirmation is pending.')}
   }
   return true;
  }catch(e){const message=(e as Error).message;setNotice('');setError(message);return message}
  finally{running.current=false;setBusy(false)}
 }
 return <>
 {preview&&<p>Practice mode · Sample league and rankings</p>}
 {error&&!form&&<p role="alert">{error}</p>}
 {notice&&<p role="status">{notice}</p>}
 {tab==='Scores'?<HockeyBoard readOnly saved={league?.picks}/>:!league?<>
  {tab!=='Leagues'&&<small>Choose a league</small>}
  {!form&&<><h2 className={s.iceListTitle}>My NHL leagues</h2>
  {list?.map(l=><button disabled={busy} className={s.league} key={l.id} onClick={()=>run('iceView',{leagueId:l.id})}>
   <small>NHL Pick’em</small><span>{l.name}</span><em>{l.count} {l.count===1?'player':'players'}</em><ChevronRight aria-hidden/>
  </button>)}
  {!list&&!error&&<AppLoader compact/>}
  {list?.length===0&&<p>Create a league or join with an invite code.</p>}
  {!preview&&<div className={s.actions}>{['Create league','Join with code'].map(label=><button disabled={busy} aria-pressed={form===label} key={label} onClick={()=>{setForm(label);setValue('');setJoinDetails(undefined);setError('');setNotice('');setPoints(1);setLimit(0);setClosed(false);setFormat('every-game');setEntryFee('');setVenmoLink('');setZelleContact('')}}>{label}</button>)}</div>}
  </>}
  {form&&<form className={s.setup} onSubmit={e=>{
    e.preventDefault();
    if(form==='Create league')void run('iceCreate');
    else if(joinDetails)void run('iceJoin',{code:value.trim()});
    else {setBusy(true);setError('');void hq({action:'icePreview',code:value.trim()}).then(setJoinDetails).catch(e=>setError(e.message)).finally(()=>setBusy(false));}
  }}>
    <div className={s.setupTop}>
      <h2>{form==='Create league'?'New NHL league':'Join a league'}</h2>
      <button type="button" disabled={busy} onClick={()=>{setForm('');setError('')}}>Cancel</button>
    </div>
    <fieldset disabled={busy}>
      <label>{form==='Create league'?'League name':'Invite code'}
        <input required minLength={form==='Create league'?2:6} maxLength={form==='Create league'?40:6}
          placeholder={form==='Create league'?'Friday Night Hockey':'6-character code'}
          value={value} onChange={e=>{setValue(e.target.value);if(form==='Join with code')setJoinDetails(undefined)}}/>
      </label>
      {form==='Create league'&&<>
        <p>Choose how your friends make picks.</p>
        {rules()}
      </>}
      {form==='Join with code'&&joinDetails&&<section><h3>{joinDetails.name}</h3><p>{iceFormat(joinDetails.format).rule}</p><p>{joinDetails.entryFee?`Buy-in: $${joinDetails.entryFee} per player. Pay the commissioner directly; they activate your entry after payment.`:'Free to join'}</p>{joinDetails.venmoLink&&<a href={joinDetails.venmoLink} target="_blank" rel="noreferrer">Pay with Venmo</a>}{joinDetails.zelleContact&&<p>Zelle: {joinDetails.zelleContact}</p>}</section>}
    </fieldset>
    {error&&<p role="alert">{error}</p>}
    <button className={s.submit} disabled={busy||!!joinDetails?.closed}>{busy?'Please wait…':form==='Create league'?(checkout?'Finish creating league':'Create league · $0.99'):joinDetails?(joinDetails.entryFee?'Request to join':'Join league'):'View league'}</button>
  </form>}
 </>:<>
  <button type="button" className={s.iceBack} onClick={()=>{setLeague(undefined);setForm('');setInviteOpen(false);go('Leagues');window.scrollTo(0,0)}}>← All NHL leagues</button>
  <div className={s.iceLeagueHeader}>
   <div><small>{tab==='Leagues'?iceFormat(league.format).label:tab==='Ranks'?'Standings':'Picks'}</small><h2>{league.name}</h2></div>
   {tab==='Leagues'&&!preview&&<div className={s.iceHeaderActions}>
    {league.owner&&<button aria-expanded={form==='manage'} onClick={()=>{
     setForm(form==='manage'?'':'manage');setInviteOpen(false);setValue(league.name);setPoints(league.points??1);
     setLimit(league.limit??0);setClosed(!!league.closed);setFormat(league.nextFormat?.format??league.format??'every-game');setFormatTiming('now');setConfirmReset(false);setEntryFee(league.entryFee??'');setVenmoLink(league.venmoLink??'');setZelleContact(league.zelleContact??'');setError('');setNotice('');
    }}>Manage</button>}
    <button onClick={()=>{setInviteOpen(true);setForm('')}}>Invite</button>
   </div>}
  </div>
  {tab==='Leagues'&&league.owner&&form==='manage'&&<form className={s.setup} onSubmit={e=>{
   e.preventDefault();void run('iceSettings',{name:league.name,points,limit,closed,format,formatTiming,confirmReset,entryFee,venmoLink,zelleContact})
  }}>
   <div className={s.setupTop}><h2>League rules</h2><button type="button" onClick={()=>setForm('')}>Close</button></div>
   <p>Choose how your league makes picks. Changes to the format may begin next Monday if this week already has picks.</p>
   {rules(league.locked)}
   {format!==league.format&&!!league.currentWeekPickCount&&<div className={s.iceRuleChange}><strong>{league.currentWeekPickCount} {league.currentWeekPickCount===1?'pick':'picks'} saved this week</strong><label>When should the new format start?<select value={formatTiming} onChange={event=>{setFormatTiming(event.target.value);setConfirmReset(false)}}><option value="now">Now</option><option value="next">Next Monday</option></select></label>{formatTiming==='now'&&<label className={s.iceConfirm}><input type="checkbox" checked={confirmReset} onChange={event=>setConfirmReset(event.target.checked)}/>I understand that changing now removes every player’s picks from this week, including completed games.</label>}</div>}
   <details className={s.iceLeagueDetails}><summary>Rename league</summary><label>New league name<input minLength={2} maxLength={40} value={value} onChange={e=>setValue(e.target.value)}/></label><button type="button" disabled={busy||value.trim().length<2||value.trim()===league.name} onClick={()=>void run('iceRename',{name:value.trim()})}>Save league name</button></details>
   {error&&<p role="alert">{error}</p>}
   <button className={s.submit} disabled={busy||format!==league.format&&!!league.currentWeekPickCount&&formatTiming==='now'&&!confirmReset}>{busy?'Saving…':'Save rules'}</button>
  </form>}
  {tab==='Leagues'&&inviteOpen&&<div role="dialog" aria-modal="true" aria-label="Invite friends" className={s.setup}>
   <div className={s.setupTop}><h2>Invite friends</h2><button onClick={()=>setInviteOpen(false)}>Close</button></div>
   <p>Share this code with friends. They can enter it under NHL → Leagues → Join with code.</p>
   <strong style={{fontSize:'2rem',letterSpacing:'.22em'}}>{league.code}</strong>
   <div className={s.actions}><button onClick={()=>{void navigator.clipboard.writeText(league.code).then(()=>setNotice('Invite code copied.')).catch(()=>setError('Could not copy the code.'))}}>Copy code</button>
   <button onClick={()=>{const message=`Join ${league.name} in Pickem HQ NHL Pick’em. Open the app, choose NHL, then Join with code: ${league.code}`;if(navigator.share)void navigator.share({title:league.name,text:message}).catch(()=>{});else void navigator.clipboard.writeText(message).then(()=>setNotice('Invite message copied.')).catch(()=>setError('Could not copy the invite.'))}}>Share invite</button></div>
  </div>}
  {tab==='Leagues'&&<>
  <section className={s.iceHomeSummary}><div><span>This week</span><strong>{iceFormat(league.format).label}</strong></div><div><span>Your picks</span><strong>{Object.values(league.pickDates??{}).filter(date=>date&&iceWeekKey(date)===iceWeekKey(hockeyDate())).length}{league.format==='weekly-five'?'/5':''}</strong></div><button onClick={()=>go('Picks')}>Make picks <ChevronRight aria-hidden/></button></section>
  {league.owner&&!!league.requests?.length&&<section className={s.iceRequests}><h3>{league.requests.length} {league.requests.length===1?'join request':'join requests'}</h3><p>Activate players after you receive their payment.</p>{league.requests.map(request=><div key={request.userId}><span>{request.name}</span><button disabled={busy} onClick={()=>run('iceApprove',{memberId:request.userId})}>Mark paid · Activate</button></div>)}</section>}
  {league.pending&&<p className={s.icePending}>Awaiting commissioner approval after payment. Picks are locked until your entry is activated.</p>}
  {!!league.entryFee&&<div className={s.icePayment}><span>Buy-in <strong>${league.entryFee}</strong> per player</span>{league.venmoLink&&<a href={league.venmoLink} target="_blank" rel="noreferrer">Pay with Venmo ↗</a>}</div>}
  <details className={s.iceLeagueDetails}><summary>League details</summary>
   <p>{iceFormat(league.format).rule}</p>
   <p>{league.points??1} {(league.points??1)===1?'point':'points'} per win · {league.closed?'Registration closed':league.limit?league.limit+' players max':'Unlimited players'}</p>
   {!!league.entryFee&&<p>Buy-in: ${league.entryFee} per player · Pay the commissioner directly.</p>}
   {!!league.venmoLink&&!league.entryFee&&<a className={s.iceVenmo} href={league.venmoLink} target="_blank" rel="noreferrer">Open Venmo ↗</a>}
   {!!league.zelleContact&&<p>Zelle: {league.zelleContact}</p>}
  </details>
  {league.nextFormat&&<p className={s.iceFormatNotice}>Starting next Monday: {iceFormat(league.nextFormat.format).label}</p>}
  {isNativeApp&&!league.pending&&<div className={s.iceReminderRow}><span>League pick reminders <small>24h · 12h · 1h before puck drop</small></span><button type="button" aria-pressed={remindersOn} onClick={()=>void toggleReminders()}>{remindersOn?'On':'Enable'}</button>{reminderMessage&&<p role="status">{reminderMessage}</p>}</div>}
  {league.owner&&<details className={s.iceLeagueDetails}><summary>Delete league</summary><p>Remove this league from everyone’s app. Type its name to confirm.</p><input aria-label="League name to delete" value={deleteName} onChange={event=>setDeleteName(event.target.value)} placeholder={league.name}/><button type="button" className={s.iceDelete} disabled={busy||deleteName!==league.name} onClick={()=>void run('iceArchive',{confirmation:deleteName})}>Delete league</button></details>}
  </>}
  {tab==='Ranks'?<>
   {league.delayed&&<p>Some results are still updating.</p>}
   <Standings ranks={league.ranks} points={league.points??1}/>
  </>:tab==='Leagues'?<button className={s.iceHomeRank} onClick={()=>go('Ranks')}>View standings <ChevronRight aria-hidden/></button>:league.pending?<p>Picks open when your commissioner activates your entry.</p>:<HockeyBoard preview={preview} format={league.format} saved={league.picks} pickDates={league.pickDates} pickDetails={league.pickDetails} busy={busy} save={(date,gameId,team)=>preview?(setSample(old=>{const next={...old};if(team)next[gameId]=team;else delete next[gameId];return next}),true):run(team?'icePick':'iceUnpick',{date,gameId,team})}/>}
 </>}
 </>
}

function Standings({ranks,points}:{ranks:League['ranks'];points:number}){
 const me=ranks.find(r=>r.me);
 const rank=new Map<number,number>();
 ranks.forEach((r,i)=>{if(!rank.has(r.points))rank.set(r.points,i+1)});
 const gap=me?ranks[0].points-me.points:0;
 const tied=me&&ranks.filter(r=>r.points===me.points).length>1;
 return <>
  {me&&<section className={s.position} aria-label="Your standing">
   <div><small>Your rank</small><h2>{tied?'Tied ':''}#{rank.get(me.points)} of {ranks.length}</h2>
   <p>{!ranks.some(r=>r.played)?'Waiting for final scores':gap?gap+(gap===1?' point':' points')+' behind first':tied?'Level with the leaders':'Leading the league'}</p></div>
   <div><strong>{me.points}</strong><small>Points</small></div>
  </section>}
  <table className={s.ranks}>
   <thead><tr><th>#</th><th>Player</th><th>W–L</th><th>Pts</th></tr></thead>
   <tbody>{ranks.map((r,i)=><tr key={i} data-me={r.me}>
    <td>{rank.get(r.points)}</td><th scope="row">{r.name}{r.me&&r.name!=='You'?' · You':''}</th>
    <td>{r.points/points}–{r.played-r.points/points}</td><td>{r.points}</td>
   </tr>)}</tbody>
  </table>
  <p>{points} {points===1?'point':'points'} per correct pick, including overtime and shootouts.</p>
 </>
}

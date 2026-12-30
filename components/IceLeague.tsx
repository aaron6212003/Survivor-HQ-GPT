'use client';
import AppLoader from './AppLoader';
import {ChevronRight} from 'lucide-react';
import {useEffect,useState,useRef} from 'react';
import {hq} from '@/lib/hq/client';
import {buyLeagueCreation,finishLeagueCreation,unfinishedLeagueCreations} from '@/lib/leaguePurchases';
import {useAccount} from './AccountProvider';
import HockeyBoard from './HockeyBoard';
import s from './SportHome.module.css';

type Summary={id:string;name:string;count:number};
type League={owner?:boolean;points?:number;limit?:number;closed?:boolean;locked?:boolean;id:string;name:string;code:string;picks:Record<number,string>;delayed?:boolean;ranks:{name:string;points:number;played:number;me:boolean}[]};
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
 const [notice,setNotice]=useState('');
 const running=useRef(false);
 const [checkout,setCheckout]=useState('');
 function rules(locked=false){
   return <>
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
  if(tab==='Leagues')setLeague(undefined)
  if(preview){
   if(tab!=='Leagues')setLeague({id:'preview',name:'Frozen Fridays',code:'DEMO',picks:sample,ranks:[
    {name:'Ice Crew',points:14,played:19,me:false},{name:'You',points:12,played:19,me:true},{name:'Puck Club',points:9,played:18,me:false}
   ]});
   return;
  }
  if(!league||tab==='Leagues')return;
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
 async function run(action:string,input:Record<string,unknown>={}){
  if(preview){go('Picks');return}
  if(running.current)return;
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
    input={name:value.trim(),points,limit,closed};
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
   setLeague(data);setForm('');setError('');
   if(action==='iceSettings')setNotice('League settings saved.');
   else if(action!=='icePick')go(tab==='Ranks'?'Ranks':'Picks');
   if(transactionId){
     setNotice('League ready · Invite code '+data.code);
     try{await finishLeagueCreation(transactionId);setCheckout('')}
     catch{setNotice('League ready. Apple confirmation is pending.')}
   }
  }catch(e){setNotice('');setError((e as Error).message)}
  finally{running.current=false;setBusy(false)}
 }
 return <>
 {preview&&<p>Practice mode · Sample league and rankings</p>}
 {error&&!form&&<p role="alert">{error}</p>}
 {notice&&<p role="status">{notice}</p>}
 {tab==='Scores'?<HockeyBoard readOnly saved={league?.picks}/>:!league||tab==='Leagues'?<>
  {tab!=='Leagues'&&<small>Choose a league</small>}
  {!form&&<>
  {list?.map(l=><button disabled={busy} className={s.league} key={l.id} onClick={()=>run('iceView',{leagueId:l.id})}>
   <small>NHL Pick’em</small><span>{l.name}</span><em>{l.count} {l.count===1?'player':'players'}</em><ChevronRight aria-hidden/>
  </button>)}
  {!list&&!error&&<AppLoader compact/>}
  {list?.length===0&&<p>Create a league or join with an invite code.</p>}
  {!preview&&<div className={s.actions}>{['Create league','Join with code'].map(label=><button disabled={busy} aria-pressed={form===label} key={label} onClick={()=>{setForm(label);setValue('');setError('');setNotice('');setPoints(1);setLimit(0);setClosed(false)}}>{label}</button>)}</div>}
  </>}
  {form&&<form className={s.setup} onSubmit={e=>{
    e.preventDefault();
    if(form==='Create league')void run('iceCreate');
    else void run('iceJoin',{code:value.trim()});
  }}>
    <div className={s.setupTop}>
      <h2>{form==='Create league'?'New NHL league':'Join a league'}</h2>
      <button type="button" disabled={busy} onClick={()=>{setForm('');setError('')}}>Cancel</button>
    </div>
    <fieldset disabled={busy}>
      <label>{form==='Create league'?'League name':'Invite code'}
        <input required minLength={form==='Create league'?2:6} maxLength={form==='Create league'?40:6}
          placeholder={form==='Create league'?'Friday Night Hockey':'6-character code'}
          value={value} onChange={e=>setValue(e.target.value)}/>
      </label>
      {form==='Create league'&&<>
        <p>Pick the winner of each game before puck drop.</p>
        {rules()}
      </>}
    </fieldset>
    {error&&<p role="alert">{error}</p>}
    <button className={s.submit} disabled={busy}>{busy?'Please wait…':form==='Create league'?(checkout?'Finish creating league':'Create league · $0.99'):'Join league'}</button>
  </form>}
 </>:<>
  <small>NHL Pick’em{!preview&&' · Invite '+league.code}</small>
  <h2>{league.name}</h2>
  {!preview&&<p>{league.points??1} {(league.points??1)===1?'point':'points'} per win · {league.closed?'Registration closed':league.limit?league.limit+' players max':'Unlimited players'}</p>}
  {league.owner&&<button disabled={busy} className={s.row} onClick={()=>{
   setForm(form==='manage'?'':'manage');setValue(league.name);setPoints(league.points??1);
   setLimit(league.limit??0);setClosed(!!league.closed);setError('');setNotice('');
  }}>League settings</button>}
  {league.owner&&form==='manage'&&<form className={s.match} onSubmit={e=>{
   e.preventDefault();void run('iceSettings',{name:value,points,limit,closed})
  }}>
   <label>League name<input required minLength={2} maxLength={40} value={value} onChange={e=>setValue(e.target.value)}/></label>
   {rules(league.locked)}
   {error&&<p role="alert">{error}</p>}
   <button disabled={busy}>Save settings</button>
  </form>}
  {tab==='Ranks'?<>
   {league.delayed&&<p>Some results are still updating.</p>}
   <Standings ranks={league.ranks} points={league.points??1}/>
  </>:<HockeyBoard preview={preview} saved={league.picks} busy={busy} save={(date,gameId,team)=>preview?setSample(old=>({...old,[gameId]:team})):run('icePick',{date,gameId,team})}/>}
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

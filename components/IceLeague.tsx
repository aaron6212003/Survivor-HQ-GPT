'use client';
import {useEffect,useState,useRef} from 'react';
import {hq} from '@/lib/hq/client';
import {buyLeagueCreation,finishLeagueCreation,unfinishedLeagueCreations} from '@/lib/leaguePurchases';
import {useAccount} from './AccountProvider';
import HockeyBoard from './HockeyBoard';
import s from './SportHome.module.css';

type Summary={id:string;name:string;count:number};
type League={id:string;name:string;code:string;picks:Record<number,string>;delayed?:boolean;ranks:{name:string;points:number;played:number;me:boolean}[]};
export default function IceLeague({tab,go,preview=false}:{preview?:boolean;tab:string;go:(tab:string)=>void}){
 const {session}=useAccount();
 const [sample,setSample]=useState<Record<number,string>>({});
 const [list,setList]=useState<Summary[]>();
 const [league,setLeague]=useState<League>();
 const [form,setForm]=useState('');
 const [value,setValue]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const seq=useRef(0);
 useEffect(()=>{
  if(preview){setList([{id:'preview',name:'Frozen Fridays',count:3}]);return}
  let active=true;
  hq({action:'iceList'}).then(r=>{if(active)setList(r.leagues)}).catch(e=>{if(active)setError(e.message)});
  return ()=>{active=false};
 },[league?.id,tab]);
 useEffect(()=>{
  if(tab==='Leagues'){setLeague(undefined);setForm('')}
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
  if(busy)return;
  seq.current++;setBusy(true);setError('');
  try{
   let transactionId;
   if(action==='iceCreate'){
    if(!session||value.trim().length<2)throw Error('Enter your league name.');
    await hq({action:'iceReady'});
    const pending=await unfinishedLeagueCreations();
    transactionId=(pending[0]||await buyLeagueCreation(session.user.id)).transactionId;
   }
   const data=await hq({action,leagueId:league?.id,...input,transactionId});
   setLeague(data);setForm('');
   if(action!=='icePick')go(tab==='Ranks'?'Ranks':'Picks');
   if(transactionId)await finishLeagueCreation(transactionId);
  }catch(e){setError((e as Error).message)}
  finally{setBusy(false)}
 }
 return <>
 {preview&&<p>Practice mode · Sample league and rankings</p>}
 {error&&<p role="alert">{error}</p>}
 {tab==='Scores'?<HockeyBoard readOnly saved={league?.picks}/>:!league||tab==='Leagues'?<>
  <small>NHL Pick’em · {tab==='Leagues'?'Ice Level':'Choose a league'}</small>
  {list?.map(l=><button disabled={busy} className={s.row} key={l.id} onClick={()=>run('iceView',{leagueId:l.id})}>
   <span>{l.name}<em>{l.count} {l.count===1?'player':'players'}</em></span><b>Open →</b>
  </button>)}
  {!list&&!error&&<p>Loading leagues…</p>}
  {list?.length===0&&<p>Create a league or join with an invite code.</p>}
  {!preview&&<div className={s.tabs}>{['Create league','Join with code'].map(label=><button disabled={busy} aria-pressed={form===label} key={label} onClick={()=>{setForm(label);setValue('');setError('')}}>{label}</button>)}</div>}
  {form&&<form className={s.match} onSubmit={e=>{e.preventDefault();void run(form==='Create league'?'iceCreate':'iceJoin',{name:value,code:value})}}>
   <label>{form==='Create league'?'League name':'Invite code'}<input required minLength={form==='Create league'?2:6} maxLength={form==='Create league'?40:6} value={value} onChange={e=>setValue(e.target.value)}/></label>
   <button disabled={busy}>{busy?'Please wait…':form==='Create league'?'Create league · $0.99':'Join league'} →</button>
  </form>}
 </>:<>
  <small>NHL Pick’em{!preview&&' · Invite '+league.code}</small>
  <h2>{league.name}</h2>
  {tab==='Ranks'?<>
   <p>One point per correct pick, including overtime and shootouts.</p>
   {league.delayed&&<p>Some results are still updating.</p>}
   {league.ranks.map((r,i)=><div className={s.row} data-me={r.me} key={i}>
    <b>#{league.ranks.findIndex(x=>x.points===r.points)+1}</b>
    <span>{r.name}{r.me&&r.name!=='You'?' · You':''}<em>{r.points} correct of {r.played} final</em></span><b>{r.points} pts</b>
   </div>)}
  </>:<HockeyBoard preview={preview} saved={league.picks} busy={busy} save={(date,gameId,team)=>preview?setSample(old=>({...old,[gameId]:team})):run('icePick',{date,gameId,team})}/>}
 </>}
 </>
}

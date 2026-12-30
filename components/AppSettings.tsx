'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useAccount} from './AccountProvider';
import {hq} from '@/lib/hq/client';
import LeagueNotifications from './LeagueNotifications';
import AppLoader from './AppLoader';
import Appearance from './Appearance';

type Summary={id:string;name:string;format:string;archived?:boolean};
export default function AppSettings(){
 const {session,loading,boot,error,refresh}=useAccount();
 const available=useMemo<Summary[]>(()=>boot?.leagues?.filter((l:Summary)=>!l.archived)??[],[boot]);
 const [id,select]=useState('');
 const selected=available.find(l=>l.id===id)??available[0];
 const [retry,setRetry]=useState(0);
 // A bootstrap refresh replaces objects even when the same leagues are active.
 const source=JSON.stringify([session?.user.id,boot?.user?.id,available.map(l=>l.id),boot?.meta?.week,retry]);
 const [results,setResults]=useState<{source:string;details:any[];failed:boolean}>();
 useEffect(()=>{
   if(!available.length||!session||boot?.user?.id&&boot.user.id!==session.user.id)return;
   let active=true;
   setResults(undefined);
   for(const item of available){
     hq({action:'view',leagueId:item.id}).then(({league})=>{
       if(active)setResults(prev=>({source,details:[...(prev?.details??[]),league],failed:!!prev?.failed}));
     }).catch(()=>{
       if(active)setResults(prev=>({source,details:prev?.details??[],failed:true}));
     });
   }
   return ()=>{active=false};
 },[source]);
 const current=results?.source===source?results:undefined;
 const detail=current?.details.find(l=>l.id===selected?.id);
 return <section className="app-settings mx-auto max-w-xl py-4">
   <h1 className="mb-5 text-white">Settings</h1>
   <Appearance/>
   <h2 className="mb-3 text-lg font-semibold">Notifications</h2>
   {loading?<AppLoader compact/>:!session?<Link className="sports-action sports-action--quiet" href="/login?next=/settings">Sign in to manage notifications</Link>:
    !boot||boot.user?.id&&boot.user.id!==session.user.id?error?<button className="sports-action" onClick={()=>refresh()}>Retry loading leagues</button>:<AppLoader compact/>:
    !selected?<Link className="sports-action sports-action--quiet" href="/leagues">Join a league to set reminders</Link>:<>
     <label className="mb-5 block text-sm">NFL league
       <select className="mt-2 w-full border px-3 py-3" value={selected.id} onChange={event=>select(event.target.value)}>
         {available.map(l=><option value={l.id} key={l.id}>{l.name} · {l.format==='survivor'?'Survivor':'Pick’em'}</option>)}
       </select>
     </label>
     {current?.failed&&<button className="mb-3 min-h-12 text-sm" onClick={()=>setRetry(n=>n+1)}>Couldn't refresh all reminders. Tap to retry.</button>}
     <LeagueNotifications league={detail??{...selected,config:{format:selected.format}}}
       pending={!detail} failed={current?.failed} leagues={current?.details.length===available.length?current.details:null}
       favoriteTeam={boot.profile?.favorite_team}/>
    </>}
 </section>
}

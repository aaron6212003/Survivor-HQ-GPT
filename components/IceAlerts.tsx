'use client';
import {useState,useEffect} from 'react';
import {isNativeApp} from '@/lib/supabaseClient';
import {apiUrl} from '@/lib/apiUrl';
import type {scoreboard} from '@/lib/hq/nhl.mjs';
import s from './SportHome.module.css';

const teams='ANA BOS BUF CAR CBJ CGY CHI COL DAL DET EDM FLA LAK MIN MTL NJD NSH NYI NYR OTT PHI PIT SEA SJS STL TBL TOR UTA VAN VGK WPG WSH'.split(' ');
async function sync(team:string){
 const {LocalNotifications:alerts}=await import('@capacitor/local-notifications');
 const ids=[930001,930002];
 if(!team){await alerts.cancel({notifications:ids.map(id=>({id}))});return}
 if((await alerts.requestPermissions()).display!=='granted')throw Error('Allow notifications in iPhone Settings first.');
 const boards=await Promise.all([0,1].map(async day=>{
  const response=await fetch(apiUrl('/api/nhl?day='+day),{cache:'no-store'});
  if(!response.ok)throw Error('Schedule unavailable. Try again later.');
  return await response.json() as Awaited<ReturnType<typeof scoreboard>>;
 }));
 const notifications=boards.flatMap(b=>b.games).filter(g=>g.status==='Scheduled'&&g.start>Date.now()+1800000&&[g.home.code,g.away.code].includes(team)).slice(0,2).map((g,i)=>({
  id:ids[i],title:g.away.code+' @ '+g.home.code,body:'Puck drop in 30 minutes. Check your picks.',schedule:{at:new Date(g.start-1800000)}
 }));
 await alerts.cancel({notifications:ids.map(id=>({id}))});
 if(notifications.length)await alerts.schedule({notifications});
}
export default function IceAlerts(){
 const [team,setTeam]=useState('');
 const [enabled,setEnabled]=useState(false);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  const saved=localStorage.getItem('hq.ice.team')||'';
  setTeam(saved);
  if(saved&&isNativeApp&&localStorage.getItem('hq.ice.alert')==='yes'){
   setEnabled(true);setBusy(true);
   sync(saved).catch(e=>setMessage(e.message)).finally(()=>setBusy(false));
  }
 },[]);
 async function update(next:string,on:boolean){
  setBusy(true);setMessage('');
  try{
   if(isNativeApp&&(enabled||on))await sync(on?next:'');
   localStorage.setItem('hq.ice.team',next);
   localStorage.setItem('hq.ice.alert',on?'yes':'no');
   setTeam(next);setEnabled(on);
   window.dispatchEvent(new Event('ice-team'));
  }catch(e){setMessage((e as Error).message)}
  finally{setBusy(false)}
 }
 return <details className={s.match}><summary>Favorite team · {team||'Choose'}</summary>
 <select aria-label="Favorite NHL team" disabled={busy} value={team} onChange={e=>update(e.target.value,enabled&&!!e.target.value)}>
 <option value="">None</option>{teams.map(t=><option key={t}>{t}</option>)}</select>
 {isNativeApp&&team&&<><button disabled={busy} aria-pressed={enabled} onClick={()=>update(team,!enabled)}>30-minute alerts · {enabled?'On':'Off'}</button>
 <p>Opening NHL schedules alerts for today and tomorrow on this phone.</p></>}
 {message&&<p role="alert">{message}</p>}</details>
}

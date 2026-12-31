'use client';
import {useState,useEffect} from 'react';
import {isNativeApp} from '@/lib/supabaseClient';
import {apiUrl} from '@/lib/apiUrl';
import type {scoreboard} from '@/lib/hq/nhl.mjs';
import {nhlTeams} from '@/lib/nhlTeams.mjs';
import {useAccount} from './AccountProvider';
import {hq} from '@/lib/hq/client';
import s from './SportHome.module.css';

async function sync(team:string){
 const {LocalNotifications:alerts}=await import('@capacitor/local-notifications');
 const ids=Array.from({length:8},(_,index)=>930001+index);
 if(!team){await alerts.cancel({notifications:ids.map(id=>({id}))});return}
 if((await alerts.requestPermissions()).display!=='granted')throw Error('Allow notifications in iPhone Settings first.');
 const results=await Promise.allSettled(Array.from({length:8},(_,day)=>day).map(async day=>{
  const response=await fetch(apiUrl('/api/nhl?day='+day),{cache:'no-store'});
  if(!response.ok)throw Error('Schedule unavailable. Try again later.');
  return await response.json() as Awaited<ReturnType<typeof scoreboard>>;
 }));
 const boards=results.filter((result):result is PromiseFulfilledResult<Awaited<ReturnType<typeof scoreboard>>>=>result.status==='fulfilled').map(result=>result.value);
 if(!boards.length)throw Error('NHL schedule is unavailable. Try again later.');
 const notifications=boards.flatMap(b=>b.games).filter(g=>g.status==='Scheduled'&&g.start>Date.now()+1800000&&[g.home.code,g.away.code].includes(team)).slice(0,8).map((g,i)=>({
  id:ids[i],title:g.away.code+' @ '+g.home.code,body:'Puck drop in 30 minutes. Check your picks.',schedule:{at:new Date(g.start-1800000)}
 }));
 await alerts.cancel({notifications:ids.map(id=>({id}))});
 if(notifications.length)await alerts.schedule({notifications});
}
export default function IceAlerts(){
 const {boot,refresh}=useAccount();
 const [team,setTeam]=useState('');
 const [enabled,setEnabled]=useState(false);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  const saved=boot?.profile?.favorite_nhl_team||localStorage.getItem('hq.ice.team')||'';
  setTeam(saved);
  if(saved&&isNativeApp&&localStorage.getItem('hq.ice.alert')==='yes'){
   setEnabled(true);setBusy(true);
   sync(saved).catch(e=>setMessage(e.message)).finally(()=>setBusy(false));
  }
 },[boot?.profile?.favorite_nhl_team]);
 async function update(next:string,on:boolean){
  setBusy(true);setMessage('');
  try{
   if(isNativeApp&&(enabled||on))await sync(on?next:'');
   localStorage.setItem('hq.ice.team',next);
   localStorage.setItem('hq.ice.alert',on?'yes':'no');
   if(boot?.profile&&next!==boot.profile.favorite_nhl_team){await hq({action:'profile',displayName:boot.profile.display_name,avatar:boot.profile.avatar,favoriteTeam:boot.profile.favorite_team,favoriteNhlTeam:next||null});await refresh();}
   setTeam(next);setEnabled(on);
   window.dispatchEvent(new Event('ice-team'));
  }catch(e){setMessage((e as Error).message)}
  finally{setBusy(false)}
 }
 return <details className={s.match}><summary>Favorite team · {team||'Choose'}</summary>
 <select aria-label="Favorite NHL team" disabled={busy} value={team} onChange={e=>update(e.target.value,enabled&&!!e.target.value)}>
 <option value="">None</option>{nhlTeams.map(([code,label])=><option key={code} value={code}>{label}</option>)}</select>
 {isNativeApp&&team&&<><button disabled={busy} aria-pressed={enabled} onClick={()=>update(team,!enabled)}>30-minute alerts · {enabled?'On':'Off'}</button>
 <p>Opening NHL refreshes alerts for your team’s upcoming games on this phone.</p></>}
 {message&&<p role="alert">{message}</p>}</details>
}

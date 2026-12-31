'use client';
import {useEffect,useState} from 'react';
import {hq} from '@/lib/hq/client';
import {isNativeApp} from '@/lib/supabaseClient';
import {iceRemindersEnabled,setIceRemindersEnabled,syncIceReminders} from '@/lib/iceReminders';
import s from './SportHome.module.css';

type League={id:string;name:string};
export default function IceLeagueAlerts({leagueId}:{leagueId?:string}){
 const [leagues,setLeagues]=useState<League[]>([]);
 const [enabled,setEnabled]=useState<Record<string,boolean>>({});
 const [busy,setBusy]=useState('');
 const [message,setMessage]=useState('');
 useEffect(()=>{let active=true;hq({action:'iceList'}).then(data=>{if(!active)return;setLeagues(data.leagues);setEnabled(Object.fromEntries(data.leagues.map((league:League)=>[league.id,iceRemindersEnabled(league.id)])))}).catch(()=>setMessage('NHL leagues could not be loaded.'));return()=>{active=false}},[]);
 async function toggle(league:League){
  setBusy(league.id);setMessage('');
  try{
   const next=!enabled[league.id];
   if(next){const {LocalNotifications}=await import('@capacitor/local-notifications');if((await LocalNotifications.requestPermissions()).display!=='granted')throw Error('Allow notifications in iPhone Settings first.');}
   const detail=await hq({action:'iceView',leagueId:league.id});
   setIceRemindersEnabled(league.id,next);
   setEnabled(old=>({...old,[league.id]:next}));
   const count=await syncIceReminders(detail);
   setMessage(next?count?`${count} reminders scheduled for ${league.name} this week.`:`${league.name} reminders are on. Open the league when new games are scheduled.`:`${league.name} reminders are off.`);
  }catch(error){setMessage(error instanceof Error?error.message:'Could not update reminders.')}finally{setBusy('')}
 }
 if(!isNativeApp)return null;
 const shown=leagueId?leagues.filter(league=>league.id===leagueId):leagues;
 return <section className={s.iceAlertSettings}><h2>NHL pick reminders</h2><p>24, 12 and 1 hour before the first puck drop. Favorite team alerts are separate.</p>{shown.map(league=><div key={league.id}><span>{league.name}</span><button disabled={!!busy} aria-pressed={!!enabled[league.id]} onClick={()=>void toggle(league)}>{busy===league.id?'Saving…':enabled[league.id]?'On':'Off'}</button></div>)}{!shown.length&&<small>Join or create an NHL league to set pick reminders.</small>}{message&&<p role="status">{message}</p>}</section>;
}

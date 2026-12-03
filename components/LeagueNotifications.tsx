'use client';

import {useEffect,useMemo,useState} from 'react';
import {isNativeApp} from '@/lib/supabaseClient';
import {clearPickReminders,defaultReminderPreferences,missingLifeNames,readReminderPreferences,ReminderPreferenceKey,ReminderPreferences,saveReminderPreferences,syncPickReminders} from '@/lib/pickReminders';
import {defaultLiveNotificationPreferences,enableLiveNotifications,LiveNotificationPreferences,readLiveNotificationPreferences,saveLiveNotificationPreferences} from '@/lib/pushNotifications';

type Status='checking'|'off'|'on'|'unsupported';
const reminderChoices:{key:ReminderPreferenceKey;title:string;detail:string}[]=[
 {key:'hours24',title:'24 hours before',detail:'Pick reminder'},
 {key:'hours12',title:'12 hours before',detail:'Pick reminder'},
 {key:'hours1',title:'1 hour before',detail:'Pick reminder'},
];
const row='flex min-h-14 items-center justify-between gap-4 px-4 py-3';
function Toggle({on,onClick,label,disabled=false}:{on:boolean;onClick:()=>void;label:string;disabled?:boolean}){return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick} className={`relative h-8 w-[52px] shrink-0 rounded-full border transition-colors ${on?'border-emerald-400 bg-emerald-500':'border-slate-500 bg-slate-600'} ${disabled?'cursor-not-allowed opacity-45':'active:scale-95'}`}><span className={`absolute top-0.5 h-7 w-7 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-[left,right] duration-200 ${on?'right-0.5':'left-0.5'}`}/></button>;}
function Group({title,children}:{title:string;children:React.ReactNode}){return <section><p className="mb-1.5 px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{title}</p><div className="overflow-hidden rounded-xl border border-slate-700/70 bg-slate-900/85 shadow-sm divide-y divide-slate-700/70">{children}</div></section>}

export default function LeagueNotifications({leagues,favoriteTeam}:{leagues:any[];favoriteTeam?:string|null}) {
 const [status,setStatus]=useState<Status>('checking');
 const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false);
 const [preferences,setPreferences]=useState<ReminderPreferences>(defaultReminderPreferences);
 const [livePreferences,setLivePreferences]=useState<LiveNotificationPreferences>(defaultLiveNotificationPreferences);
 const names=useMemo(()=>leagues.flatMap(missingLifeNames),[leagues]);
 async function sync({quiet=false}:{quiet?:boolean}={}){if(status!=='on')return;try{const result=await syncPickReminders(leagues,preferences);if(!quiet)setMessage(result.scheduled?`Pick reminders updated for ${result.scheduled} upcoming kickoff${result.scheduled===1?'':'s'}.`:'No pick reminders are needed right now.');}catch{if(!quiet)setMessage('We could not update your pick reminders. Try again.');}}
 async function enable(){setBusy(true);setMessage('');try{const {LocalNotifications}=await import('@capacitor/local-notifications');const permissions=await LocalNotifications.requestPermissions();if(permissions.display!=='granted')throw new Error('Allow notifications in iPhone Settings, then try again.');setStatus('on');setMessage('Pick reminders are on.');}catch(error){setMessage(error instanceof Error?error.message:'Notifications could not be enabled.');}finally{setBusy(false);}}
 async function disable(){setBusy(true);try{await clearPickReminders();setStatus('off');setMessage('Pick reminders are off.');}catch{setMessage('We could not turn off your reminders. Try again.');}finally{setBusy(false);}}
 function changePreference(key:ReminderPreferenceKey){const next={...preferences,[key]:!preferences[key]};setPreferences(next);saveReminderPreferences(next);void sync({quiet:true});}
 async function changeLivePreference(key:keyof LiveNotificationPreferences){const next={...livePreferences,[key]:!livePreferences[key]};setBusy(true);setMessage('');setLivePreferences(next);saveLiveNotificationPreferences(next);try{await enableLiveNotifications(next,favoriteTeam);setMessage('Live alert preferences saved.');}catch(error){setMessage(error instanceof Error?error.message:'Saved on this iPhone. Device registration will retry the next time you open Pickem HQ.');}finally{setBusy(false);}}
 useEffect(()=>{setPreferences(readReminderPreferences());setLivePreferences(readLiveNotificationPreferences());let active=true;async function check(){if(!isNativeApp){if(active)setStatus('unsupported');return;}try{const {LocalNotifications}=await import('@capacitor/local-notifications');const permissions=await LocalNotifications.checkPermissions();if(active)setStatus(permissions.display==='granted'?'on':'off');}catch{if(active)setStatus('unsupported');}}void check();return()=>{active=false;};},[]);
 useEffect(()=>{if(status==='on')void sync({quiet:true});},[status,leagues,names.join('|'),preferences.hours24,preferences.hours12,preferences.hours1]);
 return <div className="space-y-5">
  <Group title="Pick reminders">
   <div className={row}><div><p className="text-sm font-medium text-slate-100">Allow notifications</p><p className="mt-0.5 text-xs text-slate-400">Pickem HQ can remind you before kickoff.</p></div><Toggle on={status==='on'} label="Allow pick reminders" disabled={busy||status==='unsupported'} onClick={()=>status==='on'?void disable():void enable()}/></div>
   {status==='on'&&reminderChoices.map(choice=><div className={row} key={choice.key}><div><p className="text-sm text-slate-100">{choice.title}</p><p className="mt-0.5 text-xs text-slate-400">{choice.detail}</p></div><Toggle on={preferences[choice.key]} label={choice.title} onClick={()=>changePreference(choice.key)}/></div>)}
  </Group>
  <Group title="Live updates">
   <div className={row}><div><p className="text-sm font-medium text-slate-100">{favoriteTeam?`${favoriteTeam} game updates`:'Favorite team updates'}</p><p className="mt-0.5 text-xs text-slate-400">Score changes and final score.</p></div><Toggle on={livePreferences.favoriteTeam} label="Favorite team game updates" disabled={busy||!favoriteTeam||status==='unsupported'} onClick={()=>void changeLivePreference('favoriteTeam')}/></div>
   <div className={row}><div><p className="text-sm font-medium text-slate-100">Survivor results</p><p className="mt-0.5 text-xs text-slate-400">Know when a life advances or is eliminated.</p></div><Toggle on={livePreferences.survivorResults} label="Survivor results" disabled={busy||status==='unsupported'} onClick={()=>void changeLivePreference('survivorResults')}/></div>
  </Group>
  <Group title="Reminder details"><div className={row}><div><p className="text-sm font-medium text-slate-100">All Survivor leagues</p><p className="mt-0.5 truncate text-xs text-slate-400">{leagues.length} league{leagues.length===1?'':'s'} included</p></div>{names.length?<span className="text-xs font-medium text-amber-300">{names.length} need{names.length===1?'s':''} a pick</span>:<span className="text-xs text-slate-400">All set</span>}</div></Group>
  {status==='unsupported'&&<p className="px-4 text-center text-xs text-slate-500">Notification controls are available in the Pickem HQ iPhone app.</p>}
  {message&&<p role="status" className="rounded-xl bg-slate-900 px-4 py-3 text-center text-xs text-slate-300">{message}</p>}
 </div>;
}

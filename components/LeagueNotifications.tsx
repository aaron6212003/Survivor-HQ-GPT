'use client';

import {useEffect,useMemo,useState} from 'react';
import {isNativeApp} from '@/lib/supabaseClient';
import {defaultReminderPreferences,missingLifeNames,readReminderPreferences,ReminderPreferenceKey,ReminderPreferences,saveReminderPreferences,syncLeaguePickReminders} from '@/lib/pickReminders';
import {panel,primary} from './LeagueConfigFields';

type Status='checking'|'off'|'on'|'unsupported';
type InboxItem={id:string;title:string;body:string;at:string};

const inboxStorageKey='pickemhq.notification-inbox.v1';
const choices:{key:ReminderPreferenceKey;title:string;detail:string}[]=[
 {key:'hours24',title:'24-hour pick reminder',detail:'Sent when one or more of your active lives still need a pick.'},
 {key:'hours12',title:'12-hour pick reminder',detail:'A second heads-up before kickoff.'},
 {key:'hours1',title:'1-hour pick reminder',detail:'A final reminder while there is still time to choose.'},
];
function read<T>(key:string,fallback:T):T {try{const value=window.localStorage.getItem(key);return value?JSON.parse(value):fallback;}catch{return fallback;}}
function write(key:string,value:unknown){try{window.localStorage.setItem(key,JSON.stringify(value));}catch{}}

export default function LeagueNotifications({league}:{league:any}) {
 const [status,setStatus]=useState<Status>('checking');
 const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false);
 const [preferences,setPreferences]=useState<ReminderPreferences>(defaultReminderPreferences);
 const [inbox,setInbox]=useState<InboxItem[]>([]);
 const names=useMemo(()=>missingLifeNames(league),[league]);
 function addInbox(item:InboxItem){setInbox(current=>{const next=[item,...current.filter(existing=>existing.id!==item.id)].slice(0,20);write(inboxStorageKey,next);return next;});}
 async function sync({quiet=false}:{quiet?:boolean}={}){
  if(status!=='on')return;
  try{const result=await syncLeaguePickReminders(league,preferences);if(!quiet)setMessage(result.scheduled?`${result.scheduled} pick reminder${result.scheduled===1?'':'s'} are ready for the upcoming NFL kickoffs.`:'No reminders are needed right now. Every active life has a pick, or the selected times have passed.');}
  catch{if(!quiet)setMessage('We could not update your reminders. Try again.');}
 }
 async function enable(){setBusy(true);setMessage('');try{const {LocalNotifications}=await import('@capacitor/local-notifications');const permissions=await LocalNotifications.requestPermissions();if(permissions.display!=='granted')throw new Error('Notifications are off. Allow them in iPhone Settings, then try again.');setStatus('on');setMessage('Notifications are on. We are setting up your pick reminders.');}catch(error){setMessage(error instanceof Error?error.message:'Notifications could not be enabled.');}finally{setBusy(false);}}
 function changePreference(key:ReminderPreferenceKey){const next={...preferences,[key]:!preferences[key]};setPreferences(next);saveReminderPreferences(next);setMessage(`${choices.find(item=>item.key===key)?.title} turned ${next[key]?'on':'off'}.`);}
 useEffect(()=>{setPreferences(readReminderPreferences());setInbox(read<InboxItem[]>(inboxStorageKey,[]));let active=true;let received:any;let action:any;
  async function check(){if(!isNativeApp){if(active)setStatus('unsupported');return;}try{const {LocalNotifications}=await import('@capacitor/local-notifications');const permissions=await LocalNotifications.checkPermissions();if(active)setStatus(permissions.display==='granted'?'on':'off');received=await LocalNotifications.addListener('localNotificationReceived',(notification:any)=>addInbox({id:`received:${notification.id}:${Date.now()}`,title:notification.title||'Pickem HQ',body:notification.body||'',at:new Date().toISOString()}));action=await LocalNotifications.addListener('localNotificationActionPerformed',(event:any)=>addInbox({id:`opened:${event.notification?.id}:${Date.now()}`,title:event.notification?.title||'Pickem HQ',body:event.notification?.body||'',at:new Date().toISOString()}));}catch{if(active)setStatus('unsupported');}}
  void check();return()=>{active=false;received?.remove();action?.remove();};
 },[]);
 useEffect(()=>{if(status==='on')void sync({quiet:true});},[status,league.id,league.activeWeek,names.join('|'),preferences.hours24,preferences.hours12,preferences.hours1]);
 return <section className={panel}>
  <p className="score-label text-emerald-300">NOTIFICATION CENTER</p><h2 className="mt-1 text-xl font-black">NFL pick reminders</h2>
  {status==='unsupported'?<p className="mt-2 text-sm text-slate-400">Notifications are available in the Pickem HQ iPhone app.</p>:<>
   <p className="mt-2 text-sm text-slate-400">We check the first Thursday, Sunday, and Monday kickoff still ahead. Saving a pick refreshes these reminders automatically.</p>
   {names.length>0&&<p className="mt-3 rounded-xl border border-amber-800 bg-amber-950/35 p-3 text-sm text-amber-200">Still needs a pick: <b>{names.join(', ')}</b>.</p>}
   {status==='on'&&<div className="mt-4 space-y-2">{choices.map(choice=><button key={choice.key} type="button" aria-pressed={preferences[choice.key]} onClick={()=>changePreference(choice.key)} className={`flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition ${preferences[choice.key]?'border-emerald-500/70 bg-emerald-950/35':'border-slate-700 bg-slate-950/35'}`}><span><span className="block font-bold text-slate-100">{choice.title}</span><span className="mt-1 block text-sm text-slate-400">{choice.detail}</span></span><span className={`rounded-full px-3 py-1 text-xs font-black ${preferences[choice.key]?'bg-emerald-400 text-slate-950':'bg-slate-800 text-slate-300'}`}>{preferences[choice.key]?'ON':'OFF'}</span></button>)}</div>}
   <div className="mt-5">{status!=='on'?<button disabled={busy} className={primary} onClick={enable}>{busy?'Working…':'Turn on notifications'}</button>:<button disabled={busy} className="sports-action" onClick={()=>void sync()}>Sync pick reminders</button>}</div>
   {message&&<p role="status" className="mt-4 text-sm text-emerald-300">{message}</p>}
   <div className="mt-6 border-t border-slate-800 pt-5"><div className="flex items-center justify-between gap-3"><div><p className="score-label text-sky-300">RECENT</p><h3 className="mt-1 font-black">Notification inbox</h3></div>{inbox.length>0&&<button className="text-sm text-slate-400 underline" onClick={()=>{setInbox([]);write(inboxStorageKey,[]);}}>Clear</button>}</div>{inbox.length?<div className="mt-3 space-y-2">{inbox.map(item=><article key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><strong className="block text-sm">{item.title}</strong><p className="mt-1 text-sm text-slate-400">{item.body}</p><time className="mt-2 block text-xs text-slate-500">{new Date(item.at).toLocaleString()}</time></article>)}</div>:<p className="mt-3 text-sm text-slate-500">Received Pickem HQ reminders will appear here.</p>}</div>
  </>}
 </section>;
}

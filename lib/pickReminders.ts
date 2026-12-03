'use client';

import {isNativeApp} from '@/lib/supabaseClient';

export type ReminderPreferenceKey='hours24'|'hours12'|'hours1';
export type ReminderPreferences=Record<ReminderPreferenceKey,boolean>;

export const reminderPreferenceStorageKey='pickemhq.notification-preferences.v3';
export const defaultReminderPreferences:ReminderPreferences={hours24:true,hours12:true,hours1:true};

const offsets:{key:ReminderPreferenceKey;hours:number;label:string}[]=[
 {key:'hours24',hours:24,label:'24 hours before'},
 {key:'hours12',hours:12,label:'12 hours before'},
 {key:'hours1',hours:1,label:'1 hour before'},
];
const scheduledIdsStorageKey='pickemhq.scheduled-pick-reminder-ids.v1';

function read<T>(key:string,fallback:T):T {try{const value=window.localStorage.getItem(key);return value?JSON.parse(value):fallback;}catch{return fallback;}}
function write(key:string,value:unknown){try{window.localStorage.setItem(key,JSON.stringify(value));}catch{}}
function notificationId(leagueId:string,windowKey:string,offset:number){let hash=0;for(const char of `${leagueId}:${windowKey}:${offset}`)hash=(hash*31+char.charCodeAt(0))|0;return 400000+Math.abs(hash%500000);}

function kickoffWindows(games:any[]){
 const now=Date.now();const buckets=new Map<string,any>();
 for(const game of games||[]){
  const kickoff=Date.parse(game.kickoff);
  if(game.status!=='scheduled'||!Number.isFinite(kickoff)||kickoff<=now)continue;
  const date=new Date(kickoff);
  const day=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'America/New_York'}).format(date);
  if(!['Thu','Sun','Mon'].includes(day))continue;
  const dateLabel=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric'}).format(date);
  const key=`${dateLabel}-${day}`;
  const existing=buckets.get(key);
  if(!existing||kickoff<Date.parse(existing.kickoff))buckets.set(key,game);
 }
 return Array.from(buckets.values()).sort((a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff));
}

export function readReminderPreferences():ReminderPreferences {return {...defaultReminderPreferences,...read<Partial<ReminderPreferences>>(reminderPreferenceStorageKey,{})};}
export function saveReminderPreferences(preferences:ReminderPreferences){write(reminderPreferenceStorageKey,preferences);}

export async function clearPickReminders(){
 if(!isNativeApp)return;
 const {LocalNotifications}=await import('@capacitor/local-notifications');
 const previous=read<number[]>(scheduledIdsStorageKey,[]);
 if(previous.length)await LocalNotifications.cancel({notifications:previous.map(id=>({id}))});
 write(scheduledIdsStorageKey,[]);
}

export function missingLifeNames(league:any){
 if(league?.config?.format!=='survivor')return [] as string[];
 const managed=new Set(league.managedEntryIds||[]);
 return (league.entries||[]).filter((entry:any)=>managed.has(entry.id)&&entry.alive&&!league.picks?.some((pick:any)=>pick.entryId===entry.id&&pick.week===league.activeWeek)).map((entry:any)=>entry.name||`Life ${entry.entryNumber||''}`.trim());
}
function lifeText(names:string[]){if(names.length===1)return `${names[0]} needs a pick`;if(names.length===2)return `${names[0]} and ${names[1]} need picks`;if(names.length===3)return `${names[0]}, ${names[1]}, and ${names[2]} need picks`;return `${names.length} lives need picks`;}

function reminderCopy(game:any,offset:number){
 const kickoff=Date.parse(game.kickoff);const date=new Date(kickoff);
 const weekday=new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'America/New_York'}).format(date);
 const time=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'}).format(date);
 const matchup=`${game.away.code} or ${game.home.code}`;
 if(offset===1)return {title:'Pickem HQ · Last chance',body:`Kickoff is in one hour. Lock in your pick before ${game.away.code} @ ${game.home.code}.`};
 if(weekday==='Thursday')return {title:'Pickem HQ · Thursday Night',body:`Are you picking ${matchup} on Thursday night? Make your pick now.`};
 if(weekday==='Sunday')return {title:'Pickem HQ · Sunday slate',body:`The Sunday ${time} slate is ${offset===24?'tomorrow':`${offset} hours`} away. Make your picks now.`};
 if(weekday==='Monday')return {title:'Pickem HQ · Monday Night',body:`Monday Night Football is ${offset===24?'tomorrow':`${offset} hours`} away. Lock in your pick now.`};
 return {title:'Pickem HQ · Picks needed',body:`${weekday} football starts in ${offset} hours. Make your pick now.`};
}

export async function syncLeaguePickReminders(league:any, preferences=readReminderPreferences()){
 return syncPickReminders([league],preferences);
}

export async function syncPickReminders(leagues:any[], preferences=readReminderPreferences()){
 if(!isNativeApp)return {supported:false,scheduled:0,missing:0,windows:0};
 const {LocalNotifications}=await import('@capacitor/local-notifications');
 const permission=await LocalNotifications.checkPermissions();
 if(permission.display!=='granted')return {supported:true,granted:false,scheduled:0,missing:0,windows:0};
 const previous=read<number[]>(scheduledIdsStorageKey,[]);
 if(previous.length)await LocalNotifications.cancel({notifications:previous.map(id=>({id}))});
 const names=leagues.flatMap(missingLifeNames);const windows=leagues.flatMap(league=>kickoffWindows(league?.games||[]).map(game=>({league,game})));
 if(!names.length){write(scheduledIdsStorageKey,[]);return {supported:true,granted:true,scheduled:0,missing:0,windows:windows.length};}
 const notifications:any[]=[];
 for(const {league,game} of windows){if(!missingLifeNames(league).length)continue;for(const offset of offsets){if(!preferences[offset.key])continue;const at=new Date(Date.parse(game.kickoff)-offset.hours*60*60*1000);if(at.getTime()<=Date.now()+5000)continue;const copy=reminderCopy(game,offset.hours);notifications.push({id:notificationId(league.id,game.id,offset.hours),title:copy.title,body:copy.body,schedule:{at},sound:'default',extra:{leagueId:league.id,screen:'picks'}});}}
 if(notifications.length)await LocalNotifications.schedule({notifications});
 write(scheduledIdsStorageKey,notifications.map(notification=>notification.id));
 return {supported:true,granted:true,scheduled:notifications.length,missing:names.length,windows:windows.length};
}

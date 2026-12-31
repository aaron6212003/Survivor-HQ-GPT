import {apiUrl} from '@/lib/apiUrl';
import {hockeyDate} from '@/lib/hq/nhl.mjs';
import {iceWeekKey} from '@/lib/hq/iceFormat.mjs';

type League={id:string;name:string;format?:string;pickDates?:Record<number,string>};
const key=(id:string)=>`hq.ice.reminder.${id}`;
const idsKey=(id:string)=>`hq.ice.reminder.ids.${id}`;
export function iceRemindersEnabled(id:string){return localStorage.getItem(key(id))==='yes'}
export function setIceRemindersEnabled(id:string,on:boolean){localStorage.setItem(key(id),on?'yes':'no')}
export async function syncIceReminders(league:League){
 const {LocalNotifications}=await import('@capacitor/local-notifications');
 const previous=JSON.parse(localStorage.getItem(idsKey(league.id))||'[]') as number[];
 if(previous.length)await LocalNotifications.cancel({notifications:previous.map(id=>({id}))});
 localStorage.setItem(idsKey(league.id),'[]');
 if(!iceRemindersEnabled(league.id))return 0;
 if((await LocalNotifications.checkPermissions()).display!=='granted')return 0;
 const today=hockeyDate(),week=iceWeekKey(today);
 const saved=Object.values(league.pickDates??{}).filter(date=>date&&iceWeekKey(date)===week);
 if(league.format==='weekly-five'&&saved.length>=5)return 0;
 const days=Array.from({length:8},(_,day)=>day).filter(day=>iceWeekKey(hockeyDate(day))===week);
 const results=await Promise.allSettled(days.map(async day=>{const response=await fetch(apiUrl('/api/nhl?day='+day));if(!response.ok)throw Error('Schedule unavailable');return await response.json()}));
 const notifications:{id:number;title:string;body:string;schedule:{at:Date}}[]=[];
 let index=0;
 for(const result of results){
  if(result.status!=='fulfilled')continue;
  const board=result.value as {date:string;games:{start:number;status:string}[]};
  if(league.format==='saturday'&&new Date(board.date+'T12:00:00Z').getUTCDay()!==6)continue;
  if((league.format==='daily'||league.format==='saturday')&&saved.includes(board.date))continue;
  const first=board.games.filter(game=>game.status==='Scheduled'&&game.start>Date.now()).sort((a,b)=>a.start-b.start)[0];
  if(!first)continue;
  for(const hours of [24,12,1]){
   const at=first.start-hours*3600000;
   if(at<Date.now()+60000)continue;
   const id=940000+Math.abs(Array.from(league.id).reduce((hash,char)=>(hash*31+char.charCodeAt(0))|0,0)%1000)*100+index++;
   const slate=league.format==='saturday'?'Saturday showdown':new Date(first.start).toLocaleDateString('en-US',{weekday:'long',timeZone:'America/New_York'})+' slate';
   notifications.push({id,title:league.name,body:`${slate} starts in ${hours} ${hours===1?'hour':'hours'}. ${league.format==='weekly-five'?`${5-saved.length} picks left this week.`:'Make your pick before puck drop.'}`,schedule:{at:new Date(at)}});
  }
 }
 if(notifications.length)await LocalNotifications.schedule({notifications});
 localStorage.setItem(idsKey(league.id),JSON.stringify(notifications.map(item=>item.id)));
 return notifications.length;
}

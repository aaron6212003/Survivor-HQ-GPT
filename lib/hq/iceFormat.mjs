export const ICE_FORMATS={
 'every-game':{label:'Every game',rule:'Pick any game. Each pick locks at puck drop.'},
 daily:{label:'One game a day',rule:'Pick one game each day. You may switch games until your pick locks at puck drop.'},
 'weekly-five':{label:'Five games a week',rule:'Pick up to five games each Monday–Sunday week. Each pick locks at puck drop.'},
 saturday:{label:'Saturday showdown',rule:'Pick Saturday games only. Each pick locks at puck drop.'}
};
export const iceFormat=key=>ICE_FORMATS[key]??ICE_FORMATS['every-game'];
export function iceWeekKey(date){
 const day=new Date(date+'T12:00:00Z');
 day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);
 return day.toISOString().slice(0,10);
}
export function iceWeekOffsets(today){
 const weekday=new Date(today+'T12:00:00Z').getUTCDay();
 const monday=-((weekday+6)%7);
 return Array.from({length:7},(_,i)=>monday+i);
}
export function nextIceWeekKey(today){
 const monday=new Date(iceWeekKey(today)+'T12:00:00Z');
 monday.setUTCDate(monday.getUTCDate()+7);
 return monday.toISOString().slice(0,10);
}

import {NextResponse} from 'next/server';
import {hockeyDate,scoreboard} from '@/lib/hq/nhl.mjs';
import {linesForBoard} from '@/lib/hq/nhlOdds.mjs';

export const dynamic='force-dynamic';
type Cache={expires:number;events:any[];updatedAt:string};
const globalCache=globalThis as typeof globalThis & {hqNhlOddsCache?:Cache};

export async function GET(request:Request){
 const offset=Number(new URL(request.url).searchParams.get('day')??'0');
 if(!Number.isInteger(offset)||offset<0||offset>7)return NextResponse.json({error:'Invalid day'},{status:400});
 const key=process.env.ODDS_API_KEY;
 if(!key)return NextResponse.json({games:{},updatedAt:null,available:false});
 try{
  let cache=globalCache.hqNhlOddsCache;
  if(!cache||cache.expires<Date.now()){
   const response=await fetch(`https://api.the-odds-api.com/v4/sports/icehockey_nhl/odds?apiKey=${encodeURIComponent(key)}&regions=us&markets=h2h,spreads,totals&oddsFormat=american`,{
    next:{revalidate:3600},signal:AbortSignal.timeout(8000)
   });
   if(!response.ok)throw Error('Odds unavailable');
   const events=await response.json();
   if(!Array.isArray(events))throw Error('Invalid odds');
   cache={events,updatedAt:new Date().toISOString(),expires:Date.now()+60*60_000};
   globalCache.hqNhlOddsCache=cache;
   const remaining=Number(response.headers.get('x-requests-remaining'));
   if(Number.isFinite(remaining)&&remaining<60)cache.expires=Date.now()+6*60*60_000;
  }
  const board=await scoreboard(hockeyDate(offset));
  return NextResponse.json({games:linesForBoard(board,cache.events),updatedAt:cache.updatedAt,available:true},{headers:{'Cache-Control':'public, s-maxage=300, stale-while-revalidate=900'}});
 }catch{
  return NextResponse.json({games:{},updatedAt:null,available:false},{headers:{'Cache-Control':'public, s-maxage=60'}});
 }
}

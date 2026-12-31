'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {apiUrl} from '@/lib/apiUrl';
import {hq} from '@/lib/hq/client';
import {useAccount} from '@/components/AccountProvider';
import {hockeyDate} from '@/lib/hq/nhl.mjs';
import type {scoreboard} from '@/lib/hq/nhl.mjs';
import {iceWeekOffsets} from '@/lib/hq/iceFormat.mjs';
import s from '@/components/SportHome.module.css';

type Board=Awaited<ReturnType<typeof scoreboard>>;
type Lines={awayLine:string|null;homeLine:string|null;awayMoneyline:string|null;homeMoneyline:string|null;total:string|null;book:string};
type League={id:string;name:string;format?:string};
export default function NhlMatrix(){
 const {session}=useAccount();
 const [leagues,setLeagues]=useState<League[]>([]),[selected,setSelected]=useState('');
 const [boards,setBoards]=useState<Board[]>([]),[lines,setLines]=useState<Record<number,Lines>>({});
 const [filter,setFilter]=useState('All'),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{if(!session)return;let active=true;hq({action:'iceList'}).then(async result=>{if(!active)return;setLeagues(result.leagues);const first=result.leagues[0];if(first){setSelected(first.id);const details=await hq({action:'iceView',leagueId:first.id});if(active)setLeagues((result.leagues as League[]).map(item=>item.id===first.id?{...item,format:details.format}:item));}}).catch(()=>{});return()=>{active=false}},[session]);
 useEffect(()=>{let active=true;const offsets=iceWeekOffsets(hockeyDate()).filter(offset=>offset>=0);setLoading(true);setError('');void Promise.all(offsets.map(async offset=>{const [schedule,odds]=await Promise.all([fetch(apiUrl('/api/nhl?day='+offset)).then(response=>response.ok?response.json():null),fetch(apiUrl('/api/nhl/odds?day='+offset)).then(response=>response.ok?response.json():null)]);return {schedule,odds}})).then(results=>{if(!active)return;setBoards(results.map(result=>result.schedule).filter(Boolean));setLines(Object.assign({},...results.map(result=>result.odds?.games??{})));}).catch(()=>{if(active)setError('Could not load this week’s NHL games. Try again later.')}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);
 const league=leagues.find(item=>item.id===selected);
 const games=boards.flatMap(board=>board.games.map(game=>({...game,date:board.date}))).filter(game=>game.status==='Scheduled'&&game.start>Date.now()&&(league?.format!=='saturday'||new Date(game.date+'T12:00:00Z').getUTCDay()===6)).filter(game=>filter==='All'||!!lines[game.id]&&(filter==='With lines'||filter==='Favorites'&&!!lines[game.id].awayMoneyline&&!!lines[game.id].homeMoneyline));
 return <main className={s.home} data-ice="true"><Link className={s.iceBack} href="/leagues#More">← Back to NHL</Link><header className={s.heading}><div><small>NHL · RESEARCH</small><h1>Ice Matrix</h1><p>Compare this week’s matchups and available lines. Research here never saves a pick.</p></div></header>
  {!!leagues.length&&<label className={s.iceMatrixLeague}>League<select value={selected} onChange={async event=>{const id=event.target.value;setSelected(id);try{const detail=await hq({action:'iceView',leagueId:id});setLeagues(old=>old.map(item=>item.id===id?{...item,format:detail.format}:item))}catch{}}}>{leagues.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
  <div className={s.iceMatrixFilters}>{['All','With lines'].map(value=><button key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value}</button>)}</div>
  {loading&&<p>Loading this week’s games…</p>}{error&&<p role="alert">{error}</p>}{!loading&&!error&&!games.length&&<p>No upcoming games match this view.</p>}
  {games.map(game=>{const odds=lines[game.id];return <article className={s.iceMatrixGame} key={game.id}><div><small>{new Date(game.start).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})} ET</small><strong>{game.away.code} @ {game.home.code}</strong><span>{game.away.name} at {game.home.name}</span></div>{odds?<dl><div><dt>Puck line</dt><dd>{game.away.code} {odds.awayLine??'—'} · {game.home.code} {odds.homeLine??'—'}</dd></div><div><dt>Moneyline</dt><dd>{game.away.code} {odds.awayMoneyline??'—'} · {game.home.code} {odds.homeMoneyline??'—'}</dd></div><div><dt>Goals</dt><dd>O/U {odds.total??'—'}</dd></div></dl>:<p>Lines not available yet.</p>}</article>})}
 </main>;
}

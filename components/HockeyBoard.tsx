'use client';
import AppLoader from './AppLoader';
import {useEffect,useState} from 'react';
import {apiUrl} from '@/lib/apiUrl';
import {hockeyDate} from '@/lib/hq/nhl.mjs';
import type {scoreboard} from '@/lib/hq/nhl.mjs';
import styles from './SportHome.module.css';

type Board=Awaited<ReturnType<typeof scoreboard>>;
type GameLines={awayLine:string|null;homeLine:string|null;total:string|null;awayMoneyline:string|null;homeMoneyline:string|null;book:string;updatedAt:string|null};
const time=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});

export default function HockeyBoard({saved,save,busy,readOnly,preview,format='every-game'}:{saved?:Record<number,string>;save?:(date:string,id:number,team:string)=>void;busy?:boolean;readOnly?:boolean;preview?:boolean;format?:string}={}){
  const [favorite,setFavorite]=useState('');
  useEffect(()=>{setFavorite(localStorage.getItem('hq.ice.team')||'')},[]);
  const [filter,setFilter]=useState('All');
  const [day,setDay]=useState(0);
  const [board,setBoard]=useState<Board>();
  const [lines,setLines]=useState<Record<number,GameLines>>({});
  const [failed,setFailed]=useState(false);
  const [practice,setPicks]=useState<Record<number,string>>({});
  const picks=saved??practice;
  const [retry,setRetry]=useState(0);
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    async function refresh(){
      if(controller.signal.aborted)return;
      setNow(Date.now());
      try{
        const res=await fetch(apiUrl('/api/nhl?day='+day),{signal:controller.signal,cache:'no-store'});
        if(!res.ok)throw Error();
        const data=await res.json();
        if(controller.signal.aborted)return;
        setBoard(data);
        setFailed(false);
      }catch{
        if(controller.signal.aborted)return;
        setFailed(true);
      }
      timer=setTimeout(refresh,30000);
    }
    refresh();
    return ()=>{controller.abort();clearTimeout(timer)};
  },[day,retry]);
  useEffect(()=>{
    const controller=new AbortController();
    setLines({});
    if(day<0)return ()=>controller.abort();
    void fetch(apiUrl('/api/nhl/odds?day='+Math.max(0,day)),{signal:controller.signal})
      .then(res=>res.ok?res.json():null).then(data=>{if(!controller.signal.aborted)setLines(data?.games??{})}).catch(()=>{});
    return ()=>controller.abort();
  },[day]);
  const visible=board?.games.filter(g=>!readOnly||filter==='All'||g.status.startsWith(filter))??[];
  return <>
    <div className={`${styles.tabs} ${styles.dayTabs}`} role="group" aria-label="Game day">
      {(readOnly?Array.from({length:9},(_,i)=>i-1):Array.from({length:8},(_,i)=>i)).map(i=>
        <button key={i} aria-pressed={day===i} onClick={()=>{
          if(day!==i){setBoard(undefined);setFailed(false);setDay(i)}
        }}>{i===-1?'Yesterday':i===0?'Today':i===1?'Tomorrow':new Date(hockeyDate(i)+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',day:'numeric',timeZone:'UTC'})}</button>)}
    </div>
    {readOnly&&<div className={styles.filters}>{['All','Live','Final'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>}
    {failed?<button role="button" onClick={()=>setRetry(n=>n+1)}>
      {board?'Scores may be outdated':'Scores unavailable'} · Retry
    </button>:!board?<AppLoader compact/>:null}
    {board&&<>
      <small>{new Date(board.date+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})} · Eastern time</small>
      {format==='saturday'&&new Date(board.date+'T12:00:00Z').getUTCDay()!==6&&!readOnly&&<p>This league picks Saturday games. Choose Saturday above.</p>}
      {!board.games.length&&<p>No games scheduled.</p>}
      {!!board.games.length&&!visible.length&&<p>No {filter.toLowerCase()} games for this day.</p>}
      {visible.map(g=>{
        const open=g.status==='Scheduled'&&now<g.start&&!failed&&(readOnly||format!=='saturday'||new Date(board.date+'T12:00:00Z').getUTCDay()===6);
        const label=g.status==='Scheduled'?(now>=g.start?'Awaiting update':time.format(g.start)):g.status;
        const odds=lines[g.id];
        return <article key={g.id} className={styles.match}>
          <div className={styles.matchTop}><strong>{label}{g.status==='Scheduled'?' ET':''}</strong>{g.venue&&<span>{g.venue}</span>}</div>
          <div className={readOnly?styles.scores:styles.game}>
          {[g.away,g.home].map((team,index)=>
            <button key={team.code} aria-label={[(index?'Home':'Away'),team.name,team.score].join(' ')} disabled={!open||busy||readOnly} aria-pressed={picks[g.id]===team.code}
              onClick={()=>{if(Date.now()<g.start)save?save(board.date,g.id,team.code):setPicks(old=>({...old,[g.id]:team.code}))}}>
              <span className={styles.club}><img src={team.logo} alt="" loading="lazy"/><span>{favorite===team.code?'★ ':''}{team.code}<em>{team.name} · {index?'Home':'Away'}{team.record?' · '+team.record:''}</em></span></span>
              <b>{picks[g.id]===team.code?'✓ ':''}{team.score??''}</b>
            </button>)}
        </div>
        {odds&&<div className={styles.lines} aria-label="Game lines for reference">
          {(odds.awayLine||odds.homeLine)&&<div><small>Puck line</small><span>{g.away.code} {odds.awayLine??'—'} · {g.home.code} {odds.homeLine??'—'}</span></div>}
          {odds.total&&<div><small>Goals total</small><span>O/U {odds.total}</span></div>}
          {(odds.awayMoneyline||odds.homeMoneyline)&&<div><small>Moneyline</small><span>{g.away.code} {odds.awayMoneyline??'—'} · {g.home.code} {odds.homeMoneyline??'—'}</span></div>}
          <p>{odds.book} · Lines for reference</p>
        </div>}
        </article>
      })}
      {!readOnly&&<p>{save&&!preview?'Picks save automatically and lock at puck drop.':'Practice picks reset on exit.'}</p>}
    </>}
  </>
}

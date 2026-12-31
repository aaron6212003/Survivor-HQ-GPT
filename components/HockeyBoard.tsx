'use client';
import AppLoader from './AppLoader';
import {useEffect,useState} from 'react';
import {apiUrl} from '@/lib/apiUrl';
import {hockeyDate} from '@/lib/hq/nhl.mjs';
import type {scoreboard} from '@/lib/hq/nhl.mjs';
import {iceFormat,iceWeekKey} from '@/lib/hq/iceFormat.mjs';
import styles from './SportHome.module.css';

type Board=Awaited<ReturnType<typeof scoreboard>>;
type GameLines={awayLine:string|null;homeLine:string|null;total:string|null;awayMoneyline:string|null;homeMoneyline:string|null;book:string;updatedAt:string|null};
const time=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});

export default function HockeyBoard({saved,pickDates,save,busy,readOnly,preview,format='every-game'}:{saved?:Record<number,string>;pickDates?:Record<number,string>;save?:(date:string,id:number,team:string|null)=>Promise<boolean|string>|boolean;busy?:boolean;readOnly?:boolean;preview?:boolean;format?:string}={}){
  const [favorite,setFavorite]=useState('');
  useEffect(()=>{setFavorite(localStorage.getItem('hq.ice.team')||'')},[]);
  const [filter,setFilter]=useState('All');
  const [day,setDay]=useState(0);
  const [board,setBoard]=useState<Board>();
  const [lines,setLines]=useState<Record<number,GameLines>>({});
  const [failed,setFailed]=useState(false);
  const [practice,setPicks]=useState<Record<number,string>>({});
  const [saving,setSaving]=useState<{id:number;team:string|null}|null>(null);
  const [pickNotice,setPickNotice]=useState('');
  const [trayOpen,setTrayOpen]=useState(false);
  const picks=saved??practice;
  const [retry,setRetry]=useState(0);
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    if(format==='saturday'&&!readOnly){
      const offset=Array.from({length:8},(_,i)=>i).find(i=>new Date(hockeyDate(i)+'T12:00:00Z').getUTCDay()===6);
      if(offset!==undefined)setDay(offset);
    }
  },[format,readOnly]);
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
  const selectedDate=board?.date??hockeyDate(day);
  const week=iceWeekKey(selectedDate);
  const usedThisWeek=Object.values(pickDates??{}).filter(date=>date&&iceWeekKey(date)===week).length;
  const pickedToday=Object.values(pickDates??{}).some(date=>date===selectedDate);
  const dayPickId=Object.keys(pickDates??{}).find(id=>pickDates?.[Number(id)]===selectedDate);
  const dayPick=board?.games.find(g=>String(g.id)===dayPickId);
  const dayLocked=!!dayPick&&(dayPick.status!=='Scheduled'||now>=dayPick.start);
  const summary=readOnly?'Live scores and results':format==='weekly-five'?`${usedThisWeek} of 5 picks used this week`:
    format==='daily'?(pickedToday?'Today’s pick is saved':'Choose one game today'):
    format==='saturday'?'Pick Saturday games':'Choose your winners';
  async function choose(date:string,id:number,team:string|null){
    if(saving||busy)return;
    setPickNotice(team?'Saving pick…':'Removing pick…');setSaving({id,team});
    try{
      if(!save){setPicks(old=>{const next={...old};if(team)next[id]=team;else delete next[id];return next});setPickNotice(team?'Pick saved':'Pick removed');return}
      const result=await save(date,id,team);
      setPickNotice(result===true?(team?'Pick saved':'Pick removed'):typeof result==='string'?result:'Could not update this pick. Try again.');
    }catch(e){setPickNotice(e instanceof Error?e.message:'Could not save this pick. Try again.')}
    finally{setSaving(null)}
  }
  return <>
    {format!=='saturday'||readOnly?<div className={`${styles.tabs} ${styles.dayTabs}`} role="group" aria-label="Game day">
      {(readOnly?Array.from({length:9},(_,i)=>i-1):Array.from({length:8},(_,i)=>i)).map(i=>
        <button key={i} aria-pressed={day===i} onClick={()=>{
          if(day!==i){setBoard(undefined);setFailed(false);setPickNotice('');setDay(i)}
        }}>{i===-1?'Yesterday':i===0?'Today':i===1?'Tomorrow':new Date(hockeyDate(i)+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',day:'numeric',timeZone:'UTC'})}</button>)}
    </div>:null}
    {readOnly&&<div className={styles.filters}>{['All','Live','Final'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>}
    <div className={styles.iceBoardSummary}><strong>{summary}</strong>{!readOnly&&<span>{iceFormat(format).rule}</span>}</div>
    {pickNotice&&<p role="status" className={styles.icePickNotice}>{pickNotice}</p>}
    {failed?<button role="button" onClick={()=>setRetry(n=>n+1)}>
      {board?'Scores may be outdated':'Scores unavailable'} · Retry
    </button>:!board?<AppLoader compact/>:null}
    {board&&<>
      <small>{new Date(board.date+'T12:00Z').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'})} · Eastern time</small>
      {!board.games.length&&<p>No games scheduled.</p>}
      {!!board.games.length&&!visible.length&&<p>No {filter.toLowerCase()} games for this day.</p>}
      {visible.map(g=>{
        const open=g.status==='Scheduled'&&now<g.start&&!failed&&(readOnly||format!=='saturday'||new Date(board.date+'T12:00:00Z').getUTCDay()===6);
        const label=g.status==='Scheduled'?(now>=g.start?'Awaiting update':time.format(g.start)):g.status;
        const odds=lines[g.id];
        const selected=saving?.id===g.id?saving.team:picks[g.id];
        const quotaFull=format==='weekly-five'&&usedThisWeek>=5&&!picks[g.id];
        const dailyLocked=format==='daily'&&dayLocked&&String(g.id)!==dayPickId;
        return <article key={g.id} className={styles.iceCard}>
          <div className={styles.iceCardTop}><strong>{label}{g.status==='Scheduled'?' ET':''}</strong><span>{g.venue}</span></div>
          <div className={styles.iceTeamTiles}>
            {[g.away,g.home].map((team,index)=><button type="button" key={team.code} aria-label={`${selected===team.code?'Remove':'Pick'} ${team.name} (${team.code})`} aria-pressed={selected===team.code}
              disabled={readOnly||!open||busy||!!saving||(quotaFull&&selected!==team.code)||dailyLocked}
              onClick={()=>void choose(board.date,g.id,selected===team.code?null:team.code)}>
              <img src={team.logo} alt="" loading="lazy"/><strong>{favorite===team.code?'★ ':''}{team.code} {selected===team.code?'✓':''}</strong>
              <span>{team.name}</span><small>{index?'Home':'Away'}{team.record?' · '+team.record:''}</small>
              {readOnly&&team.score!==null&&<b>{team.score}</b>}
            </button>)}
          </div>
          {odds&&<details className={styles.iceOdds}><summary><span>Game lines</span><b>{(odds.awayLine||odds.homeLine)?`${g.away.code} ${odds.awayLine??'—'} · ${g.home.code} ${odds.homeLine??'—'}`:''}{odds.total?` · O/U ${odds.total}`:''}</b></summary>
            <p>Puck line: {g.away.code} {odds.awayLine??'—'} · {g.home.code} {odds.homeLine??'—'}</p>
            <p>Goals total: O/U {odds.total??'—'}</p>
            <p>Moneyline: {g.away.code} {odds.awayMoneyline??'—'} · {g.home.code} {odds.homeMoneyline??'—'}</p>
            <small>{odds.book} · For reference only</small>
          </details>}
        </article>
      })}
      {!readOnly&&preview&&<p>Practice picks reset on exit.</p>}
    </>}
    {!readOnly&&Object.keys(picks).length>0&&<>
      <button type="button" className={styles.floatingPicks} onClick={event=>{event.stopPropagation();setTrayOpen(true)}} aria-label={`View your ${Object.keys(picks).length} picks`}>{Object.keys(picks).length} {Object.keys(picks).length===1?'pick':'picks'} <span>↑</span></button>
      {trayOpen&&<div className={styles.picksOverlay} role="presentation" onClick={event=>{if(event.target===event.currentTarget)setTrayOpen(false)}}><section className={styles.picksSheet} role="dialog" aria-modal="true" aria-label="Your NHL picks"><div className={styles.picksSheetTop}><h2>Your picks</h2><button onClick={()=>setTrayOpen(false)}>Close</button></div><p>{iceFormat(format).label} · {Object.keys(picks).length} selected</p><div className={styles.picksSheetList}>{Object.entries(picks).sort((a,b)=>(pickDates?.[Number(a[0])]||'').localeCompare(pickDates?.[Number(b[0])]||'')).map(([id,team])=><div key={id}><strong>{team}</strong><span>{pickDates?.[Number(id)]||'Practice pick'}</span></div>)}</div></section></div>}
    </>}
  </>
}

'use client';
import AppLoader from './AppLoader';
import {useEffect,useState} from 'react';
import {apiUrl} from '@/lib/apiUrl';
import {hockeyDate} from '@/lib/hq/nhl.mjs';
import type {scoreboard} from '@/lib/hq/nhl.mjs';
import {iceFormat,iceWeekKey,iceWeekOffsets} from '@/lib/hq/iceFormat.mjs';
import styles from './SportHome.module.css';

type Board=Awaited<ReturnType<typeof scoreboard>>;
type GameLines={awayLine:string|null;homeLine:string|null;total:string|null;awayMoneyline:string|null;homeMoneyline:string|null;book:string;updatedAt:string|null};
type PickDetail={away?:{code:string;name:string;logo:string};home?:{code:string;name:string;logo:string};venue?:string;date:string;start?:number|null;winner?:string|null};
const time=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});

export default function HockeyBoard({saved,pickDates,pickDetails,save,busy,readOnly,preview,format='every-game'}:{saved?:Record<number,string>;pickDates?:Record<number,string>;pickDetails?:Record<number,PickDetail>;save?:(date:string,id:number,team:string|null)=>Promise<boolean|string>|boolean;busy?:boolean;readOnly?:boolean;preview?:boolean;format?:string}={}){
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
  const [trayGames,setTrayGames]=useState<Record<number,Board['games'][number]>>({});
  const [trayLines,setTrayLines]=useState<Record<number,GameLines>>({});
  const picks=saved??practice;
  const [retry,setRetry]=useState(0);
  const [now,setNow]=useState(Date.now);
  const today=hockeyDate();
  const offsets=iceWeekOffsets(today);
  const weekStart=hockeyDate(offsets[0]);
  const weekEnd=hockeyDate(offsets[6]);
  useEffect(()=>{
    if(format==='saturday'&&!readOnly){
      setDay(iceWeekOffsets(hockeyDate())[5]);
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
  useEffect(()=>{
    if(!trayOpen)return;
    const controller=new AbortController();
    const missing=Array.from(new Set(Object.keys(picks).map(id=>pickDates?.[Number(id)]).filter((date):date is string=>!!date&&iceWeekKey(date)===iceWeekKey(today)))).filter(date=>Object.entries(picks).some(([id])=>pickDates?.[Number(id)]===date&&!pickDetails?.[Number(id)]?.away));
    void Promise.allSettled(missing.map(async date=>{
      const offset=Math.round((Date.parse(date)-Date.parse(today))/86400000);
      const res=await fetch(apiUrl('/api/nhl?day='+offset),{signal:controller.signal});
      if(!res.ok)return;
      const data:Board=await res.json();
      if(!controller.signal.aborted)setTrayGames(old=>({...old,...Object.fromEntries(data.games.map(game=>[game.id,game]))}));
    }));
    const futureDates=Array.from(new Set(Object.keys(picks).map(id=>pickDates?.[Number(id)]).filter((date):date is string=>!!date&&date>=today&&iceWeekKey(date)===iceWeekKey(today))));
    void Promise.allSettled(futureDates.map(async date=>{
      const offset=Math.round((Date.parse(date)-Date.parse(today))/86400000);
      const res=await fetch(apiUrl('/api/nhl/odds?day='+offset),{signal:controller.signal});
      if(!res.ok)return;
      const data=await res.json();
      if(!controller.signal.aborted)setTrayLines(old=>({...old,...data.games}));
    }));
    return ()=>controller.abort();
  },[trayOpen,pickDates,pickDetails,picks,today]);
  const visible=board?.games.filter(g=>!readOnly||filter==='All'||g.status.startsWith(filter))??[];
  const selectedDate=board?.date??hockeyDate(day);
  const week=iceWeekKey(today);
  const weeklyPicks=Object.entries(picks).filter(([id])=>preview||pickDates?.[Number(id)]&&iceWeekKey(pickDates[Number(id)])===week);
  const usedThisWeek=Object.values(pickDates??{}).filter(date=>date&&iceWeekKey(date)===week).length;
  const pickedToday=Object.values(pickDates??{}).some(date=>date===selectedDate);
  const dayPickId=Object.keys(pickDates??{}).find(id=>pickDates?.[Number(id)]===selectedDate);
  const dayPick=board?.games.find(g=>String(g.id)===dayPickId);
  const dayLocked=!!dayPick&&(dayPick.status!=='Scheduled'||now>=dayPick.start);
  const summary=readOnly?'Live scores and results':format==='weekly-five'?usedThisWeek>=5?'You’re set for this week':`${5-usedThisWeek} ${5-usedThisWeek===1?'pick':'picks'} left this week`:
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
    {!readOnly&&<div className={styles.iceWeekHeading}><strong>This week</strong><span>{new Date(weekStart+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})}–{new Date(weekEnd+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})} · ET</span></div>}
    {format!=='saturday'||readOnly?<div className={`${styles.tabs} ${styles.dayTabs}`} role="group" aria-label="Game day">
      {(readOnly?Array.from({length:9},(_,i)=>i-1):offsets).map(i=>
        <button key={i} aria-pressed={day===i} onClick={()=>{
          if(day!==i){setBoard(undefined);setFailed(false);setPickNotice('');setDay(i)}
        }}>{readOnly?(i===-1?'Yesterday':i===0?'Today':i===1?'Tomorrow':new Date(hockeyDate(i)+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',day:'numeric',timeZone:'UTC'})):new Date(hockeyDate(i)+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',day:'numeric',timeZone:'UTC'})}</button>)}
    </div>:null}
    {readOnly&&<div className={styles.filters}>{['All','Live','Final'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>}
    <div className={styles.iceBoardSummary}><strong>{summary}</strong>{!readOnly&&<span>{iceFormat(format).rule}</span>}</div>
    {pickNotice&&<p role="status" className={styles.icePickNotice}>{pickNotice}</p>}
    {failed?<button role="button" onClick={()=>setRetry(n=>n+1)}>
      {board?'Scores may be outdated':'Scores unavailable'} · Retry
    </button>:!board?<AppLoader compact/>:null}
    {board&&<>
      <div className={styles.iceGamesHeading}><strong>{board.date<today?'Results':'Upcoming games'}</strong><small>{new Date(board.date+'T12:00Z').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'})} · ET</small></div>
      {!board.games.length&&<p>No games scheduled.</p>}
      {!!board.games.length&&!visible.length&&<p>No {filter.toLowerCase()} games for this day.</p>}
      {visible.map(g=>{
        const open=g.status==='Scheduled'&&now<g.start&&!failed&&board.date>=today&&(readOnly||format!=='saturday'||new Date(board.date+'T12:00:00Z').getUTCDay()===6);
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
    {!readOnly&&weeklyPicks.length>0&&<>
      <button type="button" className={styles.floatingPicks} onPointerDown={event=>{event.stopPropagation();setTrayOpen(true)}} onClick={event=>{event.stopPropagation();setTrayOpen(true)}} aria-label={`View your ${weeklyPicks.length} picks`}>{weeklyPicks.length} {weeklyPicks.length===1?'pick':'picks'} this week <span>↑</span></button>
      {trayOpen&&<div className={styles.picksOverlay} role="presentation" onPointerDown={event=>{if(event.target===event.currentTarget)setTrayOpen(false)}}><section className={styles.picksSheet} role="dialog" aria-modal="true" aria-label="Your NHL picks"><div className={styles.picksSheetTop}><h2>This week’s picks</h2><button onClick={()=>setTrayOpen(false)}>Close</button></div><p>{iceFormat(format).label} · {weeklyPicks.length} selected</p>{pickNotice&&<p role="status" className={styles.iceTrayNotice}>{pickNotice}</p>}<div className={styles.picksSheetList}>{weeklyPicks.sort((a,b)=>(pickDates?.[Number(a[0])]||'').localeCompare(pickDates?.[Number(b[0])]||'')).map(([id,team])=>{
        const number=Number(id),detail=pickDetails?.[number];
        const game=board?.games.find(g=>g.id===number&&(preview||board.date===(detail?.date||pickDates?.[number])))??trayGames[number];
        const date=detail?.date||pickDates?.[number]||board?.date||today;
        const start=game?.start||detail?.start||null;
        const away=game?.away||detail?.away,home=game?.home||detail?.home;
        const chosen=team===away?.code?away:team===home?.code?home:null;
        const locked=!start||start<=now||!!detail?.winner||!!game&&game.status!=='Scheduled'||date<today;
        const line=trayLines[number]||lines[number];
        const status=detail?.winner?detail.winner===team?'Won':'Lost':game?.status&&game.status!=='Scheduled'?game.status:locked?'Locked':'Open until puck drop';
        return <article key={id} className={styles.iceTrayPick}><div className={styles.iceTrayPickTop}><strong>{away&&home?`${away.code} @ ${home.code}`:team}</strong><span>{status}</span></div><div className={styles.iceTrayPickTeam}>{chosen?.logo&&<img src={chosen.logo} alt=""/>}<div><b>{chosen?.name||team}</b><small>Your pick · {date}{start?' · '+time.format(start)+' ET':''}</small></div></div>{(game?.venue||detail?.venue)&&<small>{game?.venue||detail?.venue}</small>}{line&&<small>Line: {away?.code} {line.awayLine??'—'} · {home?.code} {line.homeLine??'—'} · O/U {line.total??'—'}</small>}<button type="button" disabled={locked||busy||!!saving} onClick={()=>void choose(date,number,null)}>{locked?'Pick locked':'Remove pick'}</button></article>
      })}</div></section></div>}
    </>}
  </>
}

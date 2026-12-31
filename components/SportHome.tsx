'use client';
import {useState,useEffect} from 'react';

import IceAlerts from './IceAlerts';
import IceLeagueAlerts from './IceLeagueAlerts';
import IceLeague from './IceLeague';
import {House,CheckCheck,Trophy,Radio,ChevronRight,Ellipsis} from 'lucide-react';
const dock=[House,CheckCheck,Trophy,Radio,Ellipsis];
import Link from 'next/link';
import styles from './SportHome.module.css';

type League={id:string; name:string; format:string; entryCount:number; season:number; owner:boolean; coOwner:boolean};

export default function SportHome({leagues,week,warning,preview=false}:{preview?:boolean;leagues:League[];week?:number;warning?:string}){
  const [tab,go]=useState('Leagues');
  const [ice,setIce]=useState(preview);
  useEffect(()=>{
    if(preview)return;
    const hash=location.hash.slice(1);
    const hockey=localStorage.getItem('hq.sport')==='NHL';
    setIce(hockey);
    if(['Ranks','More'].includes(hash)||hockey&&['Scores','Picks'].includes(hash))go(hash);
  },[preview]);
  function select(sport:string){
    history.replaceState(history.state,'',location.pathname+location.search);go('Leagues');setIce(sport==='NHL');
    if(preview)return;
    try{localStorage.setItem('hq.sport',sport);window.dispatchEvent(new Event('sportchange'))}catch{}
  }
  return <section data-pass="" className={styles.home} data-ice={ice}>
    <div className={styles.tabs} role="group" aria-label="Sport">
      {['NFL','NHL'].map((sport,index)=><button key={sport} aria-pressed={ice===Boolean(index)} onClick={()=>select(sport)}>{sport}</button>)}
    </div>
    {!ice&&<header className={styles.heading}>
      <div>
        <small>{ice?'NHL · Ice Level':'NFL · Field Pass'}{!ice&&week?' · Week '+week:''}</small>
        <h1>{tab==='Leagues'?'My leagues':tab==='Ranks'?'Leaderboard':tab==='Picks'?'Game night':tab}</h1>
      </div>
    </header>}
    {ice&&!preview&&<div hidden={tab!=='More'}><IceLeagueAlerts/><IceAlerts/></div>}
    {tab==='More'&&<div>{(ice?[['settings','Settings'],['login','Profile'],['nhl-matrix','NHL Ice Matrix'],['support','Support']]:[['settings','Settings'],['login','Profile'],['matrix','NFL Matrix'],['teams','NFL teams'],['bingo','Bingo'],['support','Support']]).map(([url,label])=><Link className={styles.row} href={'/'+url} key={url}>{label} <b>›</b></Link>)}</div>}
    {ice?<div hidden={tab==='More'}><IceLeague preview={preview} tab={tab} go={go}/></div>:tab!=='More'&&<div>

      {warning&&<p role="status">{warning}</p>}
      {preview&&<Link className={styles.league} href="/test-league"><small>Practice · NFL</small><h2>Play with friends</h2><p>Make picks and run a practice round.</p><ChevronRight aria-hidden/></Link>}
      {!preview&&!leagues.length&&<h2>Create or join your first league</h2>}
      {leagues.map(l=><Link className={styles.league} key={l.id} href={'/leagues/'+l.id+(tab==='Ranks'?'#standings':'')}>
        <small>{l.format==='pickem'?'Straight Pick’em':'Survivor'} · {l.season}</small>
        <h2>{l.name}</h2>
        <p>{l.coOwner?'Co-owner':l.owner?'Commissioner':'Member'} · {l.entryCount} {l.entryCount===1?'entry':'entries'}</p><ChevronRight aria-hidden/>
      </Link>)}
      <div className={styles.actions}><Link href="/leagues/create">Create league</Link><Link href="/leagues/join">Join with code</Link></div>
    </div>}
    <nav aria-label="Main" className={styles.dock}>
     {['Leagues','Picks','Ranks','Scores','More'].map((name,i)=>{
       const Icon=dock[i];const label=<><Icon size={21}/>{name}</>;
       return !ice&&(i===1||i===3)?<Link key={name} href={i===1?'/picks':'/schedule'}>{label}</Link>:
        <button key={name} aria-pressed={tab===name} onClick={()=>{const next=name===tab&&name==='More'?'Leagues':name;go(next);history.replaceState(history.state,'',location.pathname+location.search+'#'+next);window.scrollTo(0,0)}}>{label}</button>
     })}
    </nav>
  </section>
}

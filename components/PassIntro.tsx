'use client';
import {useState,useEffect} from 'react';
import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import s from './SportHome.module.css';

export function Surface({ice}:{ice:boolean}){
 return <div className={s.surface} aria-hidden="true">
  <img key={String(ice)} src={ice?'/rink.svg':'/field.svg'} alt="" width="354" height="154"/>
 </div>
}

export default function PassIntro({href}:{href:string}){
 const [ice,setIce]=useState(false);
 useEffect(()=>setIce(localStorage.getItem('hq.sport')==='NHL'),[]);
 return <section className={s.home} data-ice={ice}>
  <div className={s.tabs} role="group" aria-label="Sport">
   {['NFL','NHL'].map(sport=><button key={sport} aria-pressed={ice===(sport==='NHL')} onClick={()=>{
    setIce(sport==='NHL');localStorage.setItem('hq.sport',sport);window.dispatchEvent(new Event('sportchange'));
   }}>{sport}</button>)}
  </div>
  <small>{ice?'NHL  /  Ice Level':'NFL  /  Field Pass'}</small>
  <h1>{ice?'Game night':'Game day'}</h1>
  <Surface ice={ice}/>
  <div className={s.intro}>
   <h2>{ice?'Hockey Pick’em':'Survivor & Pick’em'}</h2>
   <p>{ice?'Pick a winner before each puck drop and follow your league up the standings.':'Pick winners with friends, track your lives and see who’s still in.'}</p>
   <Link href={href}>Sign in or create account <ArrowRight size={18}/></Link>
  </div>
  {!ice&&<Link className={s.row} href="/test-league">Practice with friends <b>→</b></Link>}
  {ice&&(process.env.NODE_ENV==='development'||process.env.NEXT_PUBLIC_PRACTICE_PREVIEW==='yes')&&<Link className={s.row} href="/nhl-preview">Try hockey picks <b>→</b></Link>}
 </section>
}

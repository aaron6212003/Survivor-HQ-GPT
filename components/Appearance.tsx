'use client';
import {useEffect,useState} from 'react';
import {palettes} from '@/lib/teamThemes';

const defaults={NFL:'#ddff60',NHL:'#83e7ff'};
type Sport=keyof typeof defaults;

function SportColor({sport}:{sport:Sport}){
 const [custom,setCustom]=useState(defaults[sport]);
 const [mode,setMode]=useState('default');
 const [error,setError]=useState(false);
 const teams=palettes[sport];
 const team=teams.find(t=>t.code===mode);
 useEffect(()=>{
   try{
     const saved=localStorage.getItem('hq.color.'+sport);
     const preset=JSON.parse(localStorage.getItem('hq.team.'+sport)??'null');
     if(saved&&/^#[a-f0-9]{6}$/i.test(saved))setCustom(saved);
     setMode(teams.some(t=>t.code===preset?.code)?preset.code:saved?'custom':'default');
   }catch{setError(true)}
 },[sport,teams]);
 function choose(next:string,color=custom){
   const preset=teams.find(t=>t.code===next);
   setMode(next);
   if(next==='custom')setCustom(color);
   const style=document.documentElement.style;
   const key='--'+sport;
   if(preset){
     style.setProperty(key,preset.accent);
     style.setProperty(key+'-base',preset.base);
   }else{
     style.removeProperty(key+'-base');
     if(next==='custom')style.setProperty(key,color);
     else style.removeProperty(key);
   }
   try{
     if(preset)localStorage.setItem('hq.team.'+sport,JSON.stringify(preset));
     else localStorage.removeItem('hq.team.'+sport);
     if(next==='custom')localStorage.setItem('hq.color.'+sport,color);
     if(next==='default')localStorage.removeItem('hq.color.'+sport);
     setError(false);
   }catch{setError(true)}
 }
 return <fieldset>
   <label htmlFor={'theme-'+sport}>{sport}</label>
   <select id={'theme-'+sport} value={mode} onChange={e=>choose(e.target.value)}>
     <option value="default">Default</option>
     <option value="custom">Custom color</option>
     <optgroup label={sport+' teams'}>{teams.map(t=><option key={t.code} value={t.code}>{t.name}</option>)}</optgroup>
   </select>
   {mode==='custom'?<input type="color" aria-label={sport+' theme color'} value={custom} onChange={e=>choose('custom',e.target.value)}/>:
    <label htmlFor={'theme-'+sport} aria-hidden="true" className="color-pair" style={{background:team?'linear-gradient(115deg,'+team.base+' 50%,'+team.accent+' 50%)':defaults[sport]}}/>}
   {error&&<p role="alert">Couldn’t save this theme on your device.</p>}
 </fieldset>
}
export default function Appearance(){
 return <section className="appearance">
   <h2>Team colors</h2>
   <p>Pick a team or a custom color for each sport on this device.</p>
   <SportColor sport="NFL"/><SportColor sport="NHL"/>
 </section>
}

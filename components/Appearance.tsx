'use client';
import {useEffect,useState} from 'react';

const defaults = {NFL:'#ddff60', NHL:'#83e7ff'};
type Sport = keyof typeof defaults;
function read(sport: Sport) {
  try {
    const color = localStorage.getItem('hq.color.'+sport);
    if (color && /^#[a-f0-9]{6}$/i.test(color)) return color;
  } catch {}
  return defaults[sport];
}

export default function Appearance(){
  const [colors,setColors]=useState(defaults);
  const [error,setError]=useState(false);
  useEffect(()=>setColors({NFL:read('NFL'),NHL:read('NHL')}),[]);
  function update(sport:Sport,color:string){
    setColors(current=>({...current,[sport]:color}));
    const key='hq.color.'+sport;
    try {
      if(color===defaults[sport])localStorage.removeItem(key);
      else localStorage.setItem(key,color);
      setError(false);
    } catch {setError(true)}
    const root=document.documentElement.style;
    if(color===defaults[sport])root.removeProperty('--'+sport);
    else root.setProperty('--'+sport,color);
  }
  return <section className="appearance">
    <h2>Team colors</h2>
    <p>Choose a color for each sport on this device. Dark colors are lightened for readability.</p>
    {(['NFL','NHL'] as const).map(sport=><div key={sport}>
      <label>{sport}<input type="color" aria-label={sport+' theme color'} value={colors[sport]}
        onChange={event=>update(sport,event.target.value)}/></label>
      <button aria-label={'Reset '+sport+' color'} disabled={colors[sport]===defaults[sport]}
        onClick={()=>update(sport,defaults[sport])}>Reset</button>
    </div>)}
    {error&&<p role="alert">This device couldn't save your color.</p>}
  </section>
}

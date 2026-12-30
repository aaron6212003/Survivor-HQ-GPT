'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect,useState} from 'react';
import {House,CheckCheck,Trophy,Radio,Ellipsis} from 'lucide-react';
import {useAccount} from './AccountProvider';
import ProfileAvatar from './ProfileAvatar';

const icons=[House,CheckCheck,Trophy,Radio,Ellipsis];
const shared=['/','/leagues','/login','/settings','/support','/terms','/privacy'];
export default function Navbar(){
 const path=usePathname();
 const {session,boot}=useAccount();
 const [ice,setIce]=useState(false);
 useEffect(()=>{
  function update(){
    try{setIce(shared.includes(path)&&localStorage.getItem('hq.sport')==='NHL')}catch{}
  }
  update();
  window.addEventListener('sportchange',update);
  return ()=>window.removeEventListener('sportchange',update);
 },[path]);
 const urls=['/leagues',ice?'/leagues#Picks':'/picks','/leagues#Ranks',ice?'/leagues#Scores':'/schedule','/leagues#More'];
 const active=path==='/picks'?1:path==='/schedule'?3:path.startsWith('/leagues')||path==='/'?0:4;
 return <>
  <header className="pass-top" data-hockey={ice}>
   <Link href="/leagues">PICKEM <span>HQ</span></Link>
   <Link href="/login" aria-label={session?'My profile':'Sign in'}>{session?
    <ProfileAvatar avatar={boot?.profile?.avatar} name={boot?.profile?.display_name} className="h-9 w-9 shrink-0 text-sm"/>:'Sign in'}</Link>
  </header>
  <nav className="pass-nav" aria-label="Main navigation">
   {['Leagues','Picks','Ranks','Scores','More'].map((name,i)=>{
    const Icon=icons[i];
    return <Link key={name} href={urls[i]} aria-current={active===i?'page':undefined}><Icon size={21}/>{name}</Link>
   })}
  </nav>
 </>
}

'use client';

import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useAccount} from './AccountProvider';
import {hq} from '@/lib/hq/client';
import LeagueNotifications from './LeagueNotifications';
import AppLoader from './AppLoader';

export default function AppSettings(){
 const {session,loading,boot}=useAccount();
 const survivorLeagues=useMemo(()=>boot?.leagues?.filter((league:any)=>league.format==='survivor'&&!league.archived)||[],[boot]);
 const [leagueId,setLeagueId]=useState(''); const [league,setLeague]=useState<any>(null); const [error,setError]=useState('');
 useEffect(()=>{if(!leagueId&&survivorLeagues[0])setLeagueId(survivorLeagues[0].id);},[leagueId,survivorLeagues]);
 useEffect(()=>{if(!leagueId)return;let active=true;setLeague(null);setError('');hq({action:'view',leagueId}).then(data=>{if(active)setLeague(data.league);}).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Could not load this league.');});return()=>{active=false;};},[leagueId]);
 if(loading)return <AppLoader/>;
 if(!session)return <main className="mx-auto max-w-xl px-4 py-8"><h1 className="text-3xl font-semibold tracking-tight">Settings</h1><p className="mt-2 text-sm text-slate-400">Sign in to manage notifications.</p><Link className="mt-5 inline-block text-sm text-emerald-300" href="/login?next=/settings">Sign in</Link></main>;
 return <main className="mx-auto max-w-xl px-4 py-7"><header className="mb-7"><h1 className="text-3xl font-semibold tracking-tight text-white">Settings</h1><p className="mt-1 text-sm text-slate-400">Notifications</p></header>{!survivorLeagues.length?<section className="rounded-xl border border-slate-700 bg-slate-900 p-4"><p className="text-sm font-medium">No Survivor leagues yet</p><p className="mt-1 text-xs text-slate-400">Join or create a Survivor league to schedule pick reminders.</p><Link className="mt-3 inline-block text-sm text-emerald-300" href="/leagues">View leagues</Link></section>:<><label className="mb-5 block"><span className="mb-1.5 block px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Reminder league</span><select className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-100 outline-none focus:border-emerald-400" value={leagueId} onChange={e=>setLeagueId(e.target.value)}>{survivorLeagues.map((item:any)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{error?<p className="rounded-xl bg-rose-950/40 px-4 py-3 text-sm text-rose-200">{error}</p>:league?<LeagueNotifications league={league} favoriteTeam={boot?.profile?.favorite_team}/>:<AppLoader/>}</>}</main>;
}

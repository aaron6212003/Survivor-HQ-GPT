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
 const [leagues,setLeagues]=useState<any[]>([]); const [error,setError]=useState('');
 useEffect(()=>{if(!survivorLeagues.length){setLeagues([]);return;}let active=true;setLeagues([]);setError('');Promise.all(survivorLeagues.map((item:any)=>hq({action:'view',leagueId:item.id}).then(data=>data.league))).then(data=>{if(active)setLeagues(data);}).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Could not load your Survivor leagues.');});return()=>{active=false;};},[survivorLeagues]);
 if(loading)return <AppLoader/>;
 if(!session)return <main className="mx-auto max-w-xl px-4 py-8"><h1 className="text-3xl font-semibold tracking-tight">Settings</h1><p className="mt-2 text-sm text-slate-400">Sign in to manage notifications.</p><Link className="mt-5 inline-block text-sm text-emerald-300" href="/login?next=/settings">Sign in</Link></main>;
 return <main className="mx-auto max-w-xl px-4 py-7"><header className="mb-7"><h1 className="text-3xl font-semibold tracking-tight text-white">Settings</h1><p className="mt-1 text-sm text-slate-400">Notifications</p></header>{!survivorLeagues.length?<section className="rounded-xl border border-slate-700 bg-slate-900 p-4"><p className="text-sm font-medium">No Survivor leagues yet</p><p className="mt-1 text-xs text-slate-400">Join or create a Survivor league to schedule pick reminders.</p><Link className="mt-3 inline-block text-sm text-emerald-300" href="/leagues">View leagues</Link></section>:<>{error?<p className="rounded-xl bg-rose-950/40 px-4 py-3 text-sm text-rose-200">{error}</p>:leagues.length?<LeagueNotifications leagues={leagues} favoriteTeam={boot?.profile?.favorite_team}/>:<AppLoader/>}</>}</main>;
}

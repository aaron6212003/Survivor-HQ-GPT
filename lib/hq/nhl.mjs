export function hockeyDate(offset=0, now=new Date()){
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(now);
  return new Date(Date.parse(day)+offset*86400000).toISOString().slice(0,10);
}

function team(value){
  if(!value?.abbrev) throw Error('Missing team');
  const code=String(value.abbrev);
  const officialLogo=String(value.logo||'');
  const logo=/^https:\/\/assets\.nhle\.com\/logos\/nhl\/svg\/[A-Z]{3}_(?:light|dark)\.svg$/.test(officialLogo)
    ?officialLogo:`https://assets.nhle.com/logos/nhl/svg/${code}_light.svg`;
  return {code,name:String(value.name?.default||value.abbrev),logo,record:String(value.record||''),
    score:Number.isInteger(value.score)?Number(value.score):null};
}

function game(g){
  const start=Date.parse(g.startTimeUTC);
  if(!Number.isFinite(start)||!Number.isInteger(g.id)) throw Error('Invalid game');
  const period=g.periodDescriptor?.periodType;
  const extra=period==='SO'||period==='OT'?period:'';
  const scheduled=['FUT','PRE'].includes(g.gameState);
  const live=['LIVE','CRIT'].includes(g.gameState);
  const final=['FINAL','OFF'].includes(g.gameState);
  const issue=({PPD:'Postponed',CNCL:'Canceled',SUSP:'Suspended',TBD:'Time TBD'})[g.gameScheduleState]
    || (g.gameScheduleState!=='OK'?'Schedule pending':'');
  const clock=g.clock?.inIntermission?'Intermission':g.clock?.timeRemaining;
  const phase=extra||(g.periodDescriptor?.number?'P'+g.periodDescriptor.number:'');
  const status=issue||(final?('Final'+(extra?' / '+extra:'')):
    live?['Live',phase,clock].filter(Boolean).join(' · '):scheduled?'Scheduled':'Awaiting update');
  return {id:Number(g.id),start,status:String(status),venue:String(g.venue?.default||''),neutral:!!g.neutralSite,away:team(g.awayTeam),home:team(g.homeTeam)};
}

export async function scoreboard(date){
  const res=await fetch('https://api-web.nhle.com/v1/score/'+date,{
    next:{revalidate:30},signal:AbortSignal.timeout(8000)
  });
  if(!res.ok) throw Error('Feed unavailable');
  const data=await res.json();
  if(data.currentDate!==date||!Array.isArray(data.games)) throw Error('Invalid scoreboard');
  return {date,games:Array.from(data.games,game).sort((a,b)=>a.start-b.start)};
}

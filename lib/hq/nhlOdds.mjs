const normalize=value=>String(value||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');

function teamMatches(full,nickname){
 return normalize(full).endsWith(normalize(nickname));
}

function signed(value){
 return typeof value==='number'&&Number.isFinite(value)?`${value>0?'+':''}${value}`:null;
}

function price(value){
 return typeof value==='number'&&Number.isFinite(value)?`${value>0?'+':''}${value}`:null;
}

export function linesForGame(game,events){
 const event=events.find(item=>{
  const start=Date.parse(item.commence_time);
  return Number.isFinite(start)&&Math.abs(start-game.start)<4*60*60_000
   &&teamMatches(item.away_team,game.away.name)&&teamMatches(item.home_team,game.home.name);
 });
 if(!event)return null;
 const book=event.bookmakers?.find(item=>['spreads','totals','h2h'].every(key=>item.markets?.some(m=>m.key===key)))
  ??event.bookmakers?.find(item=>item.markets?.some(m=>['spreads','totals','h2h'].includes(m.key)));
 if(!book)return null;
 const market=key=>book.markets.find(item=>item.key===key)?.outcomes??[];
 const findTeam=(outcomes,team)=>outcomes.find(item=>teamMatches(item.name,team.name));
 const awayLine=signed(findTeam(market('spreads'),game.away)?.point);
 const homeLine=signed(findTeam(market('spreads'),game.home)?.point);
 const total=market('totals').find(item=>item.name==='Over')?.point;
 const overUnder=typeof total==='number'&&Number.isFinite(total)?String(total):null;
 const awayMoneyline=price(findTeam(market('h2h'),game.away)?.price);
 const homeMoneyline=price(findTeam(market('h2h'),game.home)?.price);
 if(!awayLine&&!homeLine&&!overUnder&&!awayMoneyline&&!homeMoneyline)return null;
 return {awayLine,homeLine,total:overUnder,awayMoneyline,homeMoneyline,book:book.title||book.key||'Sportsbook',updatedAt:book.last_update||null};
}

export function linesForBoard(board,events){
 return Object.fromEntries(board.games.map(game=>[game.id,linesForGame(game,events)]).filter(([,lines])=>lines));
}

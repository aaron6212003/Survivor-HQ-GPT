import {hockeyDate,scoreboard} from '@/lib/hq/nhl.mjs';

export async function GET(request: Request){
  const offset=new URL(request.url).searchParams.get('day')??'0';
  if(!['-1','0','1'].includes(offset)) return Response.json({error:'Invalid day'},{status:400});
  try{
    return Response.json(await scoreboard(hockeyDate(Number(offset))),{headers:{'Cache-Control':'no-store'}});
  }catch{
    return Response.json({error:'NHL scores are temporarily unavailable.'},{status:503});
  }
}

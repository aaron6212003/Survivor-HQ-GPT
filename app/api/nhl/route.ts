import {hockeyDate,scoreboard} from '@/lib/hq/nhl.mjs';

export async function GET(request: Request){
  const offset=new URL(request.url).searchParams.get('day')??'0';
  if(!Number.isInteger(Number(offset))||Number(offset)<-6||Number(offset)>7) return Response.json({error:'Invalid day'},{status:400});
  try{
    return Response.json(await scoreboard(hockeyDate(Number(offset))),{headers:{'Cache-Control':'no-store'}});
  }catch{
    return Response.json({error:'NHL scores are temporarily unavailable.'},{status:503});
  }
}

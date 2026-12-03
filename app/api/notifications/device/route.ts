import {NextResponse} from 'next/server';
import {adminClient} from '@/lib/hq/server.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const validTeam=/^(ARI|ATL|BAL|BUF|CAR|CHI|CIN|CLE|DAL|DEN|DET|GB|HOU|IND|JAX|KC|LV|LAC|LAR|MIA|MIN|NE|NO|NYG|NYJ|PHI|PIT|SEA|SF|TB|TEN|WAS|WSH)$/;

export async function POST(req:Request){
 try {
  const token=req.headers.get('authorization')?.replace(/^Bearer\s+/,'');
  if(!token)return NextResponse.json({error:'Please sign in to continue.'},{status:401});
  const body=await req.json();
  const deviceToken=String(body?.token||'').trim();
  if(deviceToken.length<20||deviceToken.length>1000)throw new Error('This iPhone did not return a valid notification token.');
  const preferences={favoriteTeam:!!body?.preferences?.favoriteTeam,survivorResults:body?.preferences?.survivorResults!==false};
  const favoriteTeam=body?.favoriteTeam?String(body.favoriteTeam).trim().toUpperCase():null;
  if(favoriteTeam&&!validTeam.test(favoriteTeam))throw new Error('Choose a valid favorite NFL team.');
  const client=adminClient();
  const {data,error}=await client.auth.getUser(token);
  if(error||!data.user)return NextResponse.json({error:'Your session has expired. Please sign in again.'},{status:401});
  const saved=await client.from('hq_push_devices').upsert({user_id:data.user.id,token:deviceToken,platform:'ios',preferences,favorite_team:favoriteTeam,updated_at:new Date().toISOString(),last_seen_at:new Date().toISOString()},{onConflict:'token'});
  if(saved.error)throw new Error('Notification preferences could not be saved. Run the latest database migration and try again.');
  return NextResponse.json({saved:true});
 } catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Notification preferences could not be saved.'},{status:400});}
}

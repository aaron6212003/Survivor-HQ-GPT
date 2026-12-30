'use client';
import {supabase} from '@/lib/supabaseClient';
import {apiUrl} from '@/lib/apiUrl';
const pending = new Map<string,Promise<any>>();
const reads = new Set(['bootstrap','schedule','view','matrix','iceList']);
export async function hq(input:Record<string,unknown>) {
 const {data,error}=await supabase.auth.getSession();
 if(error||!data.session) throw new Error('Please sign in to continue.');
 const token=data.session.access_token;
 // Never share responses across sessions or reuse reads that predate a write.
 if(!reads.has(String(input.action))){
   pending.clear();
   return request(input,token);
 }
 const key=JSON.stringify([token,input]);
 const existing=pending.get(key);
 if(existing)return existing;
 const task=request(input,token).finally(()=>{
   if(pending.get(key)===task)pending.delete(key);
 });
 pending.set(key,task);
 return task;
}
async function request(input:Record<string,unknown>,token:string){
 let response:Response;
 try {response=await fetch(apiUrl('/api/hq'),{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(input),signal:AbortSignal.timeout(55000)});} catch {
  throw new Error('Pickem HQ could not reach the game service. Check your connection and try again.');
 }
 const payload=await response.json().catch(()=>({error:'The game service returned an invalid response. Please try again.'}));
 if(!response.ok) throw new Error(payload.error||'Your request could not be completed.');
 return payload;
}

'use client';

import {apiUrl} from '@/lib/apiUrl';
import {isNativeApp,supabase} from '@/lib/supabaseClient';

export type LiveNotificationPreferences={favoriteTeam:boolean;survivorResults:boolean};
export const liveNotificationPreferenceKey='pickemhq.live-notification-preferences.v1';
export const defaultLiveNotificationPreferences:LiveNotificationPreferences={favoriteTeam:false,survivorResults:true};

export function readLiveNotificationPreferences():LiveNotificationPreferences{
 try{return {...defaultLiveNotificationPreferences,...JSON.parse(localStorage.getItem(liveNotificationPreferenceKey)||'{}')};}catch{return defaultLiveNotificationPreferences;}
}
export function saveLiveNotificationPreferences(preferences:LiveNotificationPreferences){try{localStorage.setItem(liveNotificationPreferenceKey,JSON.stringify(preferences));}catch{}}

async function saveDevice(token:string,preferences:LiveNotificationPreferences,favoriteTeam?:string|null){
 const {data,error}=await supabase.auth.getSession();
 if(error||!data.session)throw new Error('Please sign in to save notification preferences.');
 const response=await fetch(apiUrl('/api/notifications/device'),{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify({token,preferences,favoriteTeam})});
 const payload=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(payload.error||'Notification preferences could not be saved.');
}

export async function enableLiveNotifications(preferences:LiveNotificationPreferences,favoriteTeam?:string|null){
 if(!isNativeApp)throw new Error('Live alerts are available in the Pickem HQ iPhone app.');
 const {PushNotifications}=await import('@capacitor/push-notifications');
 const permission=await PushNotifications.requestPermissions();
 if(permission.receive!=='granted')throw new Error('Notifications are off. Allow them in iPhone Settings, then try again.');
 return new Promise<void>((resolve,reject)=>{
  let finished=false;
  let timeout=0;
  const cleanup=()=>{window.clearTimeout(timeout);void Promise.all([registration,failure]).then(handles=>Promise.all(handles.map(handle=>handle.remove())));};
  const registration=PushNotifications.addListener('registration',async registrationToken=>{
   if(finished)return;finished=true;
   try{await saveDevice(registrationToken.value,preferences,favoriteTeam);cleanup();resolve();}
   catch(error){cleanup();reject(error);}
  });
  const failure=PushNotifications.addListener('registrationError',error=>{
   if(finished)return;finished=true;cleanup();reject(new Error(error.error||'This iPhone could not register for notifications.'));
  });
  timeout=window.setTimeout(()=>{if(!finished){finished=true;cleanup();reject(new Error('This iPhone did not finish notification setup. Try again.'));}},15000);
  void Promise.all([registration,failure]).then(()=>PushNotifications.register()).catch(error=>{if(!finished){finished=true;cleanup();reject(error);}});
 });
}

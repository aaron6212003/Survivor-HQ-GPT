'use client';

import {Capacitor,registerPlugin} from '@capacitor/core';
import {isNativeApp} from '@/lib/supabaseClient';

export const LEAGUE_CREATION_PRODUCT_ID='co.pickemhq.app.league_creation';

type PurchaseResult={transactionId:string;originalTransactionId?:string;productId:string};
type LeaguePurchasePlugin={
 purchase(options:{productId:string;appAccountToken:string}):Promise<PurchaseResult>;
 unfinished(options:{productId:string}):Promise<{transactions:PurchaseResult[]}>;
 finish(options:{transactionId:string}):Promise<void>;
};
const LeaguePurchases=registerPlugin<LeaguePurchasePlugin>('LeaguePurchases');
function nativeOnly(){if(!isNativeApp)throw new Error('League creation purchases are available in the Pickem HQ iPhone app.');if(!Capacitor.isPluginAvailable('LeaguePurchases'))throw new Error('League creation checkout needs the latest Pickem HQ update. Update in TestFlight, then reopen the app.');}
export async function buyLeagueCreation(appAccountToken:string){nativeOnly();return LeaguePurchases.purchase({productId:LEAGUE_CREATION_PRODUCT_ID,appAccountToken});}
export async function unfinishedLeagueCreations(){if(!isNativeApp)return [];const result=await LeaguePurchases.unfinished({productId:LEAGUE_CREATION_PRODUCT_ID});return result.transactions||[];}
export async function finishLeagueCreation(transactionId:string){if(!isNativeApp)return;await LeaguePurchases.finish({transactionId});}

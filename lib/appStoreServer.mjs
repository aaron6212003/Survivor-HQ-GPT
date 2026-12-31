import {createSign,randomUUID} from 'node:crypto';

export const LEAGUE_CREATION_PRODUCT_ID='co.pickemhq.app.league_creation';
const bundleId='co.pickemhq.app';
const production='https://api.storekit.apple.com';
const sandbox='https://api.storekit-sandbox.apple.com';
function base64url(value){return Buffer.from(typeof value==='string'?value:JSON.stringify(value)).toString('base64url');}
function appStoreToken(){
 const issuer=process.env.APP_STORE_CONNECT_ISSUER_ID;const keyId=process.env.APP_STORE_CONNECT_KEY_ID;const privateKey=process.env.APP_STORE_CONNECT_PRIVATE_KEY?.replace(/\\n/g,'\n');
 if(!issuer||!keyId||!privateKey)throw new Error('League purchases are being prepared. Please try again shortly.');
 const now=Math.floor(Date.now()/1000);const header=base64url({alg:'ES256',kid:keyId,typ:'JWT'});const payload=base64url({iss:issuer,iat:now,exp:now+900,aud:'appstoreconnect-v1',bid:bundleId});const signer=createSign('SHA256');signer.update(`${header}.${payload}`);signer.end();const signature=signer.sign({key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');return `${header}.${payload}.${signature}`;
}
export function checkLeagueCheckout(){
 try { appStoreToken(); }
 catch { throw Error('League purchases are temporarily unavailable. Please try again later.'); }
 return {ready:true};
}
function decodeSignedTransaction(value){const part=String(value||'').split('.')[1];if(!part)throw new Error('Apple returned an invalid transaction.');try{return JSON.parse(Buffer.from(part,'base64url').toString('utf8'));}catch{throw new Error('Apple returned an invalid transaction.');}}
async function getAppleTransaction(transactionId){
 const token=appStoreToken();let response=await fetch(`${production}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
 // A sandbox-only key can receive 401 before production looks up the ID.
 // Require Apple's authenticated sandbox response and all normal receipt checks.
 if(response.status===404||response.status===401)response=await fetch(`${sandbox}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
 if(!response.ok){if(response.status===401)throw new Error('League purchases are being prepared. Please try again shortly.');if(response.status===404)throw new Error('Apple could not find this purchase. Please try again.');throw new Error('Apple could not verify this purchase. Please try again.');}
 const result=await response.json();return decodeSignedTransaction(result.signedTransactionInfo);
}
export async function verifyLeagueCreationPurchase({transactionId,userId}){
 if(!/^\d{8,30}$/.test(String(transactionId||'')))throw new Error('Apple purchase information is missing. Please try again.');
 const transaction=await getAppleTransaction(String(transactionId));
 if(transaction.productId!==LEAGUE_CREATION_PRODUCT_ID||transaction.bundleId!==bundleId||String(transaction.transactionId)!==String(transactionId))throw new Error('This Apple purchase is not valid for creating a Pickem HQ league.');
 if(String(transaction.appAccountToken||'').toLowerCase()!==String(userId).toLowerCase())throw new Error('This purchase belongs to a different Pickem HQ account.');
 if(transaction.revocationDate)throw new Error('This purchase was refunded and cannot create a league.');
 return {transactionId:String(transaction.transactionId),originalTransactionId:String(transaction.originalTransactionId||transaction.transactionId),environment:String(transaction.environment||'Production'),purchasedAt:transaction.purchaseDate?new Date(transaction.purchaseDate).toISOString():new Date().toISOString()};
}
export async function reserveLeagueCreationPurchase(client,user,transactionId){
 let {data:record,error}=await client.from('hq_app_store_transactions').select('*').eq('transaction_id',transactionId).maybeSingle();
 if(error)throw new Error('League purchase storage is unavailable.');
 if(!record){const verified=await verifyLeagueCreationPurchase({transactionId,userId:user.id});const inserted=await client.from('hq_app_store_transactions').insert({transaction_id:verified.transactionId,original_transaction_id:verified.originalTransactionId,user_id:user.id,product_id:LEAGUE_CREATION_PRODUCT_ID,environment:verified.environment,purchased_at:verified.purchasedAt,status:'available'}).select('*').maybeSingle();if(inserted.error&&inserted.error.code!=='23505')throw new Error('Your purchase could not be saved. Please try again.');record=inserted.data;if(!record){const reread=await client.from('hq_app_store_transactions').select('*').eq('transaction_id',transactionId).maybeSingle();record=reread.data;}}
 if(!record)throw new Error('Your purchase could not be saved. Please try again.');if(record.user_id!==user.id)throw new Error('This purchase belongs to a different Pickem HQ account.');if(record.league_id)return {existingLeagueId:record.league_id};
 if(record.status==='processing'&&record.reserved_at&&Date.now()-Date.parse(record.reserved_at)>5*60*1000){
  await client.from('hq_app_store_transactions').update({status:'available',reservation_token:null,reserved_at:null}).eq('transaction_id',transactionId).eq('status','processing').eq('reservation_token',record.reservation_token);
 }
 const reservation=randomUUID();const claimed=await client.from('hq_app_store_transactions').update({status:'processing',reservation_token:reservation,reserved_at:new Date().toISOString()}).eq('transaction_id',transactionId).eq('user_id',user.id).eq('status','available').select('*').maybeSingle();
 if(!claimed.data)throw new Error('This purchase is already being used to create a league. Please wait a moment and check My Leagues.');
 return {reservation};
}
export async function completeLeagueCreationPurchase(client,transactionId,reservation,leagueId){const result=await client.from('hq_app_store_transactions').update({status:'used',league_id:leagueId,reservation_token:null,used_at:new Date().toISOString()}).eq('transaction_id',transactionId).eq('reservation_token',reservation);if(result.error)throw new Error('Your league was created, but purchase confirmation needs attention. Please contact support.');}
export async function releaseLeagueCreationPurchase(client,transactionId,reservation){await client.from('hq_app_store_transactions').update({status:'available',reservation_token:null,reserved_at:null}).eq('transaction_id',transactionId).eq('reservation_token',reservation);}

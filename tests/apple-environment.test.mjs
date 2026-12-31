import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {verifyLeagueCreationPurchase,LEAGUE_CREATION_PRODUCT_ID} from '../lib/appStoreServer.mjs';

test('Apple production auth failure still verifies sandbox and checks ownership',async t=>{
 const key=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey;
 process.env.APP_STORE_CONNECT_PRIVATE_KEY=key.export({type:'pkcs8',format:'pem'});
 process.env.APP_STORE_CONNECT_ISSUER_ID='test';
 process.env.APP_STORE_CONNECT_KEY_ID='test';
 const transactionId='123456789012';
 const data={productId:LEAGUE_CREATION_PRODUCT_ID,bundleId:'co.pickemhq.app',transactionId,appAccountToken:'owner',environment:'Sandbox'};
 t.mock.method(globalThis,'fetch',async url=>{
  if(new URL(url).host==='api.storekit.apple.com')return new Response(null,{status:401});
  assert.equal(new URL(url).host,'api.storekit-sandbox.apple.com');
  return Response.json({signedTransactionInfo:'header.'+Buffer.from(JSON.stringify(data)).toString('base64url')+'.signature'});
 });
 assert.equal((await verifyLeagueCreationPurchase({transactionId,userId:'owner'})).environment,'Sandbox');
 await assert.rejects(verifyLeagueCreationPurchase({transactionId,userId:'other'}),/different/);
 data.revocationDate=Date.now();
 await assert.rejects(verifyLeagueCreationPurchase({transactionId,userId:'owner'}),/refunded/);
});

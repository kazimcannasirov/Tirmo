import {createApi} from '../server/app';
import {EpointGateway} from '../server/epoint';
import {backendConfig} from '../server/firebaseRest';
if(process.env.GCLOUD_PROJECT!=='demo-salonbook-security'||process.env.SALONBOOK_USE_EMULATORS!=='true')throw Error('Demo-only test runner');
// Synthetic provider: never sends a request to Epoint and never charges money.
const gateway=new EpointGateway({publicKey:'demo-public',privateKey:'demo-private-not-a-real-key',publicUrl:'https://salonbook.example'},async(url,options)=>{
 const form=new URLSearchParams(String(options?.body));const data=form.get('data')!;
 if(gateway.signature(data)!==form.get('signature'))throw Error('Invalid synthetic request signature');
 const payload=JSON.parse(Buffer.from(data,'base64').toString('utf8'));
 if(String(url).endsWith('/request')){
  console.log('TEST_PROVIDER_CREATE '+payload.order_id+' '+payload.amount);
  if(![34.99,49.99,64.99].includes(payload.amount)||payload.currency!=='AZN'||payload.public_key!=='demo-public')throw Error('Invalid server quote');
  return new Response(JSON.stringify({status:'success',transaction:'demo-'+payload.order_id,redirect_url:'https://checkout.example/'+payload.order_id}),{status:200});
 }
 return new Response(JSON.stringify({status:'success'}),{status:200});
});
const server=createApi(backendConfig(),gateway).listen(0,'127.0.0.1',()=>{
 const a=server.address();if(a&&typeof a!=='string')console.log('TEST_API_PORT='+a.port);
});


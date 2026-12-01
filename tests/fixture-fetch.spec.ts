import {createServer,type Server} from 'node:http';
import {test,expect} from '@playwright/test';
import {fetchFixtureDocument} from './helpers/fixtureDocument';

async function close(server:Server){server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
for(const mode of ['reset-once','reset-always','http-error'] as const)test(`fixture GET ${mode} uses bounded transport retries`,async({page})=>{
 let attempts=0,failure:unknown;
 const server=createServer((request,response)=>{
  attempts++;
  if(mode==='reset-always'||mode==='reset-once'&&attempts===1){request.socket.destroy();return;}
  response.writeHead(mode==='http-error'?503:200,{'content-type':'text/html'});
  response.end(mode==='http-error'?'upstream unavailable':'fixture ready');
 });
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 const address=server.address();if(!address||typeof address==='string')throw Error('Missing test address');
 const url=`http://127.0.0.1:${address.port}/fixture`;
 await page.route(url,async route=>{
  try{const response=await fetchFixtureDocument(route);await route.fulfill({response});}
  catch(error){failure=error;await route.fulfill({status:502,body:'transport failed'});}
 });
 try{
  const response=await page.goto(url);
  if(mode==='reset-once'){
   expect(response?.status()).toBe(200);await expect(page.locator('body')).toHaveText('fixture ready');
   expect(attempts).toBe(2);expect(failure).toBeUndefined();
  }else if(mode==='http-error'){
   expect(response?.status()).toBe(503);expect(attempts).toBe(1);expect(failure).toBeUndefined();
  }else{
   expect(response?.status()).toBe(502);expect(attempts).toBe(3);expect(String(failure)).toContain('ECONNRESET');
  }
 }finally{await close(server);}
});

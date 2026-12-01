import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {test,type Page} from '@playwright/test';
import {fetchFixtureDocument} from './fixtureDocument';
import {genericContract} from './genericContract';
let bundle:Promise<string>|undefined;
export async function installGenericSurfaceFixture(page:Page){
 const origin=new URL(test.info().project.use.baseURL!).origin;
 bundle??=build({entryPoints:[resolve(__dirname,'../fixtures/GenericSurfaceApp.tsx')],bundle:true,write:false,
  platform:'browser',format:'esm',jsx:'automatic',plugins:[genericContract],
  define:{'process.env.NEXT_PUBLIC_APP_BUILD_ID':'"generic-test-fixture"','process.env.NODE_ENV':'"development"','process.env.NEXT_PUBLIC_DEBUG_ZOOM_APP':'"true"',
   'process.env.NEXT_PUBLIC_ZOOM_MOCK_MODE':'"false"','process.env.NEXT_PUBLIC_ZOOM_CLIENT_ID':'""',
   'process.env.NEXT_PUBLIC_ZOOM_REDIRECT_URI':'""'}
 }).then(r=>r.outputFiles[0].text);
 const js=await bundle,css=['src/ui/tokens.css','src/ui/controls.css','app/globals.css'].map(p=>readFileSync(resolve(p),'utf8')).join('\n');
 await page.route(url=>url.origin===origin&&url.pathname==='/__test__/generic-surface.js',r=>r.fulfill({contentType:'text/javascript',body:js}));
 await page.route(url=>url.origin===origin&&url.pathname==='/'&&url.searchParams.get('zoomPreview')==='1',async route=>{
  if(route.request().method()!=='GET'||route.request().resourceType()!=='document'||route.request().frame().parentFrame()!==page.mainFrame())return route.fallback();
  const response=await fetchFixtureDocument(route);
  if(!response.ok())return route.fulfill({response});
  await route.fulfill({response,body:'<!doctype html><html><head><style>'+css+'</style></head><body><div id="fixture-root"></div><script type="module" src="/__test__/generic-surface.js"></script></body></html>'});
 });
}

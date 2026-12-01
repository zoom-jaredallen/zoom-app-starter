import type * as SdkContext from '../../src/zoom/sdkContext';
import {bundleHarness} from './bundleHarness';
import {genericContract} from './genericContract';
let context: Promise<typeof SdkContext> | undefined;
export function genericSdkContext(){
 return context ??= bundleHarness<typeof SdkContext>('src/zoom/sdkContext.ts',{}, {},[genericContract]);
}
export const configureZoomSdk: typeof SdkContext.configureZoomSdk = async (...args)=>
 (await genericSdkContext()).configureZoomSdk(...args);

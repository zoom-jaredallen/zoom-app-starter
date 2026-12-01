import type {Plugin} from 'esbuild';
import contractJson from '../fixtures/generic-zoom-app.contract.json';
import {validateZoomAppContract,type ZoomAppContract} from '../../src/zoom/appContract';
import {getContractSdkApis} from '../../src/zoom/contractRuntime';

export const GENERIC_CONTRACT = validateZoomAppContract(contractJson);
export const GENERIC_CAPABILITIES = getContractSdkApis(GENERIC_CONTRACT);
export function contractFixture(contract: ZoomAppContract): Plugin {
 return {name:'test-contract',setup(builder){
  builder.onLoad({filter:/[/\\]zoom-app\.contract\.json$/},()=>({loader:'json',contents:JSON.stringify(contract)}));
 }};
}
export const genericContract = contractFixture(GENERIC_CONTRACT);

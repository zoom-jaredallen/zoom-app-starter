import {Info} from 'lucide-react';
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {useZoomApp} from '../../src/zoom/useZoomApp';
import {useZoomDiagnostics} from '../../src/zoom/useZoomDiagnostics';
import {AppearanceSelect} from '../../src/ui/AppearanceSelect';

function GenericSurfaceApp(){
 const zoom=useZoomApp(),diagnostics=useZoomDiagnostics(zoom,zoom.theme);
 const [open,setOpen]=useState(false);
 const rows=[['SDK state',diagnostics.sdkState],['Surface',diagnostics.surface],
  ['Running context',diagnostics.runningContext],['SDK config',diagnostics.sdkConfig],
  ['SDK view signal',diagnostics.sdkView],['Legacy view heuristic',diagnostics.viewFallback],
  ['Frame size',diagnostics.viewport],['Product layout',diagnostics.layout],
  ['Zoom auth',diagnostics.zoomAuth],['OAuth',diagnostics.oauth],['Theme',diagnostics.theme],
  ['Unsupported APIs',diagnostics.unsupportedApis],['Last error',diagnostics.lastError]];
 return <main className="zoom-surface-shell" data-testid="zoom-surface-root" data-expanded={zoom.expanded}
  data-debug={zoom.configLoaded?zoom.zoomConfig.debug:undefined}>
  <section className="zoom-surface-content" aria-label="Generic SDK test canvas"/>
  {zoom.configLoaded&&zoom.zoomConfig.debug&&<div className="debug-anchor">
   <button className="debug-trigger" type="button" aria-expanded={open}
    aria-label={open?'Close debug panel':'Open debug panel'} onClick={()=>setOpen(!open)}><Info size={16} aria-hidden/></button>
   {open&&<aside className="debug-popover" role="dialog" aria-label="Debug diagnostics">
    {rows.map(([label,value])=>value&&<div className="debug-row" key={label}><span>{label}</span><strong>{value}</strong></div>)}
    <AppearanceSelect theme={zoom.theme}/>
    <button className="debug-button" type="button" disabled={diagnostics.oauth==='disabled'} onClick={zoom.probeApiSession}>Probe OAuth session</button>
   </aside>}
  </div>}
 </main>;
}
createRoot(document.getElementById('fixture-root')!).render(<GenericSurfaceApp/>);

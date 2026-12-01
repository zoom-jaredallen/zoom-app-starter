import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useZoomApp } from '../../src/zoom/useZoomApp';
import { AppearanceSelect } from '../../src/ui/AppearanceSelect';
import { Button } from '../../src/ui/Button';
import { TextField } from '../../src/ui/TextField';

// Deliberately small product fixture: no dynamic evaluation or production demo route.
function calculate(expression: string, angle: 'DEG' | 'RAD') {
  const sine = /^sin\((30|pi\/2)\)$/.exec(expression);
  if (sine) {
    const value = sine[1] === '30' ? 30 : Math.PI / 2;
    return String(Number(Math.sin(angle === 'DEG' ? value * Math.PI / 180 : value).toFixed(10)));
  }
  const product = /^(\d+)\s*[×*]\s*(\d+)$/.exec(expression);
  return product ? String(Number(product[1]) * Number(product[2])) : 'Invalid expression';
}

function PwaCalculator() {
  const app = useZoomApp();
  const [expression, setExpression] = useState('');
  const [result, setResult] = useState('0');
  const [angle, setAngle] = useState<'DEG' | 'RAD'>('DEG');
  const [identity] = useState(() => crypto.randomUUID());
  const evaluate = () => setResult(calculate(expression, angle));
  return <main className="zoom-surface-shell" data-testid="pwa-calculator"
    data-identity={identity} data-ready={app.status} data-view={app.expanded ? 'expanded' : 'collapsed'}
    data-view-source={app.viewSource} data-width={app.viewport.width} data-height={app.viewport.height}
    data-theme={app.theme.mode} data-theme-source={app.theme.source} data-preference={app.theme.preference}
    data-unsupported={app.config?.unsupportedApis?.join(',')}>
    <section className="zoom-surface-content pwa-calculator" aria-label="Calculator workspace">
      <h1>Calculator</h1>
      <TextField label="Expression" value={expression} onChange={(event) => setExpression(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') evaluate(); }} />
      <output aria-label="Result" className="pwa-result">{result}</output>
      <div className="pwa-actions">
        <Button variant="primary" onClick={evaluate}>Calculate</Button>
        <Button onClick={() => { setExpression(''); setResult('0'); }}>Clear</Button>
        <Button aria-label="Angle unit" onClick={() => setAngle(angle === 'DEG' ? 'RAD' : 'DEG')}>{angle}</Button>
      </div>
      <div className="pwa-scientific" aria-label="Scientific controls" role="group">
        <Button onClick={() => setExpression(`sin(${expression})`)}>sin</Button>
        <span>Scientific</span>
      </div>
      <span className="pwa-basic">Basic</span>
      <AppearanceSelect theme={app.theme} />
    </section>
  </main>;
}

createRoot(document.getElementById('fixture-root')!).render(<StrictMode><PwaCalculator /></StrictMode>);

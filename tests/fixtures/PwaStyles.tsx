// Feature layout only; the fixture loads the template's semantic controls and palette.
export const calculatorStyles = `
  .pwa-calculator { display: grid; align-content: start; gap: 8px; }
  .pwa-calculator h1 { margin: 0; font-size: 18px; }
  .pwa-result { font-size: 24px; min-height: 32px; overflow-wrap: anywhere; }
  .pwa-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .pwa-scientific { display: none; gap: 8px; align-items: center; }
  @container zoom-app-viewport (min-width: 480px) {
    .pwa-scientific { display: flex; }
    .pwa-basic { display: none; }
  }
  @container zoom-app-viewport (max-height: 350px) {
    .pwa-calculator { gap: 4px; padding-block: 8px; }
    .pwa-calculator h1 { display: none; }
  }
`;

export const hostStyles = `
  html, body { height: 100%; margin: 0; }
  body { display: grid; grid-template-rows: 44px 1fr; }
  header { display: flex; align-items: center; padding-inline: 12px; }
  .pwa-stage { display: flex; justify-content: end; min-height: 0; }
  iframe { display: block; border: 0; width: 390px; height: 360px; }
`;

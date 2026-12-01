import contractJson from '../zoom-app.contract.json' with { type: 'json' };
import { validateZoomAppContract } from '../src/zoom/appContract';

// Runtime capabilities are derived from this contract, including optional APIs.
validateZoomAppContract(contractJson);
console.log('Zoom app contract validation passed.');

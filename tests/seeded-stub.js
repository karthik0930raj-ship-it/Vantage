import './browser-stub.js';
import { RAW, UNIVERSE, genCo } from '../js/data.js';
// Explicit test-only issuer-shaped fixtures. Never imported by production or research scripts.
for(const [ticker,name] of RAW)UNIVERSE[ticker]={...genCo('TRAIN-'+ticker),ticker,name};

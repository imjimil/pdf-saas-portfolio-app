// Test builds only (vite build --mode test): lets the pair-matrix e2e drive every engine without the UI.
import { ACTIONS, PAIRS } from './pairs';
import { convertPair } from './run-pair';
import { runJob } from './runner';

declare global {
  interface Window {
    __cocoon?: { PAIRS: typeof PAIRS; ACTIONS: typeof ACTIONS; convertPair: typeof convertPair; runJob: typeof runJob };
  }
}
window.__cocoon = { PAIRS, ACTIONS, convertPair, runJob };

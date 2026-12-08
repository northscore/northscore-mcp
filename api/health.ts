// Vercel function for /health (see the rewrite in vercel.json)
import { handleHealth } from '../src/handler.js';

export default { fetch: handleHealth };

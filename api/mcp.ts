// Vercel function for /mcp (see the rewrite in vercel.json)
import { handleMcp } from '../src/handler.js';

export default { fetch: handleMcp };

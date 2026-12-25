import { handleAi, handleAiBudget } from './ai-route';
import { AI_ROUTE_PATH } from './budget';
import {
  handleHealth,
  handleLatestPointer,
  handleQuotes,
  handleSnapshotObject,
} from './data-routes';
import type { ExecutionContextLike, ScheduledControllerLike, WorkerEnv } from './env';
import {
  SECURITY_HEADERS,
  errorResponse,
  extractRawPathname,
  getCorsHeaders,
  resolveAllowedOrigin,
} from './http';
import { AIOQuotaDurableObject } from './quota-do';
import { publishFastQuotes } from './quotes-cron';

export { AIOQuotaDurableObject };

const worker = {
  async fetch(request: Request, env: WorkerEnv, _ctx?: ExecutionContextLike): Promise<Response> {
    const origin = request.headers.get('Origin') ?? '';
    // Inspect the raw pathname before URL normalization so `/data/snapshots/../latest.json` is rejected cleanly.
    const rawPathname = extractRawPathname(request.url);
    if (rawPathname.startsWith('/data/snapshots/')) {
      return handleSnapshotObject(request, rawPathname, env, origin);
    }

    const url = new URL(request.url);
    if (url.pathname === AI_ROUTE_PATH) {
      return handleAi(request, env, origin);
    }
    if (url.pathname === `${AI_ROUTE_PATH}/budget`) {
      return handleAiBudget(request, env, origin);
    }
    if (url.pathname === '/data/latest.json') {
      return handleLatestPointer(request, env, origin);
    }
    if (url.pathname === '/quotes') {
      return handleQuotes(request, env, origin);
    }
    if (url.pathname === '/health') {
      return handleHealth(request, env, origin);
    }

    if (origin && !resolveAllowedOrigin(origin, env)) {
      return errorResponse('Origin not allowed', 403, origin, env);
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...getCorsHeaders(origin, env), ...SECURITY_HEADERS },
      });
    }
    return errorResponse('not found', 404, origin, env);
  },

  async scheduled(
    controller: ScheduledControllerLike,
    env: WorkerEnv,
    ctx: ExecutionContextLike,
  ): Promise<void> {
    const scheduledTime =
      typeof controller.scheduledTime === 'number' && Number.isFinite(controller.scheduledTime)
        ? controller.scheduledTime
        : Date.now();
    ctx.waitUntil(publishFastQuotes(env, scheduledTime));
  },
};

export default worker;

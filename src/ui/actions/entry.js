// The markup dispatcher's own module entry. On a slow line the bootstrap graph arrives tens of seconds after the
// classic scripts; installed from there, every data-action tap waited for it. This entry needs only the dispatcher and
// the registry, so index.html runs it right after the classic defer scripts. The deploy bundle builds it as a second
// entry point, so the registry is one shared chunk and the bootstrap graph registers into the same table.
import { installActionDispatcher } from './dispatcher.js';

if (typeof window !== 'undefined') installActionDispatcher(window, document);

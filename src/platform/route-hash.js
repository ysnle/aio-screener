// The address grammar #route[/arg][?query], split in one place: the router's deep links, the boot route and the
// knowledge links all read an address through here. Aliases, subject ids and unknown routes stay each reader's call.
// The classic shell paints the first screen before this module graph runs, so js/aio-core.js keeps only the screen id
// (_aioHashRouteId); every query key is read here.
export function splitRouteHash(hash) {
  const match = String(hash || '').match(/^#([^?]*)(?:\?(.*))?$/);
  if (!match) return null;
  const path = match[1] || '';
  const [route, arg = ''] = path.split('/');
  return { path, route, arg, params: new URLSearchParams(match[2] || '') };
}

import { unpackMap } from '@vibe/engine/world';

// Map data can be a regular JSON file or a gzip asset on a static host.
// If the server sets Content-Encoding, fetch already decoded the body.
export async function fetchCityData(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load ' + url + ' (' + response.status + ')');
  if (!/\.gz(?:[?#]|$)/i.test(url)) return unpackMap(await response.json());
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] !== 31 || bytes[1] !== 139) return unpackMap(JSON.parse(new TextDecoder().decode(bytes)));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return unpackMap(await new Response(stream).json());
}

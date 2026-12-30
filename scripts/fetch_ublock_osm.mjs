// Fetches real-world U-Block, DLF Phase 3, Gurgaon roads & buildings from OpenStreetMap Overpass API
// Outputs a compact local JSON map file so the game stays 100% static & offline at runtime.
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('c:/Users/paras/Downloads/Projects/games/gurgaon-3d/data/ublock_map.json');

// Bounding box covering core U-Block, DLF Phase 3, Gurgaon (~480m x 440m)
const BBOX = { south: 28.4908, west: 77.0912, north: 28.4956, east: 77.0972 };
const CENTER_LAT = (BBOX.south + BBOX.north) / 2;
const CENTER_LON = (BBOX.west + BBOX.east) / 2;
const M_PER_LAT = 111320;
const M_PER_LON = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180);

// Scale real meters slightly compactly so walking feels snappy & fun in 3D (1 real m -> 0.58 game unit)
const SCALE = 0.58;

function toGame(lat, lon) {
  return [
    Number(((lon - CENTER_LON) * M_PER_LON * SCALE).toFixed(1)),
    Number((-(lat - CENTER_LAT) * M_PER_LAT * SCALE).toFixed(1)),
  ];
}

const query = `
[out:json][timeout:30];
(
  way["highway"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["building"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
);
out geom;
`;

async function fetchOSM() {
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];
  let lastErr;
  for (const ep of endpoints) {
    try {
      const res = await fetch(`${ep}?data=${encodeURIComponent(query)}`, {
        headers: { 'User-Agent': 'GurgaonKirayaWars3D/1.0' },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      console.warn(`Endpoint ${ep} failed:`, e.message);
    }
  }
  throw lastErr;
}

const raw = await fetchOSM();
const elements = raw.elements || [];

const roads = [];
const buildings = [];

for (const el of elements) {
  const geom = el.geometry || [];
  if (geom.length < 2) continue;
  const tags = el.tags || {};

  if (tags.highway) {
    const hw = tags.highway;
    const isMajor = ['primary', 'secondary', 'tertiary', 'trunk'].includes(hw);
    const width = isMajor ? 8.5 : ['residential', 'unclassified'].includes(hw) ? 4.8 : 3.2;
    const pts = geom.map((g) => toGame(g.lat, g.lon));
    roads.push({ pts, w: width, name: tags.name || '' });
  } else if (tags.building && geom.length >= 4) {
    // Convert polygon to compact bounding box (x, z, w, d, h) for super-fast instanced 3D rendering!
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const g of geom) {
      const [x, z] = toGame(g.lat, g.lon);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const w = Number((maxX - minX).toFixed(1));
    const d = Number((maxZ - minZ).toFixed(1));
    if (w < 2.2 || d < 2.2 || w > 55 || d > 55) continue;
    const cx = Number(((minX + maxX) / 2).toFixed(1));
    const cz = Number(((minZ + maxZ) / 2).toFixed(1));
    // Skip central spawn crossroads plaza so core shops/thelas remain completely clear
    if (Math.hypot(cx, cz) < 38) continue;
    const levels = Number(tags['building:levels']) || 0;
    const h = levels > 0 ? Math.min(24, Math.max(5, levels * 3.1)) : Number((6 + ((Math.abs(cx * 13 + cz * 7) % 10))).toFixed(1));
    buildings.push([cx, cz, w, d, h]);
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const outObj = {
  source: 'OpenStreetMap (U-Block, DLF Phase 3, Gurgaon)',
  bbox: BBOX,
  roads,
  buildings: buildings.slice(0, 420),
};
fs.writeFileSync(OUT, JSON.stringify(outObj));
console.log(`Saved ${OUT}: ${roads.length} real roads, ${outObj.buildings.length} real buildings (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);

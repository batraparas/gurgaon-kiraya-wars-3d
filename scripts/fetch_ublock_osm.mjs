// Fetches real-world U-Block, DLF Phase 3, Gurgaon roads & EXACT ROTATED building polygons from OSM Overpass API
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('c:/Users/paras/Downloads/Projects/games/gurgaon-3d/data/ublock_map.json');
const BBOX = { south: 28.4908, west: 77.0912, north: 28.4956, east: 77.0972 };
const CENTER_LAT = (BBOX.south + BBOX.north) / 2;
const CENTER_LON = (BBOX.west + BBOX.east) / 2;
const M_PER_LAT = 111320;
const M_PER_LON = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180);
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
    }
  }
  throw lastErr;
}

const raw = await fetchOSM();
const roads = [];
const buildings = [];

for (const el of raw.elements || []) {
  const geom = el.geometry || [];
  if (geom.length < 2) continue;
  const tags = el.tags || {};

  if (tags.highway) {
    const isMajor = ['primary', 'secondary', 'tertiary', 'trunk'].includes(tags.highway);
    const width = isMajor ? 8.5 : ['residential', 'unclassified'].includes(tags.highway) ? 4.8 : 3.2;
    roads.push({ pts: geom.map((g) => toGame(g.lat, g.lon)), w: width, name: tags.name || '' });
  } else if (tags.building && geom.length >= 4) {
    const poly = geom.slice(0, -1).map((g) => toGame(g.lat, g.lon));
    if (poly.length < 3 || poly.length > 24) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of poly) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const w = Number((maxX - minX).toFixed(1));
    const d = Number((maxZ - minZ).toFixed(1));
    if (w < 2.2 || d < 2.2 || w > 55 || d > 55) continue;
    const cx = Number(((minX + maxX) / 2).toFixed(1));
    const cz = Number(((minZ + maxZ) / 2).toFixed(1));
    const levels = Number(tags['building:levels']) || 0;
    const h = levels > 0 ? Math.min(24, Math.max(5.5, levels * 3.1)) : Number((6.5 + (Math.abs(cx * 13 + cz * 7) % 10)).toFixed(1));
    // Keep both compact bbox AND exact rotated polygon vertices!
    buildings.push({ cx, cz, w, d, h, poly });
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({
  source: 'OpenStreetMap (U-Block, DLF Phase 3, Gurgaon) - Exact Polygons',
  bbox: BBOX,
  roads,
  buildings: buildings.slice(0, 420),
}));
console.log(`Saved ${OUT}: ${roads.length} roads, ${Math.min(420, buildings.length)} EXACT rotated polygons (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);

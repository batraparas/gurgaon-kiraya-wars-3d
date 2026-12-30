// Data-driven Story Pack loader — drop any new JSON pack into data/stories/
// and register its filename in data/stories/index.json to expand quests & viral hooks!

export async function loadStoryPacks() {
  const merged = {
    packs: [],
    reelHooks: [],
    royaleEliminations: [],
    sideEvents: [],
  };

  try {
    const idxRes = await fetch('data/stories/index.json');
    if (!idxRes.ok) return merged;
    const idx = await idxRes.json();

    const loaded = await Promise.all(
      (idx.packs || []).map(async (file) => {
        try {
          const res = await fetch(`data/stories/${file}`);
          return res.ok ? await res.json() : null;
        } catch {
          return null;
        }
      })
    );

    for (const pack of loaded) {
      if (!pack) continue;
      merged.packs.push(pack.id || 'pack');
      if (Array.isArray(pack.reelHooks)) merged.reelHooks.push(...pack.reelHooks);
      if (Array.isArray(pack.royaleEliminations)) merged.royaleEliminations.push(...pack.royaleEliminations);
      if (Array.isArray(pack.sideEvents)) merged.sideEvents.push(...pack.sideEvents);
    }
  } catch (e) {
    console.warn('[StoryPacks] Load skipped:', e.message);
  }

  return merged;
}

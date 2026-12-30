// Deterministic stories, sarcastic Hinglish dialogues & viral Reel hooks
// for every real-world U-Block, DLF Phase 3 OpenStreetMap building!

const UBLOCK_TEMPLATES = [
  {
    tag: '1RK VIEWING',
    label: 'Sunlit* 1RK Room',
    voice: 'uncle',
    greeting: 'Luxury sunlit 1RK hai — bas khidki padosi ke frying pan mein khulti hai!',
    options: [
      { icon: '📸', text: 'Chupke video banao', playerLine: 'Bhaiya pehle video record kar loon?', reply: 'Arre video nahi, bharosa rakho beta!', effects: { saboot: 8 } },
      { icon: '😂', text: 'Roast & niklo', playerLine: 'Isse bada toh mera laptop bag hai!', reply: 'Gurgaon mein yahi premium hai beta!', effects: { sanity: 5 } },
    ],
  },
  {
    tag: '5 AM WATER',
    label: 'Water Motor Building',
    voice: 'male',
    greeting: '24/7 water supply matlab motor subah 5 baje sirf 12 minute chalti hai!',
    options: [
      { icon: '🪣', text: 'Bucket strategy suno', playerLine: 'Ek din late uth gaya toh?', reply: 'Office mein deodorant zindabad bhai!', effects: { sanity: 6 } },
      { icon: '📝', text: 'Complaint note likho', playerLine: 'Motor timing fix karwao yaar!', reply: 'Tenant WhatsApp group mein daal diya!', effects: { saboot: 7 } },
    ],
  },
  {
    tag: 'SUB-METER',
    label: 'Bitcoin Bijli Flat',
    voice: 'uncle',
    greeting: 'Fan aur phone charger se ₹7,500 bijli bill aaya — ₹12 per unit beta!',
    options: [
      { icon: '📸', text: 'Meter reading lo', playerLine: 'Uncle meter toh rocket jaisa bhaag raha hai!', reply: 'Digital meter hai, tez toh chalega hi!', effects: { saboot: 10 } },
      { icon: '💸', text: 'Settle kar lo', playerLine: 'Chalo thoda kam karo toh de deta hoon!', reply: '₹500 chhod diye — bhaichara zindabad!', effects: { cash: -500, sanity: 4 } },
    ],
  },
  {
    tag: 'CURFEW BOSS',
    label: 'Strict PG Hostel',
    voice: 'aunty',
    greeting: '8 PM ke baad opposite-gender guest aur 10 PM ke baad Maggi banned hai!',
    options: [
      { icon: '😇', text: 'Sanskaari ban jao', playerLine: 'Aunty main toh 9 baje so jaata hoon!', reply: 'Aise hi achhe bachche chahiye yahan!', effects: { sanity: 7 } },
      { icon: '🧾', text: 'Rulebook photo lo', playerLine: 'Ye rules agreement mein toh nahi the?', reply: 'Aankhein mat dikhao, ghar chhodo warna!', effects: { saboot: 9, sanity: -3 } },
    ],
  },
  {
    tag: 'DEPOSIT HOUDINI',
    label: 'Paint Cutting House',
    voice: 'uncle',
    greeting: '2014 ki plastic chair pe scratch hai — poori ₹18,000 security kategi!',
    options: [
      { icon: '🎥', text: 'Day-1 proof dikhao', playerLine: 'Ye dekho move-in video mein bhi scratch tha!', reply: 'Uh… woh camera angle ka farq hoga!', effects: { saboot: 12, sanity: 5 } },
      { icon: '😤', text: 'Gusse se niklo', playerLine: 'Aapki painting Taj Mahal se mehengi hai!', reply: 'Gurgaon rate yahi hai beta!', effects: { sanity: -4, saboot: 6 } },
    ],
  },
  {
    tag: 'U-BLOCK MAZE',
    label: 'Swiggy Lost Corner',
    voice: 'male',
    greeting: 'Bhai 3 right turns maare, ab 2 scooty aur 1 gaay ke beech fasa hoon!',
    options: [
      { icon: '🗺️', text: 'Sahi gali batao', playerLine: 'Gali 15 se left lo seedha nikal jaoge!', reply: 'Devta ho bhai, 5 star de diya!', effects: { sanity: 8, cash: 200 } },
      { icon: '🥟', text: 'Food share karo', playerLine: 'Ek momo plate idhar bhi pass karo!', reply: 'Chutney extra le jao yaar!', effects: { sanity: 10 } },
    ],
  },
  {
    tag: 'ROOFTOP DRAMA',
    label: 'Sintex Tank Villa',
    voice: 'female',
    greeting: 'Upar se paani tapak raha hai, par broker bola ye free AC cooling hai!',
    options: [
      { icon: '📸', text: 'Leak ka video lo', playerLine: 'Ye ceiling hai ya waterfall selfie point?', reply: 'Reel banao, 1M views pakke hain!', effects: { saboot: 9, sanity: 4 } },
      { icon: '🤝', text: 'Plumber bula lo', playerLine: 'Main local plumber ka number bhejta hoon.', reply: 'Thank you! Chai pilaungi pakka!', effects: { sanity: 8 } },
    ],
  },
  {
    tag: 'WIFI SCAM',
    label: 'No-Signal Studio',
    voice: 'female',
    greeting: 'High-speed WiFi included — bas speed sirf terrace pe raat 2 baje aati hai!',
    options: [
      { icon: '📶', text: 'Hotspot share karo', playerLine: 'Mera 5G connect kar lo 5 minute!', reply: 'Life saver ho bhai, PR approve!', effects: { sanity: 7, cash: 150 } },
      { icon: '🤣', text: 'Meme caption banao', playerLine: 'Work From Terrace — new Gurgaon perk!', reply: 'Instagram pe viral hone wala hai!', effects: { saboot: 7, sanity: 5 } },
    ],
  },
];

export function buildRealBuildingStory(bIdx, x, z, h, nearestRoadName = 'U-Block Gali') {
  const tpl = UBLOCK_TEMPLATES[bIdx % UBLOCK_TEMPLATES.length];
  const floors = Math.max(1, Math.round(h / 3.1));
  const laneLabel = nearestRoadName || 'U-Block Gali';
  return {
    id: `osm_bldg_${bIdx}`,
    name: `${tpl.label} • ${laneLabel}`,
    shortName: `${laneLabel} #${bIdx + 1}`,
    kind: 'osm_building',
    markerIcon: '🏢',
    npc: {
      name: `Resident (${laneLabel})`,
      role: `${floors}-Floor Building`,
      voice: tpl.voice,
    },
    badge: `${tpl.tag} • ${laneLabel}`,
    greeting: tpl.greeting,
    options: tpl.options,
    interactPos: { x, z },
  };
}

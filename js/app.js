import {
  LOCATIONS,
  INITIAL_STATS,
  STAT_META,
  MISSION_STEPS,
  INTERACTIONS,
  ENDINGS,
} from './worldData.js';
import { GurgaonWorld3D } from './scene3d.js';
import { sfx } from './sound.js';
import { tts } from './tts.js?v=2';
import { KirayaRoyale } from './royale.js';

const $ = (id) => document.getElementById(id);

const els = {
  worldCanvas: $('worldCanvas'),
  worldLabels: $('worldLabels'),
  startOverlay: $('startOverlay'),
  hudLayer: $('hudLayer'),
  hudStats: $('hudStats'),
  missionText: $('missionText'),
  royalePill: $('royalePill'),
  royaleAlive: $('royaleAlive'),
  royaleTotal: $('royaleTotal'),
  royaleRadius: $('royaleRadius'),
  reelHookBanner: $('reelHookBanner'),
  minimapCanvas: $('minimapCanvas'),
  minimapBtn: $('minimapBtn'),
  btnSound: $('btnSound'),
  btnVoice: $('btnVoice'),
  btnHome: $('btnHome'),
  toastStack: $('toastStack'),
  interactPrompt: $('interactPrompt'),
  promptTitle: $('promptTitle'),
  promptSub: $('promptSub'),
  touchInteract: $('touchInteract'),
  touchInteractIcon: $('touchInteractIcon'),
  touchInteractLabel: $('touchInteractLabel'),
  joystickBase: $('joystickBase'),
  joystickKnob: $('joystickKnob'),
  dialogBackdrop: $('dialogBackdrop'),
  dialogBadge: $('dialogBadge'),
  dialogVoiceTag: $('dialogVoiceTag'),
  dialogTitle: $('dialogTitle'),
  btnSpeakReplay: $('btnSpeakReplay'),
  dialogText: $('dialogText'),
  dialogPlayerLine: $('dialogPlayerLine'),
  dialogReply: $('dialogReply'),
  dialogNegotiate: $('dialogNegotiate'),
  negTitle: $('negTitle'),
  negVal: $('negVal'),
  negReact: $('negReact'),
  negSlider: $('negSlider'),
  negMin: $('negMin'),
  negMax: $('negMax'),
  btnNegLock: $('btnNegLock'),
  dialogOptions: $('dialogOptions'),
  btnCloseDialog: $('btnCloseDialog'),
  mapModal: $('mapModal'),
  btnCloseMap: $('btnCloseMap'),
  fullMapList: $('fullMapList'),
  endingOverlay: $('endingOverlay'),
  endingIcon: $('endingIcon'),
  endingBadge: $('endingBadge'),
  endingTitle: $('endingTitle'),
  endingSub: $('endingSub'),
  endingSummary: $('endingSummary'),
  endingRoast: $('endingRoast'),
  endingStats: $('endingStats'),
  btnShareResult: $('btnShareResult'),
  btnPlayAgain: $('btnPlayAgain'),
  btnChangeRole: $('btnChangeRole'),
};

const state = {
  mode: null,
  stats: {},
  flags: new Set(),
  visited: new Set(),
  missionIdx: 0,
  activeLoc: null,
  lastSeq: [],
};

const VOICE_LABELS = {
  uncle: '🎙️ Uncle',
  aunty: '🎙️ Aunty',
  male: '🎙️ Male',
  female: '🎙️ Female',
  child: '🎙️ Child',
};

tts.onStateChange = (speaking) => {
  if (els.dialogVoiceTag) {
    els.dialogVoiceTag.classList.toggle('is-speaking', speaking);
  }
};

function playClips(clips) {
  state.lastSeq = clips;
  return tts.playSequence(clips);
}

function buildEffectBadges(opt) {
  const metas = STAT_META[state.mode] || [];
  const metaMap = Object.fromEntries(metas.map((m) => [m.key, m]));
  const pills = [];

  if (opt.require) {
    for (const [k, minVal] of Object.entries(opt.require)) {
      if ((state.stats[k] ?? 0) < minVal) {
        const m = metaMap[k];
        pills.push(`<span class="fx-pill lock">Need ${m ? m.icon + m.label : k} ${minVal}+</span>`);
      }
    }
  }
  if (opt.costCash && state.stats.cash < opt.costCash) {
    pills.push(`<span class="fx-pill lock">Need ${formatINR(opt.costCash)}</span>`);
  }
  if (opt.effects) {
    for (const [k, delta] of Object.entries(opt.effects)) {
      if (typeof delta !== 'number' || delta === 0 || !metaMap[k]) continue;
      const m = metaMap[k];
      const good = m.invert ? delta < 0 : delta > 0;
      const valTxt = m.isMoney ? formatINR(Math.abs(delta)) : Math.abs(delta);
      pills.push(`<span class="fx-pill ${good ? 'good' : 'bad'}">${delta > 0 ? '+' : '-'}${valTxt} ${m.icon}</span>`);
    }
  }
  if (opt.triggerNegotiation) {
    pills.push(`<span class="fx-pill good">🎚️ Slider</span>`);
  }
  if (opt.ending) {
    pills.push(`<span class="fx-pill lock">🏁 Ending</span>`);
  }
  return pills.join('');
}

const world = new GurgaonWorld3D(els.worldCanvas, els.worldLabels, LOCATIONS);
const mmCtx = els.minimapCanvas.getContext('2d');

const royale = new KirayaRoyale(world, {
  onHud: (h) => {
    if (!els.royalePill) return;
    els.royalePill.classList.toggle('hidden', !h.active);
    if (h.active) {
      els.royaleAlive.textContent = h.alive;
      els.royaleTotal.textContent = h.total;
      els.royaleRadius.textContent = h.radius;
      els.royalePill.classList.toggle('in-storm', Boolean(h.inStorm));
    }
  },
  onFeed: (msg) => toast(msg, 'bad'),
  onLoot: (loot) => {
    if (loot.isStorm) {
      toast(`${loot.icon} ${loot.label}`, 'bad');
    } else {
      sfx.cash();
      toast(`${loot.icon} ${loot.label}`, 'good');
    }
    applyEffects(loot.effects);
  },
  onFinish: () => {
    sfx.win();
    showEnding('t_legend_refund');
  },
});

// Rotate viral Instagram Reel hooks on the Start Screen
const FALLBACK_HOOKS = [
  "🎬 “POV: Broker ne bola '24/7 paani'… motor subah 5 baje 12 min chalti hai!”",
  '🎬 “Day 1 in U-Block vs Month 6: Ab gaay bhi mera naam jaanti hai!”',
  '🎬 “Expectation: Sunlit Studio • Reality: Khidki padosi ke frying pan mein!”',
  '🎬 “Fan + charger chalaya, sub-meter ne Bitcoin mining ka bill bhej diya!”',
];
let hookIdx = 0;
setInterval(() => {
  if (els.startOverlay.classList.contains('hidden') || !els.reelHookBanner) return;
  hookIdx = (hookIdx + 1) % FALLBACK_HOOKS.length;
  els.reelHookBanner.textContent = FALLBACK_HOOKS[hookIdx];
}, 4200);

function formatINR(n) {
  const abs = Math.abs(Math.round(n));
  return `${n < 0 ? '-' : ''}₹${abs.toLocaleString('en-IN')}`;
}

function formatStat(meta, val) {
  return meta.isMoney ? formatINR(val) : `${Math.round(val)}`;
}

function toast(text, type = '') {
  const chip = document.createElement('div');
  chip.className = `toast-chip ${type}`;
  chip.textContent = text;
  els.toastStack.appendChild(chip);
  setTimeout(() => chip.remove(), 2050);
}

function renderHUD() {
  const metas = STAT_META[state.mode];
  els.hudStats.innerHTML = metas
    .map(
      (m) => `
      <div class="stat-chip" style="border-color:${m.color}55">
        <span>${m.icon}</span>
        <span class="s-lbl">${m.label}</span>
        <span>${formatStat(m, state.stats[m.key] ?? 0)}</span>
      </div>`
    )
    .join('');

  if (typeof royale !== 'undefined' && royale.active) {
    els.missionText.textContent = 'Kiraya Royale: Zone ke andar raho & loot pakdo!';
    world.setTarget(null);
    return;
  }

  const steps = MISSION_STEPS[state.mode] || [];
  const cur = steps[Math.min(state.missionIdx, steps.length - 1)];
  if (cur) {
    els.missionText.textContent = cur.text;
    world.setTarget(cur.target);
  }
}

function applyEffects(effects = {}) {
  if (!effects) return;
  const metas = STAT_META[state.mode];
  const map = Object.fromEntries(metas.map((m) => [m.key, m]));
  let good = 0;
  let bad = 0;

  Object.entries(effects).forEach(([k, delta]) => {
    if (typeof delta !== 'number' || delta === 0 || !map[k]) return;
    const m = map[k];
    let next = (state.stats[k] ?? 0) + delta;
    next = m.isMoney ? Math.max(0, next) : Math.max(0, Math.min(100, next));
    state.stats[k] = next;

    const isGood = m.invert ? delta < 0 : delta > 0;
    if (isGood) good++;
    else bad++;

    toast(`${m.icon} ${delta > 0 ? '+' : ''}${formatStat(m, delta)}`, isGood ? 'good' : 'bad');
  });

  if (good > 0 && bad === 0) sfx.cash();
  else if (bad > 0 && good === 0) sfx.loss();

  renderHUD();

  // Check Dealer Heat bust condition
  if (state.mode === 'dealer' && state.stats.heat >= 100) {
    setTimeout(() => showEnding('d_viral_busted'), 350);
  }
}

function advanceMissionIfTarget(locId) {
  const steps = MISSION_STEPS[state.mode] || [];
  const cur = steps[state.missionIdx];
  if (cur && cur.target === locId && state.missionIdx < steps.length - 1) {
    state.missionIdx++;
    renderHUD();
  }
}

function checkReq(req) {
  if (!req) return true;
  for (const [k, minVal] of Object.entries(req)) {
    if ((state.stats[k] ?? 0) < minVal) return false;
  }
  return true;
}

function drawMinimap() {
  const c = els.minimapCanvas;
  const w = c.width;
  const h = c.height;
  mmCtx.clearRect(0, 0, w, h);

  // Real-world U-Block DLF Phase 3 GPS radar centered around the player!
  mmCtx.fillStyle = '#ddd7c9';
  mmCtx.fillRect(0, 0, w, h);

  const pxWorld = world.player.position.x;
  const pzWorld = world.player.position.z;
  const span = 120; // radar window in world units
  const mapToX = (vx) => ((vx - pxWorld + span / 2) / span) * w;
  const mapToZ = (vz) => ((vz - pzWorld + span / 2) / span) * h;

  // Draw real OSM U-Block buildings
  if (world.osmMap?.buildings) {
    mmCtx.fillStyle = '#b9b2a3';
    for (const [bx, bz, bw, bd] of world.osmMap.buildings) {
      const rx = mapToX(bx - bw / 2);
      const rz = mapToZ(bz - bd / 2);
      const rw = (bw / span) * w;
      const rd = (bd / span) * h;
      if (rx + rw < 0 || rx > w || rz + rd < 0 || rz > h) continue;
      mmCtx.fillRect(rx, rz, Math.max(2, rw), Math.max(2, rd));
    }
  }

  // Draw ALL 128 real OSM U-Block lanes
  if (world.osmMap?.roads) {
    for (const r of world.osmMap.roads) {
      const pts = r.pts || [];
      if (pts.length < 2) continue;
      mmCtx.strokeStyle = (r.w || 3) >= 5 ? '#334155' : '#475569';
      mmCtx.lineWidth = (r.w || 3) >= 5 ? 3.2 : 1.8;
      mmCtx.beginPath();
      pts.forEach(([rx, rz], idx) => {
        const mx = mapToX(rx);
        const mz = mapToZ(rz);
        if (idx === 0) mmCtx.moveTo(mx, mz);
        else mmCtx.lineTo(mx, mz);
      });
      mmCtx.stroke();
    }
  }

  // Roaming Cows (tiny white dots)
  mmCtx.fillStyle = '#fef3c7';
  for (const cow of world.cows || []) {
    mmCtx.beginPath();
    mmCtx.arc(mapToX(cow.position.x), mapToZ(cow.position.z), 2.1, 0, Math.PI * 2);
    mmCtx.fill();
  }

  // Active Street Fight blip (red!)
  if (world.fighters?.visible) {
    mmCtx.beginPath();
    mmCtx.arc(mapToX(world.fighters.position.x), mapToZ(world.fighters.position.z), 5.5, 0, Math.PI * 2);
    mmCtx.fillStyle = '#ef4444';
    mmCtx.fill();
    mmCtx.strokeStyle = '#fff';
    mmCtx.lineWidth = 1.5;
    mmCtx.stroke();
  }

  const steps = MISSION_STEPS[state.mode] || [];
  const targetId = steps[Math.min(state.missionIdx, steps.length - 1)]?.target;

  // Locations
  for (const loc of LOCATIONS) {
    const mx = mapToX(loc.pos.x);
    const mz = mapToZ(loc.pos.z);
    if (mx < -6 || mx > w + 6 || mz < -6 || mz > h + 6) continue;
    const isTarget = loc.id === targetId;
    mmCtx.beginPath();
    mmCtx.arc(mx, mz, isTarget ? 6 : 4, 0, Math.PI * 2);
    mmCtx.fillStyle = isTarget
      ? '#f59e0b'
      : loc.kind.includes('thela') || loc.kind === 'panwadi'
        ? '#ea580c'
        : loc.kind === 'police'
          ? '#2563eb'
          : '#0f766e';
    mmCtx.fill();
    if (isTarget) {
      mmCtx.strokeStyle = '#ffffff';
      mmCtx.lineWidth = 2;
      mmCtx.stroke();
    }
  }

  // Royale storm ring on minimap
  if (royale.active) {
    const cx = mapToX(royale.stormCenter.x);
    const cz = mapToZ(royale.stormCenter.z);
    const sr = (royale.stormRadius / span) * w;
    mmCtx.beginPath();
    mmCtx.arc(cx, cz, sr, 0, Math.PI * 2);
    mmCtx.strokeStyle = '#0ea5e9';
    mmCtx.lineWidth = 2;
    mmCtx.stroke();
  }

  // Player dot centered in radar
  mmCtx.beginPath();
  mmCtx.arc(w / 2, h / 2, 5, 0, Math.PI * 2);
  mmCtx.fillStyle = '#0d9488';
  mmCtx.fill();
  mmCtx.strokeStyle = '#ffffff';
  mmCtx.lineWidth = 2;
  mmCtx.stroke();
}

function setHudPromptsHidden(hidden) {
  els.hudLayer.classList.toggle('dialog-open', hidden);
}

function openDialog(loc) {
  let data;
  if (loc.kind === 'osm_building') {
    data = {
      badge: loc.badge,
      title: loc.name,
      voice: loc.npc.voice || 'uncle',
      greeting: loc.greeting,
      options: loc.options,
    };
  } else if (loc.kind === 'ped') {
    const pVoice = loc.npc.voice || 'male';
    const isFemale = pVoice === 'female' || pVoice === 'aunty';
    data = {
      badge: loc.npc.role,
      title: `${loc.npc.name} (${loc.npc.role})`,
      voice: pVoice,
      greeting: loc.backstory,
      greetingAudio: loc.id,
      options: [
        {
          icon: '🤝',
          text: 'Haan bhai, sahi baat!',
          playerLine: 'Haan bhai, Gurgaon mein yahi chal raha hai!',
          playerAudio: 'ped_p_agree',
          reply: 'Bilkul! Chai pe milte hain kabhi!',
          replyAudio: isFemale ? 'ped_r_agree_f' : 'ped_r_agree',
          effects: state.mode === 'tenant' ? { sanity: 4 } : { rating: 3 },
        },
        {
          icon: '📸',
          text: 'Insider tip maango',
          playerLine: 'Yahan koi secret tip hai kya?',
          playerAudio: 'ped_p_tip',
          reply: 'U-Block ke 4th floor pe mat jaana bina video banaye!',
          replyAudio: isFemale ? 'ped_r_tip_f' : 'ped_r_tip',
          effects: state.mode === 'tenant' ? { saboot: 5 } : { contacts: 5 },
        },
      ],
    };
  } else {
    const modeData = INTERACTIONS[state.mode] || {};
    const raw = modeData[loc.id];
    data = typeof raw === 'function' ? raw(state) : raw;
  }
  if (!data) return;

  state.activeLoc = loc;
  state.visited.add(loc.id);
  sfx.interact();
  if (loc.kind === 'police') sfx.siren();

  const voice = data.voice || loc.npc?.voice || 'male';
  els.dialogBadge.textContent = data.badge || loc.shortName;
  if (els.dialogVoiceTag) {
    els.dialogVoiceTag.textContent = VOICE_LABELS[voice] || '🎙️ Voice';
    els.dialogVoiceTag.classList.remove('is-speaking');
  }
  els.dialogTitle.textContent = data.title || loc.name;
  els.dialogText.textContent = data.greeting || '';
  els.dialogText.classList.remove('hidden');
  els.dialogPlayerLine.classList.add('hidden');
  els.dialogPlayerLine.textContent = '';
  els.dialogReply.classList.add('hidden');
  els.dialogReply.textContent = '';
  els.dialogNegotiate.classList.add('hidden');

  // Auto-play real Hindi/Hinglish neural MP3 greeting
  if (data.greetingAudio) {
    playClips([{ id: data.greetingAudio, who: 'npc' }]);
  }

  els.dialogOptions.innerHTML = '';
  (data.options || []).forEach((opt) => {
    const btn = document.createElement('button');
    btn.className = 'opt-btn';
    const ok = checkReq(opt.require) && (!opt.costCash || state.stats.cash >= opt.costCash);
    btn.disabled = !ok;
    const badges = buildEffectBadges(opt);
    const icon = opt.icon || (opt.triggerNegotiation ? '🎚️' : opt.ending ? '🏁' : ok ? '👉' : '🔒');
    btn.innerHTML = `
      <span class="opt-icon">${icon}</span>
      <span class="opt-body">
        <strong>${opt.text}</strong>
        ${badges ? `<span class="opt-badges">${badges}</span>` : ''}
      </span>
    `;
    btn.addEventListener('click', () => {
      if (!ok) return;
      sfx.click();
      if (opt.flag) state.flags.add(opt.flag);
      applyEffects(opt.effects);
      advanceMissionIfTarget(loc.id);

      // Show ONLY the crisp floating left-right exchange (hide older greeting!)
      const pLine = opt.playerLine || '';
      if (pLine || opt.reply) els.dialogText.classList.add('hidden');
      if (pLine) {
        els.dialogPlayerLine.textContent = pLine;
        els.dialogPlayerLine.classList.remove('hidden');
      } else {
        els.dialogPlayerLine.classList.add('hidden');
      }

      if (opt.reply) {
        els.dialogReply.textContent = `${loc.npc?.name || 'NPC'}: ${opt.reply}`;
        els.dialogReply.classList.remove('hidden');
      }

      // Play Player -> NPC neural Hindi clips back-to-back!
      const seq = [];
      if (opt.playerAudio) seq.push({ id: opt.playerAudio, who: 'player' });
      if (opt.replyAudio) seq.push({ id: opt.replyAudio, who: 'npc' });
      if (seq.length) playClips(seq);

      if (opt.triggerNegotiation && data.negotiation) {
        showNegotiation(data.negotiation, loc);
        return;
      }

      if (opt.ending) {
        setTimeout(() => {
          closeDialog();
          showEnding(opt.ending);
        }, 1600);
      }
    });
    els.dialogOptions.appendChild(btn);
  });

  if (data.negotiation && data.autoNegotiate) {
    showNegotiation(data.negotiation, loc);
  }

  els.dialogBackdrop.classList.remove('hidden');
  setHudPromptsHidden(true);
}

function showNegotiation(neg, loc) {
  els.dialogNegotiate.classList.remove('hidden');
  els.negTitle.textContent = neg.title || 'Bargaining Offer';
  els.negSlider.min = neg.min ?? 0;
  els.negSlider.max = neg.max ?? 100;
  els.negSlider.step = neg.step ?? 5;
  els.negSlider.value = neg.start ?? 50;
  els.negMin.textContent = neg.minLabel || `${neg.min}`;
  els.negMax.textContent = neg.maxLabel || `${neg.max}`;

  const pickOutcome = (val) => {
    const arr = neg.outcomes || [];
    for (const o of arr) {
      if (val <= (o.maxVal ?? Infinity)) return o;
    }
    return arr[arr.length - 1] || null;
  };

  const fmt = (val) => (neg.unit === '₹' ? formatINR(val) : `${val}${neg.unit || ''}`);

  const update = () => {
    const v = Number(els.negSlider.value);
    els.negVal.textContent = fmt(v);
    const o = pickOutcome(v);
    els.negReact.textContent = o ? o.reaction : '';
  };
  els.negSlider.oninput = update;
  update();

  els.btnNegLock.onclick = () => {
    const v = Number(els.negSlider.value);
    const o = pickOutcome(v);
    sfx.cash();
    els.dialogNegotiate.classList.add('hidden');
    if (o) {
      if (o.flag) state.flags.add(o.flag);
      applyEffects(o.effects);
      advanceMissionIfTarget(loc.id);
      const replyLine = o.reply || o.reaction;
      els.dialogPlayerLine.textContent = `🗣️ Tum: "${fmt(v)} final karo!"`;
      els.dialogPlayerLine.classList.remove('hidden');
      els.dialogReply.textContent = `${loc.npc?.name || 'NPC'}: "${replyLine}"`;
      els.dialogReply.classList.remove('hidden');
      if (o.replyAudio) playClips([{ id: o.replyAudio, who: 'npc' }]);
    }
  };
}

function closeDialog() {
  tts.stop();
  els.dialogBackdrop.classList.add('hidden');
  setHudPromptsHidden(false);
  state.activeLoc = null;
}

function openMapModal() {
  closeDialog();
  const steps = MISSION_STEPS[state.mode] || [];
  const targetId = steps[Math.min(state.missionIdx, steps.length - 1)]?.target;

  els.fullMapList.innerHTML = '';
  LOCATIONS.forEach((loc) => {
    const b = document.createElement('button');
    b.className = `map-loc-btn ${loc.id === targetId ? 'is-target' : ''}`;
    b.innerHTML = `
      <strong>${loc.markerIcon} ${loc.shortName}</strong>
      <small>${loc.signSub || loc.name}</small>
    `;
    b.addEventListener('click', () => {
      sfx.click();
      els.mapModal.classList.add('hidden');
      world.teleportTo(loc.id);
      drawMinimap();
      toast(`📍 ${loc.shortName}`, 'good');
    });
    els.fullMapList.appendChild(b);
  });

  els.mapModal.classList.remove('hidden');
}

function showEnding(endingId) {
  const end = ENDINGS[endingId];
  if (!end) return;
  world.playing = false;
  els.hudLayer.classList.add('hidden');

  if (end.tone === 'win' || end.tier === 'S' || end.tier === 'A') sfx.win();
  else sfx.loss();

  els.endingIcon.textContent = end.icon || '🏆';
  els.endingBadge.textContent = end.badge || 'Result';
  els.endingTitle.textContent = end.title;
  els.endingSub.textContent = end.sub || end.subtitle || '';
  els.endingSummary.textContent = end.summary;
  const cleanRoast = String(end.roast || '').replace(/^["“]|["”]$/g, '');
  els.endingRoast.textContent = `“${cleanRoast}”`;

  const metas = STAT_META[state.mode];
  els.endingStats.innerHTML = metas
    .map((m) => `<div class="end-stat"><span>${m.icon} ${m.label}</span><strong>${formatStat(m, state.stats[m.key] ?? 0)}</strong></div>`)
    .join('');

  els.btnShareResult.onclick = () => {
    const msg = [
      `🏙️ *Gurgaon Kiraya Wars 3D*`,
      `${end.icon} *${end.title}* (${end.badge})`,
      metas.map((m) => `${m.icon} ${m.label}: ${formatStat(m, state.stats[m.key] ?? 0)}`).join(' | '),
      `U-Block mein apni kismat aazmao!`,
    ].join('\n');
    navigator.clipboard?.writeText(msg).then(() => toast('WhatsApp result copy ho gaya! 📋', 'good'));
    sfx.click();
  };

  els.endingOverlay.classList.remove('hidden');
}

function startMode(mode) {
  tts.unlock();
  closeDialog();
  royale.stop();
  els.toastStack.innerHTML = '';
  const isRoyale = mode === 'royale';
  state.mode = isRoyale ? 'tenant' : mode;
  state.stats = { ...INITIAL_STATS[state.mode] };
  state.flags.clear();
  state.visited.clear();
  state.missionIdx = 0;

  els.startOverlay.classList.add('hidden');
  els.endingOverlay.classList.add('hidden');
  els.mapModal.classList.add('hidden');
  els.hudLayer.classList.remove('hidden');

  world.setMode(state.mode);
  renderHUD();
  drawMinimap();
  sfx.interact();

  if (isRoyale) {
    els.missionText.textContent = 'Kiraya Royale: Zone ke andar raho & loot pakdo!';
    royale.start();
  }
}

// World callbacks
world.onNearChange = (loc) => {
  // Auto-close active conversation (and stop TTS) if player walks away!
  if (state.activeLoc && (!loc || loc.id !== state.activeLoc.id)) {
    closeDialog();
  }
  if (loc) {
    els.promptTitle.textContent = loc.name;
    els.promptSub.textContent = loc.npc ? `${loc.npc.name} se baat karo` : 'Interact karo';
    els.interactPrompt.classList.remove('hidden');
    els.touchInteractIcon.textContent = loc.markerIcon || '💬';
    els.touchInteractLabel.textContent = loc.kind.includes('thela') ? 'THELA' : 'TALK';
    els.touchInteract.classList.remove('hidden');
  } else {
    els.interactPrompt.classList.add('hidden');
    els.touchInteract.classList.add('hidden');
  }
};

world.onInteract = (loc) => {
  if (els.dialogBackdrop.classList.contains('hidden')) openDialog(loc);
};

let _lastMmAt = 0;
world.onMove = () => {
  const now = performance.now();
  if (now - _lastMmAt < 90) return;
  _lastMmAt = now;
  drawMinimap();
};
world.onRandomEvent = (evt) => {
  if (evt.type === 'police') sfx.siren();
  toast(evt.text, evt.type === 'fight' ? 'bad' : 'good');
  drawMinimap();
};
world.onMapLoaded = () => drawMinimap();

// Wire UI
document.querySelectorAll('.role-btn').forEach((btn) => {
  btn.addEventListener('click', () => startMode(btn.dataset.mode));
});
els.interactPrompt.addEventListener('click', () => world.nearLoc && openDialog(world.nearLoc));
els.touchInteract.addEventListener('click', () => world.nearLoc && openDialog(world.nearLoc));
els.btnCloseDialog.addEventListener('click', () => { sfx.click(); closeDialog(); });
els.dialogBackdrop.addEventListener('click', (e) => { if (e.target === els.dialogBackdrop) closeDialog(); });
els.minimapBtn.addEventListener('click', () => { sfx.click(); openMapModal(); });
els.btnCloseMap.addEventListener('click', () => { sfx.click(); els.mapModal.classList.add('hidden'); });
els.btnSound.addEventListener('click', () => {
  els.btnSound.textContent = sfx.toggle() ? '🔇' : '🔊';
});
els.btnVoice.addEventListener('click', () => {
  const on = tts.toggle();
  els.btnVoice.textContent = on ? '🗣️' : '🤐';
  toast(on ? 'Voice TTS ON 🗣️' : 'Voice TTS OFF', on ? 'good' : '');
});
els.btnSpeakReplay.addEventListener('click', () => {
  tts.unlock();
  if (state.lastSeq.length) playClips(state.lastSeq);
});
els.btnHome.addEventListener('click', () => {
  sfx.click();
  tts.stop();
  royale.stop();
  world.playing = false;
  closeDialog();
  els.hudLayer.classList.add('hidden');
  els.startOverlay.classList.remove('hidden');
});
els.btnPlayAgain.addEventListener('click', () => startMode(state.mode));
els.btnChangeRole.addEventListener('click', () => startMode(state.mode === 'tenant' ? 'dealer' : 'tenant'));

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') els.btnSound.textContent = sfx.toggle() ? '🔇' : '🔊';
  if (k === 'v') {
    const on = tts.toggle();
    els.btnVoice.textContent = on ? '🗣️' : '🤐';
  }
  if (e.key === 'Escape') {
    closeDialog();
    els.mapModal.classList.add('hidden');
  }
  if (e.key === 'Tab' && world.playing) {
    e.preventDefault();
    if (els.mapModal.classList.contains('hidden')) openMapModal();
    else els.mapModal.classList.add('hidden');
  }
});

// Virtual thumbstick for mobile
let joyActive = false;
let joyCenter = { x: 0, y: 0 };
const joyMax = 36;

els.joystickBase.addEventListener('pointerdown', (e) => {
  joyActive = true;
  const r = els.joystickBase.getBoundingClientRect();
  joyCenter = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  els.joystickBase.setPointerCapture(e.pointerId);
});
els.joystickBase.addEventListener('pointermove', (e) => {
  if (!joyActive) return;
  let dx = e.clientX - joyCenter.x;
  let dy = e.clientY - joyCenter.y;
  const dist = Math.hypot(dx, dy);
  if (dist > joyMax) {
    dx = (dx / dist) * joyMax;
    dy = (dy / dist) * joyMax;
  }
  els.joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  world.setJoystick(dx / joyMax, dy / joyMax);
});
const resetJoy = () => {
  joyActive = false;
  els.joystickKnob.style.transform = 'translate(-50%, -50%)';
  world.setJoystick(0, 0);
};
els.joystickBase.addEventListener('pointerup', resetJoy);
els.joystickBase.addEventListener('pointercancel', resetJoy);

// Initial sound & voice icons + debug hook
els.btnSound.textContent = sfx.muted ? '🔇' : '🔊';
els.btnVoice.textContent = tts.enabled ? '🗣️' : '🤐';
window.__g3d = { state, world, royale, openDialog, openMapModal, showEnding, startMode, drawMinimap, tts };

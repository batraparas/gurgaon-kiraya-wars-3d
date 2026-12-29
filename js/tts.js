// Real Microsoft Neural Indian Hindi/Hinglish MP3 Audio Player
// Uses a SINGLE persistent Audio element unlocked on first user gesture
// so sequential Player -> NPC playback works reliably on desktop & mobile!

class NeuralVoicePlayer {
  constructor() {
    this.enabled = localStorage.getItem('g3d_tts') !== '0';
    this.audio = typeof Audio !== 'undefined' ? new Audio() : null;
    if (this.audio) {
      this.audio.preload = 'auto';
    }
    this.unlocked = false;
    this.seqToken = 0;
    this.onStateChange = () => {};
  }

  unlock() {
    if (!this.audio || this.unlocked) return;
    // Play a tiny silent WAV data URI on the first click/tap to permanently unlock audio
    const prevSrc = this.audio.src;
    this.audio.muted = true;
    this.audio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    this.audio.play()
      .then(() => {
        this.unlocked = true;
        this.audio.pause();
        this.audio.muted = false;
        if (!prevSrc) this.audio.removeAttribute('src');
      })
      .catch(() => {
        this.audio.muted = false;
      });
  }

  toggle() {
    this.enabled = !this.enabled;
    localStorage.setItem('g3d_tts', this.enabled ? '1' : '0');
    if (!this.enabled) this.stop();
    return this.enabled;
  }

  stop() {
    this.seqToken += 1;
    if (this.audio) {
      try {
        this.audio.onplay = null;
        this.audio.onended = null;
        this.audio.onerror = null;
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch {}
    }
    this.onStateChange(false, null);
  }

  playClip(clipId, who = 'npc', token = this.seqToken) {
    return new Promise((resolve) => {
      if (!this.audio || !this.enabled || !clipId || token !== this.seqToken) {
        resolve(false);
        return;
      }
      const a = this.audio;
      a.muted = false;
      a.volume = 1;
      a.src = `audio/${clipId}.mp3`;
      a.onplay = () => {
        if (token === this.seqToken) this.onStateChange(true, who);
      };
      a.onended = () => {
        resolve(true);
      };
      a.onerror = () => {
        console.warn('[TTS] Failed to load clip:', clipId);
        resolve(false);
      };
      const p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          console.warn('[TTS] Playback blocked/failed for', clipId, err?.name || err);
          resolve(false);
        });
      }
    });
  }

  async playSequence(clips) {
    this.stop();
    if (!this.enabled) return;
    const token = this.seqToken;
    for (const c of clips) {
      if (token !== this.seqToken) break;
      if (!c?.id) continue;
      await this.playClip(c.id, c.who || 'npc', token);
    }
    if (token === this.seqToken) this.onStateChange(false, null);
  }

  speakClip(clipId, who = 'npc') {
    return this.playSequence([{ id: clipId, who }]);
  }
}

export const tts = new NeuralVoicePlayer();

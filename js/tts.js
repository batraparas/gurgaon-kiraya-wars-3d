// Real Microsoft Neural Indian Hindi/Hinglish MP3 Audio Player
// Supports sequential Player -> NPC playback with zero robotic voice fallback!

class NeuralVoicePlayer {
  constructor() {
    this.enabled = localStorage.getItem('g3d_tts') !== '0';
    this.audio = null;
    this.seqToken = 0;
    this.onStateChange = () => {};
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
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch {}
      this.audio = null;
    }
    this.onStateChange(false, null);
  }

  playClip(clipId, who = 'npc', token = this.seqToken) {
    return new Promise((resolve) => {
      if (!this.enabled || !clipId || token !== this.seqToken) {
        resolve();
        return;
      }
      const a = new Audio(`audio/${clipId}.mp3`);
      this.audio = a;
      a.onplay = () => {
        if (token === this.seqToken) this.onStateChange(true, who);
      };
      a.onended = () => {
        if (this.audio === a) this.audio = null;
        resolve();
      };
      a.onerror = () => {
        if (this.audio === a) this.audio = null;
        resolve();
      };
      a.play().catch(() => resolve());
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

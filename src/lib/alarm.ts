let sharedAudioCtx: AudioContext | null = null;

export function unlockAudioContext(): void {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
  } catch {
    // Ignore audio context restriction
  }
}

export function playLongStayAlarmSound(): void {
  try {
    unlockAudioContext();
    if (!sharedAudioCtx) return;

    const now = sharedAudioCtx.currentTime;
    const beeps = [0, 0.35, 0.7, 1.15, 1.5];
    beeps.forEach((offset, idx) => {
      if (!sharedAudioCtx) return;
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx % 2 === 0 ? 880 : 660, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.32, now + offset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.28);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.3);
    });
  } catch {
    // Fallback silent if audio blocked
  }

  try {
    if ('vibrate' in navigator) {
      navigator.vibrate([350, 150, 350, 150, 500]);
    }
  } catch {
    // Ignore vibration errors
  }
}

export async function triggerBrowserLongStayNotification(
  title: string,
  body: string
): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return;
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'rp-boy-long-stay',
          requireInteraction: true,
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: 'rp-boy-long-stay',
    });
  } catch {
    // Ignore notification errors
  }
}

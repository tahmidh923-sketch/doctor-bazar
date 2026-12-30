import type { AzanVoiceId } from '../utils/azanSettings';

// All primary audio files are bundled locally in /public/audio/ and precached for offline playback.
const LOCAL_AZAN_MADINAH_URL = '/audio/azan-madinah.mp3';
const LOCAL_AZAN_CLASSIC_URL = '/audio/azan.mp3';
const LOCAL_AZAN_DUA_URL = '/audio/azan-dua.mp3';
const AZAN_CACHE_NAME = 'azan-offline-v2';

const VOICE_SOURCES: Record<AzanVoiceId, { local: string; backups: string[] }> = {
  madinah: {
    local: LOCAL_AZAN_MADINAH_URL,
    backups: [
      'https://archive.org/download/MadinahAsrAdhan2913SheikhSurayhi/Madinah%20Asr%20Adhan%202-9-13%20Sheikh%20Surayhi.mp3',
      LOCAL_AZAN_CLASSIC_URL,
    ],
  },
  classic: {
    local: LOCAL_AZAN_CLASSIC_URL,
    backups: [
      'https://archive.org/download/adhan-p-02/Adhan-P02.mp3',
      LOCAL_AZAN_MADINAH_URL,
    ],
  },
};

const DUA_BACKUPS = [
  'https://archive.org/download/adhan.notifications/Dua_after_Adhan.mp3',
];

export type AzanPlaybackPhase = 'azan' | 'dua';

export interface AzanNowPlaying {
  active: boolean;
  labelBn: string;
  labelEn: string;
  isTest: boolean;
  phase: AzanPlaybackPhase;
  voice: AzanVoiceId;
}

type Listener = (state: AzanNowPlaying) => void;

const IDLE_STATE: AzanNowPlaying = {
  active: false,
  labelBn: '',
  labelEn: '',
  isTest: false,
  phase: 'azan',
  voice: 'madinah',
};

let currentAudio: HTMLAudioElement | null = null;
let currentObjectUrl: string | null = null;
let audioCtx: AudioContext | null = null;
let stopChimeTimer: number | null = null;
let playSessionId = 0;
let currentState: AzanNowPlaying = IDLE_STATE;
const listeners = new Set<Listener>();

function emitState(next: AzanNowPlaying) {
  currentState = next;
  for (const fn of listeners) {
    try {
      fn(next);
    } catch {
      // ignore listener errors
    }
  }
}

export function getAzanPlayingState(): AzanNowPlaying {
  return currentState;
}

export function subscribeAzanPlaying(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

/** Call inside a user click gesture so mobile browsers allow later playback. */
export function unlockAzanAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      if (!audioCtx) audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {});
      }
    }
  } catch {
    // ignore
  }
}

async function cacheSingleUrl(cache: Cache, url: string): Promise<boolean> {
  try {
    const existing = await cache.match(url);
    if (existing) return true;
    const resp = await fetch(url);
    if (!resp.ok) return false;
    await cache.put(url, resp);
    return true;
  } catch {
    return false;
  }
}

/** Downloads and stores Madinah Azan, Classic Azan, and Azan Dua MP3s in Cache Storage for offline playback. */
export async function precacheOfflineAzan(): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const cache = await window.caches.open(AZAN_CACHE_NAME);
    const results = await Promise.all([
      cacheSingleUrl(cache, LOCAL_AZAN_MADINAH_URL),
      cacheSingleUrl(cache, LOCAL_AZAN_CLASSIC_URL),
      cacheSingleUrl(cache, LOCAL_AZAN_DUA_URL),
    ]);
    return results.some(Boolean);
  } catch {
    return false;
  }
}

function releaseActiveMedia() {
  if (stopChimeTimer !== null) {
    window.clearTimeout(stopChimeTimer);
    stopChimeTimer = null;
  }
  if (currentAudio) {
    try {
      currentAudio.onended = null;
      currentAudio.onerror = null;
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  if (currentObjectUrl) {
    try {
      URL.revokeObjectURL(currentObjectUrl);
    } catch {
      // ignore
    }
    currentObjectUrl = null;
  }
}

function playGentleChimeFallback(sessionId: number, onComplete: () => void) {
  if (typeof window === 'undefined') {
    if (sessionId === playSessionId) onComplete();
    return;
  }
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      if (sessionId === playSessionId) onComplete();
      return;
    }
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    const ctx = audioCtx;
    const notes = [440, 523.25, 659.25, 587.33];
    const start = ctx.currentTime + 0.05;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start + idx * 0.55);
      gain.gain.setValueAtTime(0.001, start + idx * 0.55);
      gain.gain.exponentialRampToValueAtTime(0.18, start + idx * 0.55 + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, start + idx * 0.55 + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + idx * 0.55);
      osc.stop(start + idx * 0.55 + 0.55);
    });
    stopChimeTimer = window.setTimeout(() => {
      if (sessionId === playSessionId) onComplete();
    }, 3200);
  } catch {
    if (sessionId === playSessionId) onComplete();
  }
}

export function stopAzan(): void {
  playSessionId += 1;
  releaseActiveMedia();
  emitState(IDLE_STATE);
}

export async function showAzanBrowserNotification(
  labelBn: string,
  labelEn: string,
  withDua = true,
): Promise<void> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  const title = `${labelBn} (${labelEn}) — আযানের সময় হয়েছে`;
  const options: NotificationOptions = {
    body: withDua
      ? 'নামাজের সময় হয়েছে। আযান শেষে দোয়া পড়বে।'
      : 'নামাজের সময় হয়েছে।',
    icon: '/dokan-bhara-192.png',
    badge: '/dokan-bhara-192.png',
    tag: `azan-${labelEn.toLowerCase()}`,
  };
  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration?.showNotification) {
        await registration.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Fall back to direct Notification API
  }
  try {
    new Notification(title, options);
  } catch {
    // ignore on browsers restricting direct Notification constructor
  }
}

export async function requestAzanNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'default') {
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  }
  return Notification.permission;
}

/**
 * Plays a single MP3 track (Cache Storage Blob first -> local URL -> backup URLs).
 * Returns true if playback started and stayed attached to the active session.
 */
async function startAudioTrack(
  localUrl: string,
  backupUrls: string[],
  sessionId: number,
  onEnded: () => void,
): Promise<boolean> {
  // 1) Offline Cache Storage Blob first for guaranteed zero-internet playback
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cached = await window.caches.match(localUrl);
      if (cached && sessionId === playSessionId) {
        const blob = await cached.blob();
        if (sessionId !== playSessionId) return false;
        const objUrl = URL.createObjectURL(blob);
        currentObjectUrl = objUrl;
        const audio = new Audio(objUrl);
        audio.volume = 1;
        currentAudio = audio;
        audio.onended = () => {
          if (sessionId === playSessionId) {
            releaseActiveMedia();
            onEnded();
          }
        };
        await audio.play();
        return true;
      }
    } catch {
      releaseActiveMedia();
    }
  }

  // 2) Try local bundled URL, then verified backup URLs
  const sources = [localUrl, ...backupUrls];
  for (const url of sources) {
    if (sessionId !== playSessionId) return false;
    try {
      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.volume = 1;
      currentAudio = audio;
      audio.onended = () => {
        if (sessionId === playSessionId) {
          releaseActiveMedia();
          onEnded();
        }
      };
      audio.onerror = () => {
        if (currentAudio === audio) {
          currentAudio = null;
        }
      };
      await audio.play();
      if (url === localUrl) {
        void precacheOfflineAzan();
      }
      return true;
    } catch {
      releaseActiveMedia();
    }
  }
  return false;
}

export async function playAzanDuaOnly(): Promise<void> {
  stopAzan();
  const sessionId = playSessionId;
  emitState({
    active: true,
    labelBn: 'আযানের দোয়া',
    labelEn: 'Dua After Azan',
    isTest: false,
    phase: 'dua',
    voice: 'madinah',
  });

  const started = await startAudioTrack(
    LOCAL_AZAN_DUA_URL,
    DUA_BACKUPS,
    sessionId,
    () => emitState(IDLE_STATE),
  );
  if (!started && sessionId === playSessionId) {
    emitState(IDLE_STATE);
  }
}

export async function playAzan(options: {
  labelBn: string;
  labelEn: string;
  voice?: AzanVoiceId;
  playDuaAfter?: boolean;
  isTest?: boolean;
  sendNotification?: boolean;
}): Promise<void> {
  stopAzan();
  const sessionId = playSessionId;
  const voice: AzanVoiceId = options.voice ?? 'madinah';
  const playDuaAfter = options.playDuaAfter !== false;
  const src = VOICE_SOURCES[voice];

  emitState({
    active: true,
    labelBn: options.labelBn,
    labelEn: options.labelEn,
    isTest: Boolean(options.isTest),
    phase: 'azan',
    voice,
  });

  if (options.sendNotification) {
    void showAzanBrowserNotification(options.labelBn, options.labelEn, playDuaAfter);
  }

  const handleAzanComplete = () => {
    if (sessionId !== playSessionId) return;
    if (!playDuaAfter) {
      emitState(IDLE_STATE);
      return;
    }
    emitState({
      active: true,
      labelBn: options.labelBn,
      labelEn: options.labelEn,
      isTest: Boolean(options.isTest),
      phase: 'dua',
      voice,
    });
    void startAudioTrack(
      LOCAL_AZAN_DUA_URL,
      DUA_BACKUPS,
      sessionId,
      () => emitState(IDLE_STATE),
    ).then((duaStarted) => {
      if (!duaStarted && sessionId === playSessionId) {
        emitState(IDLE_STATE);
      }
    });
  };

  const started = await startAudioTrack(
    src.local,
    src.backups,
    sessionId,
    handleAzanComplete,
  );
  if (!started && sessionId === playSessionId) {
    playGentleChimeFallback(sessionId, handleAzanComplete);
  }
}

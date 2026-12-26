import { useEffect, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Lucky Draw sound effects (countdown beeps, wheel ticks, rockets, bursts,
// victory chime). Short local sounds made for this app (assets/sounds).
// - One mute switch for the whole draw, remembered on the phone.
// - Respects the phone's silent mode (iOS) and mixes with other audio.
// - Nothing plays while the app is in the background; going to the background
//   or closing a draw screen stops every sound (stopLuckySounds).
// - If the installed app build has no audio module yet, every call is a no-op.

const SOURCES = {
  beep: require("../../../../assets/sounds/beep.wav"),
  beepFinal: require("../../../../assets/sounds/beep_final.wav"),
  tick: require("../../../../assets/sounds/tick.wav"),
  launch: require("../../../../assets/sounds/launch.wav"),
  boom: require("../../../../assets/sounds/boom.wav"),
  win: require("../../../../assets/sounds/win.wav"),
};
// Sounds that can overlap get a few players; a free one is preferred, so a
// tick never restarts a player that is still sounding or still loading.
const POOL = { tick: 8, launch: 3, boom: 3 };
// The tick is a very short, soft click: it needs full volume to be heard.
const VOLUME = { tick: 1, beep: 0.7, beepFinal: 0.8, launch: 0.7, boom: 0.85, win: 0.9 };
const MUTE_KEY = "oxygold:luckySoundMuted";

let audio; // expo-audio module, null when unavailable
let modeSet = false;
const players = {}; // name → { list, next }
let muted = false;
let appActive = AppState.currentState === "active";
const listeners = new Set();

function audioModule() {
  if (audio !== undefined) return audio;
  try {
    // eslint-disable-next-line global-require
    audio = require("expo-audio");
  } catch {
    audio = null; // app build without the native audio module
  }
  return audio;
}

function ensureMode(a) {
  if (modeSet) return;
  modeSet = true;
  a.setAudioModeAsync?.({
    playsInSilentMode: false, // honour the silent switch
    shouldPlayInBackground: false,
    interruptionMode: "mixWithOthers",
    interruptionModeAndroid: "duckOthers",
  }).catch?.(() => {});
}

function playerFor(name) {
  const a = audioModule();
  if (!a?.createAudioPlayer) return null;
  ensureMode(a);
  let slot = players[name];
  if (!slot) {
    const size = POOL[name] || 1;
    slot = { list: [], next: 0 };
    try {
      for (let i = 0; i < size; i += 1) {
        const p = a.createAudioPlayer(SOURCES[name]);
        p.volume = VOLUME[name] ?? 0.8;
        slot.list.push(p);
      }
    } catch {
      return null;
    }
    players[name] = slot;
  }
  const n = slot.list.length;
  for (let k = 0; k < n; k += 1) {
    const i = (slot.next + k) % n;
    const p = slot.list[i];
    if (p.isLoaded && !p.playing) {
      slot.next = (i + 1) % n;
      return p;
    }
  }
  const p = slot.list[slot.next];
  slot.next = (slot.next + 1) % n;
  return p;
}

// Creates (and so loads) every draw sound ahead of time. Players are otherwise
// made on first use, and a sound's first plays are lost while it loads: the
// wheel ticks, rockets and victory chime would come late or not at all. Call it
// when a draw screen opens; repeat calls cost nothing.
export function preloadLuckySounds() {
  try {
    Object.keys(SOURCES).forEach((name) => {
      if (!players[name]) {
        const slot = playerFor(name) && players[name];
        if (slot) slot.next = 0;
      }
    });
  } catch {
    /* sounds are optional */
  }
}

export function playLuckySound(name) {
  if (muted || !appActive || !SOURCES[name]) return;
  try {
    const p = playerFor(name);
    if (!p) return;
    // A fresh player is already at the start; seeking it while it loads can
    // swallow the play.
    if (p.currentTime > 0) {
      const seek = p.seekTo(0);
      if (seek && typeof seek.catch === "function") seek.catch(() => {});
    }
    p.play();
  } catch {
    // never let a sound problem affect the draw
  }
}

export function stopLuckySounds() {
  Object.values(players).forEach((slot) =>
    slot.list.forEach((p) => {
      try {
        p.pause();
      } catch {
        /* ignore */
      }
    }),
  );
}

AppState.addEventListener("change", (s) => {
  appActive = s === "active";
  if (!appActive) stopLuckySounds();
});

AsyncStorage.getItem(MUTE_KEY)
  .then((v) => {
    muted = v === "1";
    listeners.forEach((fn) => fn(muted));
  })
  .catch(() => {});

export function setLuckySoundMuted(next) {
  muted = Boolean(next);
  if (muted) stopLuckySounds();
  AsyncStorage.setItem(MUTE_KEY, muted ? "1" : "0").catch(() => {});
  listeners.forEach((fn) => fn(muted));
}

// [muted, toggle] for the speaker button.
export function useLuckySoundMuted() {
  const [value, setValue] = useState(muted);
  useEffect(() => {
    listeners.add(setValue);
    setValue(muted);
    return () => listeners.delete(setValue);
  }, []);
  return [value, () => setLuckySoundMuted(!muted)];
}

// Speaker button content helper: which icon to show.
export const soundIcon = (isMuted) => (isMuted ? "volume-mute" : "volume-high");

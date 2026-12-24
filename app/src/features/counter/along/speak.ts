// Reading a step aloud with the browser's own voice (off until asked for). Nothing is sent anywhere
// by the app; which voices there are is the browser's business.
import type { Terms } from '@/store';

export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';

/** What is written for the eye, for the ear: brackets become pauses. */
export const forTheEar = (text: string) => text.replace(/\s*\(/g, ', ').replace(/\)/g, '').replace(/\s*[;:]\s*/g, ', ').replace(/\s+/g, ' ').trim();

/** Say it now; what was still being said is cut short, so the voice never falls behind the hook. */
export function say(text: string, terms: Terms) {
  if (!speechSupported() || !text) return;
  try {
    const u = new SpeechSynthesisUtterance(forTheEar(text));
    u.lang = terms === 'UK' ? 'en-GB' : 'en-US';
    u.rate = 0.95;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch { /* no voice: the words are on the screen */ }
}
export function hush() { try { if (speechSupported()) window.speechSynthesis.cancel(); } catch { /* ignore */ } }

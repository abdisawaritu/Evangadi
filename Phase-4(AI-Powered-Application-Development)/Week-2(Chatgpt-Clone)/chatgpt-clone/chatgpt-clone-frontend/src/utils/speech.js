// Voice input uses the browser's Web Speech API (free, no credentials). Support varies:
// Chrome/Edge/Safari have it (Chrome sends audio to Google's speech service, so it needs
// internet access and microphone permission); Firefox does not. The mic button is feature-detected.

export function getSpeechRecognition() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

const MESSAGES = {
  "not-allowed": "Microphone access was blocked. Allow the microphone for this site in your browser settings.",
  "service-not-allowed": "Microphone access was blocked. Allow the microphone for this site in your browser settings.",
  "no-speech": "I didn't hear anything. Click the microphone and try again.",
  "audio-capture": "No microphone was found. Connect one and try again.",
  network: "Voice input needs an internet connection (the browser's speech service could not be reached).",
  "language-not-supported": "Voice input does not support your language in this browser.",
};

export const speechErrorMessage = (code) => MESSAGES[code] ?? "Voice input stopped unexpectedly. Please try again.";

/** Append dictated text to what is already in the box, with one separating space. */
export function appendTranscript(base, transcript) {
  const spoken = transcript.trim();
  if (!spoken) return base;
  if (!base || /\s$/.test(base)) return `${base}${spoken}`;
  return `${base} ${spoken}`;
}

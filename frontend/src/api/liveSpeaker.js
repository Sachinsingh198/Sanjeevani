// Mobile browsers may grant autoplay to a specific media element only.
// Start 5 ms of silence in the entry tap, before lazy loading or network calls.
const SILENCE = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YVAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';
let speaker;

export function liveSpeaker() {
  speaker ??= new Audio();
  return speaker;
}

export function enableLiveSpeaker() {
  const audio = liveSpeaker();
  audio.src = SILENCE;
  audio.play().catch(() => {
    // Actual reply playback reports failures and offers an explicit retry.
  });
}

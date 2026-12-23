(() => {
  'use strict';
  if (window.__bpMod) return window.__bpMod.show();
  if (window !== window.top) return console.warn('Run this in the "top" console context.');

  // TEMP: full file was truncated in automated push.
  // See commit history / download block-puzzle-mod.js from the Grok session.
  console.error('BlockPuzzleCoolMods: incomplete push. Re-download the full mod from Grok or the release artifact.');
})();

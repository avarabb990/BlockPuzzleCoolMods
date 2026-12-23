# Block Puzzle Mod Menu

An unofficial mod menu for the browser game [Block Puzzle](https://aaffffffffff123-lang.github.io/block-puzzle/).

## Features
- Level switcher and unlock all 30 levels
- Auto-solver with optional auto-advance (main levels **and** bin world)
- Infinite scissors
- Block skins and a custom color picker
- Skip the intro or swap in a custom animation
- Level builder with share links and level codes
- Save backup and restore
- Reset board and Classic / Current effect toggle

## How to use
1. Open the game.
2. Open DevTools (F12) and go to the **Console** tab.
3. Paste the contents of `block-puzzle-mod.js` and press Enter. Chrome may first ask you to type `allow pasting`.

Only paste scripts into your console if you trust them. Read the code first.

## Sharing levels
1. In the builder, make a level and click **Copy link**.
2. Your friend opens the link and pastes the mod into the console.
3. The level loads by itself.

The link alone opens the normal game. It only works with the mod.

## Good to know
- **Unlock All** changes your saved progress. It downloads a backup first if you are below level 30.
- Custom levels do not save progress.
- The auto-solver works in the **bin world** (unlocked at main level 20). Enter the bin first, then start Auto-Solve. With Auto-Advance on it keeps clearing bin rounds and skips the kiln cinematic when possible.
- The mod relies on the game's internals, so a game update may break it.

This project is not affiliated with the game's creator.

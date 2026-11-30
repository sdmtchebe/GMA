# GMA · Harborline

Harborline is a browser-based, third-person open-world driving game. The playable build is in `dist/`.

## Play

Open `dist/index.html` in a WebGL-capable browser. Click **Play fullscreen** to capture the mouse; press Escape to release it.

Use WASD to move or drive, F to enter or exit a car, E to interact, Space to jump or brake, M for the map, and the up arrow for the phone. Open **Settings** to choose graphics quality and the cinematic shader.

The first Story Mode session begins with a chase viewed through a scope. After the chase, use the mouse to aim and left-click to land three hits on the helicopter's engine or pilot, then follow the mission objectives. Story checkpoints are saved automatically in this browser's local storage; clearing browser data or switching browsers removes access to that save. Choose **Restart story** on the loading screen to replay the opening.

## Development

Install Node.js, then run `npm install` and `npm run build` to rebuild `dist/game.js` from `src/game.js`. The remaining files in `dist/` are the game's HTML, styles, and assets.

Three.js is distributed under the license in `dist/THREE-LICENSE.txt`.

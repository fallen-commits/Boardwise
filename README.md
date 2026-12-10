# Boardwise 2.0

Boardwise is a standalone, local chess analysis workspace and a collection of reusable React components. It includes the supplied John Pablok Cburnett chess artwork and uses chess.js for legal moves, position reconstruction, and notation.

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
npm run build
```

Open the URL Vite prints. The analysis board is at `/` and the component showcase is at `/components`. Serve the production build with a static host configured to fall back to `index.html` for those routes.

## Play and inspect games

- Click, tap, or drag a piece to move it. With a keyboard, Tab to the board, move focus using the arrow keys, and press Enter or Space to select or move. Escape clears a selection or cancels promotion.
- Use the position controls to import FEN or PGN and copy the current position or PGN through the current history cursor. Undo and redo move the cursor. Playing a different move from a previous position creates a new continuation.
- Board tools includes themes, piece sets, and annotations. Right-click to circle a square, or right-drag to draw an arrow. The annotation selector gives touch and keyboard users the same tools and a square highlight.
- Choose a time control and use the clock button to start or pause it. The first move starts the next player's clock if the clock has never been started. Review mode pauses the clock. The demo saves the position, result, and move history locally. It starts with fresh clocks after a reload.
- A draw claim can apply to the current position or to an eligible intended move entered in SAN or UCI. A local draw offer can be accepted or declined from the game controls.

## Test

```sh
npm test
npx playwright install chromium
npm run test:browser
```

Set `CHROMIUM_PATH` to a compatible installed Chromium executable to use it with Playwright. The suite starts Vite on port 3000 or reuses an existing Boardwise dev server. The Playwright tests cover mouse, drag, keyboard, touch, responsive geometry, promotion, annotations, controls, state restoration, and timed play.

## Integration and assets

See [ARCHITECTURE.md](ARCHITECTURE.md) for the component interfaces, file guide, extension instructions, and chess adjudication details. The original Boardwise 1.x logo was unavailable in the workspace. The demo uses a temporary Boardwise wordmark and checkerboard mark. Piece assets in `public/pieces/` are from the supplied John Pablok Cburnett archive. The self-hosted Manrope and IBM Plex Mono fonts retain their OFL notices in `public/fonts/`.

## Standalone browser build

Download `Boardwise.html` from the repository and open the downloaded file in a browser. The file embeds its scripts, styles, fonts, and pieces for offline use.

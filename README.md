# Boardwise chessboard

A local two-player chessboard. The app opens directly to the standard starting position. Select a piece and then its destination, or drag it with a mouse or touch. With a keyboard, Tab to the board, use the arrow keys to focus squares, and press Enter or Space to select or move. Choose a piece when promoting. The line above the board shows whose turn it is, check, or the result.

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Use `npm run build` to produce the static build.

## Use the component

Import `LocalChessboard` from `src/boardwise.js` and load `src/tokens.css`, `src/ui.css`, and `src/board.css`. Serve `public/pieces` at `/pieces`. The component uses the existing Cburnett artwork and delegates move generation, validation, turn order, and game-over detection to chess.js.

```jsx
<LocalChessboard />
```

## Test

```sh
npm test
npx playwright install chromium
npm run test:browser
```

Set `CHROMIUM_PATH` to a compatible installed Chromium executable to use it with Playwright. The browser tests start or reuse the Vite development server on port 3000.

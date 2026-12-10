# Boardwise

The main app combines the dashboard and the playable chessboard. Start a game from the dashboard, or open **Play Online**, choose a time control, and click **Start Game**. Two players can share the board locally. The first move starts the countdown. The Settings gear can change board appearance without resetting the position.

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. The root opens the dashboard at `/visual/`. The standalone board is also available at `/board/`. If Vite is already running from an older checkout, restart it after updating.

`npm run build` creates all three routes in `dist/`. Serve that directory through an HTTP server or run `npx vite preview` to check the production build. Opening the downloaded `visual/index.html` directly still shows the offline visual preview. Start Vite to use its integrated board. Stockfish, friend invitations, and live matchmaking are visual previews.

## Use the component

Import `LocalChessboard` from `src/boardwise.js` and load `src/tokens.css`, `src/ui.css`, and `src/board.css`. Serve `public/pieces` at `/pieces`. The component uses the Cburnett artwork and delegates move generation and validation to chess.js.

```jsx
<LocalChessboard />
```

## Test

```sh
npm test
npx playwright install chromium
npm run test:browser
```

Set `CHROMIUM_PATH` to a compatible installed Chromium executable if needed. The browser suite uses port 3000.

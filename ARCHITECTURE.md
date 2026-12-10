# Boardwise architecture

The Vite root opens the dashboard at `/visual/`. Its Play Online view mounts the shared board renderer and local game session through `src/visual-board.jsx`. The `/board/` entry mounts `LocalChessboard` on its own. Both entries share the same legal-move input and promotion UI.

## Responsibilities

| Module | Responsibility |
| --- | --- |
| `src/core/game.js` | chess.js adapter, start position, UCI move line, history cursor, result rules, draw claims, FEN and PGN |
| `src/core/clock.js` | Pure timestamp arithmetic and display formatting |
| `src/board/Chessboard.jsx` | Renders an 8×8 square grid from supplied pieces, targets and flags |
| `src/board/useBoardInput.js` | Selection, pointer gestures, tap and keyboard activation, move intents |
| `src/board/useMoveAnimation.js` | Animates position changes and respects the OS motion preference |
| `src/board/Annotations.jsx` | Draws board-relative arrows, circles and highlights |
| `src/board/Promotion.jsx` | Focused promotion chooser that returns a piece type or cancellation |
| `src/board/Piece.jsx` and `geometry.js` | Artwork selection, coordinates and piece names |
| `src/features/useGame.js` | React session state, clock/history coordination and move events |
| `src/features/BoardwiseGame.jsx` | Composes the features and exposes integration callbacks |
| `src/features/Players.jsx` and `GamePanel.jsx` | Player, clock, move list and callback-driven controls |
| `src/ui/primitives.jsx` | Shared interactive and feedback components |
| `src/tokens.css`, `ui.css`, `board.css`, `workspace.css` | Central design tokens, shared controls, board rules, and page layout |
| `src/boardwise.js` | Public source exports |
| `tests/` | Node tests for pure rules and clocks, and Playwright tests for browser behavior |

## State and move flow

The game stores a starting FEN, UCI move list, history cursor and metadata. Replaying the prefix through chess.js reconstructs the position, repetition history and SAN. This keeps state serializable and lets a host synchronize a game without synchronizing React state. chess.js handles standard move legality, castling, en passant, check, mate, promotion, and notation. Boardwise adds match-level adjudication and separates claimable threefold/50-move draws from automatic fivefold/75-move draws. Checkmate takes precedence over automatic move-count draws.

Click, tap, and keyboard activation use native square buttons. Mouse dragging uses pointer capture and resolves the actual drop square. Both emit a source/destination pair. The controller resolves promotion first, then the session validates the move through chess.js before committing state. The renderer receives legal destinations and does not infer rules from the artwork or geometry.

The clock holds remaining milliseconds per player, an active color, and a start timestamp or null. The UI tick refreshes the display. Elapsed time comes from the difference between timestamps. A move settles elapsed time, applies the increment and transfers the clock; history navigation uses paused snapshots. For production online play, send clock and adjudication state from the server.

## Integration

Import components from `src/boardwise.js` and the four stylesheets from `src/`. Supply the pieces directory under the host's public root or provide custom artwork URLs.

```jsx
<BoardwiseGame
  ref={boardRef}
  initialFen={startingFen}
  playerColors={['w']}
  onMove={({ move, fen, game }) => updateApplication({ move, fen, game })}
/>
```

- `getPosition()`, `getGame()`, and `getPgn()` read the current cursor. `restore(game)` restores a serialized game and initializes fresh clocks. `submitExternalMove(input)` accepts SAN, UCI, or a chess.js move object and returns a boolean. It shares chess validation with local input and bypasses local color permissions. Invoke these methods after the component mounts. Each accepted move updates the session immediately, including when the host submits multiple moves in a batch.
- `externalClock` takes `{ remaining: { w, b }, increment, active, startedAt }` in milliseconds, with `startedAt` as an epoch timestamp or null. Supply a timestamp translated to the client's time base. The local display extrapolates it. The external authority owns timeout adjudication.
- `Chessboard` accepts a map such as `{ e1: { color: 'w', type: 'k' } }`, a `legal` map keyed by source square, and `onIntent(from, to)`. Pass `positionKey` when the position changes so the board clears stale selection. `squareColors` can set `{ light, dark }` directly. `theme`, `flipped`, `showLegal` and `animate` change presentation independently. `marks` entries accept `{ kind, from, to?, color? }` using algebraic squares.
- Clock and player displays take plain values. They can be reused outside Boardwise without the local session hook.

## Extending the project

- **New control.** Compose a primitive from `src/ui/primitives.jsx`. Add or reuse tokens in `src/tokens.css` and put shared variants in `src/ui.css`. Add an interactive example in `Showcase.jsx`.
- **New board feature.** Keep pure rule or state calculations in `src/core/`. Pass display data into the board, and route new move input through `onIntent`. Add a browser test if the feature affects interaction.
- **New theme.** Add a `data-theme` selector with `--board-light` and `--board-dark` in `tokens.css`. Register the option in the board tools, or pass the theme from a host.
- **New artwork.** Supply `artwork(piece, set)` to return a URL. Pieces have `color` (`w`/`b`) and `type` (`kqrbnp`). An empty URL selects the symbol renderer.

## Scope of adjudication and import

The local timeout code handles common material cases, including a bare king and a lone minor against a bare king. As with chess.js insufficient-material detection, it does not solve every position to determine whether mate is reachable by any legal sequence. PGN import restores the main line, starting position, headers, and result. Comments, variation trees, and NAGs are outside the session representation.

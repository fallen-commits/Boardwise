CREATE TABLE friend_games (
  id UUID PRIMARY KEY,
  challenger UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opponent UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  white UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  speed TEXT NOT NULL CHECK (speed IN ('bullet', 'blitz', 'rapid')),
  minutes INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND 30),
  rated BOOLEAN NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'finished', 'closed')),
  pgn TEXT NOT NULL DEFAULT '',
  white_ms INTEGER NOT NULL CHECK (white_ms >= 0),
  black_ms INTEGER NOT NULL CHECK (black_ms >= 0),
  turn_started_at TIMESTAMPTZ,
  result TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (challenger <> opponent AND white IN (challenger, opponent))
);

CREATE UNIQUE INDEX friend_games_open_pair ON friend_games (LEAST(challenger, opponent), GREATEST(challenger, opponent))
  WHERE status IN ('pending', 'active');
CREATE INDEX friend_games_challenger ON friend_games(challenger, created_at DESC);
CREATE INDEX friend_games_opponent ON friend_games(opponent, created_at DESC);

CREATE TABLE friend_game_ratings (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  speed TEXT NOT NULL CHECK (speed IN ('bullet', 'blitz', 'rapid')),
  elo INTEGER NOT NULL DEFAULT 800 CHECK (elo >= 0),
  PRIMARY KEY (user_id, speed)
);

ALTER TABLE users
  ADD COLUMN chess_com_username TEXT,
  ADD COLUMN chess_com_bullet_rating INTEGER,
  ADD COLUMN chess_com_blitz_rating INTEGER,
  ADD COLUMN chess_com_rapid_rating INTEGER,
  ADD COLUMN profile_picture BYTEA,
  ADD COLUMN profile_picture_content_type TEXT;

ALTER TABLE users
  ADD CONSTRAINT users_chess_com_bullet_rating_check
    CHECK (chess_com_bullet_rating IS NULL OR chess_com_bullet_rating BETWEEN 1 AND 10000),
  ADD CONSTRAINT users_chess_com_blitz_rating_check
    CHECK (chess_com_blitz_rating IS NULL OR chess_com_blitz_rating BETWEEN 1 AND 10000),
  ADD CONSTRAINT users_chess_com_rapid_rating_check
    CHECK (chess_com_rapid_rating IS NULL OR chess_com_rapid_rating BETWEEN 1 AND 10000),
  ADD CONSTRAINT users_profile_picture_check
    CHECK (
      (profile_picture IS NULL AND profile_picture_content_type IS NULL)
      OR (
        profile_picture IS NOT NULL
        AND profile_picture_content_type = 'image/webp'
        AND octet_length(profile_picture) BETWEEN 1 AND 1048576
      )
    );

CREATE UNIQUE INDEX users_chess_com_username_unique
  ON users (lower(chess_com_username))
  WHERE chess_com_username IS NOT NULL;

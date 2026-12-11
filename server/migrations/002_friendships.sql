CREATE TABLE friendships (
  user_low UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL,
  accepted_at TIMESTAMPTZ,
  PRIMARY KEY (user_low, user_high),
  CONSTRAINT friendships_ordered_pair CHECK (user_low < user_high),
  CONSTRAINT friendships_requester_is_member CHECK (requested_by IN (user_low, user_high))
);

CREATE INDEX friendships_user_high_idx ON friendships(user_high);

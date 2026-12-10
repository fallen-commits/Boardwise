# Boardwise

Boardwise keeps its visual interface in `visual/index.html` and mounts the shared playable board through Vite. The account API is served by Vite in development and by the production Node server after a build.

## Requirements

- Node.js 22.12 or later
- PostgreSQL 14 or later

## Set up the account database

Create a PostgreSQL database and a user for Boardwise. Copy `.env.example` to `.env` and set `DATABASE_URL` to your PostgreSQL connection string. Keep `.env` private; it is ignored by Git.

Run the database migration once:

```sh
npm install
npm run migrate
```

The migration creates the `users`, `user_sessions`, and `schema_migrations` tables. Applied migrations are skipped on later runs.

## Development

```sh
npm run dev
```

Open the Vite URL it prints. The Vite development server also exposes the account API at `/api`.

## Production

```sh
npm run build
npm start
```

The production Node server serves `dist/` and the account API on port 8080 by default. Set `PORT` to change the port and set `NODE_ENV=production` to enable Secure session cookies. Use HTTPS before allowing public sign-ups.

The first account milestone supports registration, login by username or email, logout, and restoring a session after page refresh. Passwords use Argon2id; only hashes of random session tokens are stored in PostgreSQL.

Email verification, password reset, and public profile/rating features are not included yet.

## Test

```sh
npm test
npm run build
```

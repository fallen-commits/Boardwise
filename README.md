# Boardwise

Boardwise keeps its visual interface in `visual/index.html` and mounts the shared playable board through Vite. The account API is served by Vite in development and by the production Node server after a build.

## Requirements

- Node.js 22.12 or later
- PostgreSQL 14 or later

## Set up the account database

Use a **new, dedicated database** for this rebuild. The old v1 PostgreSQL database may still exist independently of the deleted `chess-server` folder, so do not point this migration at an older database until its schema and data have been inspected.

The example configuration uses a database named `boardwise_accounts`. Create a PostgreSQL role and database for it, then copy `.env.example` to `.env` and set `DATABASE_URL` to the connection string. Keep `.env` private; it is ignored by Git.

Run the database migration once:

```sh
npm install
npm run migrate
```

The migration creates the `users`, `user_sessions`, and `schema_migrations` tables. Applied migrations are skipped on later runs. Run `npm run migrate` after updating an existing installation so it can use Social, shared profile pictures, and friend matches.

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

Set `BOARDWISE_TEST_DATABASE_URL` to a PostgreSQL test database before running `npm test` to include the friendship integration tests. They create and clean up an isolated schema.

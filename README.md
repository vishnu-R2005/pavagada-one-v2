# Pavagada One
Days 1–2 foundation. Node 24 with npm. Run npm ci, npm run db:init, npm test, npm run check, npm run build and npm start. The preview at localhost:3000 is static. No login or ordering yet.
Database setup defaults to local.db. For a fresh Turso development database, configure TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in the private .env.local file and run npm run db:init. Never commit credentials. Tests always use an isolated in-memory database.
Day 3 covers authentication and permission checks. GoDaddy DNS waits until deployment.

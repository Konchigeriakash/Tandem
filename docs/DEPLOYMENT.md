# Local and hosted demo

## Local

From the repository root, run `docker compose up --build --wait`. Browse http://localhost:3000. The Compose API and MongoDB stay private; the Nginx frontend serves the UI, /api and Socket.IO. The API creates a random signing key unless TANDEM_COMPOSE_JWT_SECRET is set. The database and upload volumes persist between restarts.

The seeded workspace is Acme Engineering. Use the login demo button, or sign in with the local password `DemoPass123!` and one of alex@tandem.dev (owner), priya@tandem.dev (admin), marcus@tandem.dev (member) or sam@tandem.dev (viewer). The demo accounts are for disposable workspace testing.

Verify using `node scripts/compose-smoke.mjs` and `docker compose ps`. Stop with `docker compose down`; removing volumes deletes the local demo data.

## Free-tier portfolio deployment

An independent staging deployment can use MongoDB Atlas Free (M0), Render Free Docker web service and Vercel Hobby for the personal portfolio UI. A deployed URL has not been provisioned yet. Use a fresh staging database and personal demo records.

1. In Atlas, create a Free cluster and a database user scoped to the Tandem staging database. Copy the Node connection URI and set the database name to tandem_staging. Allow the Render service's outbound CIDR ranges in the Atlas IP access list.
2. Create a Render Docker web service linked to this repository's `phase-h/tandem-portfolio` branch. Use repository root context and Dockerfile path `apps/api/Dockerfile`. Select Free and health check path /health.
3. Set server environment variables: NODE_ENV=production, MONGO_URI to the staging URI, JWT_ACCESS_SECRET to a unique random string of at least 32 characters, COOKIE_SECURE=true, COOKIE_SAME_SITE=lax, TRUST_PROXY_HOPS to the verified hosting proxy hops, and CORS_ORIGINS to the exact Vercel staging origin. Render supplies PORT. Leave public Cloudinary credentials blank if private attachment storage is required.
4. For an optional seeded staging workspace, temporarily permit your own IP in Atlas, set MONGO_URI and a unique signing secret in your local environment, then run `npm ci && npm run build --workspace=@tandem/shared && npm run seed`. Remove temporary IP access afterwards. The seed accounts use public demo passwords and belong only on a disposable portfolio database.
5. Import the repo into a Vercel Hobby project for the noncommercial demo. Use repository root, install command `npm ci`, build command `npm run build --workspace=@tandem/shared && npm run build --workspace=@tandem/web`, output directory `apps/web/dist`. Set VITE_API_URL=/api/v1 and VITE_SOCKET_URL to the actual Render HTTPS origin.
6. Create a staging-branch root vercel.json with the real Render hostname (substitute it before committing):

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://YOUR-API.onrender.com/api/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

The browser uses a same-origin API proxy for cookies and connects directly to Render for WebSockets. Add the assigned Vercel origin to the API allowlist. Verify owner and member login, reload, two-browser realtime task changes, private downloads, and logout using the real deployment. Confirm free-tier limits and sleep behavior before sharing the link.

Rotate any deployed JWT signing key copied from the previous checked-in development or Docker defaults. Those defaults remain in Git history. Existing account passwords exceeding the new 72-byte BCrypt validation limit require a reset before login; use the actual user recovery process if applicable. Render's local filesystem is ephemeral on Free instances. Local attachments can disappear after restart; use private object storage for durable files. Existing optional Cloudinary uploads are public-provider objects and the server hides their locator behind its download endpoint; do not enable them for sensitive hosted attachments until authenticated storage and cleanup are configured. Historical public attachment URLs need rotation/reupload if previously exposed.

References: [Atlas free cluster](https://www.mongodb.com/docs/atlas/tutorial/deploy-free-tier-cluster/), [Render free tier](https://render.com/docs/free), [Render outbound IPs](https://render.com/docs/outbound-ip-addresses), [Render WebSockets](https://render.com/docs/websocket), [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Vercel rewrites](https://vercel.com/docs/routing/rewrites).

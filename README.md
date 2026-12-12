# Storefront & Admin Dashboard

Full-stack e-commerce storefront and seller admin dashboard built with React, Vite, Express, Drizzle ORM, PostgreSQL, and Firebase Authentication.

## Local Development

1. Copy `.env.example` to `.env` and fill in your database credentials.
2. Install dependencies and start the server:
   ```bash
   npm install
   npm run dev
   ```

## Cloud Hosting Options

### 1. Render (Web Service + Free PostgreSQL via `render.yaml`)
1. Push this repository to GitHub.
2. In Render, click **New → Blueprint** and select your repository.
3. Render automatically creates the Node.js web service and PostgreSQL database from `render.yaml`.

### 2. Railway (`railway.toml`)
1. Push this repository to GitHub.
2. In Railway, click **New Project → Deploy from GitHub repo**, then add a **PostgreSQL** service (`DATABASE_URL` is auto-injected).
3. `railway.toml` configures the build, start command, and `/api/health` check automatically.

### 3. Google Cloud Run (Recommended — `Dockerfile`, `cloudbuild.yaml`, & `deploy-cloud-run.sh`)

#### Option A: Direct Deploy from Google Cloud Shell / CLI
1. Run the included deployment script (configured for project `gen-lang-client-0437948103` in `asia-southeast1`):
   ```bash
   bash deploy-cloud-run.sh
   ```
   Or deploy via Cloud Build (`cloudbuild.yaml`):
   ```bash
   gcloud builds submit --config cloudbuild.yaml --project gen-lang-client-0437948103 .
   ```

#### Option B: Automated GitHub Actions (`.github/workflows/deploy-cloud-run.yml`)
1. In your GitHub repository **Settings → Secrets and variables → Actions**:
   - **Variable** `GCP_PROJECT_ID`: `gen-lang-client-0437948103`
   - **Variable** `GCP_REGION` (optional): `asia-southeast1`
   - **Variable** `CLOUD_RUN_SERVICE` (optional): `startup-store`
   - **Secret** `GCP_SA_KEY`: Google Cloud service account JSON key with Cloud Run Admin, Cloud Build Editor, and Service Account User roles
2. Every push to `main` (or manual workflow run) automatically typechecks, builds the app, and deploys to Cloud Run.

### 4. Cloudflare (`wrangler.toml`, `functions/api/[[path]].ts`, & `public/_headers`)

#### Option A: Cloudflare Custom Domain + CDN in front of Google Cloud Run (Recommended)
1. Map your custom domain to your Cloud Run service in Google Cloud Console (`Cloud Run → Integrations / Custom Domains`).
2. Add the DNS record in Cloudflare with **Proxy status = Proxied (orange cloud)** and set **SSL/TLS → Overview** to **Full (strict)**.
3. `server.ts` already sends `Cloudflare-CDN-Cache-Control: no-store` for `/api/*` while caching static `/assets/*` at Cloudflare's edge.

#### Option B: Cloudflare Pages + Cloud Run API Proxy
1. Connect this repository in **Cloudflare Dashboard → Workers & Pages → Create → Pages**:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
2. In Cloudflare Pages **Settings → Environment variables**, add:
   - `BACKEND_URL`: Your deployed Google Cloud Run URL (e.g. `https://startup-store-...run.app`)
3. `functions/api/[[path]].ts` forwards `/api/*` requests directly to `BACKEND_URL`, and `public/_headers` optimizes edge caching.

### Firebase Google Login Domain Setup
After deploying to a new Cloud Run URL (`*.run.app`), Cloudflare Pages (`*.pages.dev`), or custom domain, add that domain under **Authentication → Settings → Authorized domains** in Firebase Console:
`https://console.firebase.google.com/project/gen-lang-client-0437948103/authentication/settings`

### Mobile SMS Notifications
To deliver real SMS confirmations when orders are placed (and on delivery status updates), add credentials for **one** supported SMS gateway in your hosting environment / Secrets (see `.env.example`):
- **BulkSMSBD (BD):** `BULKSMSBD_API_KEY`, `BULKSMSBD_SENDER_ID`
- **SSL Wireless (BD):** `SSLWIRELESS_API_TOKEN`, `SSLWIRELESS_SID`
- **Twilio:** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`
- **Custom Webhook:** `SMS_WEBHOOK_URL` (optional `SMS_WEBHOOK_AUTH`)
- **Optional Admin Alert Phone:** `ADMIN_NOTIFY_PHONE` (receives an SMS alert whenever a new order arrives)

## Health Check

- `GET /api/health` checks server and PostgreSQL connectivity.

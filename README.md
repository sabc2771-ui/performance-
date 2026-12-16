# Black Coat Limousine — Driver COD Dashboard

Live Google Sheets Cash on Delivery (COD) lookup, fleet summary, and
executive reporting dashboard for Black Coat Limousine POCs in AED.

The dashboard reads a Google Sheet through a small Express server
(`/api/sheets/sync`), so it needs a host that can run Node — a purely
static host (GitHub Pages, plain static hosting) will load the page but
sync will fail.

## Run locally

Prerequisites: Node.js 22.12+

```bash
npm install
npm run dev
```

Then open the local URL and paste your Google Sheet link in
**Sheet Source**.

## Google Sheet setup (important)

1. In Google Sheets: **Share → General access → Anyone with the link → Viewer**.
   Without this, sync returns a 403 error.
2. Treat that sheet link as shareable: anyone who has the dashboard link
   (with the sheet attached) can see the COD figures. There is no login
   in this dashboard yet.

## Deploy free on Render

This repo includes `render.yaml` (free web service).

1. Push this folder to a GitHub repository.
2. In Render (https://render.com): **New → Blueprint**, connect the repo,
   and apply. Or **New → Web Service** with:
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Instance type: **Free**
3. Optional: set the `VITE_DEFAULT_SHEET_ID` environment variable to your
   Google Sheet ID so the dashboard auto-loads for the supervisor.
   Redeploy after changing it (it is baked in at build time).

Free-tier notes: the service sleeps after about 15 minutes without
traffic and takes roughly a minute to wake on the next visit. No credit
card is required for the free instance.

## Supervisor link

Either set `VITE_DEFAULT_SHEET_ID` (above), or share a link with the
sheet attached:

```
https://YOUR-DASHBOARD.onrender.com/?sheet=YOUR_GOOGLE_SHEET_ID
```

The sheet is then remembered in that browser.

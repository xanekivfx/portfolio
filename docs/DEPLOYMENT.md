# Publishing the site (GitHub + Render + Neon)

Everything here uses the free tier, except one optional upgrade (see "Cost").

## 1. Put it on GitHub

1. On github.com click **New repository**, name it (for example `portfolio`), leave it **empty** (no README, no .gitignore), and create it.
2. In Terminal, from this project's root folder (the one that contains `backend/` and `frontend/`):

```bash
git init
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/portfolio.git

# Several small, descriptive commits (your course asks for frequent commits)
git add .gitignore README.md
git commit -m "Add project README and gitignore"

git add backend/package.json backend/package-lock.json backend/db backend/scripts backend/src/config.js backend/src/db.js backend/.env.example
git commit -m "Add PostgreSQL schema, migration runner and configuration"

git add backend/src
git commit -m "Add REST API: authentication, projects, media, contact and profile"

git add backend/test
git commit -m "Add integration tests for the API"

git add frontend
git commit -m "Add responsive frontend and admin dashboard"

git add docs render.yaml
git commit -m "Add database design, deployment guide and Render config"

git push -u origin main
```

`.env` is ignored on purpose. Never commit passwords or secrets.

## 2. Create the database (Neon, free)

1. Sign up at neon.com and create a project (any name, pick a region close to you).
2. Copy the **connection string** (it looks like `postgresql://user:password@ep-xxxx.neon.tech/neondb?sslmode=require`).
3. If it ends with extra options such as `&channel_binding=require`, delete them so only `?sslmode=require` remains.

## 3. Deploy the server (Render)

1. Sign up at render.com with your GitHub account.
2. **New → Blueprint**, choose your repository. Render reads `render.yaml`.
3. When asked, fill in:
   - `DATABASE_URL`: the Neon string from step 2
   - `ADMIN_EMAIL`: the email you will log in with
   - `ADMIN_PASSWORD`: a long password (8+ characters)
   - `ADMIN_NAME`: your name (shown on the site)
4. Click **Apply**. The first deploy takes a few minutes. Render gives you a URL like `https://portfolio-xxxx.onrender.com`.
5. Open `<your URL>/login`, sign in, and add your projects.

The database tables and your admin account are created automatically on the first start. Every later `git push` to `main` redeploys the site.

You can rename the service in Render's settings to change the URL (for example `ricardo-portfolio.onrender.com`).

## Cost (verified on the providers' pricing pages on 2026-12-07)

| Setup | Monthly cost | Trade-off |
|---|---|---|
| Render Free + Neon Free | $0 | Render stops the server after 15 minutes without visits and takes about a minute to wake, so the first visitor waits. |
| Render Starter + Neon Free | about $7 | Always on, no wake-up delay. Recommended before sharing the link with recruiters or for your demo video. |
| Railway Hobby (app and database together) | $5 plus usage above the included $5 | One platform for everything. Not configured in this repo. |

Notes:
- Do **not** use Render's free PostgreSQL: Render's docs say it expires 30 days after creation.
- Neon's free plan includes 1 GB of storage per project. Uploaded photos, videos and files live in the database, so they count toward that limit. Use YouTube links for long videos.
- Prices and limits change. Check the provider pages before paying.

## 4. Before you submit

- [ ] Open the public URL and click through every page.
- [ ] Log in at `/login`, create a project, upload a photo, add a YouTube link, edit it, delete a test project.
- [ ] Send a message from `/contact` and see it in the dashboard's Messages tab.
- [ ] Take screenshots and record the 5–10 minute demo video the assignment asks for.
- [ ] Put the public URL at the top of `README.md` and push again.

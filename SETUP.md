# Link Forwarder Setup Guide

Complete guide to set up your book link redirect system using Notion + Cloudflare Workers.

> **Your subdomain**: `read.willadanse.com`

---

## Step 1: Create Notion Database

1. Open Notion and create a new **Full-page database** (not inline)
2. Name it **"Link Forwarder"**
3. Set up these columns (in order):

| Column Name | Type | Notes |
|-------------|------|-------|
| **Shortcode** | Title | The URL path (already exists as title) |
| **Author** | Text | e.g. "Willa Danse" |
| **Book Title** | Text | e.g. "Snowfall Creek" |
| **ASIN** | Text | e.g. "B0XXXXX" |
| **Destination** | URL | The target URL (Amazon, BookFunnel, etc.) |
| **Clicks** | Number | Set default to 0 |
| **Last Clicked** | Date | Leave empty by default |
| **Active** | Checkbox | Check by default |

4. Add a test row:
   - Shortcode: `test`
   - Author: `Willa Danse`
   - Book Title: `Test Book`
   - ASIN: `TEST12345`
   - Destination: `https://www.amazon.com`
   - Description: `Test link`
   - Active: ✓ checked

5. **Get the Database ID**:
   - Click "Share" → "Copy link"
   - The URL looks like: `notion.so/your-name/abc123def456?v=...`
   - The **Database ID** is that `abc123def456` part (before the `?`)
   - Write it down: `a01d8a663ada49dca9181f66efe80799`

6. **Share with Integration**:
   - Click "..." menu → "Add connections" → Add your "Link Forwarder" integration

---

## Step 2: Create Cloudflare Account

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com)
2. Sign up for a free account
3. After signup, you'll see your dashboard

---

## Step 3: Deploy the Worker

### Option A: Via Cloudflare Dashboard (Easier)

1. Go to **Workers & Pages** in the left sidebar
2. Click **Create application** → **Create Worker**
3. Name it `link-forwarder` and click **Deploy**
4. Click **Edit code** (quick edit button)
5. Delete the default code and paste the contents of `worker.js`
6. Click **Save and deploy**

### Option B: Via Command Line

```bash
cp .env-template .env
# Edit .env and add your keys
npm install
npx wrangler login
npx wrangler deploy
```

---

## Step 4: Add Environment Variables

### Local Development
1. Rename `.env-template` to `.env` (already done if you followed CLI steps)
2. Add your keys:
   - `NOTION_TOKEN`: Your integration token
   - `NOTION_DATABASE_ID`: `a01d8a663ada49dca9181f66efe80799` (this is the ID from your link)

### Production (Cloudflare)
1. In Cloudflare Workers, click on your `link-forwarder` worker
2. Go to **Settings** → **Variables**
3. Add these variables (same values as your .env):


| Variable Name | Value |
|---------------|-------|
| `NOTION_TOKEN` | `<your-notion-integration-token>` |
| `NOTION_DATABASE_ID` | `<your-database-id-from-step-1>` |

4. Click **Encrypt** for the NOTION_TOKEN (security best practice)
5. Click **Save**

---

## Step 5: Add Custom Domain

1. In your Worker settings, go to **Triggers** → **Custom Domains**
2. Click **Add Custom Domain**
3. Enter: `read.willadanse.com`
4. Cloudflare will guide you through DNS setup

### If your domain is NOT on Cloudflare:

You'll need to add a **CNAME record** in Hostinger:

| Type | Name | Target |
|------|------|--------|
| CNAME | read | `link-forwarder.<your-account>.workers.dev` |

*(The exact workers.dev URL shows in your Worker dashboard)*

---

## Step 6: Test It!

1. Visit your test link: `https://read.willadanse.com/test`
2. You should be redirected to Amazon
3. Check Notion - the Clicks column should now show **1**

---

## Using Your Link Forwarder

### Adding New Links

Just add a row to your Notion database:

| Shortcode | Author | Book Title | ASIN | Destination | Description |
|-----------|--------|------------|------|-------------|-------------|
| `snowfall-1` | `Willa Danse` | `Snowfall Creek` | `B0XXXXX` | `https://amazon.com/dp/B0XXXXX` | Snowfall Creek Book 1 |
| `newsletter` | `https://bookfunnel.com/xyz` | Free book signup |

### In Your Book Back Matter

```
Want the next book in the series?
Visit: read.willadanse.com/snowfall-2
```

### Updating Links

Just change the Destination URL in Notion. Changes are instant - no redeployment needed!

### Disabling Links

Uncheck the **Active** checkbox. The link will show "This link is inactive" instead of redirecting.

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| "Link Not Found" | Check the shortcode exists in Notion and matches exactly (case-insensitive) |
| No redirect happens | Check the Destination URL is valid in Notion |
| Clicks not updating | Verify NOTION_TOKEN has write access |
| 500 error | Check environment variables are set correctly |

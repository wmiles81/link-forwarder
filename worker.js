/**
 * Link Forwarder - Cloudflare Worker
 * Copyright (c) 2026 William Miles
 * Licensed under the terms in LICENSE.md
 * 
 * This Worker handles redirect requests for author book links.
 * It reads link configurations from a Notion database, logs clicks,
 * and redirects visitors to the configured destination.
 * 
 * URL Format: read.willadanse.com/{shortcode}
 */

// Configuration - These will be set as environment variables in Cloudflare
// NOTION_TOKEN: Your Notion integration token
// NOTION_DATABASE_ID: The ID of your Link Forwarder database

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Handle root path - show a simple landing page
    if (path === '/' || path === '') {
      return new Response(getRootHtml(), {
        headers: { 'Content-Type': 'text/html' },
      });
    }

    // Extract shortcode from path (remove leading slash)
    const shortcode = path.slice(1).toLowerCase().trim();

    // Skip favicon requests
    if (shortcode === 'favicon.ico') {
      return new Response(null, { status: 404 });
    }

    // Health check endpoint for uptime monitoring
    if (shortcode === '_health') {
      return await handleHealthCheck(env);
    }

    try {
      // Look up the shortcode in Notion
      const link = await findLink(shortcode, env);

      if (!link) {
        return new Response(getNotFoundHtml(shortcode), {
          status: 404,
          headers: { 'Content-Type': 'text/html' },
        });
      }

      if (!link.active) {
        return new Response(getInactiveHtml(shortcode), {
          status: 404,
          headers: { 'Content-Type': 'text/html' },
        });
      }

      // Log the click using waitUntil to ensure it completes
      ctx.waitUntil(logClick(link.pageId, link.clicks, env));

      // Redirect to the destination
      return Response.redirect(link.destination, 302);

    } catch (error) {
      console.error('Error processing redirect:', error);
      return new Response(getErrorHtml(), {
        status: 500,
        headers: { 'Content-Type': 'text/html' },
      });
    }
  },
};

/**
 * Query Notion database to find a link by shortcode
 */
async function findLink(shortcode, env) {
  const response = await fetch(
    `https://api.notion.com/v1/databases/${env.NOTION_DATABASE_ID}/query`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.NOTION_TOKEN}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        filter: {
          property: 'Source Shortcode',
          title: {
            equals: shortcode,
          },
        },
        page_size: 1,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Notion API error: ${response.status}`);
  }

  const data = await response.json();

  if (data.results.length === 0) {
    return null;
  }

  const page = data.results[0];
  const props = page.properties;

  return {
    pageId: page.id,
    shortcode: getTitle(props['Source Shortcode']),
    author: getRichText(props.Author),
    bookTitle: getRichText(props['Source Book Title']),
    asin: getRichText(props.ASIN),
    series: getRichText(props.Series),
    sequence: props.Sequence?.number || 0,
    destination: props['Target URL']?.url || null,
    targetName: getRichText(props['Target Name']),
    clicks: props.Clicks?.number || 0,
    active: props.Active?.checkbox ?? true,
  };
}

/**
 * Log a click by updating the Notion page
 */
async function logClick(pageId, currentClicks, env) {
  try {
    await fetch(
      `https://api.notion.com/v1/pages/${pageId}`,
      {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${env.NOTION_TOKEN}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          properties: {
            'Clicks': {
              number: currentClicks + 1,
            },
            'Last Clicked': {
              date: {
                start: new Date().toISOString(),
              },
            },
          },
        }),
      }
    );
  } catch (error) {
    // Log errors but don't fail the redirect
    console.error('Failed to log click:', error);
  }
}

/**
 * Health check endpoint for uptime monitoring
 * Tests Notion API connectivity and returns status
 */
async function handleHealthCheck(env) {
  const checks = { notion: false, env_vars: false };
  const start = Date.now();

  // Check environment variables
  checks.env_vars = !!(env.NOTION_TOKEN && env.NOTION_DATABASE_ID);

  if (!checks.env_vars) {
    return new Response(JSON.stringify({
      status: 'unhealthy',
      checks,
      error: 'Missing environment variables',
      timestamp: new Date().toISOString(),
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Test Notion API with a minimal query
  try {
    const response = await fetch(
      `https://api.notion.com/v1/databases/${env.NOTION_DATABASE_ID}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${env.NOTION_TOKEN}`,
          'Notion-Version': '2022-06-28',
        },
      }
    );
    checks.notion = response.ok;

    if (!response.ok) {
      const data = await response.json();
      return new Response(JSON.stringify({
        status: 'unhealthy',
        checks,
        error: `Notion API: ${data.message || response.status}`,
        latency_ms: Date.now() - start,
        timestamp: new Date().toISOString(),
      }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  } catch (error) {
    return new Response(JSON.stringify({
      status: 'unhealthy',
      checks,
      error: `Notion connection failed: ${error.message}`,
      latency_ms: Date.now() - start,
      timestamp: new Date().toISOString(),
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({
    status: 'healthy',
    checks,
    latency_ms: Date.now() - start,
    timestamp: new Date().toISOString(),
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Helper functions to extract Notion property values
function getTitle(prop) {
  return prop?.title?.[0]?.plain_text || '';
}

function getRichText(prop) {
  return prop?.rich_text?.[0]?.plain_text || '';
}

// HTML Templates
function getRootHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Willa Danse - Book Links</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0;
      padding: 20px;
      box-sizing: border-box;
    }
    .card {
      background: white;
      border-radius: 16px;
      padding: 48px;
      text-align: center;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      max-width: 400px;
    }
    h1 { color: #1a202c; margin: 0 0 16px 0; }
    p { color: #4a5568; line-height: 1.6; }
    a { color: #667eea; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="card">
    <h1>📚 Willa Danse</h1>
    <p>Welcome! This is a book link service.</p>
    <p>Looking for my books? Visit <a href="https://www.willadanse.com">willadanse.com</a></p>
  </div>
</body>
</html>`;
}

function getNotFoundHtml(shortcode) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Link Not Found - Willa Danse</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0;
      padding: 20px;
      box-sizing: border-box;
    }
    .card {
      background: white;
      border-radius: 16px;
      padding: 48px;
      text-align: center;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      max-width: 400px;
    }
    h1 { color: #1a202c; margin: 0 0 16px 0; }
    p { color: #4a5568; line-height: 1.6; }
    .shortcode { 
      background: #f7fafc; 
      padding: 4px 12px; 
      border-radius: 4px; 
      font-family: monospace;
      color: #e53e3e;
    }
    a { color: #667eea; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="card">
    <h1>🔍 Link Not Found</h1>
    <p>Sorry, the link <span class="shortcode">${escapeHtml(shortcode)}</span> doesn't exist.</p>
    <p>Visit <a href="https://www.willadanse.com">willadanse.com</a> to find my books.</p>
  </div>
</body>
</html>`;
}

function getInactiveHtml(shortcode) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Link Inactive - Willa Danse</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0;
      padding: 20px;
      box-sizing: border-box;
    }
    .card {
      background: white;
      border-radius: 16px;
      padding: 48px;
      text-align: center;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      max-width: 400px;
    }
    h1 { color: #1a202c; margin: 0 0 16px 0; }
    p { color: #4a5568; line-height: 1.6; }
    a { color: #667eea; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="card">
    <h1>⏸️ Link Inactive</h1>
    <p>This link is currently inactive.</p>
    <p>Visit <a href="https://www.willadanse.com">willadanse.com</a> to find my books.</p>
  </div>
</body>
</html>`;
}

function getErrorHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Error - Willa Danse</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0;
      padding: 20px;
      box-sizing: border-box;
    }
    .card {
      background: white;
      border-radius: 16px;
      padding: 48px;
      text-align: center;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      max-width: 400px;
    }
    h1 { color: #1a202c; margin: 0 0 16px 0; }
    p { color: #4a5568; line-height: 1.6; }
    a { color: #667eea; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="card">
    <h1>⚠️ Something Went Wrong</h1>
    <p>We're having trouble loading this link. Please try again later.</p>
    <p>In the meantime, visit <a href="https://www.willadanse.com">willadanse.com</a></p>
  </div>
</body>
</html>`;
}

function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return text.replace(/[&<>"']/g, m => map[m]);
}

export default async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const scriptUrl = process.env.APPS_SCRIPT_URL;
  if (!scriptUrl) {
    return res.status(500).json({ 
      success: false, 
      error: 'APPS_SCRIPT_URL environment variable is not configured on Vercel.' 
    });
  }

  try {
    const response = await fetch(scriptUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: typeof req.body === 'string' ? req.body : JSON.stringify(req.body),
      redirect: 'follow'
    });

    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      if (text.includes('Page Not Found') || response.status === 404) {
        data = {
          success: false,
          error: 'Invalid APPS_SCRIPT_URL: Google returned 404 Page Not Found. Please copy the exact Web App URL from Apps Script (Deploy > Test deployments / Manage deployments).'
        };
      } else {
        let cleanText = text.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
        if (cleanText.length > 150) cleanText = cleanText.substring(0, 150) + '...';
        data = { 
          success: false, 
          error: 'Google Apps Script configuration error: ' + (cleanText || 'Received HTML response instead of JSON.') 
        };
      }
    }
    return res.status(200).json(data);
  } catch (error) {
    console.error('RPC Proxy Error:', error);
    return res.status(500).json({ 
      success: false, 
      error: 'Failed to communicate with Google Apps Script API: ' + error.message 
    });
  }
}

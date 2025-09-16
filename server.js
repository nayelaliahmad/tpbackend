// server.js
require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const {
  TRUSTPILOT_API_KEY,
  TRUSTPILOT_API_SECRET,
  BUSINESS_UNIT_ID,
  REDIRECT_URI,
  PORT = 3000
} = process.env;

// Simple in-memory token cache
let tokenCache = { token: null, expiresAt: 0 };

async function getAccessToken() {
  if (tokenCache.token && Date.now() < tokenCache.expiresAt) {
    return tokenCache.token;
  }

  const auth = Buffer.from(`${TRUSTPILOT_API_KEY}:${TRUSTPILOT_API_SECRET}`).toString('base64');
  const params = new URLSearchParams();
  params.append('grant_type', 'client_credentials');

  const resp = await axios.post(
    'https://api.trustpilot.com/v1/oauth/oauth-business-users-for-applications/accesstoken',
    params.toString(),
    {
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    }
  );

  const accessToken = resp.data.access_token;
  const expiresIn = Number(resp.data.expires_in) || 3600;
  tokenCache = { token: accessToken, expiresAt: Date.now() + (expiresIn - 60) * 1000 };
  return accessToken;
}

app.post('/api/invite', async (req, res) => {
  try {
    const { email, name = '', locale = 'en-US' } = req.body;
    if (!email) return res.status(400).json({ error: 'email is required' });

    const token = await getAccessToken();

    const body = {
      email,
      name,
      locale,
      referenceId: `inv-${Date.now()}`,
      redirectUri: REDIRECT_URI
    };

    const inviteResp = await axios.post(
      `https://invitations-api.trustpilot.com/v1/private/business-units/${BUSINESS_UNIT_ID}/invitation-links`,
      body,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );

    return res.json({ url: inviteResp.data.url });
  } catch (err) {
    console.error('Invite error:', err.response ? err.response.data : err.message);
    const msg = err.response && err.response.data ? err.response.data : err.message;
    return res.status(500).json({ error: 'Could not create invitation', details: msg });
  }
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

/**
 * MediCare Health Portal - Healthcare Demo
 * Demonstrates DataVault integration for a healthcare use case
 * 
 * Runs on port 3002, connects to DataVault API on port 3000
 */
const express = require('express');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = 3002;
const DATAVAULT_API = 'http://localhost:3000/api';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Store session data in memory (demo only)
const sessions = {};

/**
 * Ensure MediCare is registered with DataVault.
 * If sessions.appId is missing (e.g. after server restart), tries to:
 *   1. Look up existing "MediCare Health Portal" app via the DataVault API
 *   2. If not found, register a new one
 * Returns true if appId is available, false otherwise.
 */
async function ensureAppRegistered(vaultToken) {
    if (sessions.appId) return true;
    if (!vaultToken) return false;

    try {
        // Step 1: Check if MediCare was already registered in DataVault
        const listRes = await fetch(`${DATAVAULT_API}/permissions/apps`, {
            headers: { 'Authorization': `Bearer ${vaultToken}` }
        });
        if (listRes.ok) {
            const listData = await listRes.json();
            const existing = (listData.apps || []).find(a => a.name === 'MediCare Health Portal' && a.status === 'active');
            if (existing) {
                sessions.appId = existing.id;
                sessions.apiKey = existing.api_key;
                console.log('  ✓ Recovered existing MediCare app registration:', existing.id);
                return true;
            }
        }

        // Step 2: Not found — register fresh
        const registerRes = await fetch(`${DATAVAULT_API}/permissions/apps`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${vaultToken}`
            },
            body: JSON.stringify({
                name: 'MediCare Health Portal',
                description: 'Healthcare platform - needs your medical records, personal info and emergency contacts',
                webhookUrl: `http://localhost:${PORT}/api/webhook`
            })
        });
        const data = await registerRes.json();
        if (!registerRes.ok) throw new Error(data.error || 'Registration failed');

        sessions.appId = data.app.id;
        sessions.apiKey = data.app.apiKey;
        sessions.apiSecret = data.apiSecret;
        console.log('  ✓ Auto-registered MediCare with DataVault:', data.app.id);
        return true;
    } catch (err) {
        console.error('  ✗ Auto-registration failed:', err.message);
        return false;
    }
}

/**
 * POST /api/datavault/register-app - Register MediCare as a DataVault app
 */
app.post('/api/datavault/register-app', async (req, res) => {
    try {
        const { vaultToken } = req.body;

        // Use the shared helper (handles both recovery and fresh registration)
        const ok = await ensureAppRegistered(vaultToken);
        if (!ok) throw new Error('Failed to register with DataVault');

        res.json({ success: true, appId: sessions.appId, appName: 'MediCare Health Portal' });
    } catch (err) {
        console.error('App register error:', err);
        res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/datavault/request-data - Request permission to access user data
 */
app.post('/api/datavault/request-data', async (req, res) => {
    try {
        const { vaultToken, categories, duration } = req.body;

        // Auto-recover registration if server was restarted
        if (!sessions.appId) {
            const ok = await ensureAppRegistered(vaultToken);
            if (!ok) {
                return res.status(400).json({ error: 'MediCare not registered with DataVault yet. Please sign in again.' });
            }
        }

        // Request permission for specified categories
        const permRes = await fetch(`${DATAVAULT_API}/permissions/request`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${vaultToken}`
            },
            body: JSON.stringify({
                appId: sessions.appId,
                dataCategories: categories || ['personal', 'medical', 'contacts'],
                duration: duration || 24
            })
        });

        const data = await permRes.json();
        if (!permRes.ok) throw new Error(data.error || 'Permission request failed');

        sessions.lastPermissionId = data.permission.id;

        res.json({
            success: true,
            permission: data.permission,
            message: 'Permission request sent! Go to DataVault to approve it.'
        });
    } catch (err) {
        console.error('Permission request error:', err);
        res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/datavault/check-permission - Check if permission was approved
 */
app.post('/api/datavault/check-permission', async (req, res) => {
    try {
        const { vaultToken } = req.body;

        // Auto-recover registration if needed
        await ensureAppRegistered(vaultToken);

        const permRes = await fetch(`${DATAVAULT_API}/permissions`, {
            headers: { 'Authorization': `Bearer ${vaultToken}` }
        });

        const data = await permRes.json();
        if (!permRes.ok) throw new Error(data.error || 'Failed to check permissions');

        // Find our app's permission (search by app name as fallback if appId missing)
        let ourPerm = data.permissions.find(p => p.app_id === sessions.appId);
        if (!ourPerm) {
            ourPerm = data.permissions.find(p => p.app_name === 'MediCare Health Portal');
        }

        if (!ourPerm) {
            return res.json({ status: 'not_found' });
        }

        if (ourPerm.status === 'approved' && ourPerm.access_token) {
            sessions.accessToken = ourPerm.access_token;
        }

        res.json({
            status: ourPerm.status,
            hasToken: !!ourPerm.access_token,
            permissionId: ourPerm.id
        });
    } catch (err) {
        console.error('Check permission error:', err);
        res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/datavault/fetch-data - Fetch user's data from vault using access token
 */
app.post('/api/datavault/fetch-data', async (req, res) => {
    try {
        const { vaultToken, category } = req.body;

        // Auto-recover registration if needed
        await ensureAppRegistered(vaultToken);

        // First get the access token from approved permission
        const permRes = await fetch(`${DATAVAULT_API}/permissions`, {
            headers: { 'Authorization': `Bearer ${vaultToken}` }
        });
        const permData = await permRes.json();
        let ourPerm = permData.permissions.find(p => p.app_id === sessions.appId && p.status === 'approved');
        if (!ourPerm) {
            ourPerm = permData.permissions.find(p => p.app_name === 'MediCare Health Portal' && p.status === 'approved');
        }

        if (!ourPerm || !ourPerm.access_token) {
            return res.status(403).json({ error: 'No approved permission with access token' });
        }

        // Use the access token to fetch data
        const dataRes = await fetch(`${DATAVAULT_API}/permissions/access`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                accessToken: ourPerm.access_token,
                dataCategory: category || 'personal'
            })
        });

        const vaultData = await dataRes.json();
        if (!dataRes.ok) throw new Error(vaultData.error || 'Data access failed');

        res.json({
            success: true,
            data: vaultData.data,
            meta: vaultData.meta,
            message: `Retrieved ${vaultData.data.length} items from DataVault`
        });
    } catch (err) {
        console.error('Fetch data error:', err);
        res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/datavault/vault-categories - Get user's vault categories
 */
app.post('/api/datavault/vault-categories', async (req, res) => {
    try {
        const { vaultToken } = req.body;

        const vaultRes = await fetch(`${DATAVAULT_API}/vault`, {
            headers: { 'Authorization': `Bearer ${vaultToken}` }
        });

        const data = await vaultRes.json();
        if (!vaultRes.ok) throw new Error(data.error || 'Failed to get vault data');

        // Extract unique categories with item counts and labels
        const categoryMap = {};
        for (const item of (data.items || [])) {
            if (!categoryMap[item.category]) {
                categoryMap[item.category] = { count: 0, labels: [] };
            }
            categoryMap[item.category].count++;
            if (!categoryMap[item.category].labels.includes(item.label)) {
                categoryMap[item.category].labels.push(item.label);
            }
        }

        res.json({ success: true, categories: categoryMap });
    } catch (err) {
        console.error('Vault categories error:', err);
        res.status(500).json({ error: err.message });
    }
});

// SPA fallback
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`
  ╔═══════════════════════════════════════════════════╗
  ║       🏥 MediCare Health Portal - Demo            ║
  ║       http://localhost:${PORT}                       ║
  ║                                                   ║
  ║       DataVault API: ${DATAVAULT_API}        ║
  ╚═══════════════════════════════════════════════════╝
    `);
});

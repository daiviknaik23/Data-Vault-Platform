/**
 * Permission Routes - Application registration, access requests, approvals
 */
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { getDb } = require('../services/database');
const { getBlockchain } = require('../services/blockchain');
const EncryptionService = require('../services/encryption');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
const encryption = new EncryptionService(process.env.ENCRYPTION_KEY);

/**
 * POST /api/permissions/apps - Register a new application
 */
router.post('/apps', authMiddleware, (req, res) => {
    try {
        const { name, description, webhookUrl } = req.body;

        if (!name) {
            return res.status(400).json({ error: 'Application name is required' });
        }

        const db = getDb();
        const appId = uuidv4();
        const apiKey = `dvp_${crypto.randomBytes(24).toString('hex')}`;
        const apiSecret = crypto.randomBytes(32).toString('hex');
        const apiSecretHash = bcrypt.hashSync(apiSecret, 10);

        db.prepare(
            `INSERT INTO applications (id, name, description, api_key, api_secret_hash, owner_id, webhook_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(appId, name, description || '', apiKey, apiSecretHash, req.user.userId, webhookUrl || null);

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), req.user.userId, 'APP_REGISTER', 'application', appId, JSON.stringify({ name }), req.ip);

        res.status(201).json({
            message: 'Application registered successfully',
            app: { id: appId, name, apiKey },
            apiSecret: apiSecret,
            warning: 'Save the API secret now. It will not be shown again.'
        });
    } catch (err) {
        console.error('App register error:', err);
        res.status(500).json({ error: 'Failed to register application' });
    }
});

/**
 * GET /api/permissions/apps - List registered applications
 */
router.get('/apps', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const apps = db.prepare(
            'SELECT id, name, description, api_key, status, created_at FROM applications WHERE owner_id = ?'
        ).all(req.user.userId);

        res.json({ apps });
    } catch (err) {
        console.error('App list error:', err);
        res.status(500).json({ error: 'Failed to list applications' });
    }
});

/**
 * POST /api/permissions/request - Application requests access to user data
 */
router.post('/request', authMiddleware, (req, res) => {
    try {
        const { appId, dataCategories, duration } = req.body;

        if (!appId || !dataCategories || !Array.isArray(dataCategories)) {
            return res.status(400).json({ error: 'appId and dataCategories (array) are required' });
        }

        const db = getDb();

        // Verify app exists
        const app = db.prepare('SELECT * FROM applications WHERE id = ? AND status = ?').get(appId, 'active');
        if (!app) {
            return res.status(404).json({ error: 'Application not found or inactive' });
        }

        // Check for existing pending request
        const existing = db.prepare(
            'SELECT id FROM permissions WHERE user_id = ? AND app_id = ? AND status = ?'
        ).get(req.user.userId, appId, 'pending');

        if (existing) {
            return res.status(409).json({ error: 'A pending request already exists for this application' });
        }

        const permissionId = uuidv4();
        const durationHours = duration || 24;
        const expiresAt = new Date(Date.now() + durationHours * 60 * 60 * 1000).toISOString();

        db.prepare(
            `INSERT INTO permissions (id, user_id, app_id, data_categories, token_expires_at, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`
        ).run(permissionId, req.user.userId, appId, JSON.stringify(dataCategories), expiresAt);

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, app_id, action, resource_type, resource_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), req.user.userId, appId, 'PERMISSION_REQUEST', 'permission', permissionId, JSON.stringify({ dataCategories, duration: durationHours }), req.ip);

        // SSE Notification
        if (global.broadcastNotification) {
            global.broadcastNotification(req.user.userId, {
                type: 'PERMISSION_REQUEST',
                title: '📋 Access Requested',
                message: `Application "${app.name}" requested access to: ${dataCategories.join(', ')}`,
                timestamp: new Date().toISOString()
            });
        }

        res.status(201).json({
            message: 'Access request created',
            permission: {
                id: permissionId,
                appId,
                appName: app.name,
                dataCategories,
                expiresAt,
                status: 'pending'
            }
        });
    } catch (err) {
        console.error('Permission request error:', err);
        res.status(500).json({ error: 'Failed to create access request' });
    }
});

/**
 * GET /api/permissions - List all permissions
 */
router.get('/', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const { status } = req.query;

        let query = `
      SELECT p.*, a.name as app_name, a.description as app_description
      FROM permissions p
      JOIN applications a ON p.app_id = a.id
      WHERE p.user_id = ?
    `;
        const params = [req.user.userId];

        if (status) {
            query += ' AND p.status = ?';
            params.push(status);
        }

        query += ' ORDER BY p.requested_at DESC';
        const permissions = db.prepare(query).all(...params);

        // Parse data_categories JSON
        const parsed = permissions.map(p => ({
            ...p,
            data_categories: JSON.parse(p.data_categories)
        }));

        res.json({ permissions: parsed });
    } catch (err) {
        console.error('Permission list error:', err);
        res.status(500).json({ error: 'Failed to list permissions' });
    }
});

/**
 * POST /api/permissions/:id/approve - Approve an access request
 */
router.post('/:id/approve', authMiddleware, async (req, res) => {
    try {
        const db = getDb();
        const permission = db.prepare(
            'SELECT * FROM permissions WHERE id = ? AND user_id = ? AND status = ?'
        ).get(req.params.id, req.user.userId, 'pending');

        if (!permission) {
            return res.status(404).json({ error: 'Pending permission not found' });
        }

        // Generate access token
        const accessToken = encryption.generateToken();
        const dataCategories = JSON.parse(permission.data_categories);

        // Record on blockchain via Ethereum smart contract
        const blockchain = getBlockchain();
        const contractId = req.user.contractId;
        let txHash = null;
        let contractPermissionId = null;

        if (contractId && blockchain.contracts[contractId]) {
            const result = await blockchain.executeContract(contractId, 'grantPermission', {
                appId: permission.app_id,
                dataCategories,
                expiry: permission.token_expires_at,
                grantedBy: req.user.userId
            });
            txHash = result.txHash;
            contractPermissionId = result.result;
        }

        // Update permission
        db.prepare(
            `UPDATE permissions SET
        status = 'approved',
        access_token = ?,
        responded_at = datetime('now'),
        blockchain_tx_hash = ?,
        contract_permission_id = ?
       WHERE id = ?`
        ).run(accessToken, txHash, contractPermissionId, req.params.id);

        // Create access token record
        const tokenId = uuidv4();
        db.prepare(
            `INSERT INTO access_tokens (id, permission_id, token, app_id, user_id, data_categories, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(tokenId, req.params.id, accessToken, permission.app_id, req.user.userId, permission.data_categories, permission.token_expires_at);

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, app_id, action, resource_type, resource_id, details, ip_address, blockchain_tx_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), req.user.userId, permission.app_id, 'PERMISSION_APPROVE', 'permission', req.params.id, JSON.stringify({ dataCategories }), req.ip, txHash);

        // SSE Notification
        if (global.broadcastNotification) {
            const app = db.prepare('SELECT name FROM applications WHERE id = ?').get(permission.app_id);
            global.broadcastNotification(req.user.userId, {
                type: 'PERMISSION_APPROVE',
                title: '✅ Permission Approved',
                message: `Approved access for "${app ? app.name : 'Application'}" (Blockchain tx logged)`,
                timestamp: new Date().toISOString()
            });
        }

        res.json({
            message: 'Permission approved',
            accessToken,
            expiresAt: permission.token_expires_at,
            blockchainTxHash: txHash
        });
    } catch (err) {
        console.error('Permission approve error:', err);
        res.status(500).json({ error: 'Failed to approve permission' });
    }
});

/**
 * POST /api/permissions/:id/reject - Reject an access request
 */
router.post('/:id/reject', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const permission = db.prepare(
            'SELECT * FROM permissions WHERE id = ? AND user_id = ? AND status = ?'
        ).get(req.params.id, req.user.userId, 'pending');

        if (!permission) {
            return res.status(404).json({ error: 'Pending permission not found' });
        }

        db.prepare(
            "UPDATE permissions SET status = 'rejected', responded_at = datetime('now') WHERE id = ?"
        ).run(req.params.id);

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, app_id, action, resource_type, resource_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), req.user.userId, permission.app_id, 'PERMISSION_REJECT', 'permission', req.params.id, '{}', req.ip);

        // SSE Notification
        if (global.broadcastNotification) {
            const app = db.prepare('SELECT name FROM applications WHERE id = ?').get(permission.app_id);
            global.broadcastNotification(req.user.userId, {
                type: 'PERMISSION_REJECT',
                title: '❌ Permission Rejected',
                message: `Access request from "${app ? app.name : 'Application'}" was denied`,
                timestamp: new Date().toISOString()
            });
        }

        res.json({ message: 'Permission rejected' });
    } catch (err) {
        console.error('Permission reject error:', err);
        res.status(500).json({ error: 'Failed to reject permission' });
    }
});

/**
 * POST /api/permissions/:id/revoke - Revoke an approved permission
 */
router.post('/:id/revoke', authMiddleware, async (req, res) => {
    try {
        const db = getDb();
        const permission = db.prepare(
            'SELECT * FROM permissions WHERE id = ? AND user_id = ? AND status = ?'
        ).get(req.params.id, req.user.userId, 'approved');

        if (!permission) {
            return res.status(404).json({ error: 'Approved permission not found' });
        }

        // Revoke on Ethereum blockchain
        const blockchain = getBlockchain();
        const contractId = req.user.contractId;
        let txHash = null;

        if (contractId && blockchain.contracts[contractId] && permission.contract_permission_id) {
            const result = await blockchain.executeContract(contractId, 'revokePermission', {
                permissionId: permission.contract_permission_id,
                revokedBy: req.user.userId
            });
            txHash = result.txHash;
        }

        // Update permission
        db.prepare(
            "UPDATE permissions SET status = 'revoked', revoked_at = datetime('now'), blockchain_tx_hash = ? WHERE id = ?"
        ).run(txHash || permission.blockchain_tx_hash, req.params.id);

        // Invalidate access tokens
        db.prepare(
            'DELETE FROM access_tokens WHERE permission_id = ?'
        ).run(req.params.id);

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, app_id, action, resource_type, resource_id, details, ip_address, blockchain_tx_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), req.user.userId, permission.app_id, 'PERMISSION_REVOKE', 'permission', req.params.id, '{}', req.ip, txHash);

        // SSE Notification
        if (global.broadcastNotification) {
            const app = db.prepare('SELECT name FROM applications WHERE id = ?').get(permission.app_id);
            global.broadcastNotification(req.user.userId, {
                type: 'PERMISSION_REVOKE',
                title: '🔒 Permission Revoked',
                message: `Access revoked for "${app ? app.name : 'Application'}" (Blockchain tx logged)`,
                timestamp: new Date().toISOString()
            });
        }

        res.json({ message: 'Permission revoked', blockchainTxHash: txHash });
    } catch (err) {
        console.error('Permission revoke error:', err);
        res.status(500).json({ error: 'Failed to revoke permission' });
    }
});

/**
 * POST /api/permissions/access - Application accesses data using access token
 */
router.post('/access', (req, res) => {
    try {
        const { accessToken, dataCategory } = req.body;

        if (!accessToken || !dataCategory) {
            return res.status(400).json({ error: 'accessToken and dataCategory are required' });
        }

        const db = getDb();
        const token = db.prepare(
            "SELECT * FROM access_tokens WHERE token = ? AND expires_at > datetime('now')"
        ).get(accessToken);

        if (!token) {
            return res.status(403).json({ error: 'Invalid or expired access token' });
        }

        const categories = JSON.parse(token.data_categories);
        if (!categories.includes(dataCategory)) {
            return res.status(403).json({ error: 'Access token does not cover this data category' });
        }

        if (token.used_count >= token.max_uses) {
            return res.status(429).json({ error: 'Access token usage limit exceeded' });
        }

        // Update usage count
        db.prepare('UPDATE access_tokens SET used_count = used_count + 1 WHERE id = ?').run(token.id);

        // Get encrypted data for the category
        const encService = new EncryptionService(process.env.ENCRYPTION_KEY);
        const items = db.prepare(
            'SELECT * FROM vault_items WHERE user_id = ? AND category = ?'
        ).all(token.user_id, dataCategory);

        const decryptedItems = items.map(item => {
            try {
                const decrypted = encService.decrypt({
                    encrypted: item.encrypted_data,
                    iv: item.iv,
                    authTag: item.auth_tag,
                    salt: item.salt
                }, token.user_id);

                let parsed;
                try { parsed = JSON.parse(decrypted); } catch { parsed = decrypted; }

                return {
                    id: item.id,
                    label: item.label,
                    data: parsed,
                    category: item.category
                };
            } catch {
                return { id: item.id, label: item.label, error: 'Decryption failed' };
            }
        });

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, app_id, action, resource_type, resource_id, details, ip_address, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), token.user_id, token.app_id, 'DATA_ACCESS', 'vault_item', dataCategory, JSON.stringify({ itemCount: decryptedItems.length, usageCount: token.used_count + 1 }), req.ip, 'success');

        // SSE Notification
        if (global.broadcastNotification) {
            const app = db.prepare('SELECT name FROM applications WHERE id = ?').get(token.app_id);
            global.broadcastNotification(token.user_id, {
                type: 'DATA_ACCESS',
                title: '🔓 Data Accessed',
                message: `"${app ? app.name : 'Application'}" accessed and decrypted your "${dataCategory}" data`,
                timestamp: new Date().toISOString()
            });
        }

        res.json({
            data: decryptedItems,
            meta: {
                category: dataCategory,
                itemCount: decryptedItems.length,
                tokenUsage: `${token.used_count + 1}/${token.max_uses}`,
                expiresAt: token.expires_at
            }
        });
    } catch (err) {
        console.error('Data access error:', err);
        res.status(500).json({ error: 'Failed to access data' });
    }
});

module.exports = router;

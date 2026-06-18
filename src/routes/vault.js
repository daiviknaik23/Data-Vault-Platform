/**
 * Vault Routes - Encrypted data storage and retrieval
 */
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../services/database');
const EncryptionService = require('../services/encryption');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
const encryption = new EncryptionService(process.env.ENCRYPTION_KEY);

// Valid data categories
const CATEGORIES = [
    'personal', 'financial', 'medical', 'credentials',
    'documents', 'contacts', 'preferences', 'other'
];

/**
 * GET /api/vault - List all vault items (metadata only, not decrypted)
 */
router.get('/', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const { category } = req.query;

        let query = 'SELECT id, category, label, created_at, updated_at FROM vault_items WHERE user_id = ?';
        const params = [req.user.userId];

        if (category && CATEGORIES.includes(category)) {
            query += ' AND category = ?';
            params.push(category);
        }

        query += ' ORDER BY updated_at DESC';
        const items = db.prepare(query).all(...params);

        // Get category counts
        const categoryCounts = db.prepare(
            'SELECT category, COUNT(*) as count FROM vault_items WHERE user_id = ? GROUP BY category'
        ).all(req.user.userId);

        res.json({
            items,
            total: items.length,
            categories: categoryCounts
        });
    } catch (err) {
        console.error('Vault list error:', err);
        res.status(500).json({ error: 'Failed to list vault items' });
    }
});

/**
 * POST /api/vault - Store encrypted data
 */
router.post('/', authMiddleware, (req, res) => {
    try {
        const { category, label, data } = req.body;

        if (!category || !label || !data) {
            return res.status(400).json({ error: 'Category, label, and data are required' });
        }

        if (!CATEGORIES.includes(category)) {
            return res.status(400).json({ error: `Invalid category. Must be one of: ${CATEGORIES.join(', ')}` });
        }

        const db = getDb();
        const itemId = uuidv4();

        // Encrypt the data
        const dataString = typeof data === 'string' ? data : JSON.stringify(data);
        const encrypted = encryption.encrypt(dataString, req.user.userId);
        const dataHash = encryption.hash(dataString);

        db.prepare(
            `INSERT INTO vault_items (id, user_id, category, label, encrypted_data, iv, auth_tag, salt, data_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(itemId, req.user.userId, category, label, encrypted.encrypted, encrypted.iv, encrypted.authTag, encrypted.salt, dataHash);

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), req.user.userId, 'VAULT_STORE', 'vault_item', itemId, JSON.stringify({ category, label }), req.ip);

        // SSE Notification
        if (global.broadcastNotification) {
            global.broadcastNotification(req.user.userId, {
                type: 'VAULT_ADD',
                title: '📥 Vault Item Encrypted',
                message: `Securely encrypted and stored "${label}" under "${category}" category`,
                timestamp: new Date().toISOString()
            });
        }

        res.status(201).json({
            message: 'Data stored securely',
            item: { id: itemId, category, label, dataHash }
        });
    } catch (err) {
        console.error('Vault store error:', err);
        res.status(500).json({ error: 'Failed to store data' });
    }
});

/**
 * GET /api/vault/:id - Retrieve and decrypt a specific item
 */
router.get('/:id', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const item = db.prepare(
            'SELECT * FROM vault_items WHERE id = ? AND user_id = ?'
        ).get(req.params.id, req.user.userId);

        if (!item) {
            return res.status(404).json({ error: 'Item not found' });
        }

        // Decrypt the data
        const decrypted = encryption.decrypt({
            encrypted: item.encrypted_data,
            iv: item.iv,
            authTag: item.auth_tag,
            salt: item.salt
        }, req.user.userId);

        let parsedData;
        try {
            parsedData = JSON.parse(decrypted);
        } catch {
            parsedData = decrypted;
        }

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), req.user.userId, 'VAULT_ACCESS', 'vault_item', item.id, JSON.stringify({ category: item.category, label: item.label }), req.ip);

        res.json({
            item: {
                id: item.id,
                category: item.category,
                label: item.label,
                data: parsedData,
                dataHash: item.data_hash,
                createdAt: item.created_at,
                updatedAt: item.updated_at
            }
        });
    } catch (err) {
        console.error('Vault retrieve error:', err);
        res.status(500).json({ error: 'Failed to retrieve data' });
    }
});

/**
 * PUT /api/vault/:id - Update encrypted data
 */
router.put('/:id', authMiddleware, (req, res) => {
    try {
        const { label, data } = req.body;
        const db = getDb();

        const item = db.prepare(
            'SELECT id FROM vault_items WHERE id = ? AND user_id = ?'
        ).get(req.params.id, req.user.userId);

        if (!item) {
            return res.status(404).json({ error: 'Item not found' });
        }

        const updates = [];
        const params = [];

        if (data) {
            const dataString = typeof data === 'string' ? data : JSON.stringify(data);
            const encrypted = encryption.encrypt(dataString, req.user.userId);
            const dataHash = encryption.hash(dataString);

            updates.push('encrypted_data = ?', 'iv = ?', 'auth_tag = ?', 'salt = ?', 'data_hash = ?');
            params.push(encrypted.encrypted, encrypted.iv, encrypted.authTag, encrypted.salt, dataHash);
        }

        if (label) {
            updates.push('label = ?');
            params.push(label);
        }

        updates.push('updated_at = datetime("now")');
        params.push(req.params.id, req.user.userId);

        db.prepare(
            `UPDATE vault_items SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`
        ).run(...params);

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), req.user.userId, 'VAULT_UPDATE', 'vault_item', req.params.id, JSON.stringify({ label }), req.ip);

        res.json({ message: 'Item updated successfully' });
    } catch (err) {
        console.error('Vault update error:', err);
        res.status(500).json({ error: 'Failed to update data' });
    }
});

/**
 * DELETE /api/vault/:id - Remove an item from vault
 */
router.delete('/:id', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const item = db.prepare(
            'SELECT id, category, label FROM vault_items WHERE id = ? AND user_id = ?'
        ).get(req.params.id, req.user.userId);

        if (!item) {
            return res.status(404).json({ error: 'Item not found' });
        }

        db.prepare('DELETE FROM vault_items WHERE id = ? AND user_id = ?').run(req.params.id, req.user.userId);

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), req.user.userId, 'VAULT_DELETE', 'vault_item', req.params.id, JSON.stringify({ category: item.category, label: item.label }), req.ip);

        res.json({ message: 'Item deleted successfully' });
    } catch (err) {
        console.error('Vault delete error:', err);
        res.status(500).json({ error: 'Failed to delete data' });
    }
});

/**
 * GET /api/vault/categories/list - Get available categories
 */
router.get('/categories/list', authMiddleware, (req, res) => {
    res.json({ categories: CATEGORIES });
});

module.exports = router;

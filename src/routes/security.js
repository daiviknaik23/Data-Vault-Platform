/**
 * Security Routes - Data Breach Simulation API
 */
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../services/database');
const EncryptionService = require('../services/encryption');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
const encryption = new EncryptionService(process.env.ENCRYPTION_KEY);

/**
 * POST /api/security/simulate-breach - Fetch data for simulation
 */
router.post('/simulate-breach', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const userId = req.user.userId;

        // Find the most recent vault item for this user, or create a mock if none exists
        let item = db.prepare(
            'SELECT * FROM vault_items WHERE user_id = ? ORDER BY created_at DESC LIMIT 1'
        ).get(userId);

        if (!item) {
            // Create a mock item so simulation always works
            const mockData = {
                ssn: '987-65-4321',
                passportNumber: 'N4859204A',
                medicalCondition: 'Type 1 Diabetes',
                bloodType: 'O-Negative'
            };
            const mockDataStr = JSON.stringify(mockData);
            const encrypted = encryption.encrypt(mockDataStr, userId);
            const dataHash = encryption.hash(mockDataStr);
            const itemId = uuidv4();

            db.prepare(`
                INSERT INTO vault_items (id, user_id, category, label, encrypted_data, iv, auth_tag, salt, data_hash)
                VALUES (?, ?, 'medical', 'Exhibition Mock Records', ?, ?, ?, ?, ?)
            `).run(itemId, userId, encrypted.encrypted, encrypted.iv, encrypted.authTag, encrypted.salt, dataHash);

            // Re-fetch
            item = db.prepare('SELECT * FROM vault_items WHERE id = ?').get(itemId);
        }

        // Decrypt the item
        const decrypted = encryption.decrypt({
            encrypted: item.encrypted_data,
            iv: item.iv,
            authTag: item.auth_tag,
            salt: item.salt
        }, userId);

        let parsedData;
        try {
            parsedData = JSON.parse(decrypted);
        } catch {
            parsedData = decrypted;
        }

        // Add an audit log entry for the simulated attack (warning status)
        db.prepare(`
            INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details, ip_address, status)
            VALUES (?, ?, 'SECURITY_BREACH_SIMULATION', 'vault', ?, ?, ?, 'warning')
        `).run(uuidv4(), userId, item.id, JSON.stringify({ label: item.label, category: item.category }), req.ip);

        // Send push notification to user (we will broadcast it via SSE!)
        if (global.broadcastNotification) {
            global.broadcastNotification(userId, {
                type: 'SECURITY_ALERT',
                title: '⚠️ Unauthorized Access Blocked',
                message: `An unauthorized data breach attempt was simulated on item: "${item.label}". The encrypted data remained safe.`,
                timestamp: new Date().toISOString()
            });
        }

        res.json({
            success: true,
            label: item.label,
            category: item.category,
            encrypted: {
                data: item.encrypted_data,
                iv: item.iv,
                authTag: item.auth_tag,
                salt: item.salt,
                algorithm: 'AES-256-GCM',
                keyDerivation: 'PBKDF2'
            },
            decrypted: parsedData
        });
    } catch (err) {
        console.error('Breach simulation error:', err);
        res.status(500).json({ error: 'Simulation failed' });
    }
});

module.exports = router;

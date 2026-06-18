/**
 * Audit Routes - Access and activity logging
 */
const express = require('express');
const { getDb } = require('../services/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/audit - Get audit logs
 */
router.get('/', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const { action, page = 1, limit = 50 } = req.query;
        const offset = (page - 1) * limit;

        let query = `
      SELECT al.*, a.name as app_name
      FROM audit_logs al
      LEFT JOIN applications a ON al.app_id = a.id
      WHERE al.user_id = ?
    `;
        const params = [req.user.userId];

        if (action) {
            query += ' AND al.action = ?';
            params.push(action);
        }

        // Get total count
        const countQuery = query.replace('SELECT al.*, a.name as app_name', 'SELECT COUNT(*) as total');
        const total = db.prepare(countQuery).get(...params).total;

        query += ' ORDER BY al.created_at DESC LIMIT ? OFFSET ?';
        params.push(parseInt(limit), parseInt(offset));

        const logs = db.prepare(query).all(...params);

        // Parse details JSON
        const parsed = logs.map(log => ({
            ...log,
            details: log.details ? JSON.parse(log.details) : null
        }));

        res.json({
            logs: parsed,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (err) {
        console.error('Audit list error:', err);
        res.status(500).json({ error: 'Failed to retrieve audit logs' });
    }
});

/**
 * GET /api/audit/stats - Get audit statistics
 */
router.get('/stats', authMiddleware, (req, res) => {
    try {
        const db = getDb();

        const actionCounts = db.prepare(
            'SELECT action, COUNT(*) as count FROM audit_logs WHERE user_id = ? GROUP BY action ORDER BY count DESC'
        ).all(req.user.userId);

        const recentActivity = db.prepare(
            `SELECT DATE(created_at) as date, COUNT(*) as count
       FROM audit_logs WHERE user_id = ?
       GROUP BY DATE(created_at)
       ORDER BY date DESC LIMIT 30`
        ).all(req.user.userId);

        const totalLogs = db.prepare(
            'SELECT COUNT(*) as total FROM audit_logs WHERE user_id = ?'
        ).get(req.user.userId);

        const appActivity = db.prepare(
            `SELECT a.name as app_name, COUNT(*) as access_count
       FROM audit_logs al
       JOIN applications a ON al.app_id = a.id
       WHERE al.user_id = ? AND al.action = 'DATA_ACCESS'
       GROUP BY al.app_id
       ORDER BY access_count DESC`
        ).all(req.user.userId);

        res.json({
            totalLogs: totalLogs.total,
            actionBreakdown: actionCounts,
            dailyActivity: recentActivity,
            appAccessCounts: appActivity
        });
    } catch (err) {
        console.error('Audit stats error:', err);
        res.status(500).json({ error: 'Failed to retrieve audit stats' });
    }
});

/**
 * GET /api/audit/actions - Get available action types
 */
router.get('/actions', authMiddleware, (req, res) => {
    res.json({
        actions: [
            'USER_REGISTER', 'USER_LOGIN',
            'VAULT_STORE', 'VAULT_ACCESS', 'VAULT_UPDATE', 'VAULT_DELETE',
            'APP_REGISTER',
            'PERMISSION_REQUEST', 'PERMISSION_APPROVE', 'PERMISSION_REJECT', 'PERMISSION_REVOKE',
            'DATA_ACCESS'
        ]
    });
});

module.exports = router;

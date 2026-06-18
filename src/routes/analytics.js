/**
 * Analytics Routes - Dashboard charts and stats aggregation
 */
const express = require('express');
const { getDb } = require('../services/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/analytics/stats - Aggregated analytics for dashboard charts
 */
router.get('/stats', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const userId = req.user.userId;

        // 1. Data access over time (last 7 days)
        const accessTimeline = db.prepare(`
            SELECT DATE(created_at) as date, COUNT(*) as count
            FROM audit_logs
            WHERE user_id = ? AND created_at >= datetime('now', '-7 days')
            GROUP BY DATE(created_at)
            ORDER BY date ASC
        `).all(userId);

        // Fill in missing days with zero counts
        const timeline = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dateStr = d.toISOString().split('T')[0];
            const found = accessTimeline.find(a => a.date === dateStr);
            timeline.push({
                date: dateStr,
                label: d.toLocaleDateString('en-US', { weekday: 'short' }),
                count: found ? found.count : 0
            });
        }

        // 2. Permission status distribution (for pie/doughnut chart)
        const permissionStats = db.prepare(`
            SELECT status, COUNT(*) as count
            FROM permissions
            WHERE user_id = ?
            GROUP BY status
        `).all(userId);

        // 3. Vault items by category (for bar chart)
        const categoryStats = db.prepare(`
            SELECT category, COUNT(*) as count
            FROM vault_items
            WHERE user_id = ?
            GROUP BY category
            ORDER BY count DESC
        `).all(userId);

        // 4. Summary numbers
        const totalApps = db.prepare(
            'SELECT COUNT(*) as count FROM applications WHERE owner_id = ?'
        ).get(userId);

        const totalVaultItems = db.prepare(
            'SELECT COUNT(*) as count FROM vault_items WHERE user_id = ?'
        ).get(userId);

        const totalAuditEvents = db.prepare(
            'SELECT COUNT(*) as count FROM audit_logs WHERE user_id = ?'
        ).get(userId);

        const dataAccessCount = db.prepare(
            "SELECT COUNT(*) as count FROM audit_logs WHERE user_id = ? AND action = 'DATA_ACCESS'"
        ).get(userId);

        // 5. Action breakdown for radar/polar chart
        const actionBreakdown = db.prepare(`
            SELECT action, COUNT(*) as count
            FROM audit_logs
            WHERE user_id = ?
            GROUP BY action
            ORDER BY count DESC
            LIMIT 8
        `).all(userId);

        res.json({
            timeline,
            permissionStats,
            categoryStats,
            actionBreakdown,
            summary: {
                totalApps: totalApps ? totalApps.count : 0,
                totalVaultItems: totalVaultItems ? totalVaultItems.count : 0,
                totalAuditEvents: totalAuditEvents ? totalAuditEvents.count : 0,
                dataAccessCount: dataAccessCount ? dataAccessCount.count : 0
            }
        });
    } catch (err) {
        console.error('Analytics stats error:', err);
        res.status(500).json({ error: 'Failed to retrieve analytics' });
    }
});

module.exports = router;

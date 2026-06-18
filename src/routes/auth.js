/**
 * Authentication Routes - Register, Login, Profile
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../services/database');
const { getBlockchain } = require('../services/blockchain');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/auth/register
 */
router.post('/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({ error: 'Username, email, and password are required' });
        }

        if (password.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters' });
        }

        const db = getDb();

        // Check if user exists
        const existing = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(username, email);
        if (existing) {
            return res.status(409).json({ error: 'Username or email already exists' });
        }

        const userId = uuidv4();
        const passwordHash = await bcrypt.hash(password, 12);

        // Deploy smart contract for the user
        const blockchain = getBlockchain();
        const contract = await blockchain.deployContract(userId);

        // Create user
        db.prepare(
            'INSERT INTO users (id, username, email, password_hash, contract_id) VALUES (?, ?, ?, ?, ?)'
        ).run(userId, username, email, passwordHash, contract.contractId);

        // Log the registration
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, action, resource_type, details, ip_address) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), userId, 'USER_REGISTER', 'user', JSON.stringify({ username, email }), req.ip);

        const token = jwt.sign(
            { userId, username, email, contractId: contract.contractId },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN }
        );

        res.status(201).json({
            message: 'Registration successful',
            user: { id: userId, username, email, contractId: contract.contractId },
            token
        });
    } catch (err) {
        console.error('Registration error:', err);
        res.status(500).json({ error: 'Registration failed' });
    }
});

/**
 * POST /api/auth/login
 */
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password are required' });
        }

        const db = getDb();
        const user = db.prepare('SELECT * FROM users WHERE username = ? OR email = ?').get(username, username);

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const isValid = await bcrypt.compare(password, user.password_hash);
        if (!isValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Update last login
        db.prepare('UPDATE users SET last_login = datetime("now") WHERE id = ?').run(user.id);

        // Audit log
        db.prepare(
            'INSERT INTO audit_logs (id, user_id, action, resource_type, details, ip_address) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), user.id, 'USER_LOGIN', 'user', JSON.stringify({ username: user.username }), req.ip);

        const token = jwt.sign(
            { userId: user.id, username: user.username, email: user.email, contractId: user.contract_id },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN }
        );

        res.json({
            message: 'Login successful',
            user: { id: user.id, username: user.username, email: user.email, contractId: user.contract_id },
            token
        });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'Login failed' });
    }
});

/**
 * GET /api/auth/profile
 */
router.get('/profile', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const user = db.prepare('SELECT id, username, email, contract_id, created_at, last_login FROM users WHERE id = ?').get(req.user.userId);

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Get vault stats
        const vaultStats = db.prepare(
            'SELECT category, COUNT(*) as count FROM vault_items WHERE user_id = ? GROUP BY category'
        ).all(req.user.userId);

        const permissionStats = db.prepare(
            'SELECT status, COUNT(*) as count FROM permissions WHERE user_id = ? GROUP BY status'
        ).all(req.user.userId);

        const appCount = db.prepare(
            'SELECT COUNT(*) as count FROM applications WHERE owner_id = ?'
        ).get(req.user.userId);

        res.json({
            user,
            stats: {
                vault: vaultStats,
                permissions: permissionStats,
                applications: appCount.count
            }
        });
    } catch (err) {
        console.error('Profile error:', err);
        res.status(500).json({ error: 'Failed to load profile' });
    }
});

module.exports = router;

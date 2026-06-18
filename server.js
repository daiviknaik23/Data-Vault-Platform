/**
 * Personal Data Ownership Platform - Main Server
 * 
 * Blockchain Tools: Ganache (local Ethereum) + ethers.js + Solidity (solc compiler)
 * Encryption: AES-256-GCM with PBKDF2 key derivation
 * Backend: Express.js + SQLite (sql.js)
 */
require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const path = require('path');
const jwt = require('jsonwebtoken');
const { initDatabase, getDb } = require('./src/services/database');
const { getBlockchain } = require('./src/services/blockchain');

async function startServer() {
    const app = express();
    const PORT = process.env.PORT || 3000;

    // Security middleware
    app.use(helmet({ contentSecurityPolicy: false }));
    app.use(cors());
    app.use(express.json({ limit: '10mb' }));

    // Rate limiting
    const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 200 });
    app.use('/api/', limiter);

    const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
    app.use('/api/auth/login', authLimiter);
    app.use('/api/auth/register', authLimiter);

    // Static files
    app.use(express.static(path.join(__dirname, 'public')));

    // Initialize database (async for sql.js)
    const dbPath = process.env.DB_PATH || './data/vault.db';
    await initDatabase(dbPath);
    console.log('  Database initialized');

    // Initialize Ethereum blockchain (Ganache + Solidity + ethers.js)
    const blockchain = getBlockchain();
    const ethPort = parseInt(process.env.ETH_PORT) || 8545;
    const initResult = await blockchain.initialize(ethPort);
    console.log('  Ethereum blockchain started:');
    console.log(`    Network:  ${initResult.network} (Chain ID: ${initResult.chainId})`);
    console.log(`    RPC Port: ${initResult.port}`);
    console.log(`    Accounts: ${initResult.accounts}`);
    console.log(`    Compiler: ${initResult.compiler}`);
    console.log(`    Library:  ${initResult.framework}`);

    // API Routes
    app.use('/api/auth', require('./src/routes/auth'));
    app.use('/api/vault', require('./src/routes/vault'));
    app.use('/api/permissions', require('./src/routes/permissions'));
    app.use('/api/audit', require('./src/routes/audit'));
    app.use('/api/blockchain', require('./src/routes/blockchain'));
    app.use('/api/analytics', require('./src/routes/analytics'));
    app.use('/api/security', require('./src/routes/security'));

    // SSE notification system
    const sseClients = new Map(); // userId -> Set(res)
    
    global.broadcastNotification = function(userId, data) {
        const clients = sseClients.get(userId);
        if (clients && clients.size > 0) {
            const payload = `data: ${JSON.stringify(data)}\n\n`;
            clients.forEach(res => {
                try {
                    res.write(payload);
                } catch (e) {
                    console.error('Error writing to client:', e);
                }
            });
        }
    };

    // SSE Stream endpoint
    app.get('/api/notifications/stream', (req, res) => {
        const token = req.query.token;
        if (!token) {
            return res.status(401).json({ error: 'Token is required' });
        }
        
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const userId = decoded.userId;
            
            res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive'
            });
            res.write('\n'); // Init connection
            
            // Keep alive
            const keepAlive = setInterval(() => {
                res.write(': keep-alive\n\n');
            }, 30000);
            
            if (!sseClients.has(userId)) {
                sseClients.set(userId, new Set());
            }
            sseClients.get(userId).add(res);
            
            // Welcome message
            res.write(`data: ${JSON.stringify({ type: 'WELCOME', message: 'Notification stream connected' })}\n\n`);
            
            req.on('close', () => {
                clearInterval(keepAlive);
                const userResSet = sseClients.get(userId);
                if (userResSet) {
                    userResSet.delete(res);
                    if (userResSet.size === 0) {
                        sseClients.delete(userId);
                    }
                }
            });
        } catch (err) {
            console.error('SSE connection error:', err);
            return res.status(401).json({ error: 'Invalid or expired token' });
        }
    });

    // GET /api/notifications - Get last 20 audit logs as notifications
    app.get('/api/notifications', require('./src/middleware/auth').authMiddleware, (req, res) => {
        try {
            const db = getDb();
            const userId = req.user.userId;
            const notifications = db.prepare(`
                SELECT a.*, ap.name as app_name
                FROM audit_logs a
                LEFT JOIN applications ap ON a.app_id = ap.id
                WHERE a.user_id = ?
                ORDER BY a.created_at DESC
                LIMIT 20
            `).all(userId);
            res.json({ success: true, notifications });
        } catch (err) {
            console.error('Get notifications error:', err);
            res.status(500).json({ error: 'Failed to retrieve notifications' });
        }
    });

    // Health check
    app.get('/api/health', async (req, res) => {
        const bcStats = await blockchain.getStats();
        res.json({
            status: 'healthy',
            uptime: process.uptime(),
            blockchain: {
                network: bcStats.network,
                blocks: bcStats.totalBlocks,
                tools: bcStats.tools,
                valid: bcStats.chainValid
            },
            timestamp: new Date().toISOString()
        });
    });

    // SPA fallback
    app.get('*', (req, res) => {
        res.sendFile(path.join(__dirname, 'public', 'index.html'));
    });

    // Error handler
    app.use((err, req, res, next) => {
        console.error('Unhandled error:', err);
        res.status(500).json({ error: 'Internal server error' });
    });

    app.listen(PORT, () => {
        console.log(`
  ============================================================
      Personal Data Ownership Platform
      Web UI:     http://localhost:${PORT}
      Ethereum:   http://localhost:${ethPort} (Ganache JSON-RPC)
      Status:     SECURE
  
      Blockchain Tools:
        - Ganache     (Local Ethereum Network)
        - Solidity    (Smart Contract Language)
        - solc        (Solidity Compiler)
        - ethers.js   (Ethereum JavaScript Library)
        - MetaMask    (Browser Wallet Integration)
  ============================================================
    `);
    });
}

startServer().catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
});

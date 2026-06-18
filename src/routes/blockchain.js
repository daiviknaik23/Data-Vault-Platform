/**
 * Blockchain Explorer Routes - View Ethereum blocks, transactions, and smart contracts
 */
const express = require('express');
const { getBlockchain } = require('../services/blockchain');
const { authMiddleware, optionalAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/blockchain/stats - Get Ethereum blockchain statistics
 */
router.get('/stats', optionalAuth, async (req, res) => {
    try {
        const blockchain = getBlockchain();
        const stats = await blockchain.getStats();
        res.json(stats);
    } catch (err) {
        console.error('Blockchain stats error:', err);
        res.status(500).json({ error: 'Failed to get blockchain stats' });
    }
});

/**
 * GET /api/blockchain/blocks - Get recent Ethereum blocks
 */
router.get('/blocks', optionalAuth, async (req, res) => {
    try {
        const blockchain = getBlockchain();
        const count = parseInt(req.query.count) || 10;
        const blocks = await blockchain.getRecentBlocks(count);
        res.json({ blocks });
    } catch (err) {
        console.error('Blockchain blocks error:', err);
        res.status(500).json({ error: 'Failed to get blocks' });
    }
});

/**
 * GET /api/blockchain/validate - Validate Ethereum chain integrity
 */
router.get('/validate', authMiddleware, async (req, res) => {
    try {
        const blockchain = getBlockchain();
        const result = await blockchain.isChainValid();
        res.json(result);
    } catch (err) {
        console.error('Chain validation error:', err);
        res.status(500).json({ error: 'Chain validation failed' });
    }
});

/**
 * GET /api/blockchain/contract/:id - Get smart contract state
 */
router.get('/contract/:id', authMiddleware, (req, res) => {
    try {
        const blockchain = getBlockchain();
        const state = blockchain.getContractState(req.params.id, req.user.userId);

        if (!state) {
            return res.status(404).json({ error: 'Contract not found' });
        }

        // Only owner can view contract details
        if (state.owner !== req.user.userId) {
            return res.status(403).json({ error: 'Access denied' });
        }

        res.json({ contract: state });
    } catch (err) {
        console.error('Contract state error:', err);
        res.status(500).json({ error: 'Failed to get contract state' });
    }
});

/**
 * GET /api/blockchain/transactions - Get user's Ethereum transactions
 */
router.get('/transactions', authMiddleware, (req, res) => {
    try {
        const blockchain = getBlockchain();
        const transactions = blockchain.getUserTransactions(req.user.userId);
        res.json({ transactions });
    } catch (err) {
        console.error('Transactions error:', err);
        res.status(500).json({ error: 'Failed to get transactions' });
    }
});

/**
 * GET /api/blockchain/dev-accounts - Get Ganache accounts with private keys (DEV ONLY)
 * Use these private keys to import accounts into MetaMask
 */
router.get('/dev-accounts', (req, res) => {
    if (process.env.NODE_ENV === 'production') {
        return res.status(403).json({ error: 'Not available in production' });
    }

    try {
        const blockchain = getBlockchain();
        const accounts = blockchain.getDevAccounts(5);
        res.json({
            message: 'Copy any private key below and import it into MetaMask',
            network: { name: 'Ganache Local', rpcUrl: 'http://127.0.0.1:8545', chainId: 1337 },
            accounts
        });
    } catch (err) {
        console.error('Dev accounts error:', err);
        res.status(500).json({ error: 'Failed to get dev accounts' });
    }
});

module.exports = router;

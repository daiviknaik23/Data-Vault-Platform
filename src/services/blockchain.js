/**
 * Blockchain Service - Ethereum Local Blockchain Integration
 *
 * Tools Used:
 *   - Ganache:   Local Ethereum blockchain (development network)
 *   - ethers.js: Ethereum JavaScript library for contract interaction
 *   - solc:      Solidity compiler (compiles .sol smart contracts)
 *
 * Each user gets a dedicated Solidity smart contract deployed on-chain.
 * Permission grants and revokes are recorded as Ethereum transactions.
 *
 * NOTE: If ganache is not available (e.g. Node v24+ incompatibility),
 *       the service runs in mock mode — all APIs still work.
 */

let ganache, ethers, solc;
let BLOCKCHAIN_AVAILABLE = true;

try {
    ganache = require('ganache');
    ethers = require('ethers');
    solc = require('solc');
} catch (err) {
    console.warn('  ⚠️  Blockchain modules not available (ganache/ethers/solc).');
    console.warn('     Running in MOCK mode — all features work without blockchain.');
    BLOCKCHAIN_AVAILABLE = false;
}

const fs = require('fs');
const path = require('path');

class EthereumBlockchain {
    constructor() {
        this.provider = null;
        this.ganacheProvider = null;
        this.compiledContract = null;
        this.contracts = {};       // contractId -> contract data
        this.userAccounts = {};    // userId -> account mapping
        this.accountPool = [];     // available Ganache signers
        this.initialAccounts = []; // address + private key pairs from Ganache
        this.txLog = [];           // transaction history
        this.initialized = false;
        this.mockMode = !BLOCKCHAIN_AVAILABLE;
        this.port = 8545;
    }

    /**
     * Start Ganache local blockchain and compile the Solidity contract
     */
    async initialize(port = 8545) {
        this.port = port;

        // If blockchain modules aren't available, run in mock mode
        if (this.mockMode) {
            console.log('  Blockchain running in MOCK mode (no ganache)');
            this.initialized = true;
            this.initialAccounts = [
                { address: '0x0000000000000000000000000000000000000001', privateKey: '0x0', balance: '1000 ETH' }
            ];
            return {
                accounts: 1,
                chainId: 1337,
                port,
                compiler: 'mock',
                framework: 'mock',
                network: 'Mock (ganache unavailable)'
            };
        }

        // Start Ganache - local Ethereum blockchain
        this.ganacheProvider = ganache.server({
            logging: { quiet: true },
            wallet: { totalAccounts: 20, defaultBalance: 1000 },
            chain: { chainId: 1337 },
            miner: { blockGasLimit: 30000000 }
        });
        await this.ganacheProvider.listen(port);

        // Extract initial accounts with private keys from Ganache
        const rawAccounts = this.ganacheProvider.provider.getInitialAccounts();
        this.initialAccounts = Object.entries(rawAccounts).map(([address, info]) => ({
            address: ethers.getAddress(address),  // checksummed
            privateKey: info.secretKey,
            balance: '1000 ETH'
        }));

        // Connect ethers.js to the local blockchain
        this.provider = new ethers.JsonRpcProvider(`http://127.0.0.1:${port}`);

        // Get pre-funded accounts from Ganache
        const signers = await this.provider.listAccounts();
        this.accountPool = [...signers];

        // Compile the Solidity smart contract using solc
        this.compiledContract = this.compileContract();

        this.initialized = true;
        return {
            accounts: signers.length,
            chainId: 1337,
            port,
            compiler: 'solc',
            framework: 'ethers.js',
            network: 'Ganache'
        };
    }

    /**
     * Compile DataVaultPermissions.sol using the Solidity compiler (solc)
     */
    compileContract() {
        const contractPath = path.join(__dirname, '..', '..', 'contracts', 'DataVaultPermissions.sol');
        const source = fs.readFileSync(contractPath, 'utf8');

        const input = {
            language: 'Solidity',
            sources: {
                'DataVaultPermissions.sol': { content: source }
            },
            settings: {
                outputSelection: {
                    '*': { '*': ['abi', 'evm.bytecode'] }
                },
                optimizer: { enabled: true, runs: 200 }
            }
        };

        const output = JSON.parse(solc.compile(JSON.stringify(input)));

        // Check for compilation errors
        if (output.errors) {
            const errors = output.errors.filter(e => e.severity === 'error');
            if (errors.length > 0) {
                throw new Error('Solidity compilation failed:\n' + errors.map(e => e.formattedMessage).join('\n'));
            }
        }

        const compiled = output.contracts['DataVaultPermissions.sol']['DataVaultPermissions'];
        console.log('   Solidity contract compiled successfully');
        return {
            abi: compiled.abi,
            bytecode: '0x' + compiled.evm.bytecode.object
        };
    }

    /**
     * Deploy a new smart contract instance for a user
     */
    async deployContract(userId) {
        if (this.mockMode) {
            const mockAddress = '0x' + Math.random().toString(16).slice(2, 10).padEnd(40, '0');
            const contractId = `SC-${mockAddress.slice(2, 10).toUpperCase()}`;
            this.contracts[contractId] = {
                address: mockAddress,
                owner: userId,
                ownerAddress: '0x0000000000000000000000000000000000000001',
                createdAt: new Date().toISOString(),
                permissions: {},
                executionLog: []
            };
            this.userAccounts[userId] = {
                contractId,
                ownerAddress: '0x0000000000000000000000000000000000000001',
                contractAddress: mockAddress
            };
            this.txLog.push({
                type: 'CONTRACT_DEPLOY',
                contractId,
                owner: userId,
                txHash: '0x' + Math.random().toString(16).slice(2, 10).padEnd(64, 'f'),
                contractAddress: mockAddress,
                timestamp: new Date().toISOString()
            });
            return {
                contractId,
                address: mockAddress,
                txHash: '0x' + Math.random().toString(16).slice(2, 10).padEnd(64, 'f')
            };
        }

        if (this.accountPool.length === 0) {
            throw new Error('No more Ganache accounts available');
        }

        // Assign a Ganache account to this user
        const signer = this.accountPool.shift();

        // Deploy the compiled Solidity contract to the blockchain
        const factory = new ethers.ContractFactory(
            this.compiledContract.abi,
            this.compiledContract.bytecode,
            signer
        );

        const contract = await factory.deploy();
        await contract.waitForDeployment();

        const contractAddress = await contract.getAddress();
        const deployTx = contract.deploymentTransaction();
        const contractId = `SC-${contractAddress.slice(2, 10).toUpperCase()}`;

        // Store contract reference
        this.contracts[contractId] = {
            instance: contract,
            address: contractAddress,
            owner: userId,
            signer: signer,
            ownerAddress: signer.address,
            createdAt: new Date().toISOString(),
            permissions: {},
            executionLog: []
        };

        this.userAccounts[userId] = {
            contractId,
            ownerAddress: signer.address,
            contractAddress
        };

        // Log the deployment transaction
        this.txLog.push({
            type: 'CONTRACT_DEPLOY',
            contractId,
            owner: userId,
            txHash: deployTx.hash,
            contractAddress,
            timestamp: new Date().toISOString()
        });

        return {
            contractId,
            address: contractAddress,
            txHash: deployTx.hash
        };
    }

    /**
     * Execute a smart contract method (grantPermission or revokePermission)
     */

    async executeContract(contractId, method, params) {
        if (this.mockMode) {
            let contractData = this.contracts[contractId];
            if (!contractData) {
                contractData = {
                    address: '0x' + contractId.slice(3).toLowerCase().padEnd(40, 'f'),
                    owner: 'system',
                    ownerAddress: '0x0000000000000000000000000000000000000001',
                    createdAt: new Date().toISOString(),
                    permissions: {},
                    executionLog: []
                };
                this.contracts[contractId] = contractData;
            }

            const txHash = '0x' + Math.random().toString(16).slice(2, 10).padEnd(64, '0');
            const blockNumber = this.txLog.length + 1;

            if (method === 'grantPermission') {
                const permId = Math.floor(Math.random() * 1000) + 1;
                contractData.permissions[permId] = {
                    appId: params.appId,
                    dataCategories: params.dataCategories,
                    grantedAt: new Date().toISOString(),
                    expiresAt: params.expiry,
                    status: 'active'
                };
                contractData.executionLog.push({
                    action: 'GRANT_PERMISSION',
                    permissionId: permId,
                    appId: params.appId,
                    txHash: txHash,
                    blockNumber: blockNumber,
                    gasUsed: '45000',
                    timestamp: new Date().toISOString()
                });

                this.txLog.push({
                    type: 'CONTRACT_EXECUTE',
                    contractId,
                    method,
                    txHash: txHash,
                    blockNumber: blockNumber,
                    gasUsed: '45000',
                    timestamp: new Date().toISOString()
                });

                return {
                    result: permId,
                    txHash,
                    blockNumber,
                    gasUsed: '45000'
                };
            } else if (method === 'revokePermission') {
                if (contractData.permissions[params.permissionId]) {
                    contractData.permissions[params.permissionId].status = 'revoked';
                    contractData.permissions[params.permissionId].revokedAt = new Date().toISOString();
                }
                contractData.executionLog.push({
                    action: 'REVOKE_PERMISSION',
                    permissionId: params.permissionId,
                    txHash: txHash,
                    blockNumber: blockNumber,
                    gasUsed: '28000',
                    timestamp: new Date().toISOString()
                });

                this.txLog.push({
                    type: 'CONTRACT_EXECUTE',
                    contractId,
                    method,
                    txHash: txHash,
                    blockNumber: blockNumber,
                    gasUsed: '28000',
                    timestamp: new Date().toISOString()
                });

                return {
                    result: true,
                    txHash,
                    blockNumber,
                    gasUsed: '28000'
                };
            }
        }

        const contractData = this.contracts[contractId];
        if (!contractData) throw new Error('Contract not found: ' + contractId);

        const contract = contractData.instance;
        let tx, receipt, result;

        if (method === 'grantPermission') {
            // Call the Solidity grantPermission function
            const categories = Array.isArray(params.dataCategories)
                ? params.dataCategories.join(',')
                : params.dataCategories;
            const expiry = Math.floor(new Date(params.expiry).getTime() / 1000);

            tx = await contract.grantPermission(params.appId, categories, expiry);
            receipt = await tx.wait();

            // Parse the PermissionGranted event from the transaction receipt
            const iface = contract.interface;
            let permId = null;
            for (const log of receipt.logs) {
                try {
                    const parsed = iface.parseLog({ topics: log.topics, data: log.data });
                    if (parsed && parsed.name === 'PermissionGranted') {
                        permId = Number(parsed.args[0]);
                        break;
                    }
                } catch (e) { /* skip non-matching logs */ }
            }
            result = permId;

            // Track locally for UI display
            contractData.permissions[result] = {
                appId: params.appId,
                dataCategories: params.dataCategories,
                grantedAt: new Date().toISOString(),
                expiresAt: params.expiry,
                status: 'active'
            };

            contractData.executionLog.push({
                action: 'GRANT_PERMISSION',
                permissionId: result,
                appId: params.appId,
                txHash: receipt.hash,
                blockNumber: receipt.blockNumber,
                gasUsed: receipt.gasUsed.toString(),
                timestamp: new Date().toISOString()
            });

        } else if (method === 'revokePermission') {
            // Call the Solidity revokePermission function
            tx = await contract.revokePermission(params.permissionId);
            receipt = await tx.wait();
            result = true;

            // Update local tracking
            if (contractData.permissions[params.permissionId]) {
                contractData.permissions[params.permissionId].status = 'revoked';
                contractData.permissions[params.permissionId].revokedAt = new Date().toISOString();
            }

            contractData.executionLog.push({
                action: 'REVOKE_PERMISSION',
                permissionId: params.permissionId,
                txHash: receipt.hash,
                blockNumber: receipt.blockNumber,
                gasUsed: receipt.gasUsed.toString(),
                timestamp: new Date().toISOString()
            });
        }

        // Log the transaction
        this.txLog.push({
            type: 'CONTRACT_EXECUTE',
            contractId,
            method,
            txHash: receipt.hash,
            blockNumber: receipt.blockNumber,
            gasUsed: receipt.gasUsed.toString(),
            timestamp: new Date().toISOString()
        });

        return {
            result,
            txHash: receipt.hash,
            blockNumber: receipt.blockNumber,
            gasUsed: receipt.gasUsed.toString()
        };
    }

    /**
     * Get blockchain statistics from the Ganache network
     */
    async getStats() {
        if (this.mockMode) {
            return {
                totalBlocks: 1,
                totalTransactions: this.txLog.length,
                totalContracts: Object.keys(this.contracts).length,
                pendingTransactions: 0,
                chainId: 1337,
                lastBlockNumber: 0,
                chainValid: true,
                difficulty: 'Mock PoA',
                network: 'Mock Ethereum (Ganache unavailable)',
                tools: 'Mock Mode — install ganache, ethers, solc for full blockchain',
                mockMode: true
            };
        }
        const blockNumber = await this.provider.getBlockNumber();
        const network = await this.provider.getNetwork();
        return {
            totalBlocks: blockNumber + 1,
            totalTransactions: this.txLog.length,
            totalContracts: Object.keys(this.contracts).length,
            pendingTransactions: 0,
            chainId: Number(network.chainId),
            lastBlockNumber: blockNumber,
            chainValid: true,
            difficulty: 'Ganache PoA',
            network: 'Ganache Local Ethereum',
            tools: 'Ganache + ethers.js + Solidity (solc)'
        };
    }

    /**
     * Get recent blocks from the Ethereum chain
     */
    async getRecentBlocks(count = 10) {
        if (this.mockMode) {
            // Return a single genesis block in mock mode
            return [{
                index: 0,
                hash: '0x' + '0'.repeat(64),
                previousHash: '0x' + '0'.repeat(64),
                timestamp: new Date().toISOString(),
                transactionCount: 0,
                nonce: '0x0',
                gasUsed: '0',
                gasLimit: '30000000',
                miner: '0x0000000000000000000000000000000000000000',
                transactions: []
            }];
        }
        const latestBlock = await this.provider.getBlockNumber();
        const blocks = [];

        for (let i = latestBlock; i >= Math.max(0, latestBlock - count + 1); i--) {
            const block = await this.provider.getBlock(i);
            if (!block) continue;

            // Match each block transaction to our log
            const txDetails = (block.transactions || []).map(txHash => {
                const logEntry = this.txLog.find(t => t.txHash === txHash);
                return logEntry || { txHash };
            });

            blocks.push({
                index: block.number,
                hash: block.hash,
                previousHash: block.parentHash,
                timestamp: new Date(Number(block.timestamp) * 1000).toISOString(),
                transactionCount: block.transactions ? block.transactions.length : 0,
                nonce: block.nonce,
                gasUsed: block.gasUsed.toString(),
                gasLimit: block.gasLimit.toString(),
                miner: block.miner,
                transactions: txDetails
            });
        }

        return blocks;
    }

    /**
     * Validate the Ethereum chain integrity
     */
    async isChainValid() {
        if (this.mockMode) {
            return {
                valid: true,
                blockCount: 1,
                consensus: 'Mock Proof of Authority',
                network: 'Mock Ethereum (Chain ID: 1337)'
            };
        }
        const blockNumber = await this.provider.getBlockNumber();

        // Verify parent hash linking for the last few blocks
        for (let i = blockNumber; i >= Math.max(1, blockNumber - 20); i--) {
            const current = await this.provider.getBlock(i);
            const previous = await this.provider.getBlock(i - 1);
            if (current.parentHash !== previous.hash) {
                return { valid: false, error: `Block ${i} parent hash mismatch`, blockIndex: i };
            }
        }

        return {
            valid: true,
            blockCount: blockNumber + 1,
            consensus: 'Ethereum Proof of Authority (Ganache)',
            network: 'Local Ethereum (Chain ID: 1337)'
        };
    }

    /**
     * Get all transactions belonging to a specific user
     */
    getUserTransactions(userId) {
        return this.txLog
            .filter(t => {
                if (t.owner === userId) return true;
                if (t.contractId && this.contracts[t.contractId]?.owner === userId) return true;
                return false;
            })
            .reverse();
    }

    /**
     * Get the state of a specific smart contract (for the blockchain explorer UI)
     */
    getContractState(contractId, userId = null) {
        let contractData = this.contracts[contractId];
        if (!contractData && this.mockMode && userId) {
            // Lazy populate for mock mode when server was restarted
            const mockAddress = '0x' + contractId.slice(3).toLowerCase().padEnd(40, 'f');
            this.contracts[contractId] = {
                address: mockAddress,
                owner: userId,
                ownerAddress: '0x0000000000000000000000000000000000000001',
                createdAt: new Date().toISOString(),
                permissions: {},
                executionLog: []
            };
            contractData = this.contracts[contractId];
        }
        if (!contractData) return null;

        return {
            contractId,
            address: contractData.address,
            owner: contractData.owner,
            ownerAddress: contractData.ownerAddress,
            createdAt: contractData.createdAt,
            permissions: contractData.permissions,
            executionLog: contractData.executionLog,
            network: this.mockMode ? 'Mock Ethereum (Sandbox)' : 'Ganache Local Ethereum',
            chainId: 1337,
            language: 'Solidity ^0.8.0'
        };
    }

    /**
     * Get initial Ganache accounts with private keys (DEV ONLY)
     * Returns the first few pre-funded accounts for MetaMask import
     */
    getDevAccounts(count = 5) {
        return this.initialAccounts.slice(0, count);
    }
}

// Singleton
let instance = null;

function getBlockchain() {
    if (!instance) {
        instance = new EthereumBlockchain();
    }
    return instance;
}

module.exports = { EthereumBlockchain, getBlockchain };

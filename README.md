<p align="center">
  <h1 align="center">🔐 DataVault Platform</h1>
  <p align="center">
    <strong>Your Data. Your Keys. Your Rules.</strong>
  </p>
  <p align="center">
    A decentralized personal data ownership platform with military-grade encryption, blockchain-backed consent management, and real-time revocable access control.
  </p>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" />
  <img src="https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white" />
  <img src="https://img.shields.io/badge/Solidity-363636?style=for-the-badge&logo=solidity&logoColor=white" />
  <img src="https://img.shields.io/badge/Ethereum-3C3C3D?style=for-the-badge&logo=ethereum&logoColor=white" />
  <img src="https://img.shields.io/badge/SQLite-07405E?style=for-the-badge&logo=sqlite&logoColor=white" />
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" />
  <img src="https://img.shields.io/badge/MetaMask-E2761B?style=for-the-badge&logo=metamask&logoColor=white" />
</p>

---

## 📌 Problem Statement

In today's digital world, users are forced to surrender personal data (medical records, financial info, addresses) to countless service providers — with **zero control** over how it's stored, who accesses it, or when access should be revoked.

| Problem | Impact |
|---------|--------|
| Centralized data storage | Single-point-of-failure breaches |
| No user consent tracking | Data misuse goes undetected |
| Static API permissions | Users can't revoke access in real-time |
| Server-side encryption | Admins/hackers can read your data |

**DataVault solves all of these.**

---

## 🚀 Features

### 🔒 Zero-Trust Encrypted Vault
- **AES-256-GCM** authenticated encryption — data is encrypted **in the browser** before it ever reaches the server
- **PBKDF2** key derivation with 100,000 iterations and 32-byte random salts
- Server stores only ciphertext — even database admins can't read your data

### ⛓️ Blockchain-Backed Consent
- Solidity smart contracts deployed on a local **Ganache** Ethereum network
- Every permission grant/revoke is recorded as an **immutable on-chain transaction**
- Full **Blockchain Explorer** UI with block inspection, transaction logs, and chain validation

### 🔄 Real-Time Revocable Access
- Revoke any app's access with one click from the DataVault dashboard
- Connected apps **instantly detect revocation** via `visibilitychange` listeners and SSE
- App UI resets automatically — cached data is wiped, access is blocked

### 🦊 MetaMask & Sandbox Wallet
- Connect your MetaMask wallet to interact with the blockchain explorer
- **Simulated Sandbox Wallet** fallback if MetaMask isn't installed — zero config required

### 🛡️ Security Breach Simulator
- Simulate a real-world SQL injection / database leak attack
- Watch the attacker's view (random ciphertext) vs. the owner's view (decrypted data)
- Proves that AES-256-GCM encryption wall cannot be bypassed

### 📊 Complete Audit Trail
- Every action (login, store, access, permission change) is logged with timestamps
- Filterable audit timeline with real-time SSE notifications

### 📄 Encrypted PDF Export
- Export your vault records as a verified, encrypted PDF report

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     USER'S BROWSER                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │  Raw Input   │→ │  AES-256-GCM │→ │  Encrypted Data  │  │
│  │    Data       │  │  Encryption  │  │   (Ciphertext)   │  │
│  └──────────────┘  └──────────────┘  └────────┬─────────┘  │
│         ↑ PBKDF2 Key (never leaves browser)    │            │
└────────────────────────────────────────────────┼────────────┘
                                                 │
                    ┌────────────────────────────┼────────────┐
                    │        DATAVAULT SERVER     │            │
                    │  ┌─────────────────────────▼──────────┐ │
                    │  │   SQLite DB (stores ciphertext     │ │
                    │  │   + IV + AuthTag + Salt only)       │ │
                    │  └────────────────────────────────────┘ │
                    │  ┌────────────────────────────────────┐ │
                    │  │   Permission API ←→ Smart Contract │ │
                    │  └──────────────┬─────────────────────┘ │
                    └─────────────────┼───────────────────────┘
                                      │
              ┌───────────────────────┼───────────────────────┐
              │     ETHEREUM BLOCKCHAIN (Ganache Local)        │
              │  ┌────────────────────▼─────────────────────┐ │
              │  │  DataVaultPermissions.sol                 │ │
              │  │  • grantPermission(appId, categories)     │ │
              │  │  • revokePermission(permissionId)         │ │
              │  │  • Events logged immutably on-chain       │ │
              │  └──────────────────────────────────────────┘ │
              └───────────────────────────────────────────────┘
                                      │
        ┌─────────────────────────────┼─────────────────────────┐
        │              THIRD-PARTY CONSUMERS                     │
        │  ┌──────────────────┐    ┌──────────────────────────┐ │
        │  │  ShopKart India  │    │  MediCare Health Portal  │ │
        │  │  (Port 3001)     │    │  (Port 3002)             │ │
        │  │  E-commerce      │    │  Healthcare dashboard    │ │
        │  └──────────────────┘    └──────────────────────────┘ │
        └───────────────────────────────────────────────────────┘
```

---

## 🔧 Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Backend** | Express.js | REST API server |
| **Database** | SQLite (sql.js) | Encrypted data storage |
| **Encryption** | AES-256-GCM + PBKDF2 | Zero-trust authenticated encryption |
| **Hashing** | SHA-256 | Data integrity verification |
| **Blockchain** | Ganache (Local Ethereum) | Decentralized consent ledger |
| **Smart Contracts** | Solidity ^0.8.0 | On-chain permission management |
| **Compiler** | solc | Solidity compiler |
| **Ethereum Library** | ethers.js | Blockchain interaction |
| **Wallet** | MetaMask + Sandbox Mode | Browser wallet integration |
| **Auth** | JWT (jsonwebtoken) | Stateless authentication |
| **Password Hashing** | bcryptjs (12 rounds) | Secure credential storage |
| **Real-time** | Server-Sent Events (SSE) | Live notification streaming |
| **Frontend** | Vanilla HTML5/CSS3/JS | Premium dark glassmorphism UI |

---

## 📂 Project Structure

```
data-vault-platform/
├── server.js                    # Main DataVault server (Port 3000)
├── start-all.js                 # Unified launcher for all 3 portals
├── package.json
├── .env                         # Environment variables (secrets)
├── .gitignore
│
├── contracts/
│   └── DataVaultPermissions.sol # Solidity smart contract
│
├── src/
│   ├── services/
│   │   ├── blockchain.js        # Ganache + ethers.js + contract management
│   │   ├── database.js          # SQLite initialization and queries
│   │   └── encryption.js        # AES-256-GCM + PBKDF2 encryption service
│   ├── routes/
│   │   ├── auth.js              # Register, login, profile
│   │   ├── vault.js             # Encrypted data CRUD
│   │   ├── permissions.js       # App registration & consent management
│   │   ├── blockchain.js        # Blockchain explorer API
│   │   ├── audit.js             # Audit trail logs
│   │   ├── analytics.js         # Dashboard analytics
│   │   └── security.js          # Breach simulation API
│   └── middleware/
│       └── auth.js              # JWT authentication middleware
│
├── public/                      # DataVault frontend
│   ├── index.html
│   ├── js/app.js                # Core client-side application logic
│   └── css/styles.css           # Premium dark glassmorphism design
│
├── demo-shopkart/               # ShopKart e-commerce demo (Port 3001)
│   ├── server.js
│   └── public/
│
├── demo-healthcare/             # MediCare health portal demo (Port 3002)
│   ├── server.js
│   └── public/
│
└── data/
    └── vault.db                 # SQLite database (auto-generated)
```

---

## ⚡ Quick Start

### Prerequisites
- **Node.js** v18+ installed
- **Git** installed
- (Optional) **MetaMask** browser extension

### Installation

```bash
# Clone the repository
git clone https://github.com/daiviknaik23/Data-Vault-Platform.git
cd Data-Vault-Platform

# Install dependencies
npm install

# Create environment file
cp .env.example .env
# (Or create .env manually — see Environment Variables section below)
```

### Environment Variables
Create a `.env` file in the root directory:
```env
PORT=3000
JWT_SECRET=your-super-secret-jwt-key-change-this
JWT_EXPIRES_IN=24h
ENCRYPTION_KEY=a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2
DB_PATH=./data/vault.db
ETH_PORT=8545
```

### Run All 3 Portals (One Command)

```bash
npm run start:all
```

This starts:
| Portal | URL | Description |
|--------|-----|-------------|
| 🔐 **DataVault** | http://localhost:3000 | Main data vault dashboard |
| 🛒 **ShopKart** | http://localhost:3001 | E-commerce demo portal |
| 🏥 **MediCare** | http://localhost:3002 | Healthcare demo portal |

### Run Individually

```bash
# DataVault only
node server.js

# ShopKart only
cd demo-shopkart && node server.js

# MediCare only
cd demo-healthcare && node server.js
```

---

## 🎯 How to Test

### 1. Register & Store Data
1. Open http://localhost:3000
2. Create an account (smart contract auto-deploys)
3. Go to **Encrypted Vault** → Add items (personal info, medical records, etc.)

### 2. Grant Permission to Third-Party Apps
1. Open **ShopKart** (http://localhost:3001) or **MediCare** (http://localhost:3002)
2. Connect your DataVault credentials
3. Approve the permission request on the DataVault dashboard

### 3. Revoke Access (Real-Time)
1. Go back to **DataVault** → **Permissions** tab
2. Click **Revoke** on any active permission
3. Switch to the MediCare/ShopKart tab — watch it **instantly reset**

### 4. Simulate a Data Breach
1. Go to **Security Center** in DataVault
2. Click **"Simulate Data Breach"**
3. Observe: Attacker sees only ciphertext, Owner sees decrypted data

### 5. Explore the Blockchain
1. Go to **Blockchain Explorer** tab
2. Click **Connect MetaMask** (or use **Simulated Sandbox Wallet**)
3. View blocks, transactions, and smart contract execution logs

---

## 🔐 Security Architecture

```
┌──────────────────────────────────────────────────┐
│              ENCRYPTION PIPELINE                  │
│                                                   │
│  User Password ──→ PBKDF2 (100K iterations)       │
│                        + SHA-512                   │
│                        + 32-byte random salt       │
│                              │                     │
│                              ▼                     │
│                    256-bit Derived Key              │
│                              │                     │
│  Plaintext Data ──→ AES-256-GCM Cipher ──→ Output │
│                        + 16-byte random IV         │
│                        + 16-byte Auth Tag          │
│                                                   │
│  Output = { ciphertext, iv, authTag, salt }       │
│  (All stored as hex strings in SQLite)             │
└──────────────────────────────────────────────────┘
```

| Component | Detail |
|-----------|--------|
| **Encryption Algorithm** | AES-256-GCM (Authenticated Encryption with Associated Data) |
| **Key Derivation** | PBKDF2 with HMAC-SHA-512, 100,000 iterations |
| **IV Length** | 16 bytes (128-bit), randomly generated per record |
| **Auth Tag** | 16 bytes (128-bit), ensures tamper detection |
| **Salt** | 32 bytes, randomly generated per record |
| **Integrity Hash** | SHA-256 for data verification without decryption |
| **Password Storage** | bcryptjs with 12 salt rounds |
| **Token Auth** | JWT with configurable expiry |

---

## 🤝 Contributing
Contributions, issues, and feature requests are welcome! Feel free to open an issue or submit a pull request.

---

## 📄 License
This project is licensed under the **MIT License**.

---

<p align="center">
  <strong>Built with ❤️ for data sovereignty and digital privacy</strong>
</p>

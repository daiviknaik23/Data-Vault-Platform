/**
 * Encryption Service - AES-256-GCM encryption for vault data
 * Provides authenticated encryption with associated data (AEAD)
 */
const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;
const SALT_LENGTH = 32;

class EncryptionService {
  constructor(masterKey) {
    if (!masterKey || masterKey.length < 32) {
      throw new Error('Master encryption key must be at least 32 characters');
    }
    this.masterKey = Buffer.from(masterKey, 'hex').slice(0, KEY_LENGTH);
  }

  /**
   * Derive a user-specific encryption key from the master key and user ID
   */
  deriveKey(userId, salt) {
    return crypto.pbkdf2Sync(
      Buffer.concat([this.masterKey, Buffer.from(userId)]),
      salt,
      100000,
      KEY_LENGTH,
      'sha512'
    );
  }

  /**
   * Encrypt data using AES-256-GCM
   * Returns: { encrypted, iv, authTag, salt } as hex strings
   */
  encrypt(plaintext, userId) {
    const salt = crypto.randomBytes(SALT_LENGTH);
    const key = this.deriveKey(userId, salt);
    const iv = crypto.randomBytes(IV_LENGTH);

    const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH
    });

    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      salt: salt.toString('hex')
    };
  }

  /**
   * Decrypt data using AES-256-GCM
   */
  decrypt(encryptedData, userId) {
    const { encrypted, iv, authTag, salt } = encryptedData;
    const saltBuffer = Buffer.from(salt, 'hex');
    const key = this.deriveKey(userId, saltBuffer);
    const ivBuffer = Buffer.from(iv, 'hex');
    const authTagBuffer = Buffer.from(authTag, 'hex');

    const decipher = crypto.createDecipheriv(ALGORITHM, key, ivBuffer, {
      authTagLength: AUTH_TAG_LENGTH
    });
    decipher.setAuthTag(authTagBuffer);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * Hash data for integrity verification
   */
  hash(data) {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Generate a secure random token
   */
  generateToken(length = 48) {
    return crypto.randomBytes(length).toString('hex');
  }
}

module.exports = EncryptionService;

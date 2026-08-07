import crypto from 'node:crypto';
import { config } from '../config.js';

/**
 * Enkripsi simetris AES-256-GCM untuk cookie yang disimpan.
 *
 * ENCRYPTION_KEY harus berupa string hex 64 karakter (32 bytes acak).
 * Format payload terenkripsi:  iv(hex).authTag(hex).ciphertext(hex)
 * Auth tag GCM menjamin integritas data — payload yang diubah akan gagal didekripsi.
 */

function getKey(): Buffer {
  if (!/^[0-9a-fA-F]{64}$/.test(config.encryptionKey)) {
    throw new Error(
      'ENCRYPTION_KEY tidak valid. Harus 64 karakter hex (32 bytes). ' +
        'Generate: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
    );
  }
  return Buffer.from(config.encryptionKey, 'hex');
}

export function encryptCookieData(plaintext: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [iv.toString('hex'), authTag.toString('hex'), encrypted.toString('hex')].join('.');
}

export function decryptCookieData(payload: string): string {
  const key = getKey();
  const parts = payload.split('.');
  if (parts.length !== 3) throw new Error('Payload terenkripsi rusak');
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

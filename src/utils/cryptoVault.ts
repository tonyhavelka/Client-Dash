// Client-side AES-256-GCM encryption for confidential Lender & Escrow communications

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(passphrase: string, transactionId: string): Promise<CryptoKey> {
  const cleanPass = passphrase.trim();
  if (!cleanPass) {
    throw new Error('Enter a Deal Encryption Passphrase before encrypting or decrypting.');
  }
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(cleanPass),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );
  const salt = encoder.encode(`client-dash-vault-v1:${transactionId}`);
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptVaultMessage(
  plaintext: string,
  passphrase: string,
  transactionId: string,
): Promise<{ cipherTextB64: string; ivB64: string }> {
  const key = await deriveAesKey(passphrase, transactionId);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encryptedBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintext),
  );
  return {
    cipherTextB64: bytesToBase64(new Uint8Array(encryptedBuf)),
    ivB64: bytesToBase64(iv),
  };
}

export async function decryptVaultMessage(
  cipherTextB64: string,
  ivB64: string,
  passphrase: string,
  transactionId: string,
): Promise<string> {
  const key = await deriveAesKey(passphrase, transactionId);
  const iv = base64ToBytes(ivB64);
  const cipherBytes = base64ToBytes(cipherTextB64);
  const plainBuf = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    cipherBytes.buffer as ArrayBuffer,
  );
  return decoder.decode(plainBuf);
}

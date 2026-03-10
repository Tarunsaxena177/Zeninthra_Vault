import CryptoJS from 'crypto-js';

export interface PacketHeader {
  version: string;
  seq: number;
  timestamp: number;
  senderId: string;
}

export interface PacketAuth {
  signature: string;
}

export interface PacketIntegrity {
  hash: string;
}

export interface SecurePacket {
  header: PacketHeader;
  auth: PacketAuth;
  payload: string; // Encrypted Base64
  integrity: PacketIntegrity;
  footer: {
    end: string;
  };
}

export const SHARED_SECRET = 'startup-internship-challenge-secret-2024';

export function createPacket(senderId: string, seq: number, data: string): SecurePacket {
  const timestamp = Date.now();
  
  // 1. Encrypt Payload (AES)
  const encrypted = CryptoJS.AES.encrypt(data, SHARED_SECRET).toString();
  
  // 2. Generate Integrity Hash (SHA-256 of encrypted payload)
  const hash = CryptoJS.SHA256(encrypted).toString();
  
  // 3. Generate Authentication Signature (HMAC of header + hash)
  const headerStr = `${senderId}:${seq}:${timestamp}`;
  const signature = CryptoJS.HmacSHA256(headerStr + hash, SHARED_SECRET).toString();

  return {
    header: {
      version: '1.0',
      seq,
      timestamp,
      senderId,
    },
    auth: {
      signature,
    },
    payload: encrypted,
    integrity: {
      hash,
    },
    footer: {
      end: '0xEND',
    },
  };
}

export function validatePacket(packet: SecurePacket): { isValid: boolean; error?: string; decryptedData?: string } {
  try {
    // 1. Verify Integrity (Hash match)
    const currentHash = CryptoJS.SHA256(packet.payload).toString();
    if (currentHash !== packet.integrity.hash) {
      return { isValid: false, error: 'Integrity Check Failed: Hash mismatch' };
    }

    // 2. Verify Authenticity (Signature match)
    const headerStr = `${packet.header.senderId}:${packet.header.seq}:${packet.header.timestamp}`;
    const expectedSignature = CryptoJS.HmacSHA256(headerStr + packet.integrity.hash, SHARED_SECRET).toString();
    if (expectedSignature !== packet.auth.signature) {
      return { isValid: false, error: 'Authentication Failed: Invalid signature' };
    }

    // 3. Decrypt Payload
    const bytes = CryptoJS.AES.decrypt(packet.payload, SHARED_SECRET);
    const decryptedData = bytes.toString(CryptoJS.enc.Utf8);
    
    if (!decryptedData) {
      return { isValid: false, error: 'Decryption Failed: Invalid key or corrupted data' };
    }

    return { isValid: true, decryptedData };
  } catch (e) {
    return { isValid: false, error: `Processing Error: ${e instanceof Error ? e.message : 'Unknown error'}` };
  }
}

export function corruptPacket(packet: SecurePacket): SecurePacket {
  return {
    ...packet,
    payload: packet.payload + 'corrupted',
  };
}

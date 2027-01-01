// Passphrase-protected portable backups. Keys stay in memory for one operation.
const utf8 = new TextEncoder();
const header = utf8.encode('CATALYST2');
async function derive(pass, salt) {
  const key = await crypto.subtle.importKey(
    'raw',
    utf8.encode(pass),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    key,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function protect(text, pass) {
  if (pass.length < 12) throw Error('Use at least 12 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await derive(pass, salt),
    utf8.encode(text),
  );
  return new Blob([header, salt, iv, encrypted]);
}
export async function unlock(bytes, pass) {
  const b = new Uint8Array(bytes);
  if (!header.every((x, i) => b[i] === x))
    throw Error('Invalid protected backup.');
  try {
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b.slice(25, 37) },
      await derive(pass, b.slice(9, 25)),
      b.slice(37),
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    throw Error('Incorrect passphrase or damaged backup.');
  }
}

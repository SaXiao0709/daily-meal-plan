// Binary fields are unpadded base64url. Only the derived AES key may be remembered.
const privateData = (() => {
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function derive(box, phrase) {
    if (box.kdf !== 'pbkdf2' || !Number.isInteger(box.iter) || box.iter < 310000 ||
        box.iter > 2000000 || bytes(box.salt).length < 16) throw new Error('Unsupported KDF');
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(phrase), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', salt: bytes(box.salt), iterations: box.iter
    }, material, 256);
    return btoa(String.fromCharCode(...new Uint8Array(bits))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  async function open(box, raw, kdf) {
    if (box.v !== 1 || box.alg !== 'AES-GCM' || box.kdf !== kdf || bytes(raw).length !== 32) {
      throw new Error('Unsupported key or data');
    }
    const key = await crypto.subtle.importKey('raw', bytes(raw), 'AES-GCM', false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(box.iv) }, key, bytes(box.ct));
    return JSON.parse(new TextDecoder().decode(plain));
  }
  return { derive, open };
})();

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
  // Prefer fragment links. A query is already visible to the host on first navigation.
  function inboxLink(url) {
    const hash = new URLSearchParams(url.hash.slice(1).replace(/\+/g, '%2B'));
    const query = new URLSearchParams(url.search.slice(1).replace(/\+/g, '%2B'));
    const key = hash.get('k') ?? query.get('k');
    let sync = '';
    try {
      const channel = new URL(hash.get('sync') || query.get('sync'));
      if (channel.protocol === 'https:' && !channel.username && !channel.password) sync = channel.href;
    } catch {}
    for (const [part, params] of [['hash', hash], ['search', query]]) {
      if (!params.has('k') && !params.has('sync')) continue;
      params.delete('k');
      params.delete('sync');
      url[part] = params.toString();
    }
    return { key, sync };
  }
  function parsePaste(text) {
    const value = text.trim();
    if (/^[\w-]{43}$/.test(value)) return { key: value, sync: '' };
    // Keep the channel and key from the same link, even in a forwarded conversation.
    for (const token of value.match(/(?:https?:\/\/|[?#])[^\s<>"'\u3000-\u9fff，！？；：（）【】“”‘’…]+/gi) || []) {
      try {
        const url = new URL(token.replace(/&amp;/g, '&').replace(/[.,!;)\]]+$/, ''), 'https://localhost/');
        const link = inboxLink(url);
        if (/^[\w-]{43}$/.test(link.key)) return link;
      } catch {}
    }
    return null;
  }
  return { derive, open, inboxLink, parsePaste };
})();

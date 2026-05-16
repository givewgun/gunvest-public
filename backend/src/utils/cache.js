/** Simple in-memory TTL cache */
class Cache {
  constructor() { this.store = new Map(); }

  set(key, value, ttlSeconds = 60) {
    this.store.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
  }

  get(key) {
    const item = this.store.get(key);
    if (!item) return null;
    if (Date.now() > item.expires) { this.store.delete(key); return null; }
    return item.value;
  }

  del(key) { this.store.delete(key); }
  clear() { this.store.clear(); }

  async getOrFetch(key, fetchFn, ttlSeconds = 60) {
    const cached = this.get(key);
    if (cached !== null) return cached;
    const fresh = await fetchFn();
    this.set(key, fresh, ttlSeconds);
    return fresh;
  }
}

module.exports = new Cache();

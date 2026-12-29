// Tiny IndexedDB key-value wrapper, adapted from Capsule. Everything stays on the device.
const DB_NAME = "frigo";
const DB_VERSION = 1;
let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("kv")) request.result.createObjectStore("kv");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    dbPromise.catch(() => (dbPromise = undefined));
  }
  return dbPromise;
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("kv", mode);
    const request = fn(tx.objectStore("kv"));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const kv = {
  get: (key, fallback = null) => run("readonly", (s) => s.get(key)).then((v) => (v === undefined ? fallback : v)),
  set: (key, value) => run("readwrite", (s) => s.put(value, key)),
  del: (key) => run("readwrite", (s) => s.delete(key)),
};

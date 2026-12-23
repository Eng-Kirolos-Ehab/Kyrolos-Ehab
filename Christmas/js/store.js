// What a person keeps on their own device: their profile, their partner's card, and every tree they worked on.
// IndexedDB, because trees carry family photos and localStorage stops at about 5 MB.
let db;
const open = () => db ||= new Promise((ok, no) => {
  const r = indexedDB.open('shagaretna', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('trees', { keyPath: 'id' }); r.result.createObjectStore('me'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { db = null; no(r.error); };
});
const run = async (store, mode, f) => {
  const d = await open();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode), r = f(t.objectStore(store));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => no(t.error);
  });
};

export const getCard = key => run('me', 'readonly', s => s.get(key)).catch(() => undefined);      // 'me' | 'partner'
export const putCard = (key, value) => run('me', 'readwrite', s => s.put(value, key)).catch(() => {});
export const listTrees = () => run('trees', 'readonly', s => s.getAll()).then(a => a.sort((p, q) => q.updated - p.updated)).catch(() => []);
export const getTree = id => run('trees', 'readonly', s => s.get(id)).catch(() => undefined);
export const putTree = tree => run('trees', 'readwrite', s => s.put(tree));
export const removeTree = id => run('trees', 'readwrite', s => s.delete(id));

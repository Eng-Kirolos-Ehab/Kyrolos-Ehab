// Two people, one tree. Peer-to-peer (PeerJS): photos never sit on a server.
const PREFIX = 'kx-xmas-tree-';

export function makeCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint8Array(6))].map(n => a[n % a.length]).join('');
}

// the peer library is slow to start up on phones, so it is fetched when a room is opened, not at page load
let library;
const loadPeer = () => library ||= new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: 'vendor/peerjs.min.js', onload: ok, onerror: () => { library = null; no(); } })));

export function connect({ code, host, onData, onStatus, onJoin }) {
  const conns = new Set();
  let peer, closed = false, timer;
  const retry = () => { if (!closed) { clearTimeout(timer); timer = setTimeout(start, 3000); } };

  function wire(c) {
    c.on('open', () => { conns.add(c); onStatus('online'); onJoin(c); });
    c.on('data', d => {
      onData(d, c);
      if (host) for (const o of conns) if (o !== c) o.send(d);
    });
    const gone = () => { conns.delete(c); if (!conns.size) { onStatus('waiting'); if (!host) { peer.destroy(); retry(); } } };
    c.on('close', gone); c.on('error', gone);
  }

  function start() {
    if (closed) return;
    peer?.destroy(); conns.clear();
    peer = host ? new Peer(PREFIX + code) : new Peer();
    peer.on('open', () => {
      onStatus('waiting');
      if (!host) wire(peer.connect(PREFIX + code, { reliable: true }));
    });
    if (host) peer.on('connection', wire);
    peer.on('disconnected', () => { if (!closed && !peer.destroyed) peer.reconnect(); });
    peer.on('error', e => {
      if (e.type === 'peer-unavailable') onStatus('nohost');
      else if (e.type === 'unavailable-id') onStatus('taken');
      else onStatus('error');
      if (!conns.size) retry();
    });
  }
  const boot = () => loadPeer().then(start, () => { onStatus('error'); if (!closed) timer = setTimeout(boot, 3000); });
  boot();
  return {
    send: d => { for (const c of conns) c.send(d); },
    close: () => { closed = true; clearTimeout(timer); peer?.destroy(); },
    get online() { return conns.size > 0; },
  };
}

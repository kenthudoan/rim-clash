// Star topology: every remote player has one ordered channel to the host.
// The sender id belongs to the channel, never to a field supplied by a client.
(() => {
  'use strict';
  const namespace = 'rimrush-vi-kenthudoan-v2-';
  const label = 'rimrush-vi-kenthudoan-game-v2';
  const revision = '3.0.4-b10fdb9b051a';
  const full = 'Phòng đã đầy, hãy chọn mã phòng khác.';
  const busy = 'Trận đấu đội đã bắt đầu, hãy chờ chủ phòng mở trận mới.';
  const validSize = n => [1, 3, 5].includes(n);
  const mismatch = 'Khác phiên bản game. Cả hai hãy tải lại hoặc cập nhật game rồi tạo lại phòng.';
  const offline = 'Không kết nối được dịch vụ phòng. Kiểm tra mạng rồi thử lại.';
  const timeout = 'Không thể kết nối hai máy. Hãy đổi mạng hoặc dùng chung Wi-Fi rồi thử lại.';
  const lost = 'Đối thủ đã rời hoặc mất kết nối. Hãy tạo lại phòng.';
  const invalid = 'Nhập mã phòng gồm 6 chữ số.';
  const noop = () => {};
  const random = () => crypto.getRandomValues(new Uint32Array(1))[0];

  // peerOptions is for deployments with their own PeerServer or temporary TURN credentials.
  function open({ code = '', onStatus = noop, onOpen = noop, onData = noop,
                  onClose = noop, peerOptions = {}, size = 1, onJoin = noop, onPart = noop } = {}) {
    let number = String(code).trim();
    const host = !number;
    if (!validSize(size)) size = 1;
    let peer, opened = false, done = false, locked = false, retryCount = 0, nextId = 1;
    const connections = new Map();
    const settled = () => opened && (!host || size === 1);
    let deadline, heartbeat, reconnect;
    const pending = new Map();

    function stop(reason) {
      if (done) return;
      done = true;
      window.removeEventListener('pagehide', leave);
      clearTimeout(deadline);
      clearTimeout(reconnect);
      clearInterval(heartbeat);
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
      connections.clear();
      peer?.destroy();
      if (reason) onClose(reason);
    }
    // A browser can put the page in its back/forward cache with the UI still on screen.
    const leave = event => stop(event?.persisted ? 'Đã rời game. Hãy tạo lại phòng.' : '');

    function discard(conn) {
      clearTimeout(pending.get(conn));
      pending.delete(conn);
      if (done) return;
      const id = conn.slot;
      if (connections.get(id) === conn) {
        connections.delete(id);
        if (host && size > 1) onPart(id);
        else stop(host || size === 1 ? lost : 'Chủ phòng đã rời hoặc mất kết nối');
      } else if (!host && !opened) stop(timeout);
    }
    function evict(conn, reason) {
      if (!conn || done) return;
      try { if (conn.open) conn.send(['refuse', reason]); } catch {}
      discard(conn);
      setTimeout(() => conn.close(), 400);
    }
    function transmit(conn, frame) {
      if (done || !conn?.open) return false;
      // Bound queues per channel. A sleeping spectator cannot stall the court.
      if ((conn.dataChannel?.bufferedAmount || 0) > 512 * 1024) {
        evict(conn, 'Mạng quá tải. Hãy dùng mạng ổn định hơn rồi thử lại.');
        return false;
      }
      try { conn.send(frame); return !done; }
      catch { discard(conn); return false; }
    }
    function send(value, to) {
      const packet = ['play', value];
      if (!host || to !== undefined) return transmit(connections.get(host ? to : 0), packet);
      let sent = false;
      for (const c of connections.values()) sent = transmit(c, packet) || sent;
      return sent;
    }
    function announce(id) {
      if (opened || done) return;
      opened = true;
      clearTimeout(deadline);
      clearTimeout(reconnect);
      heartbeat = setInterval(() => {
        const now = performance.now();
        for (const c of connections.values()) {
          if (now - c.seen > 14000) evict(c, lost);
          else transmit(c, ['keep']);
        }
      }, 2000);
      onOpen(number, size, id);
    }
    function accept(conn, id) {
      clearTimeout(pending.get(conn));
      pending.delete(conn);
      conn.slot = host ? id : 0;
      conn.seen = performance.now();
      connections.set(conn.slot, conn);
      if (host && size > 1) onJoin(id);
      else announce(host ? 0 : id);
    }
    function attach(conn) {
      if (!conn) return stop(offline);
      if (done || conn.label !== label || pending.size >= Math.max(4, size * 3)) {
        conn.close();
        return;
      }
      pending.set(conn, setTimeout(() => {
        discard(conn);
        conn.close();
      }, 18000));
      conn.on('error', () => discard(conn));
      conn.on('close', () => discard(conn));
      conn.on('open', () => {
        if (!done && !host) transmit(conn, ['hello', number, revision]);
      });
      conn.on('data', packet => {
        if (done || !Array.isArray(packet)) return;
        const [type, value, build, count, id] = packet;
        if (connections.get(conn.slot) === conn) {
          conn.seen = performance.now();
          if (!host && type === 'refuse') return stop(typeof value === 'string' ? value : lost);
          if (type === 'play' && value && typeof value === 'object') onData(value, conn.slot);
          return;
        }
        if (!pending.has(conn)) return;
        if (host && type === 'hello' && value === number) {
          const reject = build !== revision ? 'update' : locked ? 'busy' :
            connections.size >= size * 2 - 1 ? 'full' : '';
          if (reject) {
            transmit(conn, [reject]);
            discard(conn);
            setTimeout(() => conn.close(), 500);
          } else {
            const slot = nextId++;
            if (transmit(conn, ['welcome', number, revision, size, slot])) accept(conn, slot);
          }
        } else if (!host && type === 'welcome' && value === number) {
          if (build !== revision || !validSize(count) || !Number.isSafeInteger(id) || id < 1) return stop(mismatch);
          size = count;
          accept(conn, id);
        } else if (!host && type === 'update') stop(mismatch);
        else if (!host && type === 'full') stop(full);
        else if (!host && type === 'busy') stop(busy);
      });
    }

    function start() {
      if (done) return;
      if (!host && !/^\d{6}$/.test(number)) return stop(invalid);
      if (!window.Peer || !window.RTCPeerConnection) {
        return stop('Trình duyệt không hỗ trợ chơi mạng. Hãy dùng Chrome hoặc Safari bản mới.');
      }
      if (host && !number) number = String(100000 + random() % 900000);
      const id = namespace + (host ? number : 'guest-' + random() + '-' + random());
      onStatus(host ? 'Đang tạo phòng…' : 'Đang tìm phòng…', '');
      const defaults = window.peerjs?.util?.defaultConfig?.iceServers || [];
      try {
        peer = new Peer(id, {
          secure: true,
          config: { iceServers: [...defaults, { urls: 'stun:stun.cloudflare.com:3478' }] },
          ...peerOptions
        });
      } catch {
        return stop(offline);
      }
      const current = peer;
      let registered = false;
      deadline = setTimeout(() => stop(offline), 15000);
      peer.on('open', () => {
        if (done || current !== peer || settled()) return;
        registered = true;
        retryCount = 0;
        clearTimeout(deadline);
        if (host) {
          if (!opened) onStatus('Đang chờ bạn tham gia…', number);
          if (size > 1) announce(0);
        } else {
          onStatus('Đang kết nối chủ phòng…', number);
          attach(peer.connect(namespace + number, { label, reliable: true, serialization: 'json' }));
        }
      });
      peer.on('connection', conn => {
        if (!host || done || current !== peer) conn.close();
        else attach(conn);
      });
      peer.on('call', call => call.close());
      peer.on('error', error => {
        if (done || settled() || current !== peer) return;
        if (error.type === 'peer-unavailable') {
          if (!host) stop('Phòng không tồn tại hoặc đã đóng. Kiểm tra lại mã phòng.');
        } else if (error.type === 'unavailable-id') {
          if (registered || ++retryCount > 3) return stop('Mã phòng đã được sử dụng. Hãy tạo lại phòng.');
          clearTimeout(deadline);
          if (host) number = '';
          // PeerJS destroys the old instance immediately after reporting a collision.
          // Its disconnected event must not cancel the replacement room.
          peer = null;
          queueMicrotask(start);
        } else if (error.type === 'webrtc') {
          // ICE candidate errors are not fatal. The per-connection timer handles failure.
        } else if (!registered || !host) {
          stop(offline);
        }
      });
      peer.on('disconnected', () => {
        // Losing the directory does not invalidate an established WebRTC channel.
        if (done || settled() || current !== peer) return;
        if (!host || !registered || ++retryCount > 3) return stop(offline);
        onStatus('Đang khôi phục kết nối phòng…', number);
        clearTimeout(deadline);
        deadline = setTimeout(() => stop(offline), 15000);
        reconnect = setTimeout(() => {
          if (done || settled() || current !== peer || !peer.disconnected) return;
          try { peer.reconnect(); } catch { stop(offline); }
        }, 1000 * retryCount);
      });
    }

    window.addEventListener('pagehide', leave);
    queueMicrotask(start);
    return { send, close: leave, lock(v) { if (host) locked = !!v; },
      drop(id, reason = busy) { if (host) evict(connections.get(id), reason); } };
  }
  const lan = document.documentElement.hasAttribute('data-lan');
  function localRoom({code='', size=1, onStatus=noop, onOpen=noop, onData=noop,
                      onClose=noop, onJoin=noop, onPart=noop}={}) {
    let paired=false, closed=false;
    const socket=new WebSocket('ws://'+location.host+'/duel');
    const timer=setTimeout(()=>stop('Kết nối phòng LAN quá hạn. Hãy kiểm tra máy chủ trên máy tính.'),10000);
    const leave=event=>stop(event?.persisted?'Đã rời game. Hãy tạo lại phòng.':'');
    function stop(reason) {
      if(closed)return;
      closed=true;
      clearTimeout(timer);
      window.removeEventListener('pagehide',leave);
      socket.close();
      if(reason)onClose(reason)
    }
    function transmit(frame) {
      if(!paired||closed||socket.readyState!==1)return false;
      if(socket.bufferedAmount>512*1024){stop('Mạng quá tải. Hãy thử lại khi kết nối ổn định.');return false}
      socket.send(JSON.stringify(frame));return true
    }
    window.addEventListener('pagehide',leave);
    socket.onopen=()=>socket.send(JSON.stringify([code?'join':'host',code||size,revision]));
    socket.onmessage=e=>{
      if(closed)return;
      let frame;
      try{frame=JSON.parse(e.data)}catch{return}
      if(!Array.isArray(frame))return;
      const [kind,value,from,id,build]=frame;
      if(kind==='error')return stop(value);
      if(paired){
        if(kind==='play'&&value&&typeof value==='object')onData(value,from);
        else if(!code&&kind==='join')onJoin(value);
        else if(!code&&kind==='part')onPart(value);
        return
      }
      clearTimeout(timer);
      if(!/^\d{6}$/.test(value))return stop(invalid);
      if(kind==='room')onStatus('Đang chờ bạn cùng Wi-Fi tham gia…',value);
      if(kind==='paired'){
        if(!validSize(from)||build!==revision)return stop(mismatch);
        paired=true;onOpen(value,from,id)
      }
    };
    socket.onerror=()=>stop('Kết nối LAN thất bại. Hãy kiểm tra dịch vụ trên máy tính.');
    socket.onclose=()=>stop(lost);
    return {close:leave,send:(value,to)=>transmit(['play',value,to]),
      lock:v=>!code&&transmit(['lock',!!v]),drop:id=>!code&&transmit(['drop',id])}
  }
  window.Rooms = { lan, revision, open: lan ? localRoom : open };
})();

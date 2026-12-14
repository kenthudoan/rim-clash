// Requires Chrome, Playwright, and (for offline mode) the peer npm package.
// node tests/rooms.cjs             tests a local signaling service
// node tests/rooms.cjs --cloud     tests PeerJS Cloud with the shipped settings
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

async function run() {
  const cloud = process.argv.includes('--cloud');
  const peerOptions = {};
  if (!cloud) {
    const { PeerServer } = require('peer');
    await new Promise(resolve => {
      PeerServer({ host: '127.0.0.1', port: 0, path: '/' }, server => {
        Object.assign(peerOptions, { host: '127.0.0.1', port: server.address().port,
          secure: false, config: { iceServers: [] } });
        resolve();
      });
    });
  }
  const browsers = [];
  const errors = [];
  try {
    for (let n = 0; n < 2; ++n) browsers.push(await chromium.launch({ channel: 'chrome' }));
    const pages = await Promise.all([...browsers, browsers[1]].map(async (browser, i) => {
      const page = await browser.newPage({ isMobile: i === 1, hasTouch: i === 1 });
      page.on('pageerror', e => errors.push(e.message));
      await page.addScriptTag({ path: path.resolve(__dirname, '../vendor/peerjs.min.js') });
      await page.addScriptTag({ path: path.resolve(__dirname, '../src/rooms.js') });
      return page;
    }));
    const [a,b,c] = pages;
    const connect = (page,code) => page.evaluate(({ code,peerOptions }) => {
      window.info = { code:'', statuses:[], ready:0, reason:'', data:[] };
      window.room = Rooms.open({
        code, peerOptions,
        onStatus(msg,roomCode) { info.code = roomCode; info.statuses.push(msg); },
        onOpen(roomCode) { info.code = roomCode; info.ready++; room.send({ init:true }); },
        onData(msg) { info.data.push(msg); },
        onClose(msg) { info.reason = msg; }
      });
    }, {code,peerOptions});
    const state = page => page.evaluate(() => info);
    const ready = async page => {
      await page.waitForFunction(() => info.data.length || info.reason);
      const info = await state(page);
      assert.equal(info.reason, '');
      assert.equal(info.ready, 1);
      assert.deepEqual(info.data, [{ init:true }]);
    };
    await connect(c, '123');
    assert.match((await state(c)).reason, /6 chữ số/);
    await connect(a);
    await a.waitForFunction(() => info.reason || info.code);
    const {code, reason} = await state(a);
    assert.equal(reason, '');
    assert.match(code, /^\d{6}$/);
    const stale = await browsers[1].newPage();
    await stale.addScriptTag({path:path.resolve(__dirname,'../vendor/peerjs.min.js')});
    const client = require('node:fs').readFileSync(path.resolve(__dirname,'../src/rooms.js'),'utf8');
    await stale.addScriptTag({content:client.replace(/const revision = '[^']+';/,"const revision = 'old';")});
    await connect(stale,code);
    await stale.waitForFunction(()=>info.reason||info.ready);
    assert.match((await state(stale)).reason,/Khác phiên bản/);
    assert.equal((await state(a)).ready,0);await stale.close();
    console.log('Outdated client rejected before occupying a slot');
    await connect(b, code);
    await Promise.all([ready(a), ready(b)]);
    console.log(cloud ? 'PeerJS Cloud' : 'Local signaling', 'paired two independent Chrome processes');

    await connect(c, code);
    await c.waitForFunction(() => info.reason || info.ready);
    assert.match((await state(c)).reason, /đã đầy/);
    assert.equal((await state(c)).ready, 0);
    console.log('Rejected third connection');

    await Promise.all([a,b].map((page,index) => page.evaluate(i => new Promise(resolve => {
      let seq = 0;
      const timer = setInterval(() => {
        room.send({seq:seq++, from:i, payload:'bóng'.repeat(i ? 20 : 500)});
        if (seq === (i ? 60 : 40)) { clearInterval(timer); resolve(); }
      }, i ? 33 : 50);
    }), index)));
    for (const [i,page] of [a,b].entries()) {
      const amount = i ? 40 : 60;
      await page.waitForFunction(n => info.data.length > n || info.reason, amount);
      const info = await state(page);
      assert.equal(info.reason,'');
      assert.equal(info.ready,1);
      assert.equal(info.data.length, amount + 1);
      info.data.slice(1).forEach((packet, seq) => {
        assert.equal(packet.from, 1-i);
        assert.equal(packet.seq, seq);
        assert.equal(packet.payload.length, i ? 500 : 20);
      });
    }
    console.log('Delivered 100 ordered game messages bidirectionally');
    await b.evaluate(() => room.close());
    await a.waitForFunction(() => info.reason);
    assert.match((await state(a)).reason, /rời|mất kết nối/);
    assert.equal((await state(b)).reason, '');
    assert.deepEqual(errors, []);
    console.log('Notified the other player on leave');
  } finally { await Promise.all(browsers.map(browser => browser.close())); }
}

run().then(() => process.exit(0), e => { console.error(e); process.exit(1); });

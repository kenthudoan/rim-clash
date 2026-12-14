'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const fonts=["Barlow-Medium.ttf","Barlow-Bold.ttf","Barlow-Black.ttf","Barlow-BoldItalic.ttf","Barlow-BlackItalic.ttf","Arimo-Italic.ttf"];
// 146 Vietnamese letters (all cases and tones, including ASCII vowels)
// and eight combining marks. Validate actual cmap glyph IDs, not CSS fallback.
const chars=new Set();
for(const base of 'aăâeêioôơuưyAĂÂEÊIOÔƠUƯY')for(const tone of ['', '\u0300','\u0301','\u0303','\u0309','\u0323'])chars.add((base+tone).normalize('NFC'));
for(const c of 'đĐ\u0300\u0301\u0303\u0309\u0323\u0302\u0306\u031b')chars.add(c);
function cmap(b){
 const u16=i=>b.readUInt16BE(i),u32=i=>b.readUInt32BE(i);
 let offset=0;for(let i=0;i<u16(4);i++){const p=12+16*i;if(u32(p)===0x636d6170)offset=u32(p+8)}
 assert.ok(offset,'cmap');
 const tables=[];
 for(let i=0;i<u16(offset+2);i++){const p=offset+4+8*i,pos=offset+u32(p+4);if([0,3].includes(u16(p))&&[4,12].includes(u16(pos)))tables.push(pos)}
 return cp=>tables.some(p=>{
  if(u16(p)===12){for(let i=0;i<u32(p+12);i++){const j=p+16+i*12;if(cp>=u32(j)&&cp<=u32(j+4)&&u32(j+8)+cp-u32(j)>0)return true}return false}
  const n=u16(p+6)/2,end=p+14,start=end+2*n+2,delta=start+2*n,range=delta+2*n;
  for(let i=0;i<n;i++)if(cp>=u16(start+2*i)&&cp<=u16(end+2*i)){
   const r=u16(range+2*i),g=r?u16(range+2*i+r+2*(cp-u16(start+2*i))):cp;
   return !!(g&&((g+u16(delta+2*i))&65535))
  }
  return false
 })
}
test('Every bundled font has all 154 Vietnamese codepoints',()=>{
 assert.equal(chars.size,154);
 for(const name of fonts){
  const has=cmap(fs.readFileSync(path.join(root,'assets',name)));
  const missing=[...chars].filter(c=>!has(c.codePointAt(0)));
  assert.deepEqual(missing,[],name);
 }
});
test('Font faces, source and offline manifest stay in sync',()=>{
 const css=fs.readFileSync(path.join(root,'style.css'),'utf8'),bundle=fs.readFileSync(path.join(root,'bundle-version.js'),'utf8');
 for(const name of fonts){assert.ok(css.includes('assets/'+name),name);assert.ok(bundle.includes('assets/'+name),name)}
 assert.match(css,/--font:"Segoe UI",Arial,"Noto Sans","Rim Barlow"/);
 assert.match(css,/--latin:Impact,"Arial Black"/);
 assert.match(css,/--caption:"Rim Caption"/);
 const battle=fs.readFileSync(path.join(root,'battle.css'),'utf8');
 assert.match(battle,/\.podium small\{font:italic 700[^}]*var\(--caption\)/);
 assert.match(battle,/\.podium b\{font-size:clamp\(32px,9\.5dvmin,60px\);color:#fff;line-height:1\.24;font-weight:1000;-webkit-text-stroke:\.04em\}/);
 assert.doesNotMatch(css,/Microsoft YaHei|PingFang SC/);
});

test('Caption supports the entire result alphabet, score separator and numbers',()=>{
 const has=cmap(fs.readFileSync(path.join(root,'assets','Arimo-Italic.ttf')));
 const sample='Đạt mục tiêu trước / 0 : 12 · Thi 3 điểm / Bóng thưởng trúng 5 · Quyết thắng hiệp phụ · Hết trận';
 assert.deepEqual([...new Set(sample)].filter(c=>!has(c.codePointAt(0))),[]);
 const game=fs.readFileSync(path.join(root,'src','game.js'),'utf8');
 assert.ok(game.includes("state.score.join(' : ')"));
});
test('README has localized names and all 39 roster entries',()=>{
 const md=fs.readFileSync(path.join(root,'README.md'),'utf8');
 assert.doesNotMatch(md,/\p{Script=Han}/u);
 assert.equal((md.match(/https:\/\/www\.nba\.com\/player\//g)||[]).length,39);
 assert.match(md,/RimClash-WiFi\.cmd/);
});

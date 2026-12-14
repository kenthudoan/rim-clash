// Produce a double-clickable HTML copy. The repository stays easy to edit and deploy.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const out=path.resolve(process.argv[2]||path.join(root,'dist','Rim-Rush-VI.html'));
if(!out.endsWith('.html')||out===path.join(root,'index.html'))throw Error('Choose a separate .html output');
const read=name=>fs.readFileSync(path.join(root,name.split('?')[0]),'utf8').replaceAll('\r\n','\n');
const base64=name=>fs.readFileSync(path.join(root,name)).toString('base64');
const inline=name=>'data:'+(name.endsWith('.ttf')?'font/ttf':name.endsWith('.svg')?'image/svg+xml':name.endsWith('.png')?'image/png':'image/webp')+';base64,'+base64(name);
const sheets=fs.readdirSync(path.join(root,'assets')).filter(f=>f.endsWith('.webp')&&!/^(?:mini|picks|opening)/.test(f));
const images=Object.fromEntries(sheets.map(f=>[path.parse(f).name,base64('assets/'+f)]));
const songs=fs.readdirSync(path.join(root,'assets')).filter(f=>/^music\d+\.mp3$/.test(f)).sort((a,b)=>parseInt(a.slice(5))-parseInt(b.slice(5))).map(f=>base64('assets/'+f));
const script=source=>'<script>\n'+source.replace(/<\/script/gi,'<\\/script')+'\n</script>';
const loader=script('window.rimStands="'+base64('assets/stands.mp3')+'";window.rimSongs='+JSON.stringify(songs)+';window.rimArt=Object.fromEntries(Object.entries('+JSON.stringify(images)+').map(([k,b])=>[k,URL.createObjectURL(new Blob([Uint8Array.from(atob(b),s=>s.charCodeAt(0))],{type:"image/webp"}))]));');
// Use the same blobs for CSS and the asynchronous button decode checks.
const iconStyles=script('for(const k of ["skills","ultimate","heat"]){document.documentElement.style.setProperty("--art-"+k,"url("+window.rimArt[k]+")")}');
const licenses=[...['peerjs','qrcode'].map(key=>read('vendor/'+key+'.LICENSE')),read('assets/Barlow-OFL.txt'),read('assets/Arimo-OFL.txt')].join('\n');
const html=read('index.html').replace('<script data-room=', '<script src=').replace('<script data-qr=', '<script src=').replace(/<link rel="(?:preload|manifest|apple-touch-icon)".*\n/g,'')
 .replace(/(src|href)="(assets\/[^"]+)"/g,(_,a,n)=>a+'="'+inline(n)+'"')
 .replace(/<link rel="stylesheet" href="(.+?)">/g,(_,n)=>'<style>\n'+read(n).replace('url(assets/c0.webp)','none')
 .replace(/var\(--art-(skills|ultimate|heat),url\(assets\/\1\.webp\)\)/g,'var(--art-$1)')
 .replace(/url\((assets\/[^)]+)\)/g,(_,n)=>'url('+inline(n)+')')+'\n</style>')
 .replace(/<script src="(.+?)"><\/script>/g,(_,n)=>script(read(n)))
 .replace('</head>',()=>loader+iconStyles+script(read('vendor/peerjs.min.js'))+'\n</head>')
 .replace('</body>',()=>'\n<!--\n'+licenses+'\n-->\n</body>');
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,html);
console.log('Bundled',sheets.length,'sprite and arena files and',songs.length,'tracks into',(Buffer.byteLength(html)/1048576).toFixed(2),'MiB');

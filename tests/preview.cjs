const http=require('http'),fs=require('fs'),path=require('path');
module.exports=http.createServer((req,res)=>{
 let p=req.url.split('?')[0].replace(/^\/rim-clash\//,'/');if(p==='/')p='/index.html';
 if(!/^\/(index\.html|play\.html|start\.html|version\.json|sw\.js|bundle-version\.js|manifest\.webmanifest|[a-z]+\.css|(src|vendor|assets)\/[a-zA-Z0-9.-]+)$/.test(p)){res.writeHead(404);return res.end()}
 p=path.join(__dirname,'..',p);const types={'.json':'application/json','.css':'text/css','.js':'application/javascript','.html':'text/html','.ttf':'font/ttf','.mp3':'audio/mpeg','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
 const f=fs.readFile(p,(err,data)=>{res.writeHead(err?404:200,{'Content-Type':(types[path.extname(p)]||'text/plain')+';charset=utf-8'});res.end(data)});
}).listen(38177,'127.0.0.1',()=>console.log('Serving game at http://127.0.0.1:38177/rim-clash/'));

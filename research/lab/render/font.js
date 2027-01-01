// The page's web font, the same for every picture.
//
// Google's answer came before or after the page measured its words (setStage in web/app.js), and the camera is framed by
// what the words leave free. So one view came out as two pictures, the cameras about 15 pixels apart: of 8 runs on
// 1 Jan 2027, 2 had the font in time. Now the font is asked for once, kept in cache/fonts (env FONTS), and is there
// before the page's first script: how a returning visitor sees the page. Without a network the page's fallback font is
// used and "font" in the JSON says so. FONT=net: from the network, as before.
const fs=require('fs'), path=require('path'), crypto=require('crypto');
const AGENT='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
const known=new Map();
async function load(base) {
  const html=await (await fetch(base+'/index.html')).text(), link=(html.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"']+/)||[])[0];
  if (!link) return {name:'none asked for',faces:[]};
  const file=path.join(process.env.FONTS||path.join(__dirname,'cache/fonts'),crypto.createHash('sha256').update(link).digest('hex').slice(0,16)+'.json');
  try { return JSON.parse(fs.readFileSync(file,'utf8')); } catch(_) {}
  try {
    const get=async u=>{ const r=await fetch(u,{headers:{'user-agent':AGENT},signal:AbortSignal.timeout(20000)}); if (!r.ok) throw new Error(u+': '+r.status); return Buffer.from(await r.arrayBuffer()); };
    const faces=[];
    for (const [,css] of String(await get(link.replace(/&amp;/g,'&'))).matchAll(/@font-face\s*\{([^}]*)\}/g)) {
      const d=Object.fromEntries([...css.matchAll(/([\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
      faces.push({family:d['font-family'].replace(/['"]/g,''),about:{style:d['font-style'],weight:d['font-weight'],stretch:d['font-stretch'],unicodeRange:d['unicode-range']},data:(await get(d.src.match(/url\(([^)]+)\)/)[1])).toString('base64')});
    }
    if (!faces.length) throw new Error('no font in '+link);
    const font={name:[...new Set(faces.map(f=>f.family))].join(', '),faces}, aside=`${file}.${process.pid}`;
    fs.mkdirSync(path.dirname(file),{recursive:true}); fs.writeFileSync(aside,JSON.stringify(font)); fs.renameSync(aside,file);
    return font;
  } catch(e) { return {name:'the fallback, no network: '+e.message.slice(0,120),faces:[]}; }
}
// In the page, before its scripts: a font made from its bytes is ready at once.
function FACES(faces) { for (const f of faces) document.fonts.add(new FontFace(f.family,Uint8Array.from(atob(f.data),c=>c.charCodeAt(0)).buffer,f.about)); }

// For a page that is about to open: its font, and nothing from Google any more. Returns the font's name.
async function use(page,base) {
  if (process.env.FONT==='net') return 'from the network';
  if (!known.has(base)) known.set(base,load(base));
  const font=await known.get(base);
  await page.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({contentType:'text/css',body:''}));
  await page.addInitScript(FACES,font.faces);
  return font.name;
}
module.exports={use};

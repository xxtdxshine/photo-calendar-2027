'use strict';
const sharp=require('sharp');
const fs=require('fs');
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const delta=(a,b)=>((b-a+900)%360)-180;
const blend=(a,b,t)=>(a+delta(a,b)*t+360)%360;
const rgb=h=>h.slice(1).match(/../g).map(x=>parseInt(x,16));
function color(h,s,l){
 const f=n=>{const k=(n+h/30)%12;return l-s*Math.min(l,1-l)*clamp(Math.min(k-3,9-k),-1,1)};
 return '#'+[0,8,4].map(n=>Math.round(255*f(n)).toString(16).padStart(2,'0')).join('');
}
function lum(hex){
 const [r,g,b]=rgb(hex).map(v=>v/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b;
}
function contrast(a,b){
 const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
async function sample(file){
 const buf=await sharp(file).rotate().resize(96,120,{fit:'inside'}).toColourspace('srgb').ensureAlpha().raw().toBuffer();
 let count=0,light=0,chroma=0;
 const bins=Array(24).fill(0);
 for(let i=0;i<buf.length;i+=4){
  const [r,g,b,a]=buf.subarray(i,i+4);
  if(a<128)continue;
  const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
  count++;light+=(.213*r+.715*g+.072*b)/255;chroma+=d/255;
  if(d<14||hi<34||lo>222)continue;
  const h=((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)+6)*60%360;
  const v=h/15,k=Math.floor(v),w=Math.sqrt(d)*(h>8&&h<43 ? .52:1);
  bins[k]+=w*(1-v+k);bins[(k+1)%24]+=w*(v-k);
 }
 if(!count)throw Error('照片完全透明 '+file);
 const peaks=bins.map((w,i)=>({h:15*i,w:w+.35*(bins[(i+23)%24]+bins[(i+1)%24])})).sort((a,b)=>b.w-a.w);
 const first=peaks[0],second=peaks.find(x=>Math.abs(delta(first.h,x.h))>=45&&x.w>first.w*.23);
 return {light:light/count,c:chroma/count,h:first.w>count*.18?first.h:null,accent:second?.h};
}
module.exports=async function palettes(files,override,wide=false){
 const locked=override?JSON.parse(fs.readFileSync(override,'utf8').replace(/^\uFEFF/,'')):{};
 const samples=[];
 for(let m=1;m<=12;m++)samples.push(await sample(files.get(m)));
 // Seasonal hints are weak for colourful shots and stronger for monochrome photos.
 const seasons=[226,348,161,99,199,164,41,196,33,8,276,181];
 const tones=samples.map(({h,c},i)=>h===null?seasons[i]:blend(h,seasons[i],clamp(.29-c,.07,.26)));
 const dark=samples.map(s=>s.light<.52);
 // Keep a mixture of light and deep pages, respecting the brightness of each pair.
 const order=samples.map((s,i)=>i).sort((i,j)=>samples[i].light-samples[j].light);
 order.slice(0,4).forEach(i=>dark[i]=true);
 order.slice(-4).forEach(i=>dark[i]=false);
 if(wide)dark.fill(true);
 const papers=[],inks=[],result=[];
 for(let i=0;i<12;i++){
  const n=i+1,peer=i^1,shot=samples[i],mate=samples[peer],same=dark[i]===dark[peer];
  let h=blend(tones[i],tones[peer],Math.abs(delta(tones[i],tones[peer]))>112 ? .055:.16);
  if(same&&Math.abs(delta(tones[i],tones[peer]))<30)h=(h+360+(i%2?14:-14))%360;
  const c=.8*shot.c+.2*mate.c;
  const sat=dark[i]?clamp(.23+c*.95,.22,.66):clamp(.18+c*.84,.2,.48);
  const l=(dark[i] ? (wide?.245:.18):.837)+.105*(shot.light-.5)+(same?(i%2 ? .028:-.028):0);
  const custom=locked[n]||{};
  let paper=custom.paper||color(h,sat,l);
  if(!custom.paper){
   for(let t=1;t<=16&&papers.some(a=>Math.hypot(...rgb(a).map((x,k)=>x-rgb(paper)[k]))<23);t++){
    const sign=t%2?1:-1;
    paper=color((h+360+sign*6*Math.ceil(t/2))%360,sat,clamp(l+sign*.012*Math.ceil(t/2),dark[i] ? .12:.76,dark[i] ? .26:.9));
   }
  }
  if(!/^#[0-9a-f]{6}$/i.test(paper)||paper.toLowerCase()==='#ffffff')throw Error(n+' 月底色无效');
  const deep=lum(paper)<.18;
  const accent=shot.accent??mate.accent??tones[peer];
  const ih=blend(h,accent,Math.abs(delta(h,accent))>95 ? .76:.45);
  let ink=custom.ink;
  if(!ink)for(let t=0;t<128;t++){
   const a=color((ih+t*17)%360,deep ? .55:.46,deep ? .82+.03*(t%4):.21-.022*(t%4));
   if(contrast(a,paper)>=4.5&&!inks.some(b=>Math.hypot(...rgb(b).map((v,k)=>v-rgb(a)[k]))<14)){ink=a;break}
  }
  if(wide&&contrast('#e4eef0',paper)<4.5)throw Error(n+' 月横版请选深底色');
  if(!ink||!/^#[0-9a-f]{6}$/i.test(ink)||contrast(ink,paper)<4.5||inks.includes(ink.toLowerCase()))throw Error(n+' 月月份字颜色重复或对比不足');
  papers.push(paper);inks.push(ink.toLowerCase());result.push([paper,ink,deep]);
 }
 return result;
};
module.exports.contrast=contrast;


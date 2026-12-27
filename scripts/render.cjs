'use strict';
const fs=require('fs'),p=require('path'),sharp=require('sharp'),Zip=require('jszip');
const {createCanvas,loadImage,GlobalFonts}=require('@napi-rs/canvas');
function chooseLayout(){
 if(process.platform!=='win32')throw Error('需要通过客户端选择横版或竖版，或传入 --layout=landscape / --layout=portrait');
 const dialog=`
 Add-Type -AssemblyName System.Windows.Forms
 [Windows.Forms.Application]::EnableVisualStyles()
 $form=New-Object Windows.Forms.Form
 $form.Text='2027照片日历'
 $form.StartPosition='CenterScreen'
 $form.FormBorderStyle='FixedDialog'
 $form.MaximizeBox=$false
 $form.MinimizeBox=$false
 $form.AutoScaleMode='Dpi'
 $form.ClientSize=New-Object Drawing.Size(440,155)
 $form.Font=New-Object Drawing.Font('Microsoft YaHei',11)
 $label=New-Object Windows.Forms.Label
 $label.Text='这次想用哪种版式？'
 $label.SetBounds(20,18,400,30)
 $form.Controls.Add($label)
 foreach($i in 0,1){
   $button=New-Object Windows.Forms.Button
   $button.Text=@('横版 · 20 × 20 cm','竖版 · 10 × 20 cm')[$i]
   $button.SetBounds((20+205*$i),60,195,70)
   $button.DialogResult=@('Yes','No')[$i]
   $form.Controls.Add($button)
 }
 $result=$form.ShowDialog()
 $form.Dispose()
 if($result -eq 'Yes'){'landscape'}elseif($result -eq 'No'){'portrait'}
 `;
 return require('child_process').execFileSync('powershell.exe',['-NoProfile','-STA','-Command',dialog],{encoding:'utf8',windowsHide:true}).trim();
}
const args=process.argv.slice(2), flags=args.filter(x=>x.startsWith('--layout='));
if(flags.length>1)throw Error('只能选择一种版式');
if(flags.length)args.splice(args.indexOf(flags[0]),1);
if(args.some(a=>a.startsWith('--'))||args.length>4)throw Error('检查参数，使用 --layout=landscape 或 --layout=portrait');
const layout=flags.length?flags[0].slice(9):chooseLayout();
if(!layout&&!flags.length)process.exit(0);
if(!['portrait','landscape'].includes(layout))throw Error('版式参数无效');
const wide=layout==='landscape', W=wide?2400:1024,H=wide?2400:2048;
const root=p.resolve(__dirname,'../..'),[src=p.join(root,'照片'),list=!args.length&&fs.existsSync(p.join(__dirname,'../纪念日.txt'))?p.join(__dirname,'../纪念日.txt'):'-',out=p.join(root,'2027日历_'+Date.now())]=args;
const font=[process.env.MADELIA,p.resolve(__dirname,'../assets/madelia.ttf')].find(f=>f&&fs.existsSync(f));
if(!font||!GlobalFonts.registerFromPath(font,'CalendarScript')||!GlobalFonts.families.some(f=>f.family==='Microsoft YaHei'))throw Error('请检查 Madelia 和微软雅黑字体');
const months='January February March April May June July August September October November December'.split(' ');
const pad=n=>String(n).padStart(2,'0'), key=(m,d)=>pad(m)+'-'+pad(d);
const days=m=>new Date(Date.UTC(2027,m,0)).getUTCDate();
const weekday=(m,d)=>(new Date(Date.UTC(2027,m-1,d)).getUTCDay()+6)%7;
// https://www.hko.gov.hk/tc/gts/time/calendar/pdf/files/2027.pdf
const starts=[108,206,308,407,506,605,704,802,901,930,1029,1128,1228];
const terms='小寒 大寒 立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至'.split(' ');
const specials=new Map(), events=new Map(), dates=new Map(), lunar=new Map();
[105,120,204,219,306,321,405,420,506,521,606,621,707,723,808,823,908,923,1008,1023,1107,1122,1207,1222].forEach((v,i)=>specials.set(v,[terms[i],0]));
for(const [mode,str] of ['205除夕 220元宵节 910教师节','101元旦 206春节 308妇女节 405清明节 501劳动节 609端午节 915中秋节 1001国庆节 1101万圣节 1222冬至','214情人节 509母亲节 520:520 601儿童节 620父亲节 808七夕 1125感恩节 1225圣诞节'].entries()){
 for(const entry of str.split(' ')){
  const [,n,t]=entry.match(/^(\d+)(.+)$/);specials.set(+n,[t.replace(/^:/,''),mode]);
 }
}
let lm=11,ld=23;
const cn='〇一二三四五六七八九十';
for(let m=1;m<=12;m++)for(let d=1;d<=days(m);d++){
 const n=m*100+d,k=key(m,d);
 if(starts.includes(n)){lm=lm%12+1;ld=1}else ld++;
 const label=ld===1?'正月 二月 三月 四月 五月 六月 七月 八月 九月 十月 冬月 腊月'.split(' ')[lm-1]:ld<=10?'初'+cn[ld]:ld===20?'二十':ld===30?'三十':(ld<20?'十':'廿')+cn[ld%10];
 const lk=key(lm,ld);
 if(!lunar.has(lk))lunar.set(lk,[]);
 lunar.get(lk).push(k);
 dates.set(k,{m,d,label,lk,term:specials.get(n)});
}
for(let line of (list==='-'?'':fs.readFileSync(list,'utf8')).split(/\r?\n/)){
 line=line.trim();if(!line||line.startsWith('#'))continue;
 const a=line.match(/^(农历|公历)?\s*(?:2027-)?(\d{1,2})[-/.月](\d{1,2})日?\s+(.+)$/);
 if(!a)throw Error('请检查 '+line);
 let k=key(+a[2],+a[3]);
 if(a[1]==='农历'){
  const choices=lunar.get(k)||[];
  if(choices.length!==1)throw Error(line+' 请确认公历日期 '+choices.join(' / '));
  k=choices[0];
 }
 if(!dates.has(k))throw Error('日期无效 '+line);
 events.set(k,[...new Set([...(events.get(k)||[]),a[4].trim()])]);
}
const files=new Map();
for(const f of fs.readdirSync(src)){
 const a=f.match(/^(?:2027[-_年])?(0?[1-9]|1[012])(?:月|[ _.-].*)?\.(jpe?g|png|webp|avif|tiff?)$/i);
 if(!a)continue;
 if(files.has(+a[1]))throw Error('月份重复 '+f);
 files.set(+a[1],p.join(src,f));
}
const missing=months.map((_,i)=>i+1).filter(i=>!files.has(i));
if(missing.length)throw Error('缺少月份 '+missing);
const palettes=require('./palette.cjs');
function heart(c,x,y){
 c.save();c.translate(x,y-9);c.fillStyle='#f2798c';c.beginPath();c.moveTo(0,3);
 c.bezierCurveTo(-19,-25,-50,1,-32,25);c.bezierCurveTo(-24,36,-8,49,0,55);
 c.bezierCurveTo(8,49,24,36,32,25);c.bezierCurveTo(50,1,19,-25,0,3);c.fill();c.restore();
}
// Insert a PNG physical pixel density chunk after IHDR, leaving pixels untouched.
function physical(buf){
 const chunk=Buffer.alloc(21); chunk.writeUInt32BE(9);chunk.write('pHYs',4);
 const ppm=wide?12000:10240;
 chunk.writeUInt32BE(ppm,8);chunk.writeUInt32BE(ppm,12);chunk[16]=1;
 let crc=-1;
 for(const byte of chunk.subarray(4,17)){
  crc^=byte;
  for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 chunk.writeUInt32BE((~crc)>>>0,17);
 const pieces=[buf.subarray(0,33),chunk];
 for(let i=33;i<buf.length;){
  const end=i+buf.readUInt32BE(i)+12;
  if(buf.toString('ascii',i+4,i+8)!=='pHYs')pieces.push(buf.subarray(i,end));
  i=end;
 }
 return Buffer.concat(pieces);
}
async function run(){
 const zip=new Zip(),pairs=new Zip(),proof=wide?createCanvas(2448,1872):createCanvas(1120,1632),q=proof.getContext('2d'),rows=['公历,星期,农历,节气,默认标注,实际显示,爱心,行,列'],swatches=[];
 const config=args[3]&&args[3]!=='-'?args[3]:undefined;
 const locked=config?JSON.parse(fs.readFileSync(config,'utf8').replace(/^\uFEFF/,'')):{};
 const colors=await palettes(files,config,wide);if(new Set(colors.map(a=>a[1])).size!==12)throw Error('英文月份颜色重复');let left;q.fillStyle='#edeae4';q.fillRect(0,0,proof.width,proof.height);
 if(fs.existsSync(out)&&fs.readdirSync(out).length)throw Error('请使用新的输出文件夹');
 fs.mkdirSync(p.join(out,'双月拼图'),{recursive:true});
 for(let m=1;m<=12;m++){
  const page=createCanvas(W,H),c=page.getContext('2d'),pic=sharp(files.get(m)).rotate(),info=await pic.metadata();
  const ratio=[5,6,7,8].includes(info.orientation)?info.height/info.width:info.width/info.height;
  const fit=wide?"cover":ratio>.87||ratio<.5?'inside':'cover';
  const focus=locked[m]?.focus;
  if(focus!==undefined&&(!Array.isArray(focus)||focus.length!==2||focus.some(v=>!Number.isFinite(v)||v<0||v>1)))throw Error(m+' 月取景参数无效');
  let photo;
  if(wide){
   const orig=await sharp(files.get(m)).autoOrient().png().toBuffer();
   const {width:w,height:h}=await sharp(orig).metadata();
   const unit=Math.floor(Math.min(w/3,h/2)),width=3*unit,height=2*unit;
   if(!unit)throw Error(m+' 月照片尺寸太小');
   const [fx,fy]=focus||[.5,.5];
   photo=await loadImage(await sharp(orig).extract({left:Math.round((w-width)*fx),top:Math.round((h-height)*fy),width,height}).resize(W,1600).png().toBuffer());
  }else photo=await loadImage(await pic.resize(820,1229,{fit,position:'centre'}).png().toBuffer());
  
  const [paper,ink,dark]=colors[m-1],body=dark?'#faf4e9':'#181912',small=dark?'#e6e1d8':'#33342d';c.fillStyle=paper;c.fillRect(0,0,W,H);
  if(!wide)c.drawImage(photo,102+(820-photo.width)/2,102+(1229-photo.height)/2);
    const festival=(dark?['#ffaca0','#ffdbac','#fff0e6']:['#8a1617','#701023','#530e14']).find(h=>palettes.contrast(h,paper)>=4.5);
  if(!festival||palettes.contrast(body,paper)<4.5||palettes.contrast(small,paper)<4.5)throw Error(m+' 月底色对比不足');
  swatches.push([m,{paper,ink,fit,layout,...(wide?{focus:focus||[.5,.5]}:{})}]);
  const L=m%2?465:66,N=m%2?66:803;
  if(wide){
   c.drawImage(photo,0,0);c.translate(0,1600);c.scale(2,2);
   c.fillStyle=ink;c.font='59px CalendarScript';
   const title=months[m-1];let b=c.measureText(title);
   if(b.actualBoundingBoxLeft+b.actualBoundingBoxRight>325){c.font='49px CalendarScript';b=c.measureText(title)}
   c.fillText(title,m%2?N+b.actualBoundingBoxLeft:1134-b.actualBoundingBoxRight,61);
   c.save();c.strokeStyle='#fff';c.lineWidth=1;c.beginPath();c.moveTo(L,78);c.lineTo(L+669,78);c.stroke();
   c.setLineDash([4,4]);c.lineWidth=.9;c.strokeStyle='#ffffffd0';
   for(let j=0;j<6;j++){c.beginPath();c.moveTo(N,126+j*46);c.lineTo(N+331,126+j*46);c.stroke()}
   c.restore();
  }else{
  c.font=(m<=7?87:67)+'px CalendarScript';const title=months[m-1],box=c.measureText(title);
  const tx=m%2?50+box.actualBoundingBoxLeft:975-box.actualBoundingBoxRight,ty=m<=7?121:104;
  c.fillStyle=ink;c.fillText(title,tx,ty);
  }
  const week='Mo Tu We Th Fr Sa Su'.split(' '),X=i=>wide?L+40+i*98.1667:Math.round(222+i*96.67);
  function print(t,x,y,size,color,weight=300,max=90){
   c.font=weight+' '+size+'px "Microsoft YaHei"';c.fillStyle=color;
   // Mixed Latin/CJK runs may report only the first run's bounds. Center actual ink.
   if(size<=19&&weight===400){
    const mask=createCanvas(180,50).getContext('2d');mask.font=c.font;mask.fillText(t,10,32);
    const pix=mask.getImageData(0,0,180,50).data;
    let lo=180,hi=0;
    for(let i=3;i<pix.length;i+=4)if(pix[i]>30){const u=(i>>2)%180;lo=Math.min(lo,u);hi=Math.max(hi,u)}
        if(hi<lo)throw Error('标记无可见文字 '+t);
    c.save();c.translate(x,y);c.scale(Math.min(1,max/(hi-lo+1)),1);
    c.fillText(t,10-(lo+hi+1)/2,0);c.restore();return;
   }
   const b=c.measureText(t),w=b.actualBoundingBoxLeft+b.actualBoundingBoxRight;
   c.save();c.translate(x,y);c.scale(Math.min(1,max/w),1);c.fillText(t,(b.actualBoundingBoxLeft-b.actualBoundingBoxRight)/2,0);c.restore();
  }
  if(wide)week.forEach((t,i)=>{
   c.font='42px CalendarScript';c.fillStyle='#fffdf6';const b=c.measureText(t);
   c.fillText(t,X(i)+(b.actualBoundingBoxLeft-b.actualBoundingBoxRight)/2,59);
  });else week.forEach((t,i)=>print(t,X(i),1395,44,body,400));
  const used=new Set();
  for(let d=1;d<=days(m);d++){
   const k=key(m,d),{label,lk,term}=dates.get(k),col=weekday(m,d),row=Math.floor((weekday(m,1)+d-1)/7)%5;
   if(used.has(row*7+col))throw Error(k);used.add(row*7+col);
   const x=X(col),y=wide?119+58*row:1489+95*row,ev=events.get(k),[normal,mode]=term||[label,0];
   const lines=ev?[...ev]:[normal],love=ev||mode===2;
   if(lines.length===1&&[...lines[0]].length>6){const a=Array.from(lines[0]),mid=Math.ceil(a.length/2);lines.splice(0,1,a.slice(0,mid).join(''),a.slice(mid).join(''))}
   if(lines.length>2||lines.some(t=>Array.from(t).length>8))throw Error(k+' 请提供更短的标记 '+lines.join('、'));
   if(wide){
    if(love){c.save();c.translate(x,y-18);c.scale(.66,.59);heart(c,0,0);c.restore()}
    const two=lines.length===2;
    print(pad(d),x,y,two?29:34,love?'#60152a':mode?festival:'#fffdf8');
    lines.forEach((t,i)=>print(t,x,y+(two?12+i*12:17),two?11:14,love?'#fff2e7':mode?festival:'#e4eef0',400,89));
   }else{
   if(love)heart(c,x,y-27);
   const color=love?'#580d22':mode?festival:body;
   print(pad(d),x,y,49,love&&dark?'#fff2e7':color);
   lines.forEach((t,i)=>print(t,x,y+(lines.length===1?24:19+i*17),lines.length===1?19:15,love&&dark?'#fff2e7':love||mode?color:small,love?400:300));
   if(love&&dark){
    c.save();c.clip();print(pad(d),x,y,49,color);
    lines.forEach((t,i)=>print(t,x,y+(lines.length===1?24:19+i*17),lines.length===1?19:15,color,400));
    c.restore();
   }
   }
   const j=[105,120,204,219,306,321,405,420,506,521,606,621,707,723,808,823,908,923,1008,1023,1107,1122,1207,1222].indexOf(m*100+d);
   rows.push(['2027-'+k,week[col],lk,terms[j]||'',normal,lines.join(' / '),love?'是':'',row+1,col+1].map(v=>'"'+String(v).replaceAll('"','""')+'"').join(','));
  }
  const buf=physical(page.toBuffer('image/png')),name='2027-'+pad(m)+'.png';
  fs.writeFileSync(p.join(out,name),buf);zip.file(name,buf);
  if(m%2)left=buf;
  else {const pair=physical(await sharp({create:{width:2*W,height:H,channels:3,background:paper}}).composite([{input:left,left:0,top:0},{input:buf,left:W,top:0}]).png().toBuffer());const pairName=pad(m-1)+'-'+pad(m)+'.png';fs.writeFileSync(p.join(out,'双月拼图',pairName),pair);pairs.file(pairName,pair);}
  if(wide)q.drawImage(await loadImage(await sharp(buf).resize(600,600).png().toBuffer()),16+600*((m-1)%4)+16*Math.floor((m-1)%4/2),18+618*Math.floor((m-1)/4));else q.drawImage(await loadImage(await sharp(buf).resize(256,512).png().toBuffer()),32+(m-1)%4*256+Math.floor(((m-1)%4)/2)*32,16+Math.floor((m-1)/4)*544,256,512);
 }
 if(rows.length!==366)throw Error('日期数异常');
 fs.writeFileSync(p.join(out,'配色.json'),JSON.stringify(Object.fromEntries(swatches),null,2));
 fs.writeFileSync(p.join(out,'全年预览.jpg'),proof.toBuffer('image/jpeg',92));
 fs.writeFileSync(p.join(out,'日期核对.csv'),'\ufeff'+rows.join('\r\n'));
 fs.writeFileSync(p.join(out,'2027日历.zip'),await zip.generateAsync({type:'nodebuffer'}));
 fs.writeFileSync(p.join(out,'双月拼图.zip'),await pairs.generateAsync({type:'nodebuffer'}));console.log(out);
}
run().catch(e=>{console.error(e.message);process.exitCode=1});

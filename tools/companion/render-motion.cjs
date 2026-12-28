// Offline, reproducible choreography for the 512px whale-maid pack.
// Run node tools/companion/render-motion.cjs [hello study celebrate write sleep snack happy] with FFmpeg + libvpx.
'use strict';
const {spawnSync,spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path'), fs=require('node:fs');
const pack=path.resolve(__dirname,'../../public/companion/whale-maid');
const fps=24, side=512, TAU=2*Math.PI, {sin,cos}=Math;
function source(name){
 const p=spawnSync('ffmpeg',['-loglevel','error','-i',path.join(pack,'poses',name+'.webp'),'-f','rawvideo','-pix_fmt','rgba','-'],{maxBuffer:2048*1024,windowsHide:true});
 if(p.status!==0 || p.stdout.length!==4*side*side)throw Error(name+' requires 512x512 RGBA');
 return p.stdout;
}
const idle=source('idle');
function ease(t){return t<0?0:t>1?1:t*t*(3-2*t)}
function inside(poly,x,y){
 let hit=false;
 for(let i=0,j=poly.length-2;i<poly.length;j=i,i+=2){
   if((poly[i+1]>y)!=(poly[j+1]>y) && x<(poly[j]-poly[i])*(y-poly[i+1])/(poly[j+1]-poly[i+1])+poly[i])hit=!hit;
 }
 return hit;
}
// Cut the cel along the shoulder/cuff seams. Reveal the corresponding hair underneath.
function cut(img,poly,revealOffset=0){
 const layer=Buffer.alloc(img.length);
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  if(!inside(poly,x,y))continue;
  const i=(y*side+x)*4,k=i+revealOffset*side*4;
  img.copy(layer,i,i,i+4);
  if(revealOffset===null)img.fill(0,i,i+4);else idle.copy(img,i,k,k+4);
 }
 return layer;
}
// Inverse transform with premultiplied interpolation avoids dark halos on transparent edges.
function blit(dst,j,img,x,y){
 if(x<0||y<0||x>=510||y>=510)return;
 const u=x|0,v=y|0,i=(v*side+u)*4,a=x-u,b=y-v,r=side*4;
 const w0=(1-a)*(1-b)*img[i+3],w1=a*(1-b)*img[i+7],w2=(1-a)*b*img[i+r+3],w3=a*b*img[i+r+7];
 const opacity=w0+w1+w2+w3;
 if(opacity<.5)return;
 const bg=dst[j+3]*(1-opacity/255),total=opacity+bg;
 for(let c=0;c<3;c++)dst[j+c]=Math.round((img[i+c]*w0+img[i+c+4]*w1+img[i+c+r]*w2+img[i+c+r+4]*w3+dst[j+c]*bg)/total);
 dst[j+3]=Math.round(total);
}
function joint(dst,img,cx,cy,angle,range,dx=0,dy=0){
 const c=cos(angle),s=sin(angle);
 for(let y=cy-range;y<cy+range;y++)for(let x=cx-range;x<cx+range;x++){
   if(x<0||y<0||x>=side||y>=side)continue;
   const a=x-cx-dx,b=y-cy-dy;
   blit(dst,(y*side+x)*4,img,cx+a*c+b*s,cy-a*s+b*c);
 }
}
function dot(dst,x,y,r,color,alpha=1){
 for(let j=Math.floor(y-r);j<=Math.ceil(y+r);j++)for(let i=Math.floor(x-r);i<=Math.ceil(x+r);i++){
   const q=alpha*Math.min(1,r+.5-Math.hypot(x-i,y-j));if(q<=0)continue;
   const k=(j*side+i)*4;
   for(let c=0;c<3;c++)dst[k+c]=color[c]*q+(1-q)*dst[k+c];
   dst[k+3]=255*q+(1-q)*dst[k+3];
 }
}
// The page is a strip hinged at the spine. Each strip has its own camber, depth and lighting.
function flip(dst,u){
 if(u<=0||u>=1)return;
 // Draw each ruled line along the deformed paper.
 for(let i=0;i<=88;i++){
  const v=i/88, angle=Math.PI*ease(u)+sin(u*Math.PI)*(.27-.53*v);
  const x=266+v*44*cos(angle), y=300-16*v-25*v*sin(angle)-5*sin(Math.PI*v);
  const depth=(4+7*v)*sin(Math.PI*u), shade=cos(angle)*7-8*sin(v*4+u*3);
  for(let k=0;k<depth;k+=.6)dot(dst,x,y+k,.6,[238+shade,220+shade,191+shade]);
  dot(dst,x,y,.66,[156,108,69],.6);
  if(i>0&&i%15<=8&&depth>6)dot(dst,x,y+3,.5,[172,144,120],.48);

 }
}
function star(dst,x,y,size){
 if(size<.3)return;
 for(let d=-size;d<size;d+=.6){
  const r=.4+size*.23*Math.pow(1-Math.abs(d)/size,3);
  dot(dst,x+d,y,r,[255,202,86]);dot(dst,x,y+d,r,[255,208,88]);
 }
 dot(dst,x,y,.24*size,[255,255,232]);
}
function soapBubble(dst,x,y,r,alpha){
 for(let j=Math.floor(y-r-1);j<=y+r+1;j++)for(let i=Math.floor(x-r-1);i<=x+r+1;i++){
  const radius = Math.hypot(i-x,j-y);
  if(radius>r) continue;
  const q = Math.min(1,r-radius);
  const k = 4*(j*side+i);
  const glow=Math.max(0,1-(r-radius)/2.1);
  const density=alpha*q*(.25+glow*.58);
  const bg=(1-density)*dst[k+3]/255, opacity=bg+density;
  if(!opacity)continue;
  for(let c=0;c<3;c++)dst[k+c]=Math.min(255,(bg*dst[k+c]+density*([130,188,244][c]+glow*96))/opacity);
  dst[k+3]=255*opacity;
 }
 dot(dst,x-r*.37,y-r*.37,r*.18,[255,255,255],alpha);
}
function prepare(name){
 const img=source(name), reading=name==='study', greeting=name==='hello', party=name==='celebrate';
 const sleeping=name==='sleep', writing=name==='write',snack=name==='snack',hug=name==='happy';
 const blink=reading||writing||snack?source(name+'_blink'):null, offset=party?12:0;
 const tail=sleeping?null:cut(img,[74,368-offset,159,368-offset,179,398-offset,204,417-offset,226,423-offset,226,460-offset,74,460-offset],null);
 // Articulated cels for the pastry, hands and whale. Keep shoulder seams covered by the cuffs.
 const bun=snack?cut(img,[225,253,235,244,246,237,261,235,275,236,284,244,287,252,301,249,303,259,307,271,303,290,291,297,277,287,271,281,258,281,252,291,243,296,227,290,222,271]):null;
 const friend=hug?cut(img,[153,280,164,246,176,238,173,226,200,220,206,235,225,238,245,252,255,280,259,299,244,325,208,336,188,328,159,336,155,301]):null;
 const pen=writing?cut(img,[234,264,239,263,253,280,260,287,266,293,267,298,248,300,246,313,231,315,224,306,225,298,236,295,246,282,233,269]):null;
 const arm=greeting?cut(img,[150,251,165,242,178,242,183,246,186,260,196,268,198,281,209,285,208,309,202,315,185,307,178,295,171,288,165,279,166,271,145,268]):null;
 const left=party?cut(img,[141,208,168,205,180,214,191,225,200,244,200,258,180,253,144,234],12):null;
 const right=party?cut(img,[331,245,344,224,354,215,373,206,394,205,393,235,352,259,332,259],12):null;
 const boot=party?cut(img,[277,414,300,412,328,399,334,457,289,459],null):null;
 // Extend the ankle's hidden edge under the skirt before rotating the leg.
 if(boot)for(let x=287;x<311;x++)for(let y=405;y<419;y++){
   const p=(y*side+x)*4;if(!boot[p+3]){boot[p]=245;boot[p+1]=199;boot[p+2]=188;boot[p+3]=255}
 }
 return u=>{
 const dst=Buffer.alloc(img.length),phase=TAU*u;
 const jump=party?Math.max(0,sin(phase*2-.6))**1.4:0;
 const hop=party?24*jump-4*Math.max(0,-sin(phase*2-.6))**6:0;
 const bite=snack?Math.max(0,sin(phase*2-.3))**2:0;
 const snuggle=hug?.5-.5*cos(phase*2):0;
 const nod=snack?.026*sin(phase)+.016*bite:hug?-.032*snuggle+.016*sin(phase):sleeping?.015*sin(phase):writing?.018*sin(phase):reading?sin(phase-.2)*.035:greeting?.047*sin(phase):-.043*sin(phase*2);
 const breathe=1.6*sin(phase*2), tailAngle=sin(phase)*.109+.048*sin(phase*2);
 if(tail)joint(dst,tail,224,428-offset,tailAngle,160,0,-hop);
 if(boot)joint(dst,boot,297,404,-.13*jump,72,0,-hop);
 const shut=!!blink&&((u>.16&&u<.19)||(u>.76&&u<.791));
 for(let y=0;y<483;y++)for(let x=76;x<438;x++){
   const yy=y+hop,ax=x-266,ay=yy-241;
   const weight=ease((296-yy)/52),h=ease((Math.abs(ax)-69)/54)*ease((yy-200)/105)*ease((384-yy)/38);
   const bend=nod*weight;
   const shift=h*(3.9*sin(phase*2-.022*yy)+jump*5.6*Math.sign(ax));
   let X=266+ax*cos(bend)+ay*sin(bend)-shift-ease((91-yy)/40)*8*sin(phase*3);
   let Y=241-ax*sin(bend)+ay*cos(bend)+breathe*ease((405-yy)/110);
   if(snack||hug){
     // A small nod follows the hand, then rebounds. The silhouette stays grounded.
     Y-=weight*(2.3*bite+3.1*snuggle);
   }
   if(sleeping){
     // The bubble pivots at the cheek. Separate respiratory and delayed fluke joints.
     const bubble=ease((49-Math.hypot(X-152,Y-301))/25)*ease((182-X)/12);
     X+=bubble*(X-178)*.18*sin(phase*2);
     Y+=bubble*(Y-304)*.22*sin(phase*2);
     const fin=ease((X-336)/46)*ease((Y-360)/39);
     Y-=fin*(X-346)*.121*sin(phase*2-.5);
     X+=fin*(Y-408)*.13*sin(phase*2-.5);
   }
   const eye=shut&&Y>186&&Y<236&&X>210&&X<322;
   blit(dst,(y*side+x)*4,eye?blink:img,X,Y);
 }
 if(bun){
   const lift=3.1*bite+sin(phase*2-.7)*.9;
   joint(dst,bun,264,284,-.04*sin(phase+.28),60,1.3*sin(phase),-lift-breathe);
   for(let k=0;k<3;k++){
     const f=(u*2+.74-k*.05+1)%1;
     if(f<.39)dot(dst,287+k*2+3*sin(f*9),259+27*f+35*f*f,1.2,[243,189,103],.8*sin(f/.39*Math.PI));
   }
 }
 if(friend){
   joint(dst,friend,238,303,-.047*snuggle,126,1.65*snuggle,-breathe-3.1*snuggle);
   for(let k=0;k<3;k++){
     const f=(u+k/3)%1;
     const x=189-(24+16*k)*f,y=226-120*f+81*f*f;
     const r=sin(Math.PI*f)*3.4;
     dot(dst,x,y,r,[123,192,245],.9);
     dot(dst,x-1,y-1,.45*r,[231,255,255],.95)
   }
   star(dst,395,174,7*Math.max(0,sin(phase*2)));
   star(dst,419,202,5*Math.max(0,sin(phase*2-.8)));
 }
 if(arm)joint(dst,arm,206,299,.275*sin(phase*4)*(.74+.26*cos(phase)),93,0,-breathe);
 if(sleeping){
  for(let i=0;i<3;i++){
   const f=(u+i/3)%1;
   soapBubble(dst,136-52*f+8*sin(f*6),294-154*f,7+5*sin(f*7),Math.pow(sin(Math.PI*f),2));
  }
 }
 if(writing){
   // The hand pivots around the nib, with a pause for each line return.
   const f=(u*3)%1, pause=1-ease((f-.74)/.16);
   const nib=9*ease(f/.8)-9*ease((f-.8)/.2);
   joint(dst,pen,264,298,.19*sin(phase*12)*pause,49,-2+nib,-breathe-3*sin(Math.PI*ease((f-.78)/.22)));
 }
 if(reading)flip(dst,(u-.29)/.36);
 if(party){
   const spread=jump*.16-.10;
   joint(dst,left,193,242,spread,107,0,-hop-breathe);
   joint(dst,right,342,242,-spread,107,0,-hop-breathe);
   for(let i=0;i<7;i++){
     const f=(u*2+i*.143)%1;
     star(dst,(i%2?408:114)+15*sin(i+TAU*f),304-(i%4)*33-92*f,sin(f*Math.PI)*(i%2?8:12));
   }
 }else if(greeting){
   star(dst,111,217,Math.max(0,sin(phase*2))*9);
   star(dst,135,179,Math.max(0,sin(phase*2-1.4))*6);
 }
 return dst;
 }
}
async function render(name){
 const scene=prepare(name),n={hello:84,study:120,celebrate:72,write:108,sleep:132,snack:108,happy:84}[name],dir=path.join(pack,'motion');
 fs.mkdirSync(dir,{recursive:true});
 const child=spawn('ffmpeg',['-y','-v','error','-f','rawvideo','-pix_fmt','rgba','-s','512x512','-framerate',String(fps),'-i','pipe:0','-an','-c:v','libvpx-vp9','-threads','3','-row-mt','1','-cpu-used','3','-crf','20','-b:v','0','-auto-alt-ref','0','-pix_fmt','yuva420p',path.join(dir,name+'.webm')],{stdio:['pipe','ignore','inherit'],windowsHide:true});
 const done=once(child,'close');
 for(let f=0;f<n;f++)if(!child.stdin.write(scene(f/n)))await once(child.stdin,'drain');
 child.stdin.end(); const [code]=await done;
 if(code!==0)throw Error('ffmpeg exited '+code);
 console.log(name,n,'frames');
}
(async()=>{for(const name of ['hello','study','celebrate','write','sleep','snack','happy'])if(process.argv.length===2||process.argv.slice(2).includes(name))await render(name)})().catch(e=>{console.error(e);process.exitCode=1});

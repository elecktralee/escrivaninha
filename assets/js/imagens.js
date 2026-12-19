(function(){
"use strict";
var $=function(id){return document.getElementById(id)};
var cur=null,orig=null,hist=[],crop=null,baseName="imagem",hasAlpha=false;
function msg(t,err){var m=$("imgMsg");m.textContent=t||"";m.classList.toggle("err",!!err)}
function mk(w,h){var c=document.createElement("canvas");c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c}
function copyCanvas(c){var n=mk(c.width,c.height);n.getContext("2d").drawImage(c,0,0);return n}
function kb(n){return n<1024?n+" B":n<1048576?(n/1024).toFixed(0)+" KB":(n/1048576).toFixed(2)+" MB"}
/* ---- carregar ---- */
function setImage(canvas,name){
  cur=canvas;orig=copyCanvas(canvas);hist=[];crop=null;
  if(name)baseName=name.replace(/\.[^.]+$/,"").replace(/[^\w\- ]+/g,"").trim()||"imagem";
  $("imgDrop").hidden=true;$("imgWork").hidden=false;
  show();$("szW").value=cur.width;$("szH").value=cur.height;resetEnh();selectCropAll();
}
function loadFile(f){
  if(!f)return;
  if(!/^image\//.test(f.type)&&!/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name)){msg("Este arquivo não é uma imagem que o navegador abre (PNG, JPG, WebP, GIF, BMP).",true);return}
  var url=URL.createObjectURL(f),img=new Image();
  img.onload=function(){
    var c=mk(img.naturalWidth,img.naturalHeight);c.getContext("2d").drawImage(img,0,0);URL.revokeObjectURL(url);
    setImage(c,f.name);msg("");
  };
  img.onerror=function(){URL.revokeObjectURL(url);msg("Não consegui abrir esta imagem.",true)};
  img.src=url;
}
function pushHist(){hist.push(copyCanvas(cur));if(hist.length>15)hist.shift()}
function apply(c){pushHist();cur=c;crop=null;show();$("szW").value=cur.width;$("szH").value=cur.height;selectCropAll()}
function show(){
  var v=$("imgView");v.width=cur.width;v.height=cur.height;
  var ctx=v.getContext("2d");ctx.clearRect(0,0,v.width,v.height);ctx.drawImage(cur,0,0);
  $("imgInfo").textContent=cur.width+" × "+cur.height+" px";
  drawCrop();updateExInfo();
}
$("imgDrop").addEventListener("click",function(e){if(!e.target.closest("button"))$("imgFile").click()});
$("imgDrop").addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();$("imgFile").click()}});
$("imgFile").addEventListener("change",function(){loadFile(this.files[0]);this.value=""});
["dragenter","dragover"].forEach(function(ev){document.addEventListener(ev,function(e){e.preventDefault()})});
document.addEventListener("drop",function(e){e.preventDefault();if(e.dataTransfer&&e.dataTransfer.files.length)loadFile(e.dataTransfer.files[0])});
document.addEventListener("paste",function(e){
  var items=(e.clipboardData||{}).items||[];
  for(var i=0;i<items.length;i++)if(/^image\//.test(items[i].type)){loadFile(items[i].getAsFile());e.preventDefault();return}
});
$("imgNew").addEventListener("click",function(){$("imgWork").hidden=true;$("imgDrop").hidden=false});
$("imgUndo").addEventListener("click",function(){if(!hist.length){msg("Nada para desfazer.");return}cur=hist.pop();crop=null;show();selectCropAll()});
$("imgReset").addEventListener("click",function(){if(orig){pushHist();cur=copyCanvas(orig);crop=null;show();selectCropAll()}});
/* ---- captura de tela ---- */
function grabScreen(then){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia){msg("Este navegador não permite capturar a tela. Use Ctrl+V com um print, ou solte o arquivo.",true);return}
  navigator.mediaDevices.getDisplayMedia({video:true,audio:false}).then(function(stream){
    var v=document.createElement("video");v.srcObject=stream;v.muted=true;
    return v.play().then(function(){
      return new Promise(function(r){setTimeout(r,350)});
    }).then(function(){
      var c=mk(v.videoWidth,v.videoHeight);c.getContext("2d").drawImage(v,0,0);
      stream.getTracks().forEach(function(t){t.stop()});return c;
    });
  }).then(function(c){setImage(c,"captura");msg("Captura feita. Marque a área em Recortar (ou leia tudo) e use Ler texto.");if(then)then()})
  .catch(function(e){msg(e&&e.name==="NotAllowedError"?"A captura foi cancelada.":"Não consegui capturar a tela: "+(e&&e.message||e),true)});
}
$("imgGrab").addEventListener("click",function(){grabScreen()});
$("ocGrab").addEventListener("click",function(){grabScreen(function(){selectTab("ocr");runOcr()})});
/* ---- abas ---- */
function selectTab(p){
  Array.prototype.forEach.call($("imgTabs").children,function(b){b.setAttribute("aria-selected",b.getAttribute("data-p")===p?"true":"false")});
  Array.prototype.forEach.call(document.querySelectorAll(".img-panel"),function(s){s.hidden=s.getAttribute("data-p")!==p});
  $("cropBox").hidden=p!=="crop"||!crop;
  $("imgView").style.cursor=p==="crop"?"crosshair":"default";
  if(p==="enh")enhPreview();else if(p==="bg")bgPreview();else show();
  if(p==="exp")updateExInfo();
}
$("imgTabs").addEventListener("click",function(e){var b=e.target.closest("button");if(b)selectTab(b.getAttribute("data-p"))});
function curTab(){var b=$("imgTabs").querySelector('[aria-selected="true"]');return b?b.getAttribute("data-p"):"crop"}
/* ---- recorte ---- */
function selectCropAll(){crop={x:0,y:0,w:cur.width,h:cur.height};drawCrop()}
function drawCrop(){
  var box=$("cropBox");
  if(curTab()!=="crop"||!crop){box.hidden=true;return}
  var v=$("imgView"),r=v.getBoundingClientRect(),st=$("imgStage").getBoundingClientRect(),k=r.width/cur.width;
  box.hidden=false;
  box.style.left=(r.left-st.left+crop.x*k)+"px";box.style.top=(r.top-st.top+crop.y*k)+"px";
  box.style.width=(crop.w*k)+"px";box.style.height=(crop.h*k)+"px";
  box.setAttribute("data-label",Math.round(crop.w)+" × "+Math.round(crop.h));
}
window.addEventListener("resize",drawCrop);
(function(){
  var v=$("imgView"),start=null,mode="";
  function pt(e){var r=v.getBoundingClientRect(),k=cur.width/r.width;return {x:Math.max(0,Math.min(cur.width,(e.clientX-r.left)*k)),y:Math.max(0,Math.min(cur.height,(e.clientY-r.top)*k))}}
  $("imgStage").addEventListener("pointerdown",function(e){
    if(curTab()!=="crop")return;
    var p=pt(e);
    if(crop&&e.target.id==="cropBox"&&!(crop.w>=cur.width&&crop.h>=cur.height)){mode="move";start={p:p,c:{x:crop.x,y:crop.y}}}
    else{mode="new";start={p:p}}
    $("imgStage").setPointerCapture(e.pointerId);e.preventDefault();
  });
  $("imgStage").addEventListener("pointermove",function(e){
    if(!start)return;var p=pt(e);
    if(mode==="move"){
      crop.x=Math.max(0,Math.min(cur.width-crop.w,start.c.x+p.x-start.p.x));
      crop.y=Math.max(0,Math.min(cur.height-crop.h,start.c.y+p.y-start.p.y));
    }else{
      var asp=+$("cropAspect").value,dx=p.x-start.p.x,dy=p.y-start.p.y,w=Math.abs(dx),h=Math.abs(dy);
      if(asp){if(w/asp>h)h=w/asp;else w=h*asp}
      var x=dx<0?start.p.x-w:start.p.x,y=dy<0?start.p.y-h:start.p.y;
      if(x<0){w+=x;x=0;if(asp)h=w/asp}if(y<0){h+=y;y=0;if(asp)w=h*asp}
      if(x+w>cur.width){w=cur.width-x;if(asp)h=w/asp}if(y+h>cur.height){h=cur.height-y;if(asp)w=h*asp}
      crop={x:x,y:y,w:Math.max(1,w),h:Math.max(1,h)};
    }
    drawCrop();
  });
  $("imgStage").addEventListener("pointerup",function(){start=null});
})();
$("cropAll").addEventListener("click",selectCropAll);
$("cropAspect").addEventListener("change",function(){
  var a=+this.value;if(!a||!crop)return;
  var w=crop.w,h=w/a;if(crop.y+h>cur.height){h=cur.height-crop.y;w=h*a}if(crop.x+w>cur.width){w=cur.width-crop.x;h=w/a}
  crop.w=w;crop.h=h;drawCrop();
});
$("cropApply").addEventListener("click",function(){
  if(!crop||crop.w<2||crop.h<2){msg("Marque uma área maior.",true);return}
  var c=mk(crop.w,crop.h);c.getContext("2d").drawImage(cur,Math.round(crop.x),Math.round(crop.y),c.width,c.height,0,0,c.width,c.height);
  apply(c);msg("Recortado.");
});
$("cropAuto").addEventListener("click",function(){
  var ctx=cur.getContext("2d"),d=ctx.getImageData(0,0,cur.width,cur.height).data,w=cur.width,h=cur.height;
  var bg=[d[0],d[1],d[2],d[3]];
  function diff(i){return Math.abs(d[i]-bg[0])+Math.abs(d[i+1]-bg[1])+Math.abs(d[i+2]-bg[2])+Math.abs(d[i+3]-bg[3])>40}
  var x0=w,y0=h,x1=-1,y1=-1;
  for(var y=0;y<h;y++)for(var x=0;x<w;x++)if(diff((y*w+x)*4)){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1<0){msg("A imagem é de uma cor só, não há o que cortar.");return}
  var pad=Math.round(Math.min(w,h)*0.01);
  crop={x:Math.max(0,x0-pad),y:Math.max(0,y0-pad),w:Math.min(w,x1+pad+1)-Math.max(0,x0-pad),h:Math.min(h,y1+pad+1)-Math.max(0,y0-pad)};
  drawCrop();msg("Bordas vazias marcadas. Clique em Aplicar recorte.");
});
/* ---- tamanho ---- */
var szRatio=1;
function resizeTo(w,h){
  var c=mk(w,h),ctx=c.getContext("2d");ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  /* reduz em etapas de metade para não serrilhar */
  var src=cur,sw=src.width,sh=src.height;
  while(sw/2>w&&sh/2>h){var t=mk(sw/2,sh/2),tc=t.getContext("2d");tc.imageSmoothingQuality="high";tc.drawImage(src,0,0,t.width,t.height);src=t;sw=t.width;sh=t.height}
  ctx.drawImage(src,0,0,c.width,c.height);return c;
}
$("szW").addEventListener("input",function(){if($("szLock").checked)$("szH").value=Math.round(this.value*cur.height/cur.width)});
$("szH").addEventListener("input",function(){if($("szLock").checked)$("szW").value=Math.round(this.value*cur.width/cur.height)});
$("szPct").addEventListener("input",function(){$("szPctVal").textContent=this.value+"%";$("szW").value=Math.round(cur.width*this.value/100);$("szH").value=Math.round(cur.height*this.value/100)});
$("szPreset").addEventListener("change",function(){
  if(!this.value)return;$("szW").value=this.value;$("szH").value=Math.round(this.value*cur.height/cur.width);$("szLock").checked=true;
});
$("szApply").addEventListener("click",function(){
  var w=+$("szW").value,h=+$("szH").value;
  if(!(w>0&&h>0)||w>12000||h>12000){msg("Informe largura e altura entre 1 e 12000 px.",true);return}
  apply(resizeTo(w,h));msg("Redimensionada para "+w+" × "+h+" px.");
});
/* ---- melhorar ---- */
function resetEnh(){["enB","enC","enS","enN"].forEach(function(i){$(i).value=0;$(i+"Val").textContent="0"})}
function enhance(src,o){
  var w=src.width,h=src.height,ctx=src.getContext("2d"),id=ctx.getImageData(0,0,w,h),d=id.data;
  var b=o.b*2.55,c=(259*(o.c*2.55+255))/(255*(259-o.c*2.55)),s=1+o.s/100;
  if(o.doc){
    var g=new Uint8ClampedArray(w*h);
    for(var i=0,j=0;i<d.length;i+=4,j++)g[j]=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];
    /* fundo = desfoque grande; divide para uniformizar a iluminação */
    var sm=mk(Math.max(8,w/24),Math.max(8,h/24)),sc=sm.getContext("2d");sc.imageSmoothingQuality="high";sc.drawImage(src,0,0,sm.width,sm.height);
    var bg=mk(w,h),bc=bg.getContext("2d");bc.imageSmoothingQuality="high";bc.drawImage(sm,0,0,w,h);
    var bd=bc.getImageData(0,0,w,h).data;
    for(var k=0,m=0;k<d.length;k+=4,m++){
      var bgv=0.299*bd[k]+0.587*bd[k+1]+0.114*bd[k+2]||1,v=Math.min(255,g[m]/bgv*255);
      v=v>205?255:v<110?Math.max(0,v*0.55):v;
      d[k]=d[k+1]=d[k+2]=v;
    }
  }else{
    for(var p=0;p<d.length;p+=4){
      var r=d[p]+b,gg=d[p+1]+b,bb=d[p+2]+b;
      r=c*(r-128)+128;gg=c*(gg-128)+128;bb=c*(bb-128)+128;
      var l=0.299*r+0.587*gg+0.114*bb;
      r=l+(r-l)*s;gg=l+(gg-l)*s;bb=l+(bb-l)*s;
      d[p]=r;d[p+1]=gg;d[p+2]=bb;
    }
  }
  var out=mk(w,h);out.getContext("2d").putImageData(id,0,0);
  if(o.n>0){
    var amt=o.n/100*1.6,s2=out.getContext("2d").getImageData(0,0,w,h),a=s2.data,cp=new Uint8ClampedArray(a);
    for(var y=1;y<h-1;y++)for(var x=1;x<w-1;x++){
      var q=(y*w+x)*4;
      for(var ch=0;ch<3;ch++){
        var v2=cp[q+ch]*(1+4*amt)-amt*(cp[q-4+ch]+cp[q+4+ch]+cp[q-w*4+ch]+cp[q+w*4+ch]);
        a[q+ch]=v2;
      }
    }
    out.getContext("2d").putImageData(s2,0,0);
  }
  return out;
}
function enhOpts(){return {b:+$("enB").value,c:+$("enC").value,s:+$("enS").value,n:+$("enN").value,doc:false}}
var enhDoc=false;
function enhPreview(){
  var o=enhOpts();o.doc=enhDoc;
  var k=Math.min(1,1000/Math.max(cur.width,cur.height)),sm=k<1?resizeFrom(cur,cur.width*k,cur.height*k):cur;
  var out=enhance(sm,o),v=$("imgView");
  v.width=cur.width;v.height=cur.height;v.getContext("2d").drawImage(out,0,0,cur.width,cur.height);
  $("cropBox").hidden=true;
}
function resizeFrom(src,w,h){var c=mk(w,h),x=c.getContext("2d");x.imageSmoothingQuality="high";x.drawImage(src,0,0,c.width,c.height);return c}
["enB","enC","enS","enN"].forEach(function(id){$(id).addEventListener("input",function(){$(id+"Val").textContent=this.value;enhDoc=false;enhPreview()})});
$("enZero").addEventListener("click",function(){resetEnh();enhDoc=false;enhPreview()});
$("enDoc").addEventListener("click",function(){enhDoc=true;enhPreview();msg("Prévia do modo documento (fundo branco e texto escuro). Clique em Aplicar para manter.")});
$("enAuto").addEventListener("click",function(){
  /* estica níveis pelos percentis 1–99 e dá um pouco de nitidez */
  var ctx=cur.getContext("2d"),d=ctx.getImageData(0,0,cur.width,cur.height).data,hist=new Uint32Array(256),n=0;
  for(var i=0;i<d.length;i+=16){hist[Math.round(0.299*d[i]+0.587*d[i+1]+0.114*d[i+2])]++;n++}
  var acc=0,lo=0,hi=255;
  for(var a=0;a<256;a++){acc+=hist[a];if(acc>=n*0.01){lo=a;break}}acc=0;
  for(var b=255;b>=0;b--){acc+=hist[b];if(acc>=n*0.01){hi=b;break}}
  var span=Math.max(40,hi-lo),mid=(lo+hi)/2;
  var contrast=Math.min(70,Math.round((255/span-1)*55)),bright=Math.round((128-mid)/2.55*0.6);
  $("enC").value=Math.max(-60,contrast);$("enB").value=Math.max(-60,Math.min(60,bright));$("enS").value=12;$("enN").value=25;
  ["enB","enC","enS","enN"].forEach(function(i){$(i+"Val").textContent=$(i).value});
  enhDoc=false;enhPreview();msg("Ajuste automático sugerido. Mexa nos controles ou clique em Aplicar.");
});
$("enApply").addEventListener("click",function(){
  var o=enhOpts();o.doc=enhDoc;apply(enhance(cur,o));resetEnh();enhDoc=false;msg("Melhoria aplicada.");
});
/* ---- fundo ---- */
var bgPick=null;
function hex2rgb(h){var n=parseInt(h.slice(1),16);return [n>>16&255,n>>8&255,n&255]}
function rgb2hex(r,g,b){return "#"+[r,g,b].map(function(v){return ("0"+Math.round(v).toString(16)).slice(-2)}).join("")}
function bgSetColor(r,g,b){$("bgColor").value=rgb2hex(r,g,b);bgPreview()}
function bgMask(src,o){
  var w=src.width,h=src.height,d=src.getContext("2d").getImageData(0,0,w,h).data,n=w*h,m=new Uint8Array(n);
  var tr=o.rgb[0],tg=o.rgb[1],tb=o.rgb[2],tol=o.tol,tol2=tol*tol*3/ (1) ;
  function match(i){var q=i*4;if(d[q+3]<8)return true;var dr=d[q]-tr,dg=d[q+1]-tg,db=d[q+2]-tb;return dr*dr+dg*dg+db*db<=tol*tol*3}
  if(!o.edge){for(var i=0;i<n;i++)if(match(i))m[i]=1}
  else{
    var st=new Int32Array(n),sp=0,seen=new Uint8Array(n);
    function push(i){if(!seen[i]){seen[i]=1;if(match(i)){m[i]=1;st[sp++]=i}}}
    for(var x=0;x<w;x++){push(x);push((h-1)*w+x)}
    for(var y=0;y<h;y++){push(y*w);push(y*w+w-1)}
    while(sp){
      var i2=st[--sp],x2=i2%w,y2=(i2-x2)/w;
      if(x2>0)push(i2-1);if(x2<w-1)push(i2+1);if(y2>0)push(i2-w);if(y2<h-1)push(i2+w);
    }
  }
  return m;
}
function bgRender(src,o,preview){
  var w=src.width,h=src.height,ctx=src.getContext("2d"),id=ctx.getImageData(0,0,w,h),d=id.data,m=bgMask(src,o);
  var a=new Float32Array(w*h);
  for(var i=0;i<a.length;i++)a[i]=m[i]?0:1;
  if(o.soft>0){
    /* suaviza a borda: desfoque da máscara; só escurece (nunca cobre o objeto) */
    var r=o.soft,t=new Float32Array(w*h),out=new Float32Array(w*h),x,y,k,sum;
    for(y=0;y<h;y++){for(x=0;x<w;x++){sum=0;for(k=-r;k<=r;k++)sum+=a[y*w+Math.max(0,Math.min(w-1,x+k))];t[y*w+x]=sum/(2*r+1)}}
    for(x=0;x<w;x++){for(y=0;y<h;y++){sum=0;for(k=-r;k<=r;k++)sum+=t[Math.max(0,Math.min(h-1,y+k))*w+x];out[y*w+x]=sum/(2*r+1)}}
    for(var j=0;j<a.length;j++)a[j]=Math.min(a[j]===1?1:a[j],a[j]===0?0:out[j]);
    for(var j2=0;j2<a.length;j2++)if(m[j2])a[j2]=Math.min(a[j2],out[j2]);
  }
  var bgc=o.fill==="white"?[255,255,255]:o.fill==="color"?hex2rgb($("bgOutColor").value):null;
  for(var p=0,q=0;p<a.length;p++,q+=4){
    var al=a[p]*(d[q+3]/255);
    if(bgc){d[q]=d[q]*al+bgc[0]*(1-al);d[q+1]=d[q+1]*al+bgc[1]*(1-al);d[q+2]=d[q+2]*al+bgc[2]*(1-al);d[q+3]=255}
    else d[q+3]=Math.round(al*255);
  }
  var c=mk(w,h);c.getContext("2d").putImageData(id,0,0);return c;
}
function bgOpts(){return {rgb:hex2rgb($("bgColor").value),tol:+$("bgTol").value,soft:+$("bgSoft").value,edge:$("bgEdge").checked,fill:$("bgOut").value}}
function bgPreview(){
  if(curTab()!=="bg")return;
  var k=Math.min(1,1000/Math.max(cur.width,cur.height)),sm=k<1?resizeFrom(cur,cur.width*k,cur.height*k):cur,o=bgOpts();
  o.soft=Math.round(o.soft*k);
  var out=bgRender(sm,o),v=$("imgView");v.width=cur.width;v.height=cur.height;
  var x=v.getContext("2d");x.clearRect(0,0,v.width,v.height);x.drawImage(out,0,0,cur.width,cur.height);$("cropBox").hidden=true;
}
$("imgStage").addEventListener("click",function(e){
  if(curTab()!=="bg"||e.target.id!=="imgView")return;
  var v=$("imgView"),r=v.getBoundingClientRect(),px=Math.floor((e.clientX-r.left)*cur.width/r.width),py=Math.floor((e.clientY-r.top)*cur.height/r.height);
  var d=cur.getContext("2d").getImageData(Math.max(0,Math.min(cur.width-1,px)),Math.max(0,Math.min(cur.height-1,py)),1,1).data;
  bgSetColor(d[0],d[1],d[2]);
});
$("bgDetect").addEventListener("click",function(){
  var ctx=cur.getContext("2d"),w=cur.width,h=cur.height,pts=[[0,0],[w-1,0],[0,h-1],[w-1,h-1],[w>>1,0],[w>>1,h-1],[0,h>>1],[w-1,h>>1]],rs=[],gs=[],bs=[];
  pts.forEach(function(p){var d=ctx.getImageData(p[0],p[1],1,1).data;rs.push(d[0]);gs.push(d[1]);bs.push(d[2])});
  function med(a){a.sort(function(x,y){return x-y});return a[a.length>>1]}
  bgSetColor(med(rs),med(gs),med(bs));
});
["bgTol","bgSoft"].forEach(function(id){$(id).addEventListener("input",function(){$(id+"Val").textContent=this.value;bgPreview()})});
$("bgEdge").addEventListener("change",bgPreview);$("bgColor").addEventListener("input",bgPreview);
$("bgOut").addEventListener("change",function(){$("bgOutColorWrap").hidden=this.value!=="color";bgPreview()});
$("bgOutColor").addEventListener("input",bgPreview);
$("bgApply").addEventListener("click",function(){
  var c=bgRender(cur,bgOpts());apply(c);
  if($("bgOut").value==="alpha"){$("exFmt").value="image/png"}
  $("bgStatus").textContent="";msg("Fundo removido. Para manter a transparência, exporte em PNG (já deixei marcado).");
  selectTab("bg");
});
var aiMod=null;
$("bgAi").addEventListener("click",function(){
  var st=$("bgStatus");st.textContent="Carregando o modelo de IA (baixa uns 40 MB na primeira vez)…";$("bgAi").disabled=true;
  (aiMod||(aiMod=import("https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.5.5/+esm"))).then(function(mod){
    var fn=mod.removeBackground||(mod.default&&mod.default.removeBackground)||mod.default;
    return encode(cur,"image/png").then(function(blob){
      return fn(blob,{progress:function(key,cur2,tot){if(tot)st.textContent="IA: "+String(key).replace("fetch:","baixando ").replace("compute:inference","processando")+" "+Math.round(cur2/tot*100)+"%"}});
    });
  }).then(function(out){
    var url=URL.createObjectURL(out),img=new Image();
    img.onload=function(){var c=mk(img.naturalWidth,img.naturalHeight);c.getContext("2d").drawImage(img,0,0);URL.revokeObjectURL(url);
      apply(c);$("exFmt").value="image/png";st.textContent="Pronto. Confira as bordas; se sobrou algo, use o método clássico por cima.";$("bgAi").disabled=false;selectTab("bg")};
    img.src=url;
  }).catch(function(e){aiMod=null;$("bgAi").disabled=false;st.textContent="A IA não carregou ("+(e&&e.message||e)+"). Confira a conexão ou use o método clássico.";});
});
/* ---- girar ---- */
function rotate(deg){
  var rad=deg*Math.PI/180,sw=cur.width,sh=cur.height,cs=Math.abs(Math.cos(rad)),sn=Math.abs(Math.sin(rad));
  var c=mk(sw*cs+sh*sn,sw*sn+sh*cs),x=c.getContext("2d");
  if(deg%90!==0){x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height)}
  x.translate(c.width/2,c.height/2);x.rotate(rad);x.drawImage(cur,-sw/2,-sh/2);return c;
}
Array.prototype.forEach.call(document.querySelectorAll("[data-rot]"),function(b){b.addEventListener("click",function(){apply(rotate(+b.getAttribute("data-rot")))})});
Array.prototype.forEach.call(document.querySelectorAll("[data-flip]"),function(b){b.addEventListener("click",function(){
  var c=mk(cur.width,cur.height),x=c.getContext("2d");
  if(b.getAttribute("data-flip")==="h"){x.translate(c.width,0);x.scale(-1,1)}else{x.translate(0,c.height);x.scale(1,-1)}
  x.drawImage(cur,0,0);apply(c);
})});
$("rtAng").addEventListener("input",function(){$("rtVal").textContent=this.value+"°"});
$("rtApply").addEventListener("click",function(){var a=+$("rtAng").value;if(!a)return;apply(rotate(a));$("rtAng").value=0;$("rtVal").textContent="0°"});
/* ---- exportar ---- */
function encode(c,type,q){return new Promise(function(r){c.toBlob(r,type,q)})}
function exportCanvas(){
  var mw=+$("exMaxW").value,c=cur;
  if(mw>0&&c.width>mw)c=resizeFrom(c,mw,c.height*mw/c.width);
  if($("exFmt").value==="image/jpeg"){var f=mk(c.width,c.height),x=f.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,f.width,f.height);x.drawImage(c,0,0);c=f}
  return c;
}
function exportBlob(){
  var type=$("exFmt").value,q=+$("exQ").value/100,limit=(+$("exKb").value||0)*1024,c=exportCanvas();
  if(!limit||type==="image/png")return encode(c,type,q).then(function(b){return {blob:b,note:limit&&type==="image/png"?"PNG não tem qualidade ajustável; use JPG ou WebP para limitar o tamanho.":""}});
  var lo=0.1,hi=q,best=null,i=0;
  function step(){
    var mid=(lo+hi)/2;
    return encode(c,type,mid).then(function(b){
      if(b.size<=limit){best=b;lo=mid}else hi=mid;
      if(++i<9)return step();
    });
  }
  return encode(c,type,q).then(function(b0){
    if(b0.size<=limit)return {blob:b0,note:""};
    return step().then(function(){
      if(best)return {blob:best,note:"qualidade reduzida para caber em "+kb(limit)};
      /* ainda grande: diminui as dimensões */
      var s=0.9;
      function shrink(){
        var cc=resizeFrom(c,c.width*s,c.height*s);
        return encode(cc,type,0.6).then(function(b){
          if(b.size<=limit||s<0.12)return {blob:b,note:"dimensões reduzidas a "+Math.round(s*100)+"% para caber"+(b.size>limit?" (não foi possível chegar ao limite)":"")};
          s*=0.85;return shrink();
        });
      }
      return shrink();
    });
  });
}
var exTimer=null;
function updateExInfo(){
  clearTimeout(exTimer);
  if(curTab()!=="exp"||!cur)return;
  exTimer=setTimeout(function(){exportBlob().then(function(r){$("exInfo").textContent="Tamanho estimado: "+kb(r.blob.size)+(r.note?" · "+r.note:"")})},250);
}
["exFmt","exQ","exKb","exMaxW"].forEach(function(id){$(id).addEventListener("input",function(){if(id==="exQ")$("exQVal").textContent=this.value+"%";updateExInfo()})});
$("exGo").addEventListener("click",function(){
  exportBlob().then(function(r){
    var ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[$("exFmt").value];
    var a=document.createElement("a");a.href=URL.createObjectURL(r.blob);a.download=baseName+"-editada."+ext;document.body.appendChild(a);a.click();a.remove();
    msg("Baixada: "+kb(r.blob.size)+(r.note?" · "+r.note:""));
  });
});
$("exCopy").addEventListener("click",function(){
  if(!navigator.clipboard||!window.ClipboardItem){msg("Este navegador não copia imagens. Use Baixar imagem.",true);return}
  encode(cur,"image/png").then(function(b){return navigator.clipboard.write([new ClipboardItem({"image/png":b})])}).then(function(){msg("Imagem copiada.")},function(){msg("Não consegui copiar. Use Baixar imagem.",true)});
});
$("exPdf").addEventListener("click",function(){
  if(typeof PDFLib==="undefined"){msg("A biblioteca de PDF não carregou.",true);return}
  var c=exportCanvas();
  encode(c,"image/jpeg",+$("exQ").value/100).then(function(b){return b.arrayBuffer()}).then(function(buf){
    return PDFLib.PDFDocument.create().then(function(doc){
      return doc.embedJpg(buf).then(function(img){
        var pg=doc.addPage([img.width*0.75,img.height*0.75]);pg.drawImage(img,{x:0,y:0,width:pg.getWidth(),height:pg.getHeight()});return doc.save();
      });
    });
  }).then(function(bytes){
    var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));a.download=baseName+".pdf";document.body.appendChild(a);a.click();a.remove();msg("PDF baixado.");
  });
});
/* ---- OCR ---- */
var worker=null,workerLang="";
function runOcr(){
  if(typeof Tesseract==="undefined"){$("ocStatus").textContent="A biblioteca de OCR não carregou. Confira a conexão e recarregue.";return}
  var lang=$("ocLang").value;$("ocStatus").textContent="Preparando o OCR (na primeira vez baixa o idioma)…";
  var src=cur;
  /* amplia imagens pequenas e põe fundo branco em PNG transparente */
  var k=src.width<1600?Math.min(3,1600/src.width):1,c=mk(src.width*k+40,src.height*k+40),x=c.getContext("2d");
  x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality="high";x.drawImage(src,20,20,src.width*k,src.height*k);
  var p=(worker&&workerLang===lang)?Promise.resolve(worker):Promise.resolve(worker&&worker.terminate()).then(function(){
    return Tesseract.createWorker(lang,1,{logger:function(m){if(m.status==="recognizing text")$("ocStatus").textContent="Lendo… "+Math.round(m.progress*100)+"%"}});
  }).then(function(w){worker=w;workerLang=lang;return w});
  p.then(function(w){return w.setParameters({tessedit_pageseg_mode:"3",user_defined_dpi:"300"}).then(function(){return w.recognize(c)})}).then(function(res){
    var t=(res.data.text||"").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
    $("ocOut").value=t;
    $("ocStatus").textContent=t?"Pronto · confiança média "+Math.round(res.data.confidence)+"%. Confira o texto: o OCR pode errar.":"Não encontrei texto. Tente recortar só a área do texto ou melhorar o contraste.";
  }).catch(function(e){$("ocStatus").textContent="Erro no OCR: "+(e&&e.message||e)});
}
$("ocGo").addEventListener("click",runOcr);
$("ocCopy").addEventListener("click",function(){
  var t=$("ocOut").value;if(!t)return;
  (navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(function(){msg("Texto copiado.")},function(){$("ocOut").select();msg("Selecionei o texto: copie com Ctrl+C.")});
});
$("ocTxt").addEventListener("click",function(){
  var t=$("ocOut").value;if(!t)return;
  var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:"text/plain;charset=utf-8"}));a.download=baseName+".txt";document.body.appendChild(a);a.click();a.remove();
});
})();

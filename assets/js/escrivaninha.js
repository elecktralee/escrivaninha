(function(){
"use strict";
var $=function(id){return document.getElementById(id)};
var state={mode:"pdfmd",file:null,base:"documento",images:[],busy:false,pdfBytes:null};

/* ---------- theme ---------- */
var THEMES=[["glass","◐","Vidro","vidro fosco","Vidro"],["dark","☾","Escuro","escuro","Escuro"],["pixel","✦","Noite neon","pixel art noite neon","Neon"]];
$("themeBtn").addEventListener("click",function(){
  var cur=document.documentElement.getAttribute("data-theme")||"glass";
  var i=0; for(var k=0;k<THEMES.length;k++){ if(THEMES[k][0]===cur) i=k; }
  var next=THEMES[(i+1)%THEMES.length];
  document.documentElement.setAttribute("data-theme",next[0]);
  $("themeBtn").innerHTML='<span aria-hidden="true">'+next[1]+'</span> <span class="t-full">'+next[2]+'</span><span class="t-short">'+next[4]+'</span>';
  $("themeBtn").setAttribute("aria-label","Tema atual: "+next[3]+". Trocar tema");
  $("themeBtn").title="Trocar tema: vidro, escuro, noite neon";
});

/* Brilhinho pixel seguindo o ponteiro, só na noite neon. */
(function(){
  var fine=window.matchMedia&&window.matchMedia("(pointer:fine)").matches;
  var calm=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(!fine||calm) return;
  var colors=["#ff2e88","#22d3ee","#ffd166","#c4b5fd"],last=0,n=0;
  document.addEventListener("pointermove",function(ev){
    if(document.documentElement.getAttribute("data-theme")!=="pixel") return;
    var now=performance.now();
    if(now-last<85) return;
    last=now;
    var s=document.createElement("span");
    s.className="px-sparkle";s.setAttribute("aria-hidden","true");
    s.style.left=ev.clientX+"px";s.style.top=ev.clientY+"px";
    s.style.color=colors[n++%colors.length];
    document.body.appendChild(s);
    setTimeout(function(){s.remove();},820);
  },{passive:true});
})();

/* ---------- tabs ---------- */
function setMode(mode){
  state.mode=mode;
  $("tabPdf").setAttribute("aria-selected",mode==="pdfmd"?"true":"false");
  $("tabOcr").setAttribute("aria-selected",mode==="ocr"?"true":"false");
  $("pdfOptions").hidden=mode!=="pdfmd";
  $("ocrOptions").hidden=mode!=="ocr";
  if(mode==="pdfmd"){
    $("dropTitle").textContent="Solte um PDF aqui";
    $("dropSub").textContent="ou clique para escolher — seu arquivo fica no seu aparelho";
    $("chooseBtn").textContent="Escolher PDF";
    $("cardFoot").textContent="PDF · sem cadastro · roda no navegador";
    $("fileInput").accept="application/pdf,.pdf";
  }else{
    $("dropTitle").textContent="Solte um PDF, JPG ou PNG";
    $("dropSub").textContent="escaneado, foto ou print — o OCR extrai o texto aqui mesmo";
    $("chooseBtn").textContent="Escolher arquivo";
    $("cardFoot").textContent="PDF · JPG · PNG · OCR roda no navegador";
    $("fileInput").accept="application/pdf,.pdf,image/jpeg,image/png,.jpg,.jpeg,.png";
  }
}
$("tabPdf").addEventListener("click",function(){setMode("pdfmd")});
$("tabOcr").addEventListener("click",function(){setMode("ocr")});
$("ctaBtn").addEventListener("click",function(){
  $("converterCard").scrollIntoView({behavior:"smooth",block:"center"});
  $("drop").focus();
});

/* ---------- file picking / drop ---------- */
var drop=$("drop"),input=$("fileInput");
drop.addEventListener("click",function(){input.click()});
drop.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();input.click()}});
input.addEventListener("change",function(){if(input.files[0])handleFile(input.files[0]);input.value=""});
["dragenter","dragover"].forEach(function(ev){
  document.addEventListener(ev,function(e){e.preventDefault();drop.classList.add("over")});
});
["dragleave","drop"].forEach(function(ev){
  document.addEventListener(ev,function(e){e.preventDefault();if(ev==="drop"||e.target===document)drop.classList.remove("over")});
});
document.addEventListener("drop",function(e){
  if(e.target&&e.target.closest&&e.target.closest("#toolPanel"))return;
  var f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];
  if(f)handleFile(f);
});
$("againBtn").addEventListener("click",function(){
  $("workspace").classList.remove("show");
  $("converterCard").scrollIntoView({behavior:"smooth",block:"center"});
});

/* ---------- helpers ---------- */
function fmtSize(n){
  if(n<1024)return n+" B";
  if(n<1024*1024)return (n/1024).toFixed(0)+" KB";
  return (n/1048576).toFixed(1).replace(".",",")+" MB";
}
function baseName(name){return name.replace(/\.[^.]+$/,"").replace(/[^\w\- ]+/g,"").trim()||"documento"}
function setStatus(msg,isErr){
  var s=$("status");s.textContent=msg||"";s.classList.toggle("err",!!isErr);
}
function setProgress(frac){
  var p=$("progress");
  if(frac===null){p.classList.remove("show");return}
  p.classList.add("show");
  $("progressBar").style.width=Math.round(Math.max(0,Math.min(1,frac))*100)+"%";
}
function showWorkspace(file){
  $("workspace").classList.add("show");
  $("wsName").textContent=file?file.name:"Exemplo";
  $("wsStats").textContent="";
  $("output").value="";
  $("preview").innerHTML="";
  $("originalPane").innerHTML="";
  $("scanBanner").classList.remove("show");
  $("imagesStrip").classList.remove("show");
  $("thumbs").innerHTML="";
  state.images=[];
  setTimeout(function(){$("workspace").scrollIntoView({behavior:"smooth",block:"start"})},60);
}
function updateStats(extra){
  var text=$("output").value;
  var words=text.trim()?text.trim().split(/\s+/).length:0;
  var parts=[];
  if(extra)parts.push(extra);
  parts.push(words.toLocaleString("pt-BR")+" palavras");
  parts.push("resultado "+fmtSize(new Blob([text]).size));
  if(state.file)parts.push("original "+fmtSize(state.file.size));
  if(state.images.length)parts.push(state.images.length+(state.images.length===1?" imagem":" imagens"));
  $("wsStats").textContent=parts.join(" · ");
  $("zipBtn").hidden=state.images.length===0;
  var ext=state.mode==="ocr"?document.querySelector('input[name="ocrFmt"]:checked').value:"md";
  $("downloadBtn").textContent="Baixar ."+ext;
  $("outLabel").textContent=state.mode==="ocr"?"TEXTO DO OCR":"MARKDOWN";
}

/* ---------- view toggle / preview ---------- */
function esc(s){return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}
function renderPreview(){
  var md=$("output").value;
  var imgMap={};
  state.images.forEach(function(im){imgMap["images/"+im.name]=im.dataUrl});
  var lines=md.split("\n"),html="",inList=false,inTable=false;
  function inline(t){
    t=esc(t);
    t=t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g,function(m,alt,src){
      var real=imgMap[src];
      if(!real)return m; /* only images extracted by this page render */
      var safeAlt=alt.replace(/"/g,"&quot;");
      return '<img alt="'+safeAlt+'" src="'+real+'">';
    });
    t=t.replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>");
    t=t.replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<em>$2</em>");
    t=t.replace(/`([^`]+)`/g,"<code>$1</code>");
    return t;
  }
  for(var i=0;i<lines.length;i++){
    var line=lines[i];
    var pg=line.match(/^<!--\s*(Página\s+\d+)\s*-->$/);
    if(pg){if(inList){html+="</ul>";inList=false}if(inTable){html+="</table>";inTable=false}
      html+='<div class="pgmark">'+esc(pg[1].toUpperCase())+"</div>";continue}
    if(/^\|.*\|$/.test(line.trim())){
      if(/^\|[\s:\-|]+\|$/.test(line.trim()))continue;
      var cells=line.trim().replace(/^\||\|$/g,"").split("|");
      if(!inTable){html+="<table>";inTable=true;
        html+="<tr>"+cells.map(function(c){return "<th>"+inline(c.trim())+"</th>"}).join("")+"</tr>";continue}
      html+="<tr>"+cells.map(function(c){return "<td>"+inline(c.trim())+"</td>"}).join("")+"</tr>";continue;
    }
    if(inTable){html+="</table>";inTable=false}
    var h=line.match(/^(#{1,4})\s+(.*)$/);
    if(h){if(inList){html+="</ul>";inList=false}
      html+="<h"+h[1].length+">"+inline(h[2])+"</h"+h[1].length+">";continue}
    var li=line.match(/^\s*[-*]\s+(.*)$/);
    if(li){if(!inList){html+="<ul>";inList=true}html+="<li>"+inline(li[1])+"</li>";continue}
    if(inList){html+="</ul>";inList=false}
    if(!line.trim())continue;
    html+="<p>"+inline(line)+"</p>";
  }
  if(inList)html+="</ul>";
  if(inTable)html+="</table>";
  $("preview").innerHTML=html||"<p>Nada para mostrar ainda.</p>";
}
function setView(preview){
  $("viewCode").setAttribute("aria-pressed",preview?"false":"true");
  $("viewPreview").setAttribute("aria-pressed",preview?"true":"false");
  $("output").style.display=preview?"none":"block";
  $("preview").style.display=preview?"block":"none";
  if(preview)renderPreview();
}
$("viewCode").addEventListener("click",function(){setView(false)});
$("viewPreview").addEventListener("click",function(){setView(true)});
$("output").addEventListener("input",function(){updateStats(state.statsExtra)});

/* ---------- copy / download ---------- */
$("copyBtn").addEventListener("click",function(){
  var text=$("output").value;
  function done(){$("copyBtn").textContent="Copiado ✓";setTimeout(function(){$("copyBtn").textContent="Copiar"},1800)}
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(done,function(){fallback()});
  }else fallback();
  function fallback(){
    setView(false);$("output").select();
    try{document.execCommand("copy");done()}catch(e){setStatus("Não consegui copiar automaticamente — selecione o texto e copie.",true)}
  }
});
function downloadBlob(blob,name){
  var a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href)},4000);
}
$("downloadBtn").addEventListener("click",function(){
  var ext=state.mode==="ocr"?document.querySelector('input[name="ocrFmt"]:checked').value:"md";
  downloadBlob(new Blob([$("output").value],{type:"text/markdown;charset=utf-8"}),state.base+"."+ext);
});
$("zipBtn").addEventListener("click",function(){
  if(typeof JSZip==="undefined"){setStatus("A biblioteca de .zip não carregou — baixe o .md e as imagens separadamente.",true);return}
  var zip=new JSZip();
  zip.file(state.base+".md",$("output").value);
  var folder=zip.folder("images");
  state.images.forEach(function(im){folder.file(im.name,im.blob)});
  zip.generateAsync({type:"blob"}).then(function(blob){
    downloadBlob(blob,state.base+".zip");
  });
});

/* ---------- password ---------- */
var pwdResolve=null;
function askPassword(wrong){
  return new Promise(function(resolve){
    pwdResolve=resolve;
    $("pwdText").textContent=wrong?"Senha incorreta. Tente de novo — ela é usada só aqui, no seu navegador."
      :"Digite a senha de abertura. Ela é usada só aqui, no seu navegador.";
    $("pwdInput").value="";
    $("pwdBack").classList.add("show");
    setTimeout(function(){$("pwdInput").focus()},50);
  });
}
function closePwd(val){
  $("pwdBack").classList.remove("show");
  if(pwdResolve){pwdResolve(val);pwdResolve=null}
}
$("pwdOk").addEventListener("click",function(){closePwd($("pwdInput").value)});
$("pwdCancel").addEventListener("click",function(){closePwd(null)});
$("pwdInput").addEventListener("keydown",function(e){if(e.key==="Enter")closePwd($("pwdInput").value)});

/* ---------- PDF loading ---------- */
function loadPdf(bytes){
  if(typeof pdfjsLib==="undefined")
    return Promise.reject(new Error("A biblioteca de PDF não carregou. Confira sua conexão e recarregue a página."));
  pdfjsLib.GlobalWorkerOptions.workerSrc=
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  var task=pdfjsLib.getDocument({data:bytes});
  task.onPassword=function(updatePassword,reason){
    askPassword(reason===2).then(function(pwd){
      if(pwd===null)task.destroy();
      else updatePassword(pwd);
    });
  };
  return task.promise;
}
function renderPageCanvas(page,targetWidth,maxScale){
  var vp1=page.getViewport({scale:1});
  var scale=Math.min(targetWidth/vp1.width,maxScale||2.4);
  var vp=page.getViewport({scale:scale});
  var canvas=document.createElement("canvas");
  canvas.width=Math.floor(vp.width);canvas.height=Math.floor(vp.height);
  return page.render({canvasContext:canvas.getContext("2d"),viewport:vp}).promise.then(function(){return canvas});
}
function addOriginalFigure(node,label){
  var fig=document.createElement("figure");
  fig.appendChild(node);
  var cap=document.createElement("figcaption");cap.textContent=label;
  fig.appendChild(cap);
  $("originalPane").appendChild(fig);
  return fig;
}

/* ---------- text extraction ---------- */
function cleanText(s){
  return s.replace(/ﬁ/g,"fi").replace(/ﬂ/g,"fl").replace(/ﬀ/g,"ff")
          .replace(/ﬃ/g,"ffi").replace(/ﬄ/g,"ffl")
          .replace(/\u00ad/g,"").replace(/\s+/g," ").trim();
}
function pageLines(items,pageWidth){
  var its=items.filter(function(it){return it.str&&it.str.trim()}).map(function(it){
    var size=Math.hypot(it.transform[2],it.transform[3])||Math.abs(it.transform[3])||10;
    return {str:it.str,x:it.transform[4],y:it.transform[5],w:it.width||0,size:size,
      bold:/bold|black|heavy/i.test(it.fontName||""),
      italic:/italic|oblique/i.test(it.fontName||"")};
  });
  if(!its.length)return{lines:[],bodySize:10};
  /* body size: median weighted by length */
  var sizes=[];
  its.forEach(function(it){for(var k=0;k<Math.min(it.str.length,40);k++)sizes.push(it.size)});
  sizes.sort(function(a,b){return a-b});
  var bodySize=sizes[Math.floor(sizes.length/2)]||10;

  /* two-column detection */
  var mid=pageWidth/2,left=0,right=0,cross=0,nearMid=0;
  its.forEach(function(it){
    var c=it.x+it.w/2;
    if(it.x<mid-14&&it.x+it.w>mid+14)cross++;
    else if(c<mid)left++;else right++;
    if(Math.abs(c-mid)<pageWidth*0.045)nearMid++;
  });
  var twoCol=left>its.length*0.28&&right>its.length*0.28&&cross<its.length*0.16&&nearMid<its.length*0.12;

  its.forEach(function(it){
    if(!twoCol)it.col=2;
    else if(it.x<mid-14&&it.x+it.w>mid+14)it.col=2;
    else it.col=(it.x+it.w/2<mid)?0:1;
  });

  /* group into lines per column */
  var lines=[];
  its.sort(function(a,b){return b.y-a.y||a.x-b.x});
  its.forEach(function(it){
    var found=null;
    for(var i=lines.length-1;i>=0&&i>=lines.length-14;i--){
      var L=lines[i];
      if(L.col===it.col&&Math.abs(L.y-it.y)<=Math.max(2.2,it.size*0.42)){found=L;break}
    }
    if(!found){found={y:it.y,col:it.col,items:[]};lines.push(found)}
    found.items.push(it);
  });

  lines.forEach(function(L){
    L.items.sort(function(a,b){return a.x-b.x});
    L.x0=Math.min.apply(null,L.items.map(function(i){return i.x}));
    L.x1=Math.max.apply(null,L.items.map(function(i){return i.x+i.w}));
    L.size=Math.max.apply(null,L.items.map(function(i){return i.size}));
    L.bold=L.items.some(function(i){return i.bold});
    var text="",cells=[],cell="";
    L.items.forEach(function(it,idx){
      if(idx>0){
        var prev=L.items[idx-1];
        var gap=it.x-(prev.x+prev.w);
        if(gap>26){cells.push(cleanText(cell));cell="";text+=" "}
        else if(gap>it.size*0.22&&!/ $/.test(text)&&!/^ /.test(it.str))text+=" ";
      }
      text+=it.str;cell+=it.str+" ";
    });
    cells.push(cleanText(cell));
    L.text=cleanText(text);
    L.cells=cells.filter(Boolean);
  });
  lines=lines.filter(function(L){return L.text});

  /* order: full-width lines in place, column blocks left-then-right */
  lines.sort(function(a,b){return b.y-a.y});
  var ordered=[],buffer=[];
  function flush(){
    if(!buffer.length)return;
    var l=buffer.filter(function(x){return x.col===0}).sort(function(a,b){return b.y-a.y});
    var r=buffer.filter(function(x){return x.col===1}).sort(function(a,b){return b.y-a.y});
    ordered=ordered.concat(l,r);buffer=[];
  }
  lines.forEach(function(L){
    if(L.col===2){flush();ordered.push(L)}
    else buffer.push(L);
  });
  flush();
  return{lines:ordered,bodySize:bodySize};
}

function isHeading(L,bodySize){
  if(!$("optTitles").checked)return 0;
  if(L.text.length>110)return 0;
  var r=L.size/bodySize;
  if(r>=1.55)return 1;
  if(r>=1.28)return 2;
  if(r>=1.13&&(L.bold||L.text.length<70))return 3;
  if(L.bold&&L.text.length>=3&&L.text.length<70&&L.text===L.text.toUpperCase()&&/[A-ZÀ-Ú]/.test(L.text))return 3;
  return 0;
}
function linesToMarkdown(pages){
  /* repeated header/footer removal */
  var counts={};
  pages.forEach(function(p){
    if(!p.lines.length)return;
    [p.lines[0],p.lines[p.lines.length-1]].forEach(function(L){
      var key=L.text.replace(/\d+/g,"#");
      counts[key]=(counts[key]||0)+1;
    });
  });
  var threshold=Math.max(3,Math.ceil(pages.length/2));

  var out=[];
  pages.forEach(function(p,pi){
    var blocks=[],para="",prev=null,tableRows=[];
    function flushPara(){if(para.trim())blocks.push(para.trim());para=""}
    function flushTable(){
      if(tableRows.length>=2){
        var cols=Math.max.apply(null,tableRows.map(function(r){return r.length}));
        var rows=tableRows.map(function(r){
          var c=r.slice();while(c.length<cols)c.push("");
          return "| "+c.map(function(x){return x.replace(/\|/g,"\\|")}).join(" | ")+" |";
        });
        rows.splice(1,0,"| "+Array(cols).fill("---").join(" | ")+" |");
        blocks.push(rows.join("\n"));
      }else if(tableRows.length===1){
        blocks.push(tableRows[0].join(" "));
      }
      tableRows=[];
    }
    p.lines.forEach(function(L,li){
      var key=L.text.replace(/\d+/g,"#");
      var edge=(li===0||li===p.lines.length-1);
      if(edge&&pages.length>=3&&counts[key]>=threshold)return;
      if(/^\d{1,4}$/.test(L.text)&&edge)return; /* page number */

      var head=isHeading(L,p.bodySize);
      var listMatch=L.text.match(/^[•·▪◦]\s+(.*)$/)||L.text.match(/^[-–]\s+(.*)$/);
      var numMatch=L.text.match(/^(\d{1,2})[.)]\s+(.*)$/);
      var tableLike=L.cells.length>=3&&!head&&
        L.cells.reduce(function(a,c){return a+c.length},0)/L.cells.length<30;

      if(tableLike){flushPara();tableRows.push(L.cells);prev=L;return}
      flushTable();

      if(head){
        flushPara();
        blocks.push(Array(head+1).join("#")+" "+L.text);
      }else if(listMatch){
        flushPara();
        blocks.push("- "+listMatch[1]);
      }else if(numMatch&&L.text.length<200){
        flushPara();
        blocks.push(numMatch[1]+". "+numMatch[2]);
      }else{
        var gap=prev?Math.abs(prev.y-L.y):0;
        var newPara=!para||(prev&&prev.col!==L.col)||gap>L.size*1.95;
        if(newPara){flushPara();para=L.text}
        else if(/-$/.test(para)&&/^[a-zà-ú]/.test(L.text)){para=para.slice(0,-1)+L.text}
        else para+=" "+L.text;
      }
      prev=L;
    });
    flushTable();flushPara();

    var pageMd=blocks.join("\n\n");
    /* merge consecutive list items into one block */
    pageMd=pageMd.replace(/(\n\n)(?=- |\d+\. )/g,function(m,sep,off,str){
      var before=str.slice(0,off);
      return /(^|\n)(- |\d+\. )[^\n]*$/.test(before)?"\n":sep;
    });
    if($("optPages").checked&&pages.length>1)
      pageMd="<!-- Página "+(pi+1)+" -->\n\n"+pageMd;
    if(p.pageImages&&p.pageImages.length){
      pageMd+="\n\n"+p.pageImages.map(function(im){
        return "!["+im.alt+"](images/"+im.name+")";
      }).join("\n\n");
    }
    if(pageMd.trim())out.push(pageMd.trim());
  });
  return out.join("\n\n")+"\n";
}

/* ---------- image extraction ---------- */
function imageToBlob(img){
  return new Promise(function(resolve){
    try{
      var w=img.width,h=img.height;
      if(!w||!h||w<90||h<90)return resolve(null);
      var canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
      var ctx=canvas.getContext("2d");
      var data=ctx.createImageData(w,h),src=img.data,out=data.data;
      if(img.kind===3){ /* RGBA */
        out.set(src.subarray(0,w*h*4));
      }else if(img.kind===2){ /* RGB */
        for(var i=0,j=0;i<w*h;i++,j+=3){
          out[i*4]=src[j];out[i*4+1]=src[j+1];out[i*4+2]=src[j+2];out[i*4+3]=255;
        }
      }else if(img.kind===1){ /* 1bpp grayscale */
        var rowBytes=Math.ceil(w/8);
        for(var y=0;y<h;y++)for(var x=0;x<w;x++){
          var byte=src[y*rowBytes+(x>>3)];
          var bit=(byte>>(7-(x&7)))&1;
          var v=bit?0:255,o=(y*w+x)*4;
          out[o]=out[o+1]=out[o+2]=v;out[o+3]=255;
        }
      }else return resolve(null);
      ctx.putImageData(data,0,0);
      canvas.toBlob(function(blob){
        resolve(blob?{blob:blob,dataUrl:canvas.toDataURL("image/png")}:null);
      },"image/png");
    }catch(e){resolve(null)}
  });
}
function extractPageImages(page,pageNum,seen){
  if(!$("optImages").checked)return Promise.resolve([]);
  return page.getOperatorList().then(function(ops){
    var OPS=pdfjsLib.OPS,names=[];
    for(var i=0;i<ops.fnArray.length;i++){
      if(ops.fnArray[i]===OPS.paintImageXObject||ops.fnArray[i]===OPS.paintInlineImageXObject){
        var arg=ops.argsArray[i][0];
        if(typeof arg==="string"&&names.indexOf(arg)<0)names.push(arg);
        else if(arg&&arg.width)names.push(arg);
      }
    }
    var chain=Promise.resolve([]),count=0;
    names.forEach(function(name){
      chain=chain.then(function(acc){
        var getImg=(typeof name==="string")
          ?new Promise(function(res){
              var done=false;
              var timer=setTimeout(function(){if(!done){done=true;res(null)}},2500);
              try{page.objs.get(name,function(img){if(!done){done=true;clearTimeout(timer);res(img)}})}
              catch(e){clearTimeout(timer);res(null)}
            })
          :Promise.resolve(name);
        return getImg.then(function(img){
          if(!img||!img.data)return acc;
          var sig=img.width+"x"+img.height+":"+(img.data[0]||0)+":"+(img.data[Math.floor(img.data.length/2)]||0);
          if(seen[sig])return acc;
          seen[sig]=true;
          return imageToBlob(img).then(function(converted){
            if(!converted)return acc;
            count++;
            acc.push({
              name:"image-p"+pageNum+"-"+count+".png",
              alt:"Imagem da página "+pageNum,
              blob:converted.blob,dataUrl:converted.dataUrl,page:pageNum
            });
            return acc;
          });
        });
      });
    });
    return chain;
  }).catch(function(){return[]});
}
function showImages(){
  if(!state.images.length)return;
  $("imagesStrip").classList.add("show");
  $("imagesTitle").textContent="Imagens extraídas ("+state.images.length+")";
  var thumbs=$("thumbs");thumbs.innerHTML="";
  state.images.forEach(function(im){
    var fig=document.createElement("figure");
    var img=document.createElement("img");img.src=im.dataUrl;img.alt=im.alt;
    var cap=document.createElement("figcaption");cap.textContent=im.name;
    fig.appendChild(img);fig.appendChild(cap);thumbs.appendChild(fig);
  });
}

/* ---------- PDF → Markdown ---------- */
function convertPdfToMd(file,bytes){
  setStatus("Abrindo o PDF…");setProgress(0.02);
  return loadPdf(bytes.slice(0)).then(function(pdf){
    var total=pdf.numPages,pages=[],seen={},chain=Promise.resolve();
    var renderCap=Math.min(total,80);
    for(var n=1;n<=total;n++)(function(pageNum){
      chain=chain.then(function(){
        setStatus("Lendo página "+pageNum+" de "+total+"…");
        setProgress(pageNum/total*0.92);
        return pdf.getPage(pageNum).then(function(page){
          var jobs=[page.getTextContent(),extractPageImages(page,pageNum,seen)];
          if(pageNum<=renderCap)jobs.push(renderPageCanvas(page,760));
          return Promise.all(jobs).then(function(res){
            var vp=page.getViewport({scale:1});
            var parsed=pageLines(res[0].items,vp.width);
            pages[pageNum-1]={lines:parsed.lines,bodySize:parsed.bodySize,pageImages:res[1]};
            state.images=state.images.concat(res[1]);
            if(res[2])addOriginalFigure(res[2],"PÁGINA "+pageNum+" DE "+total);
          });
        });
      });
    })(n);
    return chain.then(function(){
      if(total>renderCap)
        setStatus("Mostrando as primeiras "+renderCap+" páginas ao lado; o texto de todas as "+total+" foi convertido.");
      var md=linesToMarkdown(pages);
      $("output").value=md;
      var chars=pages.reduce(function(a,p){
        return a+p.lines.reduce(function(x,L){return x+L.text.length},0);
      },0);
      state.statsExtra=total+(total===1?" página":" páginas");
      updateStats(state.statsExtra);
      showImages();
      setProgress(null);
      if(chars/Math.max(total,1)<90){
        $("scanBanner").classList.add("show");
        setStatus("Conversão pronta, mas veio pouco texto — provavelmente é um PDF escaneado.");
      }else{
        setStatus("Pronto. Confira ao lado do original, ajuste o que precisar e copie ou baixe.");
      }
    });
  });
}

/* ---------- OCR ----------
   Qualidade vem de: página renderizada a ~300 DPI (em resolução baixa o
   reconhecedor mistura as colunas linha a linha), imagem tratada
   (cinza + contraste + borda branca), idioma PT+EN por padrão,
   reconstrução dos parágrafos a partir dos blocos reconhecidos e a
   leitura reforçada (ocrBest): foto de tela e print saíam com texto
   quebrado e palavra trocada numa leitura só, então a página lê de
   dois jeitos e fica com o mais confiável. */
var ocrWorkerCache={lang:null,worker:null};
var ocrProg={label:"",base:0,span:1};
function getOcrWorker(lang){
  if(typeof Tesseract==="undefined")
    return Promise.reject(new Error("A biblioteca de OCR não carregou. Confira sua conexão e recarregue a página."));
  if(ocrWorkerCache.worker&&ocrWorkerCache.lang===lang)
    return Promise.resolve(ocrWorkerCache.worker);
  var old=ocrWorkerCache.worker;
  ocrWorkerCache={lang:lang,worker:null};
  var start=old?old.terminate().catch(function(){}):Promise.resolve();
  return start.then(function(){
    return Tesseract.createWorker(lang,1,{
      logger:function(m){
        if(m.status==="recognizing text"){
          setStatus(ocrProg.label+" — reconhecendo texto… "+Math.round(m.progress*100)+"%");
          setProgress(ocrProg.base+ocrProg.span*m.progress);
        }else if(m.status&&/loading|initializing/.test(m.status)){
          setStatus(ocrProg.label+" — preparando o OCR (na primeira vez, baixa o modelo do idioma)…");
        }
      }
    });
  }).then(function(worker){
    ocrWorkerCache.worker=worker;
    return worker;
  });
}
/* Trata a imagem antes de reconhecer: escala para a faixa em que o OCR
   enxerga bem (2000–3000 px de largura), tons de cinza, estica o
   contraste pelos percentis 1–99 e põe borda branca ao redor.
   Opções da leitura reforçada:
   - mid: cinza pela média entre o canal mais claro e o mais escuro.
     Link azul em fundo escuro (e texto colorido em geral) some no
     cinza comum, que pesa o verde; no "mid" ele continua visível.
   - sharp: nitidez forte (unsharp). Em foto de tela e imagem borrada
     foi o que mais recuperou palavra trocada nos testes; em página
     limpa pode criar sujeira — por isso é uma segunda leitura, não a
     única, e a escolha entre elas é pela confiança (ocrBest).
   - rotateDeg: endireita foto torta antes de ler. */
function boxBlurGray(src,w,h,radius){
  var tmp=new Float32Array(w*h),out=new Float32Array(w*h),x,y,i,sum,count;
  for(y=0;y<h;y++){
    sum=0;count=0;
    for(x=-radius;x<=radius;x++){sum+=src[y*w+Math.max(0,Math.min(w-1,x))];count++}
    for(x=0;x<w;x++){
      tmp[y*w+x]=sum/count;
      sum-=src[y*w+Math.max(0,x-radius)];
      sum+=src[y*w+Math.min(w-1,x+radius+1)];
    }
  }
  for(x=0;x<w;x++){
    sum=0;count=0;
    for(y=-radius;y<=radius;y++){sum+=tmp[Math.max(0,Math.min(h-1,y))*w+x];count++}
    for(y=0;y<h;y++){
      out[y*w+x]=sum/count;
      sum-=tmp[Math.max(0,y-radius)*w+x];
      sum+=tmp[Math.min(h-1,y+radius+1)*w+x];
    }
  }
  return out;
}
function unsharpGray(gray,w,h,amount){
  var blur=boxBlurGray(boxBlurGray(gray,w,h,2),w,h,2);
  var out=new Uint8ClampedArray(w*h);
  for(var i=0;i<w*h;i++){
    var diff=gray[i]-blur[i];
    out[i]=Math.abs(diff)>2?gray[i]+amount*diff:gray[i];
  }
  return out;
}
function rotateSource(source,srcW,srcH,deg){
  var rad=deg*Math.PI/180,cos=Math.abs(Math.cos(rad)),sin=Math.abs(Math.sin(rad));
  var w=Math.ceil(srcW*cos+srcH*sin),h=Math.ceil(srcW*sin+srcH*cos);
  var canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  var ctx=canvas.getContext("2d");
  /* cantos na cor média das bordas, para não criar moldura branca
     em volta de foto escura */
  var probe=document.createElement("canvas");
  probe.width=2;probe.height=2;
  var pctx=probe.getContext("2d",{willReadFrequently:true});
  pctx.drawImage(source,0,0,2,2);
  var d=pctx.getImageData(0,0,2,2).data,r=0,g=0,b=0;
  for(var i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2]}
  ctx.fillStyle="rgb("+Math.round(r/4)+","+Math.round(g/4)+","+Math.round(b/4)+")";
  ctx.fillRect(0,0,w,h);
  ctx.translate(w/2,h/2);ctx.rotate(rad);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  ctx.drawImage(source,-srcW/2,-srcH/2,srcW,srcH);
  return {canvas:canvas,width:w,height:h};
}
function prepForOcr(source,srcW,srcH,opts){
  opts=opts||{};
  if(opts.rotateDeg){
    var rot=rotateSource(source,srcW,srcH,opts.rotateDeg);
    source=rot.canvas;srcW=rot.width;srcH=rot.height;
  }
  var scale=1;
  if(srcW<2000)scale=Math.min(2400/srcW,2.5);
  else if(srcW>3000)scale=3000/srcW;
  /* teto de tamanho para print bem alto não virar um canvas gigante
     e travar o celular */
  scale=Math.min(scale,5600/srcH,Math.sqrt(14000000/(srcW*srcH)));
  var w=Math.round(srcW*scale),h=Math.round(srcH*scale),border=28;
  var canvas=document.createElement("canvas");
  canvas.width=w+border*2;canvas.height=h+border*2;
  var ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  ctx.drawImage(source,border,border,w,h);
  var img=ctx.getImageData(0,0,canvas.width,canvas.height);
  var px=img.data,hist=new Uint32Array(256),i,v;
  var gray=new Uint8ClampedArray(canvas.width*canvas.height);
  for(i=0;i<gray.length;i++){
    var r=px[i*4],g=px[i*4+1],b=px[i*4+2];
    v=opts.mid?Math.round((Math.max(r,g,b)+Math.min(r,g,b))/2)
              :Math.round(0.299*r+0.587*g+0.114*b);
    gray[i]=v;hist[v]++;
  }
  var total=gray.length,lo=0,hi=255,acc=0;
  for(i=0;i<256;i++){acc+=hist[i];if(acc>=total*0.01){lo=i;break}}
  acc=0;
  for(i=255;i>=0;i--){acc+=hist[i];if(acc>=total*0.01){hi=i;break}}
  if(hi-lo>30&&hi-lo<250){
    var lut=new Uint8Array(256);
    for(i=0;i<256;i++)lut[i]=Math.max(0,Math.min(255,Math.round((i-lo)*255/(hi-lo))));
    for(i=0;i<gray.length;i++)gray[i]=lut[gray[i]];
  }
  if(opts.sharp)gray=unsharpGray(gray,canvas.width,canvas.height,1.7);
  for(i=0;i<gray.length;i++){px[i*4]=px[i*4+1]=px[i*4+2]=gray[i];px[i*4+3]=255}
  ctx.putImageData(img,0,0);
  return canvas;
}
/* Inclinação do texto, em graus (positivo = linhas descendo para a
   direita). Perfil de projeção sobre as bordas do texto — borda
   aparece tanto em texto escuro no claro quanto claro no escuro, o
   que serve para print com os dois. ratio é a força do pico: perto
   de 1, não há inclinação confiável. */
function estimateSkewFromGray(gray,w,h){
  var blur=boxBlurGray(gray,w,h,3);
  var pts=[],i,x,y;
  for(y=0;y<h;y++)for(x=0;x<w;x++){
    i=y*w+x;
    if(Math.abs(gray[i]-blur[i])>18)pts.push(x,y);
  }
  var n=pts.length/2;
  if(n<600)return {angle:0,ratio:1};
  var stride=Math.max(1,Math.floor(n/40000));
  var xs=[],ys=[],cx=0,cy=0;
  for(i=0;i<n;i+=stride){xs.push(pts[i*2]);ys.push(pts[i*2+1]);cx+=pts[i*2];cy+=pts[i*2+1]}
  cx/=xs.length;cy/=ys.length;
  for(i=0;i<xs.length;i++){xs[i]-=cx;ys[i]-=cy}
  function score(deg){
    var t=deg*Math.PI/180,s=Math.sin(t),c=Math.cos(t);
    var size=Math.ceil(w*Math.abs(s)+h*Math.abs(c))+2;
    var hist=new Float64Array(size),off=size/2,total=0;
    for(var j=0;j<xs.length;j++){
      var yy=Math.round(-xs[j]*s+ys[j]*c+off);
      if(yy>=0&&yy<size)hist[yy]++;
    }
    for(var k=0;k<size;k++)total+=hist[k]*hist[k];
    return total;
  }
  var best=0,bestScore=-1,a,sc;
  for(a=-6;a<=6.001;a+=0.5){sc=score(a);if(sc>bestScore){bestScore=sc;best=a}}
  var fine=best;
  for(a=best-0.5;a<=best+0.501;a+=0.1){sc=score(a);if(sc>bestScore){bestScore=sc;fine=a}}
  var base=score(0);
  return {angle:Math.round(fine*10)/10,ratio:base?bestScore/base:1};
}
function estimateSkew(source,srcW,srcH){
  var scale=Math.min(800/srcW,1200/srcH,1);
  var w=Math.max(50,Math.round(srcW*scale)),h=Math.max(50,Math.round(srcH*scale));
  var canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  var ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(source,0,0,w,h);
  var px=ctx.getImageData(0,0,w,h).data;
  var gray=new Uint8ClampedArray(w*h);
  for(var i=0;i<gray.length;i++)
    gray[i]=Math.round(0.299*px[i*4]+0.587*px[i*4+1]+0.114*px[i*4+2]);
  return estimateSkewFromGray(gray,w,h);
}
function fixLigatures(s){
  return s.replace(/ﬁ/g,"fi").replace(/ﬂ/g,"fl").replace(/ﬀ/g,"ff")
          .replace(/ﬃ/g,"ffi").replace(/ﬄ/g,"ffl").replace(/\u00ad/g,"");
}
/* Limpeza do texto reconhecido. Só correções seguras, que não mudam
   palavra de verdade: fragmento de ícone/botão que vira "palavra",
   link quebrado em pedaços, sigla colada no "e" (JPGe) e símbolo
   trocado (© por "o", € colado). Palavra trocada por outra parecida
   continua sendo trabalho de revisão de quem lê. */
function cleanOcrText(s){
  s=fixLigatures(s);
  /* link: conserta o esquema (attps, htps…) e junta os pedaços que o
     OCR separou com espaço, enquanto o pedaço tiver cara de link */
  s=s.replace(/\b[a-z]{3,6}\s*:\s*\/\s*\//gi,function(m){
    return /^https?\s*:/i.test(m)?m.replace(/\s+/g,"").toLowerCase():"https://";
  });
  s=s.split("\n").map(function(line){
    var at=line.search(/https?:\/\//i);
    if(at<0)return line;
    var head=line.slice(0,at),tokens=line.slice(at).split(/\s+/),url=tokens[0],i=1;
    while(i<tokens.length&&/[\/.:_~#?=&%-]/.test(tokens[i])||i<tokens.length&&/^\d+$/.test(tokens[i])){
      url+=tokens[i];i++;
    }
    return head+url+(i<tokens.length?" "+tokens.slice(i).join(" "):"");
  }).join("\n");
  s=s.replace(/\b(PDF|JPG|JPEG|PNG|OCR|DOI|URL)(e|a|o|é)\b/g,"$1 $2");
  s=s.replace(/\b(e|a|o)(PDF|JPG|JPEG|PNG|OCR)\b/g,"$1 $2");
  s=s.replace(/©(?=\s+[A-ZÀ-Ú])/g,"o");
  s=s.replace(/€(?=[a-zà-ÿ])/g,"");
  s=s.replace(/([A-Za-zÀ-ÿ])[\\|]([A-Za-zÀ-ÿ])/g,"$1$2");
  s=s.replace(/\s—{2,}\s/g," ");
  s=s.replace(/\s+([,.;:!?%])/g,"$1");
  s=s.replace(/[ \t]{2,}/g," ");
  return s;
}
/* Junta as linhas de cada parágrafo (desfazendo hifenização de fim de
   linha, mas mantendo hífen de composto tipo self-efficacy) e descarta
   fragmento curto de baixa confiança, que costuma ser sujeira de ícone,
   botão ou borda da foto. Palavra com símbolo no meio e confiança
   baixa ("dederramentag@®", "(FA") também sai; palavra comum de baixa
   confiança fica, porque pode ser palavra de verdade mal lida. */
function ocrLineText(l){
  if(l.words&&l.words.length){
    var kept=l.words.filter(function(w){
      var t=(w.text||"").trim();
      if(!t)return false;
      if(w.confidence<50&&/[^A-Za-zÀ-ÿ0-9.,;:!?%\-'’]/.test(t))return false;
      return true;
    }).map(function(w){return w.text.trim()});
    if(kept.length)return kept.join(" ");
  }
  return (l.text||"").trim();
}
function ocrBlocksToText(data){
  if(!data.blocks||!data.blocks.length)return cleanOcrText(cleanOcr(data.text||""));
  var paras=[];
  data.blocks.forEach(function(b){
    (b.paragraphs||[]).forEach(function(p){
      var lines=(p.lines||[]).map(function(l){
        return {text:fixLigatures(ocrLineText(l)),confidence:l.confidence};
      }).filter(function(l){
        var t=l.text;
        if(!t)return false;
        var alpha=t.replace(/[^A-Za-zÀ-ÿ]/g,"").length;
        if(l.confidence<45&&t.replace(/[^A-Za-zÀ-ÿ0-9]/g,"").length<=3)return false;
        /* fragmento tipo "é 2 Py" ou ". = Conv.. .": pouca letra,
           com número ou símbolo no meio */
        if(alpha<=5&&l.confidence<93&&/[\d=<>@#©®|\\]/.test(t))return false;
        if(alpha<=2&&l.confidence<70)return false;
        return true;
      }).map(function(l){return l.text});
      if(!lines.length)return;
      var s=lines[0];
      for(var i=1;i<lines.length;i++){
        var ln=lines[i],m=s.match(/([A-Za-zÀ-ÿ]+)-$/);
        if(m&&/^[a-zà-ÿ]/.test(ln)){
          var keep=/^(self|cross|well|high|long|short|non|pre|post|anti|mid|full|multi|inter|intra)$/i.test(m[1]);
          s=keep?s+ln:s.slice(0,-1)+ln;
        }else s+=" "+ln;
      }
      paras.push(s.replace(/\s+/g," ").trim());
    });
  });
  return cleanOcrText(paras.join("\n\n"));
}
/* Nota de uma leitura: confiança média penalizada pela proporção de
   palavra com símbolo estranho. Na hora de escolher entre leituras,
   quem leu bem menos texto também perde ponto — confiança alta em
   meia página não ganha de leitura completa. */
function ocrGarbageRatio(text){
  var tokens=text.split(/\s+/).filter(Boolean);
  if(!tokens.length)return 1;
  var bad=tokens.filter(function(t){
    return /[^A-Za-zÀ-ÿ0-9.,;:!?()\-'"“”‘’\/%:]/.test(t);
  }).length;
  return bad/tokens.length;
}
function pickBestOcr(results){
  var maxWords=0;
  results.forEach(function(r){
    r.words=r.text.split(/\s+/).filter(Boolean).length;
    if(r.words>maxWords)maxWords=r.words;
  });
  var best=null,bestScore=-Infinity;
  results.forEach(function(r){
    var score=r.confidence-Math.min(15,50*ocrGarbageRatio(r.text));
    if(maxWords)score-=30*Math.max(0,1-r.words/maxWords);
    r.score=score;
    if(score>bestScore+0.5){bestScore=score;best=r}
  });
  return best;
}
function ocrOne(canvas,lang,psm,dpi,label,baseFrac,spanFrac){
  ocrProg={label:label,base:baseFrac,span:spanFrac};
  return getOcrWorker(lang).then(function(worker){
    return worker.setParameters({
      tessedit_pageseg_mode:String(psm),
      user_defined_dpi:String(Math.round(dpi)||300)
    }).then(function(){
      return worker.recognize(canvas,{},{text:true,blocks:true});
    });
  }).then(function(res){
    return {text:ocrBlocksToText(res.data),confidence:res.data.confidence||0};
  });
}
function cleanOcr(text){
  return fixLigatures(text).replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
}
/* Leitura reforçada: lê do jeito normal e, se o reforço estiver
   ligado, lê de novo com nitidez forte — e uma terceira vez
   endireitando, se a imagem estiver torta. Fica com a leitura de
   melhor nota (pickBestOcr). Em imagem solta (foto/print) lê sempre
   duas vezes; em página de PDF, só relê se a primeira leitura veio
   fraca, para artigo escaneado de muitas páginas não demorar o
   dobro à toa. */
function ocrBest(source,srcW,srcH,lang,psm,dpi,label,baseFrac,spanFrac,always){
  var reforco=$("ocrReforco").checked;
  var skew=reforco?estimateSkew(source,srcW,srcH):{angle:0,ratio:1};
  var tilted=Math.abs(skew.angle)>=1&&skew.ratio>=1.12;
  /* teto de leituras; em página de PDF pode parar na primeira */
  var planned=reforco?(tilted?3:2):1;
  var results=[],pass=0;
  function run(opts,suffix){
    pass++;
    var subBase=baseFrac+spanFrac*(pass-1)/planned;
    var subSpan=spanFrac/planned;
    var canvas=prepForOcr(source,srcW,srcH,opts);
    var lbl=planned>1?label+" · leitura "+pass+" de "+(always?"":"até ")+planned+suffix:label;
    return ocrOne(canvas,lang,psm,dpi,lbl,subBase,subSpan).then(function(res){
      results.push(res);
      return res;
    });
  }
  return run({},"").then(function(first){
    if(!reforco)return first;
    var weak=first.confidence<85||ocrGarbageRatio(first.text)>0.04;
    if(!always&&!weak){
      setProgress(baseFrac+spanFrac);
      first.passes=1;
      return first;
    }
    return run({mid:true,sharp:true}," (nitidez forte)").then(function(){
      if(!tilted)return pickBestOcr(results);
      return run({mid:true,sharp:true,rotateDeg:-skew.angle}," (endireitando)").then(function(){
        return pickBestOcr(results);
      });
    }).then(function(best){
      best.passes=results.length;
      setProgress(baseFrac+spanFrac);
      return best;
    });
  });
}
function confNote(list){
  if(!list.length)return "";
  var avg=list.reduce(function(a,b){return a+b},0)/list.length;
  return " · confiança média "+Math.round(avg)+"%";
}
function convertOcr(file,bytes,isPdf){
  var lang=$("ocrLang").value;
  var psm=$("ocrPsm").value;
  var fmt=document.querySelector('input[name="ocrFmt"]:checked').value;
  if(!isPdf){
    var url=URL.createObjectURL(file);
    var img=document.createElement("img");
    img.className="page-img";img.src=url;img.alt="Imagem enviada para OCR";
    addOriginalFigure(img,file.name.toUpperCase());
    setStatus("Preparando a imagem e o OCR…");setProgress(0.03);
    return new Promise(function(resolve,reject){
      var probe=new Image();
      probe.onload=function(){resolve(probe)};
      probe.onerror=function(){reject(new Error("Não consegui abrir esta imagem."))};
      probe.src=url;
    }).then(function(probe){
      return ocrBest(probe,probe.naturalWidth,probe.naturalHeight,lang,psm,300,"Imagem",0.05,0.9,true);
    }).then(function(res){
      $("output").value=res.text+"\n";
      state.statsExtra="OCR · 1 imagem"+confNote(res.text?[res.confidence]:[]);
      updateStats(state.statsExtra);
      setProgress(null);
      if(!res.text){
        setStatus("O OCR não encontrou texto legível nesta imagem. Tente uma foto mais nítida, reta e bem iluminada — ou um print direto da tela, que lê muito melhor que foto da tela.");
      }else if(res.confidence<78){
        setStatus("Pronto, mas a confiança ficou baixa ("+Math.round(res.confidence)+"%) — confira palavra por palavra no original. Print direto da tela, recorte só da parte do texto e foto reta e sem brilho melhoram bastante.");
      }else{
        setStatus("Pronto"+(res.passes>1?" — li "+res.passes+" vezes e fiquei com a leitura mais confiável":"")+". Revise o texto — OCR erra acento e número — e copie ou baixe.");
      }
    });
  }
  setStatus("Abrindo o PDF para OCR…");setProgress(0.02);
  return loadPdf(bytes.slice(0)).then(function(pdf){
    var total=pdf.numPages,parts=[],confs=[],retried=0,chain=Promise.resolve();
    for(var n=1;n<=total;n++)(function(pageNum){
      chain=chain.then(function(){
        return pdf.getPage(pageNum).then(function(page){
          var vp1=page.getViewport({scale:1});
          /* ~300 DPI, com teto de largura para não estourar a memória */
          var targetW=Math.min(vp1.width*300/72,2600);
          return renderPageCanvas(page,targetW,4.5).then(function(canvas){
            if(pageNum<=40){
              var pw=Math.min(900,canvas.width);
              var preview=document.createElement("canvas");
              preview.width=pw;preview.height=Math.round(canvas.height*pw/canvas.width);
              preview.getContext("2d").drawImage(canvas,0,0,preview.width,preview.height);
              addOriginalFigure(preview,"PÁGINA "+pageNum+" DE "+total);
            }
            var dpi=canvas.width/(vp1.width/72);
            var base=(pageNum-1)/total;
            return ocrBest(canvas,canvas.width,canvas.height,lang,psm,dpi,
                           "Página "+pageNum+" de "+total,base,1/total,false)
              .then(function(res){
                parts[pageNum-1]=res.text;confs.push(res.confidence);
                if(res.passes>1)retried++;
              });
          });
        });
      });
    })(n);
    return chain.then(function(){
      var joined=parts.map(function(t,i){
        if(total===1)return t;
        return (fmt==="md"?"<!-- Página "+(i+1)+" -->\n\n":"[Página "+(i+1)+"]\n\n")+t;
      }).join("\n\n");
      $("output").value=joined+"\n";
      state.statsExtra="OCR · "+total+(total===1?" página":" páginas")+confNote(confs);
      updateStats(state.statsExtra);
      setProgress(null);
      var avgConf=confs.length?confs.reduce(function(a,b){return a+b},0)/confs.length:0;
      if(avgConf&&avgConf<78){
        setStatus("Pronto, mas a confiança média ficou baixa ("+Math.round(avgConf)+"%) — confira palavra por palavra no original, principalmente número e acento.");
      }else{
        setStatus("Pronto"+(retried?" — reli "+retried+(retried===1?" página fraca":" páginas fracas")+" com nitidez forte e fiquei com a melhor leitura":"")+". Revise o texto — OCR erra acento e número — e copie ou baixe.");
      }
    });
  });
}
$("toOcrBtn").addEventListener("click",function(){
  if(!state.file||state.busy)return;
  setMode("ocr");
  handleFile(state.file,true);
});
document.querySelectorAll('input[name="ocrFmt"]').forEach(function(r){
  r.addEventListener("change",function(){updateStats(state.statsExtra)});
});

/* ---------- main entry ---------- */
function handleFile(file,keepMode){
  if(state.busy){setStatus("Espere a conversão atual terminar.",true);return}
  var isPdf=/\.pdf$/i.test(file.name)||file.type==="application/pdf";
  var isImg=/\.(jpe?g|png)$/i.test(file.name)||/^image\/(jpeg|png)$/.test(file.type);
  if(state.mode==="pdfmd"&&!isPdf){
    if(isImg){
      setMode("ocr");
      setStatus("Imagem detectada — mudei para a aba OCR.");
    }else{
      showWorkspace(file);
      setStatus("Este arquivo não é um PDF. Na aba PDF → Markdown, solte um .pdf; para JPG/PNG, use a aba OCR.",true);
      return;
    }
  }
  if(state.mode==="ocr"&&!isPdf&&!isImg){
    showWorkspace(file);
    setStatus("Formato não aceito no OCR. Solte um PDF, JPG ou PNG.",true);
    return;
  }
  state.file=file;
  state.base=baseName(file.name);
  state.statsExtra="";
  showWorkspace(file);
  setView(false);
  state.busy=true;
  var work;
  if(isPdf){
    work=file.arrayBuffer().then(function(buf){
      state.pdfBytes=new Uint8Array(buf);
      return state.mode==="ocr"
        ?convertOcr(file,state.pdfBytes,true)
        :convertPdfToMd(file,state.pdfBytes);
    });
  }else{
    work=convertOcr(file,null,false);
  }
  work.catch(function(err){
    setProgress(null);
    var msg=(err&&err.message)||"Algo deu errado na conversão.";
    if(/password/i.test(msg))msg="Não foi possível abrir: senha incorreta ou conversão cancelada.";
    if(/Invalid PDF|Missing PDF/i.test(msg))msg="Este arquivo não parece um PDF válido (pode estar corrompido).";
    setStatus(msg,true);
  }).then(function(){state.busy=false});
}


/* ---------- toolbox (iLovePDF-style, all client-side) ---------- */
/*TOOLS-CORE-START*/
function parseRanges(str,total){
  str=(str||"").trim();
  if(!str)return[[0,total-1]].map(function(r){
    var a=[];for(var i=r[0];i<=r[1];i++)a.push(i);return a;
  });
  var groups=[];
  str.split(",").forEach(function(part){
    part=part.trim();if(!part)return;
    var m=part.match(/^(\d+)?\s*-\s*(\d+)?$/);
    var idx=[];
    if(m){
      var from=m[1]?parseInt(m[1],10):1;
      var to=m[2]?parseInt(m[2],10):total;
      if(from>to){var t=from;from=to;to=t}
      for(var i=from;i<=to;i++)if(i>=1&&i<=total)idx.push(i-1);
    }else if(/^\d+$/.test(part)){
      var n=parseInt(part,10);
      if(n>=1&&n<=total)idx.push(n-1);
    }
    if(idx.length)groups.push(idx);
  });
  return groups;
}
function pdfLibDoc(bytes){
  return PDFLib.PDFDocument.load(bytes,{ignoreEncryption:true});
}
function mergePdfs(listBytes){
  return PDFLib.PDFDocument.create().then(function(out){
    var chain=Promise.resolve();
    listBytes.forEach(function(bytes){
      chain=chain.then(function(){return pdfLibDoc(bytes)}).then(function(src){
        return out.copyPages(src,src.getPageIndices());
      }).then(function(pages){
        pages.forEach(function(p){out.addPage(p)});
      });
    });
    return chain.then(function(){return out.save()});
  });
}
function splitPdf(bytes,groups){
  return pdfLibDoc(bytes).then(function(src){
    var results=[],chain=Promise.resolve();
    groups.forEach(function(group,gi){
      chain=chain.then(function(){return PDFLib.PDFDocument.create()}).then(function(out){
        return out.copyPages(src,group).then(function(pages){
          pages.forEach(function(p){out.addPage(p)});
          return out.save();
        }).then(function(saved){
          var label=group.length===1?("pagina-"+(group[0]+1))
            :("paginas-"+(group[0]+1)+"-"+(group[group.length-1]+1));
          results.push({label:label,bytes:saved,pages:group.length});
        });
      });
    });
    return chain.then(function(){return results});
  });
}
function rotatePdf(bytes,angle,indices){
  return pdfLibDoc(bytes).then(function(doc){
    doc.getPages().forEach(function(page,i){
      if(!indices||indices.indexOf(i)>=0){
        var cur=page.getRotation().angle||0;
        page.setRotation(PDFLib.degrees(((cur+angle)%360+360)%360));
      }
    });
    return doc.save();
  });
}
function organizePdf(bytes,order){
  return pdfLibDoc(bytes).then(function(src){
    return PDFLib.PDFDocument.create().then(function(out){
      return out.copyPages(src,order.map(function(o){return o.index})).then(function(pages){
        pages.forEach(function(page,i){
          var extra=order[i].rotation||0;
          if(extra){
            var cur=page.getRotation().angle||0;
            page.setRotation(PDFLib.degrees(((cur+extra)%360+360)%360));
          }
          out.addPage(page);
        });
        return out.save();
      });
    });
  });
}
function compressStructure(bytes){
  return pdfLibDoc(bytes).then(function(doc){
    return doc.save({useObjectStreams:true});
  });
}
function imagesToPdf(images,opts){
  opts=opts||{};
  var margin=opts.margin||0;
  return PDFLib.PDFDocument.create().then(function(doc){
    var chain=Promise.resolve();
    images.forEach(function(im){
      chain=chain.then(function(){
        return im.kind==="png"?doc.embedPng(im.bytes):doc.embedJpg(im.bytes);
      }).then(function(embedded){
        var iw=embedded.width,ih=embedded.height;
        var pw,ph;
        if(opts.pageSize==="fit"){
          pw=iw+margin*2;ph=ih+margin*2;
          var page=doc.addPage([pw,ph]);
          page.drawImage(embedded,{x:margin,y:margin,width:iw,height:ih});
        }else{
          var A4=[595.28,841.89];
          var landscape=iw>ih;
          pw=landscape?A4[1]:A4[0];ph=landscape?A4[0]:A4[1];
          var availW=pw-margin*2,availH=ph-margin*2;
          var scale=Math.min(availW/iw,availH/ih);
          var w=iw*scale,h=ih*scale;
          var page2=doc.addPage([pw,ph]);
          page2.drawImage(embedded,{x:(pw-w)/2,y:(ph-h)/2,width:w,height:h});
        }
      });
    });
    return chain.then(function(){return doc.save()});
  });
}
/*TOOLS-CORE-END*/

var TOOLS=[
 {id:"md",cat:"Converter",icon:"MD",color:"#1458a6",title:"PDF para Markdown",
  desc:"Texto limpo e editável, com imagens separadas. Pronto para colar numa IA."},
 {id:"ocr",cat:"Converter",icon:"OCR",color:"#8a5a2b",title:"OCR · texto de imagem",
  desc:"Extrai texto de PDF escaneado, JPG e PNG."},
 {id:"merge",cat:"Páginas",icon:"＋",color:"#b3372a",title:"Juntar (merge) PDF e DOCX",
  desc:"Combine vários arquivos num só, na ordem que você quiser."},
 {id:"split",cat:"Páginas",icon:"✂",color:"#c26a1b",title:"Dividir PDF e DOCX",
  desc:"Por intervalos, uma página por arquivo, títulos ou partes."},
 {id:"compress",cat:"Páginas",icon:"↘",color:"#3e7d4e",title:"Comprimir PDF e DOCX",
  desc:"Reduza o tamanho mantendo o texto, ou forte virando imagem."},
 {id:"organize",cat:"Páginas",icon:"▦",color:"#5b5ea6",title:"Reorganizar páginas do PDF",
  desc:"Reordene, rode e apague páginas vendo as miniaturas."},
 {id:"removepages",cat:"Páginas",icon:"−",color:"#9c3d2e",title:"Remover páginas",
  desc:"Tire páginas do PDF ou trechos do DOCX pelos números."},
 {id:"rotate",cat:"Páginas",icon:"⟳",color:"#2b7a8a",title:"Girar páginas do PDF",
  desc:"Gire todas as páginas ou só as que você indicar."},
 {id:"edit",cat:"Editar e assinar",icon:"✎",color:"#17505c",title:"Editar PDF",
  desc:"Selecione, edite e escreva texto; insira/troque imagem; crie e edite links clicáveis."},
 {id:"pagenum",cat:"Páginas",icon:"Nº",color:"#6b5d2b",title:"Numerar páginas",
  desc:"Insira número de página no PDF e no DOCX, onde você quiser."},
 {id:"sign",cat:"Editar e assinar",icon:"✍",color:"#7a2b4f",title:"Assinar",
  desc:"Desenhe, digite ou envie sua assinatura e posicione no documento."},
 {id:"compare",cat:"Editar e assinar",icon:"≠",color:"#3f5a36",title:"Comparar documentos",
  desc:"PDF, DOCX e Markdown lado a lado: o que entrou, o que saiu."},
 {id:"format",cat:"Ler e formatar",icon:"¶",color:"#2e6b4f",title:"Formatar texto e referências",
  desc:"Cole o texto, escolha o manual (APA 7 padrão), referência por DOI e exporte."},
 {id:"pdfjpg",cat:"Converter",icon:"JPG",color:"#a03d63",title:"PDF para JPG",
  desc:"Cada página vira uma imagem JPG, baixada em .zip."},
 {id:"imgpdf",cat:"Converter",icon:"PDF",color:"#6b4fa1",title:"JPG/PNG para PDF",
  desc:"Transforme imagens num PDF, uma por página."},
 {id:"reader",cat:"Ler e formatar",icon:"LER",color:"#17505c",title:"Ler e-book e documento",
  desc:"EPUB, MOBI, AZW3, DjVu, FB2, TXT, RTF, ODT, PAGES, HTML, CSV, XML, LST e quadrinhos — com painel lateral (informação, comentário, tarefas, dicionário, anotações), modo leitura no celular e voz lendo. DRM/KFX é detectado e explicado."}
];
var TOOL_CFG={
 merge:{accept:"application/pdf,.pdf,.docx",multiple:true,runLabel:"Juntar arquivos",
   title:"Juntar (merge) PDF e DOCX",desc:"Solte dois ou mais arquivos e use as setas para mudar a ordem. Só PDF vira PDF; só DOCX vira DOCX preservando o Word; misturando, o resultado é PDF e o DOCX entra convertido em texto (layout simplificado).",
   dropTitle:"Solte PDFs e/ou DOCX aqui",dropSub:"pode soltar vários de uma vez"},
 split:{accept:"application/pdf,.pdf,.docx",multiple:false,runLabel:"Dividir",
   title:"Dividir PDF e DOCX",desc:"PDF: por intervalos (ex.: 1-3, 5, 8- até o fim) ou uma página por arquivo. DOCX não tem página fixa: divida pelos trechos entre quebras de página, por títulos de nível 1 ou em partes iguais. Vários pedaços baixam num .zip.",
   dropTitle:"Solte o PDF ou DOCX aqui",dropSub:"um arquivo por vez"},
 compress:{accept:"application/pdf,.pdf,.docx",multiple:false,runLabel:"Comprimir",
   title:"Comprimir PDF e DOCX",desc:"PDF leve mantém o texto selecionável; PDF forte transforma cada página em imagem (reduz muito em escaneado, mas o texto deixa de ser selecionável — recupere depois no OCR). DOCX: reduz as imagens internas e recomprime, mantendo o texto editável.",
   dropTitle:"Solte o PDF ou DOCX aqui",dropSub:"um arquivo por vez"},
 removepages:{accept:"application/pdf,.pdf,.docx",multiple:false,runLabel:"Remover páginas",
   title:"Remover páginas",desc:"Informe as páginas para tirar (ex.: 2, 4-6). No DOCX, página é o trecho entre quebras de página — ou remova por parágrafos/blocos.",
   dropTitle:"Solte o PDF ou DOCX aqui",dropSub:"um arquivo por vez"},
 edit:{accept:"application/pdf,.pdf",multiple:false,runLabel:"Salvar PDF editado",
   title:"Editar PDF — texto, imagem e link",desc:"Selecione texto para copiar e destacar; clique num trecho para editar; escreva e desenhe por cima; insira, troque e apague imagens; crie links clicáveis e edite/apague os que já existem. Limites honestos: texto editado é cobertura + reescrita em fonte padrão (a fonte embutida não é reutilizada e o antigo pode continuar dentro do arquivo); imagem apagada/trocada fica coberta; PDF escaneado não tem texto clicável (passe pelo OCR antes).",
   dropTitle:"Solte o PDF aqui",dropSub:"a página abre para editar abaixo"},
 pagenum:{accept:"application/pdf,.pdf,.docx",multiple:false,runLabel:"Inserir números",
   title:"Inserir número de página",desc:"No PDF, o número é desenhado em cada página. No DOCX, entra como campo automático no rodapé ou cabeçalho, igual ao Word. Dá para pular a primeira página (capa) e começar de outro número.",
   dropTitle:"Solte o PDF ou DOCX aqui",dropSub:"um arquivo por vez"},
 sign:{accept:"application/pdf,.pdf,.docx",multiple:false,runLabel:"Assinar e baixar",
   title:"Assinar documento",desc:"Desenhe a assinatura, digite o nome ou envie uma imagem dela. No PDF, clique na página para posicionar; no DOCX, ela entra no fim (ou no começo). É assinatura visual, não certificado digital ICP-Brasil.",
   dropTitle:"Solte o PDF ou DOCX aqui",dropSub:"um arquivo por vez"},
 compare:{accept:"application/pdf,.pdf,.docx,.md,.markdown,.txt",multiple:true,runLabel:"Comparar",
   title:"Comparar PDF, DOCX e Markdown",desc:"Solte exatamente dois arquivos, em qualquer combinação (o primeiro é o original, o segundo é a versão nova). Verde entrou, vermelho saiu, com relatório em .md. PDF escaneado precisa passar pelo OCR antes.",
   dropTitle:"Solte os dois arquivos aqui",dropSub:"PDF, DOCX, MD ou TXT"},
 organize:{accept:"application/pdf,.pdf",multiple:false,runLabel:"Salvar PDF organizado",
   title:"Organizar páginas",desc:"Solte o PDF e mexa nas páginas: setas para reordenar, ⟳ para rodar, ✕ para apagar. Depois salve.",
   dropTitle:"Solte o PDF aqui",dropSub:"as miniaturas aparecem abaixo"},
 rotate:{accept:"application/pdf,.pdf",multiple:false,runLabel:"Rodar PDF",
   title:"Rodar PDF",desc:"Gire o documento inteiro ou só algumas páginas (ex.: 2, 4-6).",
   dropTitle:"Solte o PDF aqui",dropSub:"um arquivo por vez"},
 pdfjpg:{accept:"application/pdf,.pdf",multiple:false,runLabel:"Converter para JPG",
   title:"PDF para JPG",desc:"Cada página vira um JPG. Com mais de uma página, o download é um .zip com todas.",
   dropTitle:"Solte o PDF aqui",dropSub:"um arquivo por vez"},
 imgpdf:{accept:"image/jpeg,image/png,.jpg,.jpeg,.png",multiple:true,runLabel:"Criar PDF",
   title:"JPG/PNG para PDF",desc:"Solte as imagens na ordem desejada (dá para reordenar com as setas). Cada imagem vira uma página.",
   dropTitle:"Solte JPGs ou PNGs aqui",dropSub:"pode soltar vários de uma vez"},
 reader:{accept:".epub,.mobi,.azw3,.azw,.kfx,.azw8,.prc,.djvu,.djv,.fb2,.txt,.rtf,.odt,.pages,.html,.htm,.csv,.xml,.lst,.cbz,.cbr,.cbt,.cb7",
   multiple:false,runLabel:"Baixar texto do livro (.txt)",
   title:"Ler e-book e documento",
   desc:"Solte o arquivo e leia aqui mesmo, com capítulos/páginas, sumário quando o livro traz um, e tamanho de letra ajustável. Nada é enviado para servidor. Cada formato tem limites próprios (DRM, layout fixo, compressões raras) — a lista completa fica em “Limites de cada formato neste leitor”, e o botão abaixo baixa o texto extraído quando o formato tem texto.",
   dropTitle:"Solte o e-book ou documento aqui",
   dropSub:"EPUB · MOBI · AZW3 · DjVu · FB2 · TXT · RTF · ODT · PAGES · HTML · CSV · XML · LST · CBZ · CBR · CBT · CB7"}
};
var toolState={id:null,files:[],org:[],busy:false};

(function renderToolGrid(){
  var grid=$("toolGrid");
  var order=["Converter","Páginas","Editar e assinar","Ler e formatar"];
  order.forEach(function(cat){
    var group=document.createElement("div");
    group.className="tool-group";
    group.innerHTML="<h3>"+cat+'</h3><div class="tool-grid"></div>';
    var inner=group.querySelector(".tool-grid");
    TOOLS.filter(function(t){return t.cat===cat}).forEach(function(t){
      var b=document.createElement("button");
      b.className="tool-card";b.setAttribute("aria-pressed","false");
      b.setAttribute("data-tool-id",t.id);
      b.innerHTML='<span class="ic" style="background:'+t.color+'">'+t.icon+"</span>"+
        "<span><h3>"+t.title+"</h3><p>"+t.desc+"</p></span>";
      b.addEventListener("click",function(){selectTool(t.id,b)});
      inner.appendChild(b);
    });
    grid.appendChild(group);
  });
  var search=$("toolSearch"),count=$("toolSearchCount");
  function norm(x){return x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")}
  search.addEventListener("input",function(){
    var q=norm(search.value.trim()),shown=0;
    grid.querySelectorAll(".tool-group").forEach(function(group){
      var any=false;
      group.querySelectorAll(".tool-card").forEach(function(card){
        var hit=!q||norm(card.textContent).indexOf(q)>=0;
        card.style.display=hit?"":"none";
        if(hit){any=true;shown++}
      });
      group.style.display=any?"":"none";
    });
    count.textContent=q?shown+(shown===1?" ferramenta":" ferramentas"):"";
    var empty=grid.querySelector(".tool-empty");
    if(q&&!shown&&!empty){
      empty=document.createElement("p");empty.className="tool-empty";
      empty.textContent="Nenhuma ferramenta com esse nome. Tente “juntar”, “epub” ou “referência”.";
      grid.appendChild(empty);
    }else if(empty&&(shown||!q))empty.remove();
  });
  document.querySelectorAll("[data-open-tool]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var card=grid.querySelector('[data-tool-id="'+btn.getAttribute("data-open-tool")+'"]');
      if(card)card.click();
    });
  });
})();

function selectTool(id,btn){
  document.querySelectorAll(".tool-card").forEach(function(c){
    c.setAttribute("aria-pressed",c===btn?"true":"false");
  });
  if(id==="format"){
    $("toolPanel").classList.remove("show");
    $("formatacao").scrollIntoView({behavior:"smooth",block:"start"});
    return;
  }
  if(id==="md"||id==="ocr"){
    setMode(id==="md"?"pdfmd":"ocr");
    $("toolPanel").classList.remove("show");
    $("converterCard").scrollIntoView({behavior:"smooth",block:"center"});
    return;
  }
  toolState.id=id;toolState.files=[];toolState.org=[];
  editState.items=[];editState.linkActions={};editState.selectedId=null;signState.pdf=null;signState.drawn=false;signState.imgBytes=null;
  var cfg=TOOL_CFG[id];
  $("toolTitle").textContent=cfg.title;
  $("toolDesc").textContent=cfg.desc;
  $("toolDropTitle").textContent=cfg.dropTitle;
  $("toolDropSub").textContent=cfg.dropSub+" — ou clique para escolher";
  $("toolRun").textContent=cfg.runLabel;
  $("toolInput").accept=cfg.accept;
  $("toolInput").multiple=cfg.multiple;
  $("toolResults").innerHTML="";
  $("orgArea").innerHTML="";
  setToolStatus("");
  setToolProgress(null);
  renderToolFiles();
  renderToolOpts(id);
  $("toolPanel").classList.add("show");
  setTimeout(function(){$("toolPanel").scrollIntoView({behavior:"smooth",block:"start"})},60);
}
function renderToolOpts(id){
  var o=$("toolOpts");o.innerHTML="";
  function field(label,html){
    return '<label>'+label+html+"</label>";
  }
  if(id==="reader"){
    o.innerHTML='<div style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:10px;align-items:center">'+
      '<button type="button" class="btn" id="readerSample">Abrir texto de exemplo no leitor</button>'+
      '<span style="color:var(--muted)">para testar painel lateral, dicionário, modo leitura e voz sem arquivo à mão</span></div>'+
      '<details class="reader-limits" style="flex:1 1 100%">'+
      '<summary>Limites de cada formato neste leitor</summary><ul>'+
      '<li><strong>EPUB</strong> — capítulos, sumário e imagens; o visual da editora (CSS/fontes) é simplificado para a leitura. EPUB com DRM é detectado e não abre: DRM não é removido aqui — abra no aplicativo da loja ou baixe a cópia sem DRM, se a loja/editora oferecer.</li>'+
      '<li><strong>MOBI / AZW3</strong> — livros sem DRM e sem compressão Huff/CDIC; layout KF8 complexo pode sair simplificado. Livro com DRM da Amazon é detectado e não abre aqui (DRM não é removido): leia no Kindle/app da Amazon ou use uma cópia sem DRM. Livro em <strong>KFX</strong> (formato atual do Kindle, arquivo .kfx/.azw8 ou .azw disfarçado) também é detectado e explicado — ele não abre fora dos aplicativos da Amazon.</li>'+
      '<li><strong>DjVu</strong> — a imagem de cada página (JB2/IW44) e o texto comprimido (TXTz) são decodificados no navegador (motor DjVu.js, baixado na primeira vez — precisa de internet nessa hora); cada página decodifica ao abrir, então livro grande não trava. DjVu indireto (páginas em arquivos separados) não abre: junte num arquivo só antes.</li>'+
      '<li><strong>FB2</strong> — seções, texto e imagens embutidas; notas viram capítulo no fim quando existem.</li>'+
      '<li><strong>TXT / LST</strong> — texto puro (UTF-8, UTF-16 ou Windows-1252); LST é lido como lista em texto.</li>'+
      '<li><strong>RTF</strong> — texto, parágrafos, negrito/itálico/sublinhado; tabelas, imagens e objetos embutidos não aparecem.</li>'+
      '<li><strong>ODT</strong> — títulos, parágrafos, listas, tabelas simples e imagens; formatação fina do LibreOffice é simplificada.</li>'+
      '<li><strong>PAGES</strong> — lê o conteúdo interno do formato novo (texto do corpo, títulos, negrito/itálico, caixas de texto, notas e imagens guardadas no arquivo), mesmo sem prévia; a prévia do QuickLook e o texto do formato antigo são reserva. Layout fino (colunas, posição exata) é simplificado para leitura, e arquivo com senha não abre.</li>'+
      '<li><strong>HTML / HTM</strong> — conteúdo da página sem scripts; imagens externas não são baixadas.</li>'+
      '<li><strong>CSV</strong> — tabela com separador detectado (vírgula, ponto e vírgula ou tabulação); arquivos muito grandes mostram as primeiras 1.000 linhas.</li>'+
      '<li><strong>XML</strong> — árvore formatada para conferência (FB2 em XML abre como livro).</li>'+
      '<li><strong>CBZ / CBT</strong> — páginas-imagem em ordem; <strong>CBR / CB7</strong> — idem, descompactando com o 7-Zip no navegador (baixa o motor na primeira vez, precisa de internet); arquivo com senha não abre.</li>'+
      '</ul></details>';
    var sampleBtn=$("readerSample");
    if(sampleBtn)sampleBtn.onclick=loadReaderSample;
  }else if(id==="split"){
    o.innerHTML=
      field("Como dividir",'<select id="optSplitMode"><option value="ranges">Por intervalos de páginas</option><option value="each">Uma página por arquivo</option><option value="headings">DOCX: por títulos de nível 1</option><option value="parts">DOCX: em partes iguais</option></select>')+
      field("Intervalos (ex.: 1-3, 5, 8-)",'<input type="text" id="optSplitRanges" placeholder="vazio = documento inteiro">')+
      field("Nº de partes (DOCX)",'<input type="number" id="optSplitParts" value="2" min="2" max="50" style="width:84px">');
  }else if(id==="removepages"){
    o.innerHTML=
      field("Páginas para remover (ex.: 2, 4-6)",'<input type="text" id="optRemovePages" placeholder="2, 4-6">')+
      field("No DOCX, remover por",'<select id="optRemoveMode"><option value="pagebreak">Trechos entre quebras de página</option><option value="paragraphs">Parágrafos/blocos numerados</option></select>');
  }else if(id==="pagenum"){
    o.innerHTML=
      field("Posição",'<select id="optNumPos"><option value="bottom-center">Rodapé, centro</option><option value="bottom-right">Rodapé, direita</option><option value="bottom-left">Rodapé, esquerda</option><option value="top-right">Topo, direita</option><option value="top-center">Topo, centro</option><option value="top-left">Topo, esquerda</option></select>')+
      field("Formato",'<select id="optNumFormat"><option value="num">1</option><option value="pagina">Página 1</option><option value="de">1 de 10</option></select>')+
      field("Começar do número",'<input type="number" id="optNumStart" value="1" min="0" max="9999" style="width:96px">')+
      '<label class="pill"><input type="checkbox" id="optNumSkip"> Não numerar a primeira página (capa)</label>';
  }else if(id==="sign"){
    o.innerHTML=
      field("Página do PDF",'<input type="number" id="optSignPage" value="1" min="1" style="width:96px">')+
      field('Largura da assinatura <span id="optSignWidthVal">170 pt</span>','<input type="range" id="optSignWidth" min="80" max="320" value="170">')+
      field("No DOCX, entra",'<select id="optSignDocxPos"><option value="end">No fim do documento</option><option value="start">No começo do documento</option></select>')+
      '<label class="pill"><input type="checkbox" id="optSignDate" checked> Escrever nome digitado e data abaixo</label>';
    $("optSignWidth").addEventListener("input",function(){
      $("optSignWidthVal").textContent=this.value+" pt";
    });
    $("optSignPage").addEventListener("change",function(){
      signState.page=parseInt(this.value,10)||1;
      renderSignPage();
    });
  }else if(id==="compare"){
    o.innerHTML=
      '<label class="pill"><input type="checkbox" id="optCompareLoose" checked> Ignorar maiúsculas e acentos ao comparar</label>';
  }else if(id==="edit"){
    o.innerHTML="";
  }else if(id==="compress"){
    o.innerHTML=
      field("Modo",'<select id="optCompMode"><option value="strong">Forte — vira imagem (reduz mais)</option><option value="light">Leve — mantém texto selecionável</option></select>')+
      field("Resolução das páginas",'<select id="optCompDpi"><option value="110">110 dpi · menor</option><option value="150" selected>150 dpi · equilíbrio</option><option value="200">200 dpi · mais nítido</option></select>')+
      field('Qualidade JPG <span id="optCompQVal">70%</span>','<input type="range" id="optCompQ" min="35" max="92" value="70">');
    $("optCompQ").addEventListener("input",function(){
      $("optCompQVal").textContent=this.value+"%";
    });
  }else if(id==="rotate"){
    o.innerHTML=
      field("Girar",'<select id="optRotAngle"><option value="90">90° →</option><option value="180">180°</option><option value="270">90° ←</option></select>')+
      field("Páginas (ex.: 2, 4-6)",'<input type="text" id="optRotPages" placeholder="vazio = todas">');
  }else if(id==="pdfjpg"){
    o.innerHTML=
      field("Resolução",'<select id="optJpgDpi"><option value="110">110 dpi</option><option value="150" selected>150 dpi</option><option value="220">220 dpi · nítido</option><option value="300">300 dpi · impressão</option></select>')+
      field('Qualidade JPG <span id="optJpgQVal">85%</span>','<input type="range" id="optJpgQ" min="40" max="96" value="85">');
    $("optJpgQ").addEventListener("input",function(){
      $("optJpgQVal").textContent=this.value+"%";
    });
  }else if(id==="imgpdf"){
    o.innerHTML=
      field("Tamanho da página",'<select id="optImgSize"><option value="a4">A4 (orientação automática)</option><option value="fit">Do tamanho da imagem</option></select>')+
      field("Margem",'<select id="optImgMargin"><option value="0">Sem margem</option><option value="28" selected>Pequena</option><option value="56">Grande</option></select>');
  }
}
function setToolStatus(msg,isErr){
  var s=$("toolStatus");s.textContent=msg||"";s.classList.toggle("err",!!isErr);
}
function setToolProgress(frac){
  var p=$("toolProgress");
  if(frac===null){p.classList.remove("show");return}
  p.classList.add("show");
  $("toolProgressBar").style.width=Math.round(Math.max(0,Math.min(1,frac))*100)+"%";
}
function renderToolFiles(){
  var ul=$("toolFiles");ul.innerHTML="";
  toolState.files.forEach(function(f,i){
    var li=document.createElement("li");
    li.innerHTML='<span class="fn"></span><span class="fs">'+fmtSize(f.size)+"</span>";
    li.querySelector(".fn").textContent=(i+1)+". "+f.name;
    function mkBtn(label,title,fn){
      var b=document.createElement("button");
      b.textContent=label;b.title=title;b.setAttribute("aria-label",title+" "+f.name);
      b.addEventListener("click",fn);li.appendChild(b);
    }
    if(toolState.files.length>1){
      mkBtn("↑","Mover para cima",function(){
        if(i>0){var t=toolState.files[i-1];toolState.files[i-1]=f;toolState.files[i]=t;renderToolFiles()}
      });
      mkBtn("↓","Mover para baixo",function(){
        if(i<toolState.files.length-1){var t=toolState.files[i+1];toolState.files[i+1]=f;toolState.files[i]=t;renderToolFiles()}
      });
    }
    mkBtn("✕","Remover",function(){
      toolState.files.splice(i,1);renderToolFiles();
      if(!toolState.files.length){$("orgArea").innerHTML="";toolState.org=[];editState.items=[]}
    });
    ul.appendChild(li);
  });
}
function addToolFiles(fileList){
  var cfg=TOOL_CFG[toolState.id];
  var incoming=Array.prototype.slice.call(fileList);
  var id=toolState.id;
  function accepted(f){
    if(id==="imgpdf")return /\.(jpe?g|png)$/i.test(f.name)||/^image\/(jpeg|png)$/.test(f.type);
    if(id==="compare")return isPdfFile(f)||isDocxFile(f)||isTextFile(f);
    if(id==="merge"||id==="split"||id==="compress"||id==="removepages"||id==="pagenum"||id==="sign")
      return isPdfFile(f)||isDocxFile(f);
    if(id==="reader")
      return /\.(docx|doc|pdf|epub|mobi|azw3|azw|kfx|azw8|prc|djvu|djv|fb2|txt|rtf|odt|pages|html|htm|csv|xml|lst|cbz|cbr|cbt|cb7)$/i.test(f.name);
    return isPdfFile(f);
  }
  var valid=incoming.filter(accepted);
  if(!valid.length){
    var hasOldDoc=incoming.some(function(f){return /\.doc$/i.test(f.name)});
    setToolStatus(hasOldDoc
      ?"Arquivo .doc antigo não abre aqui: abra no Word e salve como .docx, depois solte de novo."
      :"Formato não aceito nesta ferramenta. Confira os tipos indicados na caixa acima.",true);
    return;
  }
  if(id==="compare"&&toolState.files.length+valid.length>2){
    setToolStatus("A comparação usa exatamente dois arquivos. Limpe a lista para trocar.",true);
    return;
  }
  if(cfg.multiple)toolState.files=toolState.files.concat(valid);
  else toolState.files=[valid[0]];
  $("toolResults").innerHTML="";
  setToolStatus("");
  renderToolFiles();
  if(toolState.id==="organize")loadOrganize(valid[0]);
  if(toolState.id==="edit")loadEdit(valid[0]);
  if(toolState.id==="sign")loadSignPreview(valid[0]);
  if(toolState.id==="reader")loadReader(valid[0]);
}
$("toolDrop").addEventListener("click",function(){$("toolInput").click()});
$("toolDrop").addEventListener("keydown",function(e){
  if(e.key==="Enter"||e.key===" "){e.preventDefault();$("toolInput").click()}
});
$("toolInput").addEventListener("change",function(){
  if(this.files.length)addToolFiles(this.files);
  this.value="";
});
["dragenter","dragover"].forEach(function(ev){
  $("toolPanel").addEventListener(ev,function(e){e.preventDefault();$("toolDrop").classList.add("over")});
});
["dragleave","drop"].forEach(function(ev){
  $("toolPanel").addEventListener(ev,function(e){
    e.preventDefault();$("toolDrop").classList.remove("over");
    if(ev==="drop"&&e.dataTransfer&&e.dataTransfer.files.length)addToolFiles(e.dataTransfer.files);
  });
});
$("toolClear").addEventListener("click",function(){
  toolState.files=[];toolState.org=[];editState.items=[];editState.linkActions={};
  $("orgArea").innerHTML="";$("toolResults").innerHTML="";
  setToolStatus("");setToolProgress(null);renderToolFiles();
});
function addResult(blob,name,note){
  var a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=name;
  a.innerHTML="⬇ <span></span>";
  a.querySelector("span").textContent=name+" · "+fmtSize(blob.size)+(note?" · "+note:"");
  $("toolResults").appendChild(a);
  return a;
}
function fileBytes(file){
  return file.arrayBuffer().then(function(b){return new Uint8Array(b)});
}
function canvasBlob(canvas,type,quality){
  return new Promise(function(res){canvas.toBlob(res,type,quality)});
}
function requirePdfLib(){
  if(typeof PDFLib==="undefined")
    throw new Error("A biblioteca de PDF não carregou. Confira sua conexão e recarregue a página.");
}

/* organize thumbnails */
function loadOrganize(file){
  setToolStatus("Carregando miniaturas…");setToolProgress(0.05);
  fileBytes(file).then(function(bytes){
    toolState.orgBytes=bytes;
    return loadPdf(bytes.slice(0));
  }).then(function(pdf){
    toolState.org=[];
    var area=$("orgArea");
    area.innerHTML='<div class="org-grid" id="orgGrid"></div>';
    var grid=$("orgGrid"),chain=Promise.resolve();
    for(var n=1;n<=pdf.numPages;n++)(function(pageNum){
      chain=chain.then(function(){
        setToolProgress(pageNum/pdf.numPages);
        return pdf.getPage(pageNum).then(function(page){
          return renderPageCanvas(page,240);
        }).then(function(canvas){
          toolState.org.push({index:pageNum-1,rotation:0,deleted:false,canvas:canvas});
          renderOrgGrid();
        });
      });
    })(n);
    return chain.then(function(){
      setToolProgress(null);
      setToolStatus(pdf.numPages+" páginas. Reordene, rode ou apague, depois salve.");
    });
  }).catch(function(err){
    setToolProgress(null);
    setToolStatus(toolErrMsg(err),true);
  });
}
function renderOrgGrid(){
  var grid=$("orgGrid");if(!grid)return;
  grid.innerHTML="";
  toolState.org.forEach(function(p,i){
    var card=document.createElement("div");
    card.className="org-page"+(p.deleted?" deleted":"");
    p.canvas.style.transform="rotate("+p.rotation+"deg)";
    card.appendChild(p.canvas);
    var pg=document.createElement("div");pg.className="pg";
    pg.textContent="página "+(p.index+1)+(p.deleted?" · apagada":"");
    card.appendChild(pg);
    var row=document.createElement("div");row.className="row";
    function mk(label,title,fn){
      var b=document.createElement("button");
      b.textContent=label;b.title=title;b.setAttribute("aria-label",title+" página "+(p.index+1));
      b.addEventListener("click",fn);row.appendChild(b);
    }
    mk("←","Mover para a esquerda",function(){
      if(i>0){var t=toolState.org[i-1];toolState.org[i-1]=p;toolState.org[i]=t;renderOrgGrid()}
    });
    mk("⟳","Rodar 90 graus",function(){p.rotation=(p.rotation+90)%360;renderOrgGrid()});
    mk(p.deleted?"↩":"✕",p.deleted?"Restaurar":"Apagar",function(){p.deleted=!p.deleted;renderOrgGrid()});
    mk("→","Mover para a direita",function(){
      if(i<toolState.org.length-1){var t=toolState.org[i+1];toolState.org[i+1]=p;toolState.org[i]=t;renderOrgGrid()}
    });
    card.appendChild(row);
    grid.appendChild(card);
  });
}
function toolErrMsg(err){
  if(window.console&&console.error)console.error(err);
  var msg=(err&&err.message)||"Algo deu errado.";
  if(/encrypt|password/i.test(msg))
    return "Este PDF está protegido por senha e esta ferramenta não consegue abri-lo. Remova a senha antes (ou use a aba PDF → Markdown, que pergunta a senha).";
  if(/Invalid PDF|Missing PDF|Failed to parse|No PDF header/i.test(msg))
    return "Este arquivo não parece um PDF válido (pode estar corrompido).";
  return msg;
}

/* run */
$("toolRun").addEventListener("click",function(){
  if(toolState.busy)return;
  var id=toolState.id,files=toolState.files;
  $("toolResults").innerHTML="";
  if(id!=="reader"){try{requirePdfLib()}catch(e){setToolStatus(e.message,true);return}}
  if(!files.length){setToolStatus("Primeiro solte o arquivo na caixa acima.",true);return}
  if((id==="merge"||id==="imgpdf")&&files.length<1){setToolStatus("Solte pelo menos um arquivo.",true);return}
  if(id==="merge"&&files.length<2){setToolStatus("Para juntar, solte pelo menos dois arquivos.",true);return}
  if(id==="compare"&&files.length!==2){setToolStatus("Para comparar, solte exatamente dois arquivos.",true);return}
  toolState.busy=true;$("toolRun").disabled=true;
  setToolProgress(0.05);setToolStatus("Trabalhando…");
  runTool(id,files).then(function(){
    setToolProgress(null);
  }).catch(function(err){
    setToolProgress(null);
    setToolStatus(toolErrMsg(err),true);
  }).then(function(){
    toolState.busy=false;$("toolRun").disabled=false;
  });
});
function runTool(id,files){
  var base=baseName(files[0].name);
  if(id==="merge"&&files.some(isDocxFile))return runMergeMixed(files);
  if(id==="split"&&isDocxFile(files[0]))return runSplitDocx(files[0]);
  if(id==="compress"&&isDocxFile(files[0]))return runCompressDocx(files[0]);
  if(id==="removepages")return runRemovePages(files);
  if(id==="pagenum")return runPageNumbers(files);
  if(id==="sign")return runSign(files);
  if(id==="compare")return runCompare(files);
  if(id==="edit")return runEditSave(files);
  if(id==="reader")return runReaderText(files);
  if(id==="merge"){
    return Promise.all(files.map(fileBytes)).then(function(all){
      setToolProgress(0.5);
      return mergePdfs(all);
    }).then(function(bytes){
      addResult(new Blob([bytes],{type:"application/pdf"}),"juntado.pdf",files.length+" PDFs");
      setToolStatus("Pronto: "+files.length+" PDFs juntados na ordem da lista. Clique para baixar.");
    });
  }
  if(id==="split"){
    return fileBytes(files[0]).then(function(bytes){
      return pdfLibDoc(bytes).then(function(doc){
        var total=doc.getPageCount();
        var groups;
        if($("optSplitMode").value==="each"){
          groups=[];for(var i=0;i<total;i++)groups.push([i]);
        }else{
          groups=parseRanges($("optSplitRanges").value,total);
          if(!groups.length)throw new Error("Intervalos inválidos para um PDF de "+total+" páginas. Exemplo: 1-3, 5, 8-");
        }
        setToolProgress(0.4);
        return splitPdf(bytes,groups);
      });
    }).then(function(parts){
      if(parts.length===1){
        addResult(new Blob([parts[0].bytes],{type:"application/pdf"}),base+"-"+parts[0].label+".pdf");
      }else{
        if(typeof JSZip==="undefined")throw new Error("A biblioteca de .zip não carregou.");
        var zip=new JSZip();
        parts.forEach(function(p){zip.file(base+"-"+p.label+".pdf",p.bytes)});
        return zip.generateAsync({type:"blob"}).then(function(blob){
          addResult(blob,base+"-dividido.zip",parts.length+" arquivos");
          setToolStatus("Pronto: "+parts.length+" arquivos gerados no .zip. Clique para baixar.");
        });
      }
      setToolStatus("Pronto: 1 arquivo gerado. Clique para baixar.");
    });
  }
  if(id==="rotate"){
    return fileBytes(files[0]).then(function(bytes){
      return pdfLibDoc(bytes).then(function(doc){
        var total=doc.getPageCount();
        var pagesText=$("optRotPages").value.trim();
        var indices=null;
        if(pagesText){
          indices=[];
          parseRanges(pagesText,total).forEach(function(g){
            g.forEach(function(i){if(indices.indexOf(i)<0)indices.push(i)});
          });
          if(!indices.length)throw new Error("Páginas inválidas para um PDF de "+total+" páginas.");
        }
        return rotatePdf(bytes,parseInt($("optRotAngle").value,10),indices);
      });
    }).then(function(bytes){
      addResult(new Blob([bytes],{type:"application/pdf"}),base+"-rodado.pdf");
      setToolStatus("Pronto. Clique para baixar o PDF rodado.");
    });
  }
  if(id==="organize"){
    var order=toolState.org.filter(function(p){return!p.deleted})
      .map(function(p){return{index:p.index,rotation:p.rotation}});
    if(!toolState.org.length)
      return Promise.reject(new Error("Espere as miniaturas carregarem antes de salvar."));
    if(!order.length)
      return Promise.reject(new Error("Todas as páginas estão apagadas — restaure pelo menos uma."));
    return organizePdf(toolState.orgBytes,order).then(function(bytes){
      addResult(new Blob([bytes],{type:"application/pdf"}),base+"-organizado.pdf",order.length+" páginas");
      setToolStatus("Pronto: "+order.length+" páginas na nova ordem. Clique para baixar.");
    });
  }
  if(id==="compress"){
    var mode=$("optCompMode").value;
    return fileBytes(files[0]).then(function(bytes){
      var before=bytes.length;
      if(mode==="light"){
        return compressStructure(bytes).then(function(out){
          finishCompress(out,before,base);
        });
      }
      var dpi=parseInt($("optCompDpi").value,10);
      var quality=parseInt($("optCompQ").value,10)/100;
      return loadPdf(bytes.slice(0)).then(function(pdf){
        return PDFLib.PDFDocument.create().then(function(doc){
          var chain=Promise.resolve();
          for(var n=1;n<=pdf.numPages;n++)(function(pageNum){
            chain=chain.then(function(){
              setToolStatus("Comprimindo página "+pageNum+" de "+pdf.numPages+"…");
              setToolProgress(pageNum/pdf.numPages);
              return pdf.getPage(pageNum).then(function(page){
                var vp=page.getViewport({scale:1});
                return renderPageCanvas(page,vp.width*dpi/72).then(function(canvas){
                  return canvasBlob(canvas,"image/jpeg",quality).then(function(blob){
                    return blob.arrayBuffer();
                  }).then(function(buf){
                    return doc.embedJpg(new Uint8Array(buf));
                  }).then(function(img){
                    var p=doc.addPage([vp.width,vp.height]);
                    p.drawImage(img,{x:0,y:0,width:vp.width,height:vp.height});
                  });
                });
              });
            });
          })(n);
          return chain.then(function(){return doc.save()});
        });
      }).then(function(out){finishCompress(out,before,base)});
    });
    function finishCompress(out,before,name){
      var after=out.length;
      var pct=before?Math.round((1-after/before)*100):0;
      addResult(new Blob([out],{type:"application/pdf"}),name+"-comprimido.pdf",
        fmtSize(before)+" → "+fmtSize(after));
      if(after>=before)
        setToolStatus("O resultado ficou do mesmo tamanho ou maior ("+fmtSize(before)+" → "+fmtSize(after)+"). Este PDF já estava bem otimizado — tente a compressão forte com resolução menor.");
      else
        setToolStatus("Pronto: "+fmtSize(before)+" → "+fmtSize(after)+" ("+pct+"% menor). Clique para baixar.");
    }
  }
  if(id==="pdfjpg"){
    var dpi2=parseInt($("optJpgDpi").value,10);
    var q2=parseInt($("optJpgQ").value,10)/100;
    return fileBytes(files[0]).then(function(bytes){
      return loadPdf(bytes.slice(0));
    }).then(function(pdf){
      var total=pdf.numPages,images=[],chain=Promise.resolve();
      for(var n=1;n<=total;n++)(function(pageNum){
        chain=chain.then(function(){
          setToolStatus("Convertendo página "+pageNum+" de "+total+"…");
          setToolProgress(pageNum/total);
          return pdf.getPage(pageNum).then(function(page){
            var vp=page.getViewport({scale:1});
            return renderPageCanvas(page,vp.width*dpi2/72);
          }).then(function(canvas){
            return canvasBlob(canvas,"image/jpeg",q2);
          }).then(function(blob){
            images[pageNum-1]={name:base+"-pagina-"+pageNum+".jpg",blob:blob};
          });
        });
      })(n);
      return chain.then(function(){
        if(images.length===1){
          addResult(images[0].blob,images[0].name);
          setToolStatus("Pronto: 1 JPG gerado. Clique para baixar.");
          return;
        }
        if(typeof JSZip==="undefined")throw new Error("A biblioteca de .zip não carregou.");
        var zip=new JSZip();
        images.forEach(function(im){zip.file(im.name,im.blob)});
        return zip.generateAsync({type:"blob"}).then(function(blob){
          addResult(blob,base+"-imagens.zip",images.length+" JPGs");
          setToolStatus("Pronto: "+images.length+" JPGs no .zip. Clique para baixar.");
        });
      });
    });
  }
  if(id==="imgpdf"){
    return Promise.all(files.map(function(f){
      return fileBytes(f).then(function(bytes){
        return{bytes:bytes,kind:/png$/i.test(f.name)||f.type==="image/png"?"png":"jpg"};
      });
    })).then(function(images){
      setToolProgress(0.5);
      return imagesToPdf(images,{
        pageSize:$("optImgSize").value,
        margin:parseInt($("optImgMargin").value,10)
      });
    }).then(function(bytes){
      addResult(new Blob([bytes],{type:"application/pdf"}),base+".pdf",files.length+" páginas");
      setToolStatus("Pronto: PDF com "+files.length+(files.length===1?" página.":" páginas.")+" Clique para baixar.");
    });
  }
  return Promise.reject(new Error("Ferramenta desconhecida."));
}



/* ---------- ferramentas extras: DOCX, remover, numerar, assinar,
   comparar e editar PDF (texto, imagem e link clicáveis) ---------- */
var W_NS="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
var R_NS="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
var REL_NS="http://schemas.openxmlformats.org/package/2006/relationships";
var CT_NS="http://schemas.openxmlformats.org/package/2006/content-types";
function isPdfFile(f){return /\.pdf$/i.test(f.name)||f.type==="application/pdf"}
function isDocxFile(f){return /\.docx$/i.test(f.name)||f.type==="application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
function isTextFile(f){return /\.(md|markdown|txt)$/i.test(f.name)||/^text\//.test(f.type)}
function pdfSafeText(s){
  return String(s||"")
    .replace(/[“”]/g,'"').replace(/[‘’]/g,"'")
    .replace(/–/g,"-").replace(/—/g,"-").replace(/…/g,"...")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g,"");
}
function hexColor(hex){
  var m=/^#?([0-9a-f]{6})$/i.exec(hex||"");
  if(!m)return PDFLib.rgb(0.13,0.1,0.07);
  var n=parseInt(m[1],16);
  return PDFLib.rgb(((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255);
}
function parseXml(str){
  var doc=new DOMParser().parseFromString(str,"application/xml");
  if(doc.getElementsByTagName("parsererror").length)
    throw new Error("Não consegui ler a estrutura interna deste DOCX.");
  return doc;
}
function xmlToString(doc){
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+
    new XMLSerializer().serializeToString(doc);
}
function wEls(node,tag){return Array.prototype.slice.call(node.getElementsByTagNameNS(W_NS,tag))}
function docxLoad(bytes){
  if(typeof JSZip==="undefined")throw new Error("A biblioteca de arquivos não carregou. Confira sua conexão.");
  return JSZip.loadAsync(bytes).then(function(zip){
    if(!zip.file("word/document.xml"))
      throw new Error("Este arquivo não parece um DOCX válido (Word atual). Arquivo .doc antigo precisa ser salvo como .docx no Word antes.");
    return zip;
  });
}
function zipText(zip,path){
  var f=zip.file(path);
  return f?f.async("string"):Promise.resolve(null);
}
function docxBody(doc){
  var bodies=doc.getElementsByTagNameNS(W_NS,"body");
  if(!bodies.length)throw new Error("DOCX sem corpo de documento.");
  return bodies[0];
}
function docxChildren(doc){
  return Array.prototype.slice.call(docxBody(doc).childNodes).filter(function(n){
    return n.nodeType===1&&n.localName!=="sectPr";
  });
}
function docxSectPr(doc){
  var body=docxBody(doc);
  for(var i=body.childNodes.length-1;i>=0;i--){
    var n=body.childNodes[i];
    if(n.nodeType===1&&n.localName==="sectPr")return n;
  }
  return null;
}
function docxNodeText(node){
  if(node.localName==="tbl"){
    return wEls(node,"tr").map(function(tr){
      return Array.prototype.slice.call(tr.childNodes).filter(function(c){
        return c.nodeType===1&&c.localName==="tc";
      }).map(function(tc){
        return wEls(tc,"p").map(docxNodeText).join(" ");
      }).join(" | ");
    }).join("\n");
  }
  var parts=[];
  (function walk(n){
    if(n.nodeType!==1)return;
    if(n.localName==="t"){parts.push(n.textContent);return}
    if(n.localName==="tab"){parts.push("\t");return}
    if(n.localName==="br"||n.localName==="cr"){parts.push("\n");return}
    Array.prototype.slice.call(n.childNodes).forEach(walk);
  })(node);
  return parts.join("");
}
function docxParaStyle(p){
  var styles=wEls(p,"pStyle");
  return styles.length?(styles[0].getAttributeNS(W_NS,"val")||styles[0].getAttribute("w:val")||""):"";
}
function docxExtract(bytes){
  return docxLoad(bytes).then(function(zip){
    return zipText(zip,"word/document.xml");
  }).then(function(xml){
    var doc=parseXml(xml),paras=[];
    docxChildren(doc).forEach(function(child){
      var text=docxNodeText(child);
      if(child.localName==="tbl"){
        text.split("\n").forEach(function(line){if(line.trim())paras.push({text:line,style:""})});
      }else if(text.trim()||child.localName==="p"){
        paras.push({text:text,style:docxParaStyle(child)});
      }
    });
    return {paras:paras,text:paras.map(function(p){return p.text}).join("\n")};
  });
}
function docxHasPageBreak(child){
  if(wEls(child,"lastRenderedPageBreak").length)return true;
  var brs=wEls(child,"br");
  for(var i=0;i<brs.length;i++){
    var t=brs[i].getAttributeNS(W_NS,"type")||brs[i].getAttribute("w:type");
    if(t==="page")return true;
  }
  var before=wEls(child,"pageBreakBefore");
  return before.length>0;
}
function docxIsHeading1(child){
  if(child.localName!=="p")return false;
  var style=docxParaStyle(child);
  if(/heading\s*1|titulo\s*1|t[ií]tulo\s*1/i.test(style))return true;
  var lv=wEls(child,"outlineLvl");
  if(lv.length){
    var v=lv[0].getAttributeNS(W_NS,"val")||lv[0].getAttribute("w:val");
    return v==="0";
  }
  return false;
}
/* Segmentos do DOCX: DOCX não guarda página fixa (quem pagina é o
   Word, conforme fonte e margem), então "página" aqui é o trecho
   entre quebras de página do próprio documento. */
function docxSegments(children,mode){
  var segs=[[]];
  children.forEach(function(child,i){
    if(mode==="heading"&&docxIsHeading1(child)&&segs[segs.length-1].length)segs.push([]);
    if(mode==="pagebreak"&&wEls(child,"pageBreakBefore").length&&segs[segs.length-1].length)segs.push([]);
    segs[segs.length-1].push(i);
    if(mode==="pagebreak"&&docxHasPageBreak(child)&&!wEls(child,"pageBreakBefore").length)segs.push([]);
  });
  return segs.filter(function(s){return s.length});
}
function docxBuild(bytes,keepChildIndices){
  return docxLoad(bytes).then(function(zip){
    return zipText(zip,"word/document.xml").then(function(xml){
      var doc=parseXml(xml),body=docxBody(doc),children=docxChildren(doc),sect=docxSectPr(doc);
      children.forEach(function(c){body.removeChild(c)});
      keepChildIndices.forEach(function(i){
        if(children[i])body.insertBefore(children[i],sect||null);
      });
      zip.file("word/document.xml",xmlToString(doc));
      return zip.generateAsync({type:"uint8array",compression:"DEFLATE",compressionOptions:{level:9}});
    });
  });
}
function ensureContentType(zip,ext,contentType){
  return zipText(zip,"[Content_Types].xml").then(function(xml){
    if(!xml)return;
    var doc=parseXml(xml);
    var defaults=Array.prototype.slice.call(doc.getElementsByTagNameNS(CT_NS,"Default"));
    var found=defaults.some(function(d){return (d.getAttribute("Extension")||"").toLowerCase()===ext});
    if(!found){
      var el=doc.createElementNS(CT_NS,"Default");
      el.setAttribute("Extension",ext);el.setAttribute("ContentType",contentType);
      doc.documentElement.appendChild(el);
      zip.file("[Content_Types].xml",xmlToString(doc));
    }
  });
}
function relsDoc(zip,path){
  return zipText(zip,path).then(function(xml){
    if(xml)return parseXml(xml);
    return parseXml('<Relationships xmlns="'+REL_NS+'"></Relationships>');
  });
}
function nextRelId(rels){
  var ids={},list=rels.getElementsByTagNameNS(REL_NS,"Relationship");
  for(var i=0;i<list.length;i++)ids[list[i].getAttribute("Id")]=true;
  var n=list.length+1;
  while(ids["rId"+n])n++;
  return "rId"+n;
}
function addRel(rels,id,type,target,targetMode){
  var el=rels.createElementNS(REL_NS,"Relationship");
  el.setAttribute("Id",id);el.setAttribute("Type",type);el.setAttribute("Target",target);
  if(targetMode)el.setAttribute("TargetMode",targetMode);
  rels.documentElement.appendChild(el);
  return el;
}
var CT_BY_EXT={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",bmp:"image/bmp",emf:"image/x-emf",wmf:"image/x-wmf",svg:"image/svg+xml"};
function normalizeZipPath(p){
  var parts=[];
  p.split("/").forEach(function(seg){
    if(seg===".." )parts.pop();
    else if(seg&&seg!==".")parts.push(seg);
  });
  return parts.join("/");
}
/* Copia imagens/links referenciados pelos nós importados de outro
   DOCX, renomeando os arquivos para não colidir com os do base. */
function docxImportNodes(baseZip,baseDoc,baseRels,otherZip,otherDoc,counter){
  return relsDoc(otherZip,"word/_rels/document.xml.rels").then(function(otherRels){
    var map={},list=otherRels.getElementsByTagNameNS(REL_NS,"Relationship");
    for(var i=0;i<list.length;i++)map[list[i].getAttribute("Id")]={
      type:list[i].getAttribute("Type"),target:list[i].getAttribute("Target"),
      mode:list[i].getAttribute("TargetMode")};
    var idMap={},jobs=[],children=docxChildren(otherDoc);
    function remap(oldId){
      if(idMap[oldId])return idMap[oldId];
      var rel=map[oldId];
      if(!rel)return oldId;
      var newId=nextRelId(baseRels);
      idMap[oldId]=newId;
      if(rel.mode==="External"){
        addRel(baseRels,newId,rel.type,rel.target,"External");
      }else{
        var srcPath=normalizeZipPath("word/"+rel.target.replace(/^\//,"").replace(/^word\//,""));
        var fileName=srcPath.split("/").pop()||"arquivo";
        var folder=srcPath.split("/").slice(0,-1).join("/")||"word/media";
        counter.n++;
        var destName="juntado"+counter.n+"-"+fileName;
        var destPath=folder+"/"+destName;
        var relTarget=destPath.replace(/^word\//,"");
        addRel(baseRels,newId,rel.type,relTarget);
        var srcFile=otherZip.file(srcPath);
        if(srcFile)jobs.push(srcFile.async("uint8array").then(function(data){
          baseZip.file(destPath,data);
          var ext=(destName.split(".").pop()||"").toLowerCase();
          if(CT_BY_EXT[ext])return ensureContentType(baseZip,ext,CT_BY_EXT[ext]);
        }));
      }
      return newId;
    }
    var imported=children.map(function(child){
      var node=baseDoc.importNode(child,true);
      var all=[node].concat(Array.prototype.slice.call(node.getElementsByTagName("*")));
      all.forEach(function(el){
        ["embed","id","link"].forEach(function(attr){
          var v=el.getAttributeNS(R_NS,attr);
          if(v)el.setAttributeNS(R_NS,"r:"+attr,remap(v));
        });
      });
      return node;
    });
    return Promise.all(jobs).then(function(){return imported});
  });
}
function pageBreakPara(doc){
  var xml='<w:p xmlns:w="'+W_NS+'"><w:r><w:br w:type="page"/></w:r></w:p>';
  return doc.importNode(parseXml(xml).documentElement,true);
}
function mergeDocx(listBytes){
  return docxLoad(listBytes[0]).then(function(baseZip){
    return Promise.all([zipText(baseZip,"word/document.xml"),
      relsDoc(baseZip,"word/_rels/document.xml.rels")]).then(function(res){
      var baseDoc=parseXml(res[0]),baseRels=res[1];
      var body=docxBody(baseDoc),sect=docxSectPr(baseDoc),counter={n:0};
      var chain=Promise.resolve();
      listBytes.slice(1).forEach(function(bytes){
        chain=chain.then(function(){return docxLoad(bytes)}).then(function(otherZip){
          return zipText(otherZip,"word/document.xml").then(function(xml){
            var otherDoc=parseXml(xml);
            return docxImportNodes(baseZip,baseDoc,baseRels,otherZip,otherDoc,counter);
          });
        }).then(function(nodes){
          body.insertBefore(pageBreakPara(baseDoc),sect||null);
          nodes.forEach(function(n){body.insertBefore(n,sect||null)});
        });
      });
      return chain.then(function(){
        baseZip.file("word/document.xml",xmlToString(baseDoc));
        baseZip.file("word/_rels/document.xml.rels",xmlToString(baseRels));
        return baseZip.generateAsync({type:"uint8array",compression:"DEFLATE",compressionOptions:{level:9}});
      });
    });
  });
}
function docxToPdfBytes(bytes){
  return docxExtract(bytes).then(function(data){
    return PDFLib.PDFDocument.create().then(function(doc){
      return Promise.all([doc.embedFont(PDFLib.StandardFonts.Helvetica),
        doc.embedFont(PDFLib.StandardFonts.HelveticaBold)]).then(function(fonts){
        var regular=fonts[0],bold=fonts[1];
        var W=595.28,H=841.89,margin=56,y=H-margin,page=doc.addPage([W,H]);
        function newPage(){page=doc.addPage([W,H]);y=H-margin}
        data.paras.forEach(function(p){
          var text=pdfSafeText(p.text).trim();
          if(!text){y-=8;return}
          var isH=/heading|titulo|t[ií]tulo|title/i.test(p.style);
          var size=isH?15:11,font=isH?bold:regular,lineH=size*1.45;
          var words=text.split(/\s+/),line="";
          function drawLine(l){
            if(y<margin+lineH)newPage();
            page.drawText(l,{x:margin,y:y,size:size,font:font,color:PDFLib.rgb(0.13,0.1,0.07)});
            y-=lineH;
          }
          words.forEach(function(word){
            var trial=line?line+" "+word:word;
            if(font.widthOfTextAtSize(trial,size)>W-margin*2&&line){drawLine(line);line=word}
            else line=trial;
          });
          if(line)drawLine(line);
          y-=isH?6:4;
        });
        return doc.save();
      });
    });
  });
}
function runMergeMixed(files){
  var allDocx=files.every(isDocxFile);
  return Promise.all(files.map(fileBytes)).then(function(all){
    setToolProgress(0.4);
    if(allDocx)return mergeDocx(all).then(function(bytes){
      addResult(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),
        "juntado.docx",files.length+" documentos");
      setToolStatus("Pronto: "+files.length+" DOCX juntados, um após o outro com quebra de página entre eles. Clique para baixar.");
    });
    var chain=Promise.resolve([]);
    all.forEach(function(bytes,i){
      chain=chain.then(function(acc){
        var job=isDocxFile(files[i])?docxToPdfBytes(bytes):Promise.resolve(bytes);
        return job.then(function(b){acc.push(b);return acc});
      });
    });
    return chain.then(function(pdfList){return mergePdfs(pdfList)}).then(function(bytes){
      addResult(new Blob([bytes],{type:"application/pdf"}),"juntado.pdf",files.length+" arquivos");
      setToolStatus("Pronto: arquivos juntados num PDF. Atenção: o DOCX entrou convertido em texto (fonte e layout simplificados) — para preservar o Word, junte só DOCX com DOCX.");
    });
  });
}
function outputDocxParts(base,parts){
  if(parts.length===1){
    addResult(new Blob([parts[0].bytes],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),
      base+"-"+parts[0].label+".docx");
    setToolStatus("Pronto: 1 arquivo DOCX gerado. Clique para baixar.");
    return Promise.resolve();
  }
  if(typeof JSZip==="undefined")throw new Error("A biblioteca de .zip não carregou.");
  var zip=new JSZip();
  parts.forEach(function(p){zip.file(base+"-"+p.label+".docx",p.bytes)});
  return zip.generateAsync({type:"blob"}).then(function(blob){
    addResult(blob,base+"-dividido.zip",parts.length+" arquivos");
    setToolStatus("Pronto: "+parts.length+" arquivos DOCX no .zip.");
  });
}
function runSplitDocx(file){
  var base=baseName(file.name),mode=$("optSplitMode").value;
  return fileBytes(file).then(function(bytes){
    return docxLoad(bytes).then(function(zip){
      return zipText(zip,"word/document.xml");
    }).then(function(xml){
      var doc=parseXml(xml),children=docxChildren(doc),groups;
      if(mode==="headings"){
        groups=docxSegments(children,"heading");
        if(groups.length<2)throw new Error("Não achei títulos de nível 1 (estilo Título 1/Heading 1) suficientes para dividir. Use intervalos por quebra de página ou partes iguais.");
      }else if(mode==="parts"){
        var n=parseInt($("optSplitParts").value,10)||2;
        if(n<2)throw new Error("Informe 2 ou mais partes.");
        groups=[];var per=Math.ceil(children.length/n);
        for(var i=0;i<children.length;i+=per){
          var g=[];for(var j=i;j<Math.min(i+per,children.length);j++)g.push(j);
          groups.push(g);
        }
      }else{
        var segs=docxSegments(children,"pagebreak");
        if(mode==="each"){
          if(segs.length<2)throw new Error("Este DOCX não tem quebras de página para separar uma página por arquivo — DOCX não guarda página fixa. Divida por títulos ou em partes iguais.");
          groups=segs;
        }else{
          var ranges=parseRanges($("optSplitRanges").value,segs.length);
          if(!ranges.length)throw new Error("Intervalos inválidos. Este DOCX tem "+segs.length+" trecho(s) entre quebras de página. Exemplo: 1-2, 4");
          groups=ranges.map(function(r){
            var idx=[];r.forEach(function(s){idx=idx.concat(segs[s])});return idx;
          });
        }
      }
      setToolProgress(0.4);
      var parts=[],chain=Promise.resolve();
      groups.forEach(function(group,gi){
        chain=chain.then(function(){return docxBuild(bytes,group)}).then(function(out){
          parts.push({label:"parte-"+(gi+1),bytes:out});
        });
      });
      return chain.then(function(){return outputDocxParts(base,parts)});
    });
  });
}
function compressDocx(bytes,maxDim,quality){
  return docxLoad(bytes).then(function(zip){
    var media=Object.keys(zip.files).filter(function(p){
      return /^word\/media\/.+\.(jpe?g|png)$/i.test(p)&&!zip.files[p].dir;
    });
    var chain=Promise.resolve(),shrunk=0;
    media.forEach(function(path){
      chain=chain.then(function(){
        return zip.file(path).async("blob").then(function(blob){
          var isPng=/\.png$/i.test(path);
          return createImageBitmap(blob).then(function(bmp){
            var scale=Math.min(1,maxDim/Math.max(bmp.width,bmp.height));
            if(scale>=1&&isPng)return null;
            var canvas=document.createElement("canvas");
            canvas.width=Math.max(1,Math.round(bmp.width*scale));
            canvas.height=Math.max(1,Math.round(bmp.height*scale));
            canvas.getContext("2d").drawImage(bmp,0,0,canvas.width,canvas.height);
            return canvasBlob(canvas,isPng?"image/png":"image/jpeg",quality);
          }).then(function(out){
            if(out&&out.size<blob.size){
              shrunk++;
              return out.arrayBuffer().then(function(buf){zip.file(path,new Uint8Array(buf))});
            }
          }).catch(function(){});
        });
      });
    });
    return chain.then(function(){
      return zip.generateAsync({type:"uint8array",compression:"DEFLATE",compressionOptions:{level:9}});
    }).then(function(out){return{bytes:out,images:media.length,shrunk:shrunk}});
  });
}
function runCompressDocx(file){
  var base=baseName(file.name),mode=$("optCompMode").value;
  var quality=parseInt($("optCompQ").value,10)/100;
  return fileBytes(file).then(function(bytes){
    var before=bytes.length;
    var maxDim=mode==="light"?2400:1400;
    return compressDocx(bytes,maxDim,mode==="light"?Math.max(quality,0.85):quality)
      .then(function(res){
        var after=res.bytes.length;
        addResult(new Blob([res.bytes],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),
          base+"-comprimido.docx",fmtSize(before)+" → "+fmtSize(after));
        if(after>=before)
          setToolStatus("O resultado ficou do mesmo tamanho ou maior ("+fmtSize(before)+" → "+fmtSize(after)+"). Este DOCX já estava bem otimizado"+(res.images?"":" e não tem imagens para reduzir")+".");
        else
          setToolStatus("Pronto: "+fmtSize(before)+" → "+fmtSize(after)+" ("+Math.round((1-after/before)*100)+"% menor)"+(res.shrunk?", com "+res.shrunk+" imagem(ns) reduzida(s)":"")+". O texto continua editável. Clique para baixar.");
      });
  });
}
function runRemovePages(files){
  var file=files[0],base=baseName(file.name);
  var pagesText=$("optRemovePages").value.trim();
  if(!pagesText)return Promise.reject(new Error("Informe as páginas para remover. Exemplo: 2, 4-6"));
  if(isDocxFile(file)){
    var mode=$("optRemoveMode").value;
    return fileBytes(file).then(function(bytes){
      return docxLoad(bytes).then(function(zip){return zipText(zip,"word/document.xml")})
      .then(function(xml){
        var children=docxChildren(parseXml(xml)),removeIdx={};
        if(mode==="paragraphs"){
          var ranges=parseRanges(pagesText,children.length);
          if(!ranges.length)throw new Error("Intervalos inválidos para "+children.length+" parágrafos/blocos.");
          ranges.forEach(function(r){r.forEach(function(i){removeIdx[i]=true})});
        }else{
          var segs=docxSegments(children,"pagebreak");
          if(segs.length<2)throw new Error("Este DOCX não tem quebras de página — DOCX não guarda página fixa. Troque para remover por parágrafos/blocos, ou insira quebras de página no Word antes.");
          var ranges2=parseRanges(pagesText,segs.length);
          if(!ranges2.length)throw new Error("Páginas inválidas: este DOCX tem "+segs.length+" trechos entre quebras de página.");
          ranges2.forEach(function(r){r.forEach(function(s){segs[s].forEach(function(i){removeIdx[i]=true})})});
        }
        var keep=children.map(function(c,i){return i}).filter(function(i){return!removeIdx[i]});
        if(!keep.length)throw new Error("Isso removeria o documento inteiro — deixe pelo menos uma parte.");
        return docxBuild(bytes,keep);
      }).then(function(out){
        addResult(new Blob([out],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),
          base+"-sem-paginas.docx");
        setToolStatus("Pronto: trecho(s) removido(s) do DOCX. Clique para baixar e confira no Word.");
      });
    });
  }
  return fileBytes(file).then(function(bytes){
    return pdfLibDoc(bytes).then(function(doc){
      var total=doc.getPageCount(),removeIdx={};
      parseRanges(pagesText,total).forEach(function(r){r.forEach(function(i){removeIdx[i]=true})});
      var keep=[];
      for(var i=0;i<total;i++)if(!removeIdx[i])keep.push(i);
      if(!keep.length)throw new Error("Isso removeria todas as "+total+" páginas — deixe pelo menos uma.");
      if(keep.length===total)throw new Error("Nenhuma página válida para remover num PDF de "+total+" páginas.");
      return organizePdf(bytes,keep.map(function(i){return{index:i,rotation:0}})).then(function(out){
        addResult(new Blob([out],{type:"application/pdf"}),base+"-sem-paginas.pdf",keep.length+" páginas");
        setToolStatus("Pronto: removida(s) "+(total-keep.length)+" página(s), restaram "+keep.length+". Clique para baixar.");
      });
    });
  });
}
function pageNumText(format,n,total){
  if(format==="pagina")return "Página "+n;
  if(format==="de")return n+" de "+total;
  return String(n);
}
function runPageNumbers(files){
  var file=files[0],base=baseName(file.name);
  var pos=$("optNumPos").value,format=$("optNumFormat").value;
  var start=parseInt($("optNumStart").value,10)||1;
  var skipFirst=$("optNumSkip").checked;
  if(isDocxFile(file))return docxPageNumbers(file,pos,format,start,skipFirst);
  return fileBytes(file).then(function(bytes){
    return pdfLibDoc(bytes).then(function(doc){
      return doc.embedFont(PDFLib.StandardFonts.Helvetica).then(function(font){
        var pages=doc.getPages(),total=pages.length;
        pages.forEach(function(page,i){
          if(skipFirst&&i===0)return;
          var n=start+i-(skipFirst?1:0);
          var text=pdfSafeText(pageNumText(format,n,total-(skipFirst?1:0)+start-1));
          var size=10,w=font.widthOfTextAtSize(text,size);
          var pw=page.getWidth(),ph=page.getHeight(),margin=36;
          var x=pos.indexOf("left")>=0?margin:pos.indexOf("right")>=0?pw-margin-w:(pw-w)/2;
          var y=pos.indexOf("top")===0?ph-margin:margin;
          page.drawText(text,{x:x,y:y,size:size,font:font,color:PDFLib.rgb(0.25,0.2,0.16)});
        });
        return doc.save();
      });
    }).then(function(out){
      addResult(new Blob([out],{type:"application/pdf"}),base+"-numerado.pdf");
      setToolStatus("Pronto: números inseridos no PDF. Clique para baixar.");
    });
  });
}
function docxFieldPara(doc,align,format){
  function field(instr){
    return '<w:r><w:fldChar w:fldCharType="begin"/></w:r>'+
      '<w:r><w:instrText xml:space="preserve"> '+instr+' </w:instrText></w:r>'+
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'+
      '<w:r><w:t>1</w:t></w:r>'+
      '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
  }
  var inner="";
  if(format==="pagina")inner='<w:r><w:t xml:space="preserve">Página </w:t></w:r>'+field("PAGE");
  else if(format==="de")inner=field("PAGE")+'<w:r><w:t xml:space="preserve"> de </w:t></w:r>'+field("NUMPAGES");
  else inner=field("PAGE");
  var xml='<w:p xmlns:w="'+W_NS+'"><w:pPr><w:jc w:val="'+align+'"/></w:pPr>'+inner+"</w:p>";
  return doc.importNode(parseXml(xml).documentElement,true);
}
function docxPageNumbers(file,pos,format,start,skipFirst){
  var base=baseName(file.name);
  var isTop=pos.indexOf("top")===0;
  var align=pos.indexOf("left")>=0?"left":pos.indexOf("right")>=0?"right":"center";
  var kind=isTop?"header":"footer";
  var relType="http://schemas.openxmlformats.org/officeDocument/2006/relationships/"+kind;
  return fileBytes(file).then(function(bytes){
    return docxLoad(bytes).then(function(zip){
      return Promise.all([zipText(zip,"word/document.xml"),
        relsDoc(zip,"word/_rels/document.xml.rels")]).then(function(res){
        var doc=parseXml(res[0]),rels=res[1],sect=docxSectPr(doc);
        if(!sect){
          sect=doc.createElementNS(W_NS,"w:sectPr");
          docxBody(doc).appendChild(sect);
        }
        if(start!==1){
          var pgNum=doc.createElementNS(W_NS,"w:pgNumType");
          pgNum.setAttributeNS(W_NS,"w:start",String(start));
          sect.appendChild(pgNum);
        }
        if(skipFirst){
          var titlePg=doc.createElementNS(W_NS,"w:titlePg");
          sect.insertBefore(titlePg,sect.firstChild);
        }
        var refs=wEls(sect,kind+"Reference").filter(function(r){
          var t=r.getAttributeNS(W_NS,"type")||r.getAttribute("w:type");
          return !t||t==="default";
        });
        var relMap={},list=rels.getElementsByTagNameNS(REL_NS,"Relationship");
        for(var i=0;i<list.length;i++)relMap[list[i].getAttribute("Id")]=list[i].getAttribute("Target");
        var partPath=null;
        if(refs.length){
          var rid=refs[0].getAttributeNS(R_NS,"id");
          if(rid&&relMap[rid])partPath=normalizeZipPath("word/"+relMap[rid].replace(/^\//,"").replace(/^word\//,""));
        }
        function finish(partDoc,path){
          var root=partDoc.documentElement;
          root.appendChild(docxFieldPara(partDoc,align,format));
          zip.file(path,xmlToString(partDoc));
          zip.file("word/document.xml",xmlToString(doc));
          zip.file("word/_rels/document.xml.rels",xmlToString(rels));
          return zip.generateAsync({type:"uint8array",compression:"DEFLATE",compressionOptions:{level:9}});
        }
        if(partPath&&zip.file(partPath)){
          return zipText(zip,partPath).then(function(xml){return finish(parseXml(xml),partPath)});
        }
        var n=1;
        while(zip.file("word/"+kind+n+".xml"))n++;
        partPath="word/"+kind+n+".xml";
        var newId=nextRelId(rels);
        addRel(rels,newId,relType,kind+n+".xml");
        var ref=doc.createElementNS(W_NS,"w:"+kind+"Reference");
        ref.setAttributeNS(W_NS,"w:type","default");
        ref.setAttributeNS(R_NS,"r:id",newId);
        sect.insertBefore(ref,sect.firstChild);
        var rootTag=isTop?"hdr":"ftr";
        var partDoc=parseXml('<w:'+rootTag+' xmlns:w="'+W_NS+'" xmlns:r="'+R_NS+'"></w:'+rootTag+">");
        return ensureContentType(zip,"xml","application/xml").then(function(){
          return zipText(zip,"[Content_Types].xml").then(function(ctXml){
            var ct=parseXml(ctXml);
            var over=ct.createElementNS(CT_NS,"Override");
            over.setAttribute("PartName","/"+partPath);
            over.setAttribute("ContentType","application/vnd.openxmlformats-officedocument.wordprocessingml."+kind+"+xml");
            ct.documentElement.appendChild(over);
            zip.file("[Content_Types].xml",xmlToString(ct));
            return finish(partDoc,partPath);
          });
        });
      });
    }).then(function(out){
      addResult(new Blob([out],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),
        base+"-numerado.docx");
      setToolStatus("Pronto: número de página inserido no "+(isTop?"cabeçalho":"rodapé")+" do DOCX (campo automático do Word). Abra no Word para conferir.");
    });
  });
}
/* ---------- assinar ---------- */
var signState={bytes:null,pdf:null,page:1,pos:{x:0.62,y:0.82},drawn:false,imgBytes:null,imgKind:null};
function signPadSetup(){
  var area=$("orgArea");
  /* Trocar o documento não pode apagar a assinatura já desenhada/digitada:
     guarda o desenho e o nome atuais para restaurar na nova área. Sem área
     anterior (primeira vez ou depois de limpar), a assinatura começa vazia
     de verdade — o estado nunca diz "desenhado" com a área em branco. */
  var oldPad=$("signPad"),oldTyped=$("signTyped"),snapshot=null,typedBefore="";
  if(oldPad){
    snapshot=document.createElement("canvas");
    snapshot.width=oldPad.width;snapshot.height=oldPad.height;
    snapshot.getContext("2d").drawImage(oldPad,0,0);
    typedBefore=oldTyped?oldTyped.value:"";
  }else{
    signState.drawn=false;signState.imgBytes=null;signState.imgKind=null;
  }
  area.innerHTML=
    '<div class="sign-grid"><div>'+
    '<p class="mini-label">1 · Sua assinatura — desenhe com o dedo ou o mouse, digite o nome ou envie uma imagem</p>'+
    '<canvas id="signPad" class="sign-pad" width="640" height="200" aria-label="Área para desenhar a assinatura"></canvas>'+
    '<div class="tool-actions" style="margin-top:10px">'+
    '<button class="btn" id="signClearPad" type="button">Limpar desenho</button>'+
    '<button class="btn" id="signUploadBtn" type="button">Enviar imagem da assinatura</button>'+
    '<input type="file" id="signUpload" accept="image/png,image/jpeg" hidden></div>'+
    '<div class="tool-opts"><label>Ou digite o nome (vira assinatura escrita)<input type="text" id="signTyped" placeholder="Seu nome"></label></div>'+
    '</div><div>'+
    '<p class="mini-label">2 · Onde ela entra — no PDF, clique na página para posicionar</p>'+
    '<div class="edit-wrap" id="signWrap"><p class="tool-status" style="padding:18px">Solte um PDF ou DOCX acima para ver a prévia.</p></div>'+
    '<p class="tool-status" id="signHint"></p>'+
    '</div></div>';
  var pad=$("signPad"),ctx=pad.getContext("2d"),drawing=false,last=null;
  ctx.lineWidth=3;ctx.lineCap="round";ctx.lineJoin="round";ctx.strokeStyle="#221a13";
  if(snapshot)ctx.drawImage(snapshot,0,0);
  if(typedBefore)$("signTyped").value=typedBefore;
  function padPos(e){
    var r=pad.getBoundingClientRect();
    return{x:(e.clientX-r.left)*pad.width/r.width,y:(e.clientY-r.top)*pad.height/r.height};
  }
  pad.addEventListener("pointerdown",function(e){
    drawing=true;last=padPos(e);
    try{pad.setPointerCapture(e.pointerId)}catch(err){}
    /* um toque/clique sem arrastar já deixa um ponto */
    ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(last.x+0.1,last.y+0.1);ctx.stroke();
    signState.drawn=true;signState.imgBytes=null;
    e.preventDefault();
  });
  pad.addEventListener("pointermove",function(e){
    if(!drawing)return;
    var p=padPos(e);
    ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();
    last=p;signState.drawn=true;signState.imgBytes=null;
  });
  ["pointerup","pointercancel"].forEach(function(ev){
    pad.addEventListener(ev,function(){drawing=false});
  });
  $("signClearPad").addEventListener("click",function(){
    ctx.clearRect(0,0,pad.width,pad.height);signState.drawn=false;signState.imgBytes=null;
  });
  $("signUploadBtn").addEventListener("click",function(){$("signUpload").click()});
  $("signUpload").addEventListener("change",function(){
    var f=this.files[0];if(!f)return;
    fileBytes(f).then(function(bytes){
      signState.imgBytes=bytes;
      signState.imgKind=/png$/i.test(f.name)||f.type==="image/png"?"png":"jpg";
      signState.drawn=false;
      var url=URL.createObjectURL(f),img=new Image();
      img.onload=function(){
        ctx.clearRect(0,0,pad.width,pad.height);
        var s=Math.min(pad.width/img.width,pad.height/img.height);
        ctx.drawImage(img,(pad.width-img.width*s)/2,(pad.height-img.height*s)/2,img.width*s,img.height*s);
      };
      img.src=url;
      setToolStatus("Imagem de assinatura carregada. Agora clique na página para posicionar e assine.");
    });
    this.value="";
  });
}
function loadSignPreview(file){
  signPadSetup();
  if(isDocxFile(file)){
    $("signWrap").innerHTML='<p class="tool-status" style="padding:18px">DOCX: a assinatura entra como imagem no '+
      'fim do documento (ou no começo, se você trocar nas opções abaixo).</p>';
    $("signHint").textContent="";
    return;
  }
  fileBytes(file).then(function(bytes){
    signState.bytes=bytes;
    return loadPdf(bytes.slice(0));
  }).then(function(pdf){
    signState.pdf=pdf;
    var pageInput=$("optSignPage");
    if(pageInput){pageInput.max=pdf.numPages;pageInput.value=pdf.numPages}
    signState.page=pdf.numPages;
    return renderSignPage();
  }).catch(function(err){setToolStatus(toolErrMsg(err),true)});
}
function renderSignPage(){
  if(!signState.pdf)return Promise.resolve();
  var pageNum=Math.max(1,Math.min(signState.pdf.numPages,signState.page||1));
  signState.page=pageNum;
  return signState.pdf.getPage(pageNum).then(function(page){
    var vp=page.getViewport({scale:1});
    var targetW=Math.min(560,($("orgArea").clientWidth||560)/2+120);
    return renderPageCanvas(page,Math.max(300,targetW)).then(function(canvas){
      var wrap=$("signWrap");
      wrap.innerHTML="";
      wrap.style.width=canvas.width+"px";
      canvas.className="edit-canvas";
      wrap.appendChild(canvas);
      var marker=document.createElement("div");
      marker.className="sign-marker";
      marker.textContent="assinatura aqui";
      marker.style.left=(signState.pos.x*100)+"%";
      marker.style.top=(signState.pos.y*100)+"%";
      wrap.appendChild(marker);
      wrap.onclick=function(e){
        var r=wrap.getBoundingClientRect();
        signState.pos.x=Math.max(0,Math.min(0.92,(e.clientX-r.left)/r.width));
        signState.pos.y=Math.max(0,Math.min(0.94,(e.clientY-r.top)/r.height));
        marker.style.left=(signState.pos.x*100)+"%";
        marker.style.top=(signState.pos.y*100)+"%";
      };
      $("signHint").textContent="Página "+pageNum+" de "+signState.pdf.numPages+" · proporção da página: "+
        Math.round(vp.width)+"×"+Math.round(vp.height)+" pt. Clique para mover a assinatura.";
    });
  });
}
function signaturePngBytes(){
  var typed=($("signTyped")&&$("signTyped").value||"").trim();
  if(signState.imgBytes&&signState.imgKind==="png")
    return Promise.resolve({bytes:signState.imgBytes,kind:"png"});
  var pad=$("signPad");
  if(!signState.drawn&&!signState.imgBytes){
    if(!typed)return Promise.reject(new Error("Desenhe a assinatura, digite o nome ou envie uma imagem antes de assinar."));
    var ctx=pad.getContext("2d");
    ctx.clearRect(0,0,pad.width,pad.height);
    ctx.fillStyle="#221a13";
    ctx.font='72px Caveat, "Segoe Script", cursive';
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(typed,pad.width/2,pad.height/2,pad.width-30);
    signState.drawn=true;
  }
  return canvasBlob(pad,"image/png").then(function(blob){
    return blob.arrayBuffer();
  }).then(function(buf){return{bytes:new Uint8Array(buf),kind:"png"}});
}
function runSign(files){
  var file=files[0],base=baseName(file.name);
  var widthPt=parseInt($("optSignWidth").value,10)||170;
  var withDate=$("optSignDate").checked;
  var typed=($("signTyped")&&$("signTyped").value||"").trim();
  return signaturePngBytes().then(function(sig){
    if(isDocxFile(file)){
      var where=$("optSignDocxPos").value;
      return fileBytes(file).then(function(bytes){
        return docxSign(bytes,sig.bytes,where,typed,withDate);
      }).then(function(out){
        addResult(new Blob([out],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}),
          base+"-assinado.docx");
        setToolStatus("Pronto: assinatura inserida no DOCX. É uma assinatura visual (imagem) — não é certificado digital ICP-Brasil.");
      });
    }
    return fileBytes(file).then(function(bytes){
      return pdfLibDoc(bytes).then(function(doc){
        var pageNum=Math.max(1,Math.min(doc.getPageCount(),
          parseInt($("optSignPage").value,10)||doc.getPageCount()));
        var page=doc.getPages()[pageNum-1];
        return doc.embedPng(sig.bytes).then(function(img){
          var w=widthPt,h=w*img.height/img.width;
          var pw=page.getWidth(),ph=page.getHeight();
          var x=signState.pos.x*pw,y=ph-signState.pos.y*ph-h;
          page.drawImage(img,{x:x,y:y,width:w,height:h});
          var jobs=Promise.resolve();
          if(withDate||typed){
            jobs=doc.embedFont(PDFLib.StandardFonts.Helvetica).then(function(font){
              var label=[typed,withDate?new Date().toLocaleDateString("pt-BR"):""].filter(Boolean).join(" · ");
              page.drawText(pdfSafeText(label),{x:x,y:y-14,size:9,font:font,color:PDFLib.rgb(0.3,0.25,0.2)});
            });
          }
          return jobs.then(function(){return doc.save()});
        }).then(function(out){
          addResult(new Blob([out],{type:"application/pdf"}),base+"-assinado.pdf","página "+pageNum);
          setToolStatus("Pronto: assinado na página "+pageNum+". É uma assinatura visual (imagem sobre a página) — não é certificado digital ICP-Brasil nem trava o documento contra edição.");
        });
      });
    });
  });
}
function docxSign(bytes,pngBytes,where,typed,withDate){
  return docxLoad(bytes).then(function(zip){
    return Promise.all([zipText(zip,"word/document.xml"),
      relsDoc(zip,"word/_rels/document.xml.rels")]).then(function(res){
      var doc=parseXml(res[0]),rels=res[1];
      var n=1;
      while(zip.file("word/media/assinatura"+n+".png"))n++;
      var mediaPath="word/media/assinatura"+n+".png";
      zip.file(mediaPath,pngBytes);
      var relId=nextRelId(rels);
      addRel(rels,relId,"http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
        "media/assinatura"+n+".png");
      var cx=1828800,cy=571500; /* 2in x 0.625in em EMU */
      var drawing='<w:p xmlns:w="'+W_NS+'" xmlns:r="'+R_NS+'" '+
        'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '+
        'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '+
        'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
        '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">'+
        '<wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="900'+n+'" name="Assinatura"/>'+
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
        '<pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="assinatura.png"/><pic:cNvPicPr/></pic:nvPicPr>'+
        '<pic:blipFill><a:blip r:embed="'+relId+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
        '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm>'+
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'+
        "</a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>";
      var para=doc.importNode(parseXml(drawing).documentElement,true);
      var body=docxBody(doc),sect=docxSectPr(doc);
      var label=[typed,withDate?new Date().toLocaleDateString("pt-BR"):""].filter(Boolean).join(" · ");
      var labelPara=null;
      if(label){
        var lp='<w:p xmlns:w="'+W_NS+'"><w:r><w:t xml:space="preserve"></w:t></w:r></w:p>';
        labelPara=doc.importNode(parseXml(lp).documentElement,true);
        wEls(labelPara,"t")[0].textContent=label;
      }
      if(where==="start"){
        var first=body.firstChild;
        body.insertBefore(para,first);
        if(labelPara)body.insertBefore(labelPara,para.nextSibling);
      }else{
        body.insertBefore(para,sect||null);
        if(labelPara)body.insertBefore(labelPara,sect||null);
      }
      zip.file("word/document.xml",xmlToString(doc));
      zip.file("word/_rels/document.xml.rels",xmlToString(rels));
      return ensureContentType(zip,"png","image/png").then(function(){
        return zip.generateAsync({type:"uint8array",compression:"DEFLATE",compressionOptions:{level:9}});
      });
    });
  });
}
/* ---------- comparar ---------- */
function extractAnyText(file){
  if(isTextFile(file))return file.text();
  return fileBytes(file).then(function(bytes){
    if(isDocxFile(file))return docxExtract(bytes).then(function(d){return d.text});
    if(isPdfFile(file)){
      return loadPdf(bytes.slice(0)).then(function(pdf){
        var parts=[],chain=Promise.resolve();
        for(var n=1;n<=pdf.numPages;n++)(function(pageNum){
          chain=chain.then(function(){
            return pdf.getPage(pageNum).then(function(page){
              return page.getTextContent().then(function(tc){
                var vp=page.getViewport({scale:1});
                var parsed=pageLines(tc.items,vp.width);
                parts[pageNum-1]=parsed.lines.map(function(L){return L.text}).join("\n");
              });
            });
          });
        })(n);
        return chain.then(function(){return parts.join("\n")});
      });
    }
    throw new Error("Formato não aceito na comparação: "+file.name+" (use PDF, DOCX, MD ou TXT).");
  });
}
function normalizeCompareLine(s,loose){
  s=s.replace(/\s+/g," ").trim();
  if(loose)s=s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  return s;
}
function diffLines(aLines,bLines,loose){
  var a=aLines.map(function(s){return normalizeCompareLine(s,loose)});
  var b=bLines.map(function(s){return normalizeCompareLine(s,loose)});
  var n=a.length,m=b.length;
  if(n*m>6000000)throw new Error("Documentos grandes demais para comparar linha a linha no navegador. Compare trechos menores.");
  var dp=new Uint32Array((n+1)*(m+1));
  for(var i=n-1;i>=0;i--)for(var j=m-1;j>=0;j--){
    dp[i*(m+1)+j]=a[i]===b[j]?dp[(i+1)*(m+1)+j+1]+1:
      Math.max(dp[(i+1)*(m+1)+j],dp[i*(m+1)+j+1]);
  }
  var out=[],x=0,y=0;
  while(x<n&&y<m){
    if(a[x]===b[y]){out.push({type:"same",text:aLines[x]});x++;y++}
    else if(dp[(x+1)*(m+1)+y]>=dp[x*(m+1)+y+1]){out.push({type:"del",text:aLines[x]});x++}
    else{out.push({type:"add",text:bLines[y]});y++}
  }
  while(x<n){out.push({type:"del",text:aLines[x]});x++}
  while(y<m){out.push({type:"add",text:bLines[y]});y++}
  return{rows:out,lcs:dp[0]};
}
function runCompare(files){
  if(files.length!==2)
    return Promise.reject(new Error("Solte exatamente dois arquivos para comparar (PDF, DOCX, MD ou TXT, em qualquer combinação)."));
  var loose=$("optCompareLoose").checked;
  setToolStatus("Lendo os dois arquivos…");
  return Promise.all(files.map(extractAnyText)).then(function(texts){
    var aLines=texts[0].split(/\r?\n/).map(function(s){return s.trim()}).filter(Boolean);
    var bLines=texts[1].split(/\r?\n/).map(function(s){return s.trim()}).filter(Boolean);
    if(!aLines.length||!bLines.length)
      throw new Error("Um dos arquivos não tem texto legível (PDF escaneado precisa passar pelo OCR antes de comparar).");
    var diff=diffLines(aLines,bLines,loose);
    var added=diff.rows.filter(function(r){return r.type==="add"}).length;
    var removed=diff.rows.filter(function(r){return r.type==="del"}).length;
    var same=diff.rows.filter(function(r){return r.type==="same"}).length;
    var similarity=Math.round(200*diff.lcs/(aLines.length+bLines.length));
    var area=$("orgArea");
    var shown=diff.rows.slice(0,900);
    area.innerHTML='<div class="diff-stats"><strong>'+similarity+"% iguais</strong> · "+
      same+" linhas iguais · <span class='diff-add'>+"+added+" só no segundo</span> · "+
      "<span class='diff-del'>−"+removed+" só no primeiro</span></div>"+
      '<div class="diff-box" role="region" aria-label="Diferenças entre os arquivos">'+
      shown.map(function(r){
        var sign=r.type==="add"?"+ ":r.type==="del"?"− ":"  ";
        return '<div class="diff-line '+r.type+'">'+esc(sign+r.text)+"</div>";
      }).join("")+
      (diff.rows.length>shown.length?'<div class="diff-line same">… e mais '+(diff.rows.length-shown.length)+' linhas no relatório baixável.</div>':"")+
      "</div>";
    var report="# Comparação\n\n- Primeiro: "+files[0].name+"\n- Segundo: "+files[1].name+
      "\n- Semelhança: "+similarity+"%\n- Linhas iguais: "+same+
      "\n- Só no segundo (+): "+added+"\n- Só no primeiro (−): "+removed+"\n\n## Diferenças\n\n"+
      diff.rows.map(function(r){
        return (r.type==="add"?"+ ":r.type==="del"?"- ":"  ")+r.text;
      }).join("\n")+"\n";
    addResult(new Blob([report],{type:"text/markdown;charset=utf-8"}),"comparacao.md",similarity+"% iguais");
    setToolStatus("Pronto: "+similarity+"% iguais. Verde entrou no segundo arquivo, vermelho saiu do primeiro. Relatório completo em .md para baixar.");
  });
}
/* ---------- editar PDF: texto, imagem e link clicáveis ---------- */
var editState={bytes:null,pdf:null,page:1,total:0,mode:"select",items:[],
  selectedId:null,pendingImage:null,existingLinks:[],existingImages:[],
  linkActions:{},nextId:1,pageW:612,pageH:792};
function editItemDefaults(){
  return{id:editState.nextId++,page:editState.page,x:0.1,y:0.1,w:0.3,h:0.04,
    text:"",size:12,color:"#221a13",href:"",imgBytes:null,imgKind:null,points:null,cover:null};
}
function loadEdit(file){
  editState.items=[];editState.linkActions={};editState.selectedId=null;editState.mode="select";
  setToolStatus("Abrindo o PDF para edição…");setToolProgress(0.05);
  fileBytes(file).then(function(bytes){
    editState.bytes=bytes;
    return loadPdf(bytes.slice(0));
  }).then(function(pdf){
    editState.pdf=pdf;editState.total=pdf.numPages;editState.page=1;
    return renderEditPage();
  }).then(function(){
    setToolProgress(null);
    setToolStatus("PDF aberto com "+editState.total+" página(s). Selecione texto para copiar/destacar, ou troque o modo para editar texto, escrever, desenhar, inserir imagem ou link. Ao terminar, clique em Salvar PDF editado.");
  }).catch(function(err){
    setToolProgress(null);setToolStatus(toolErrMsg(err),true);
  });
}
function editToolbarHtml(){
  var modes=[["select","Selecionar"],["edittext","Editar texto"],["write","Escrever"],
    ["draw","Desenhar"],["image","Imagem"],["link","Link"]];
  return '<div class="edit-toolbar" role="toolbar" aria-label="Modo de edição">'+
    modes.map(function(m){
      return '<button type="button" class="btn edit-mode" data-mode="'+m[0]+'" aria-pressed="'+
        (editState.mode===m[0])+'">'+m[1]+"</button>";
    }).join("")+
    '<span class="edit-pager"><button type="button" class="btn" id="editPrev">← Página</button>'+
    '<span id="editPageLabel"></span>'+
    '<button type="button" class="btn" id="editNext">Página →</button></span></div>'+
    '<div class="tool-opts edit-opts">'+
    '<label>Texto (escrever / substituir)<input type="text" id="editText" placeholder="Clique num texto da página ou digite aqui"></label>'+
    '<label>Tamanho<input type="number" id="editSize" value="12" min="6" max="72" style="width:84px"></label>'+
    '<label>Cor<input type="color" id="editColor" value="#221a13" style="width:56px;padding:4px"></label>'+
    '<label>Endereço do link<input type="text" id="editHref" placeholder="https://…"></label>'+
    '<span class="tool-actions">'+
    '<button type="button" class="btn" id="editHighlight">Destacar seleção</button>'+
    '<button type="button" class="btn" id="editPickImage">Escolher imagem…</button>'+
    '<input type="file" id="editImageInput" accept="image/png,image/jpeg" hidden>'+
    '<button type="button" class="btn" id="editDeleteItem">Apagar item selecionado</button>'+
    "</span></div>"+
    '<p class="tool-status" id="editHint"></p>'+
    '<div class="edit-wrap" id="editWrap"></div>'+
    '<div id="editItemsList"></div>';
}
var EDIT_HINTS={
  select:"Arraste sobre o texto para selecionar e copiar. Depois clique em “Destacar seleção” para marcar no PDF salvo.",
  edittext:"Clique num trecho de texto da página: ele entra na caixa Texto acima. Altere e o PDF salvo cobre o trecho antigo e escreve o novo por cima (a fonte original embutida não é reutilizada; sai em fonte padrão parecida). Arraste a caixa para mover, puxe o canto para redimensionar.",
  write:"Digite o texto acima e clique na página onde ele deve entrar. Depois arraste para ajustar.",
  draw:"Desenhe sobre a página com o dedo ou o mouse (assinatura, seta, rabisco).",
  image:"Escolha uma imagem e clique na página para inserir. Caixas tracejadas são as imagens que já estão no PDF: clique numa para trocar pela imagem escolhida ou apagar (coberta no arquivo salvo). Arraste itens inseridos para mover.",
  link:"Digite o endereço e clique na página para criar uma área clicável. Caixas tracejadas são links que já existem: clique num para ver/editar o endereço ou apagar. No PDF salvo, a área abre o endereço ao clicar."
};
function renderEditPage(){
  var area=$("orgArea");
  if(!area.querySelector("#editWrap"))area.innerHTML=editToolbarHtml();
  wireEditToolbar();
  var pageNum=editState.page;
  return editState.pdf.getPage(pageNum).then(function(page){
    var vp1=page.getViewport({scale:1});
    editState.pageW=vp1.width;editState.pageH=vp1.height;
    var targetW=Math.min(860,Math.max(320,(area.clientWidth||860)-4));
    var scale=targetW/vp1.width;
    var vp=page.getViewport({scale:scale});
    var canvas=document.createElement("canvas");
    canvas.width=Math.floor(vp.width);canvas.height=Math.floor(vp.height);
    canvas.className="edit-canvas";
    return page.render({canvasContext:canvas.getContext("2d"),viewport:vp}).promise.then(function(){
      return Promise.all([page.getTextContent(),page.getAnnotations().catch(function(){return[]}),
        pageImageBoxes(page,vp1)]);
    }).then(function(res){
      var wrap=$("editWrap");
      wrap.innerHTML="";
      wrap.style.width=canvas.width+"px";
      wrap.style.height=canvas.height+"px";
      wrap.appendChild(canvas);
      var textLayer=document.createElement("div");
      textLayer.className="textLayer";
      textLayer.style.setProperty("--scale-factor",String(scale));
      wrap.appendChild(textLayer);
      if(pdfjsLib.renderTextLayer){
        pdfjsLib.renderTextLayer({textContentSource:res[0],container:textLayer,viewport:vp,textDivs:[]});
      }
      editState.existingLinks=res[1].filter(function(a){return a.subtype==="Link"}).map(function(a,i){
        var r=a.rect; /* [x1,y1,x2,y2] em coordenadas PDF */
        return{index:i,url:a.url||"",x:Math.min(r[0],r[2])/vp1.width,
          y:1-Math.max(r[1],r[3])/vp1.height,
          w:Math.abs(r[2]-r[0])/vp1.width,h:Math.abs(r[3]-r[1])/vp1.height,rect:r};
      });
      editState.existingImages=res[2];
      var overlay=document.createElement("div");
      overlay.className="edit-overlay";
      wrap.appendChild(overlay);
      $("editPageLabel").textContent="página "+pageNum+" de "+editState.total;
      $("editHint").textContent=EDIT_HINTS[editState.mode]||"";
      renderEditOverlay();
      wireEditWrap(wrap,overlay,textLayer);
    });
  });
}
function pageImageBoxes(page,vp1){
  function mul(m1,m2){
    return[m1[0]*m2[0]+m1[2]*m2[1],m1[1]*m2[0]+m1[3]*m2[1],
      m1[0]*m2[2]+m1[2]*m2[3],m1[1]*m2[2]+m1[3]*m2[3],
      m1[0]*m2[4]+m1[2]*m2[5]+m1[4],m1[1]*m2[4]+m1[3]*m2[5]+m1[5]];
  }
  return page.getOperatorList().then(function(ops){
    var OPS=pdfjsLib.OPS,ctm=[1,0,0,1,0,0],stack=[],boxes=[];
    for(var i=0;i<ops.fnArray.length;i++){
      var fn=ops.fnArray[i],args=ops.argsArray[i];
      if(fn===OPS.save)stack.push(ctm.slice());
      else if(fn===OPS.restore)ctm=stack.pop()||[1,0,0,1,0,0];
      else if(fn===OPS.transform)ctm=mul(ctm,args);
      else if(fn===OPS.paintImageXObject||fn===OPS.paintInlineImageXObject||fn===OPS.paintImageMaskXObject){
        var corners=[[0,0],[1,0],[0,1],[1,1]].map(function(p){
          var x=ctm[0]*p[0]+ctm[2]*p[1]+ctm[4];
          var y=ctm[1]*p[0]+ctm[3]*p[1]+ctm[5];
          return[x/vp1.width,1-y/vp1.height];
        });
        var xs=corners.map(function(c){return c[0]}),ys=corners.map(function(c){return c[1]});
        var box={name:typeof args[0]==="string"?args[0]:null,
          x:Math.min.apply(null,xs),y:Math.min.apply(null,ys),
          w:Math.max.apply(null,xs)-Math.min.apply(null,xs),
          h:Math.max.apply(null,ys)-Math.min.apply(null,ys)};
        if(box.w>0.01&&box.h>0.01)boxes.push(box);
      }
    }
    return boxes;
  }).catch(function(){return[]});
}
function wireEditToolbar(){
  document.querySelectorAll(".edit-mode").forEach(function(btn){
    btn.onclick=function(){
      editState.mode=btn.getAttribute("data-mode");
      document.querySelectorAll(".edit-mode").forEach(function(b){
        b.setAttribute("aria-pressed",b===btn?"true":"false");
      });
      $("editHint").textContent=EDIT_HINTS[editState.mode]||"";
      renderEditOverlay();
    };
  });
  $("editPrev").onclick=function(){
    if(editState.page>1){editState.page--;renderEditPage()}
  };
  $("editNext").onclick=function(){
    if(editState.page<editState.total){editState.page++;renderEditPage()}
  };
  $("editPickImage").onclick=function(){$("editImageInput").click()};
  $("editImageInput").onchange=function(){
    var f=this.files[0];if(!f)return;
    fileBytes(f).then(function(bytes){
      editState.pendingImage={bytes:bytes,kind:/png$/i.test(f.name)||f.type==="image/png"?"png":"jpg",
        url:URL.createObjectURL(f)};
      editState.mode="image";
      document.querySelectorAll(".edit-mode").forEach(function(b){
        b.setAttribute("aria-pressed",b.getAttribute("data-mode")==="image"?"true":"false");
      });
      $("editHint").textContent="Imagem pronta: clique na página para inserir, ou clique numa imagem existente para trocá-la.";
      renderEditOverlay();
    });
    this.value="";
  };
  $("editDeleteItem").onclick=function(){
    var id=editState.selectedId;
    if(id===null){setToolStatus("Selecione um item inserido (clique nele) para apagar.",true);return}
    editState.items=editState.items.filter(function(it){return it.id!==id});
    editState.selectedId=null;
    renderEditOverlay();
  };
  $("editHighlight").onclick=function(){
    var sel=window.getSelection();
    var wrap=$("editWrap");
    if(!sel||sel.isCollapsed||!wrap){
      setToolStatus("Primeiro selecione um trecho de texto na página (modo Selecionar).",true);return;
    }
    var wr=wrap.getBoundingClientRect(),added=0;
    for(var i=0;i<sel.rangeCount;i++){
      var rects=sel.getRangeAt(i).getClientRects();
      for(var j=0;j<rects.length;j++){
        var r=rects[j];
        if(r.width<2||r.height<2)continue;
        var item=editItemDefaults();
        item.type="highlight";
        item.x=(r.left-wr.left)/wr.width;item.y=(r.top-wr.top)/wr.height;
        item.w=r.width/wr.width;item.h=r.height/wr.height;
        editState.items.push(item);added++;
      }
    }
    sel.removeAllRanges();
    renderEditOverlay();
    setToolStatus(added?"Trecho destacado. Salve o PDF para o destaque entrar no arquivo.":"Não consegui localizar a seleção nesta página.",!added);
  };
  ["editText","editSize","editColor","editHref"].forEach(function(id){
    $(id).oninput=function(){
      var item=editState.items.filter(function(it){return it.id===editState.selectedId})[0];
      if(!item)return;
      if(id==="editText"&&(item.type==="text"))item.text=this.value;
      if(id==="editSize")item.size=parseInt(this.value,10)||item.size;
      if(id==="editColor")item.color=this.value;
      if(id==="editHref"&&item.type==="link")item.href=this.value;
      renderEditOverlay();
    };
  });
}
function selectEditItem(item){
  editState.selectedId=item?item.id:null;
  if(item){
    if(item.type==="text")$("editText").value=item.text;
    if(item.type==="link")$("editHref").value=item.href;
    $("editSize").value=item.size;
    $("editColor").value=item.color;
  }
  renderEditOverlay();
}
function renderEditOverlay(){
  var wrap=$("editWrap");
  if(!wrap)return;
  var overlay=wrap.querySelector(".edit-overlay");
  if(!overlay)return;
  overlay.innerHTML="";
  /* Nos modos Selecionar e Editar texto, quem recebe o clique/toque é a
     camada de texto do PDF (selecionar e clicar num trecho); a camada de
     edição fica transparente ao ponteiro e só os itens inseridos — que têm
     pointer-events:auto no CSS — continuam clicáveis e arrastáveis. */
  overlay.style.pointerEvents=
    (editState.mode==="select"||editState.mode==="edittext")?"none":"auto";
  /* Desenhar com o dedo não pode rolar a página; nos outros modos o toque
     continua rolando normalmente fora dos itens. */
  overlay.style.touchAction=editState.mode==="draw"?"none":"auto";
  wrap.setAttribute("data-mode",editState.mode);
  var wrapH=wrap.clientHeight||600;
  editState.items.filter(function(it){return it.page===editState.page}).forEach(function(item){
    var el=document.createElement("div");
    el.className="edit-item "+item.type+(item.id===editState.selectedId?" selected":"");
    el.style.left=(item.x*100)+"%";el.style.top=(item.y*100)+"%";
    el.style.width=(item.w*100)+"%";el.style.height=(item.h*100)+"%";
    if(item.type==="text"){
      el.textContent=item.text||"Texto";
      el.style.fontSize=Math.max(8,item.size/editState.pageH*wrapH)+"px";
      el.style.color=item.color;
      if(item.cover)el.style.background="#fff";
    }else if(item.type==="image"&&item.imgUrl){
      var img=document.createElement("img");
      img.src=item.imgUrl;img.alt="Imagem inserida";
      el.appendChild(img);
    }else if(item.type==="link"){
      el.textContent="link: "+(item.href||"");
    }else if(item.type==="draw"&&item.points){
      el.innerHTML='<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:100%;overflow:visible">'+
        '<polyline fill="none" stroke="'+item.color+'" stroke-width="2" points="'+
        item.points.map(function(p){return (p[0]*100)+","+(p[1]*100)}).join(" ")+'"/></svg>';
    }
    var handle=document.createElement("span");
    handle.className="edit-handle";
    el.appendChild(handle);
    el.addEventListener("pointerdown",function(e){
      if(editState.mode==="draw")return;
      e.stopPropagation();e.preventDefault();
      selectEditItem(item);
      var resizing=e.target===handle;
      var startX=e.clientX,startY=e.clientY;
      var orig={x:item.x,y:item.y,w:item.w,h:item.h,size:item.size};
      var wr=wrap.getBoundingClientRect();
      function move(ev){
        var dx=(ev.clientX-startX)/wr.width,dy=(ev.clientY-startY)/wr.height;
        if(resizing){
          item.w=Math.max(0.02,orig.w+dx);
          item.h=Math.max(0.01,orig.h+dy);
          if(item.type==="text")item.size=Math.max(6,Math.round(orig.size*item.h/Math.max(orig.h,0.001)));
        }else{
          item.x=Math.max(0,Math.min(0.98,orig.x+dx));
          item.y=Math.max(0,Math.min(0.98,orig.y+dy));
        }
        renderEditOverlay();
      }
      function up(){
        document.removeEventListener("pointermove",move);
        document.removeEventListener("pointerup",up);
        document.removeEventListener("pointercancel",up);
        if(item.type==="text")$("editSize").value=item.size;
      }
      document.addEventListener("pointermove",move);
      document.addEventListener("pointerup",up);
      document.addEventListener("pointercancel",up);
    });
    overlay.appendChild(el);
  });
  /* Caixas de link/imagem existentes por cima dos itens inseridos:
     nos modos Link e Imagem elas são o alvo do clique, mesmo se um item
     inserido estiver sobre elas. */
  if(editState.mode==="link"){
    editState.existingLinks.forEach(function(link){
      var action=editState.linkActions[editState.page+":"+link.index];
      if(action&&action.action==="delete")return;
      var box=document.createElement("div");
      box.className="edit-existing link";
      box.style.left=(link.x*100)+"%";box.style.top=(link.y*100)+"%";
      box.style.width=(link.w*100)+"%";box.style.height=(link.h*100)+"%";
      box.title="Link existente: "+((action&&action.href)||link.url||"(sem endereço)");
      box.addEventListener("pointerdown",function(e){
        e.stopPropagation();
        $("editHref").value=(action&&action.href)||link.url||"";
        editState.selectedExistingLink=link.index;
        setToolStatus("Link existente selecionado: "+(link.url||"")+". Altere o endereço acima e clique em Salvar, ou apague com o botão abaixo da página.");
        renderEditItemsList();
      });
      overlay.appendChild(box);
    });
  }
  if(editState.mode==="image"){
    editState.existingImages.forEach(function(img,idx){
      var box=document.createElement("div");
      box.className="edit-existing image";
      box.style.left=(img.x*100)+"%";box.style.top=(img.y*100)+"%";
      box.style.width=(img.w*100)+"%";box.style.height=(img.h*100)+"%";
      box.title="Imagem existente — clique para trocar ou apagar";
      box.addEventListener("pointerdown",function(e){
        e.stopPropagation();
        if(editState.pendingImage){
          var item=editItemDefaults();
          item.type="image";item.x=img.x;item.y=img.y;item.w=img.w;item.h=img.h;
          item.imgBytes=editState.pendingImage.bytes;item.imgKind=editState.pendingImage.kind;
          item.imgUrl=editState.pendingImage.url;
          item.cover={x:img.x,y:img.y,w:img.w,h:img.h};
          editState.items.push(item);
          selectEditItem(item);
          setToolStatus("Imagem trocada na prévia. Salve o PDF para valer (a antiga fica coberta pela nova).");
        }else{
          editState.selectedExistingImage=idx;
          setToolStatus("Imagem existente selecionada. Escolha uma imagem nova para trocá-la, ou apague com o botão abaixo da página.");
          renderEditItemsList();
        }
      });
      overlay.appendChild(box);
    });
  }
  renderEditItemsList();
}
function renderEditItemsList(){
  var list=$("editItemsList");
  if(!list)return;
  var parts=[];
  if(editState.items.length)
    parts.push(editState.items.length+" item(ns) inserido(s)/editado(s) aguardando salvar.");
  var html=parts.length?'<p class="tool-status">'+esc(parts.join(" "))+"</p>":"";
  if(editState.mode==="link"&&editState.selectedExistingLink!==undefined&&editState.selectedExistingLink!==null){
    html+='<div class="tool-actions"><button type="button" class="btn" id="editApplyLink">Aplicar novo endereço ao link existente</button>'+
      '<button type="button" class="btn" id="editRemoveLink">Apagar link existente</button></div>';
  }
  if(editState.mode==="image"&&editState.selectedExistingImage!==undefined&&editState.selectedExistingImage!==null){
    html+='<div class="tool-actions"><button type="button" class="btn" id="editRemoveImage">Apagar imagem existente (cobrir)</button></div>';
  }
  list.innerHTML=html;
  var apply=$("editApplyLink"),removeLink=$("editRemoveLink"),removeImg=$("editRemoveImage");
  if(apply)apply.onclick=function(){
    var href=$("editHref").value.trim();
    if(!href){setToolStatus("Digite o novo endereço do link.",true);return}
    editState.linkActions[editState.page+":"+editState.selectedExistingLink]={action:"edit",href:href};
    setToolStatus("Endereço atualizado na prévia. Salve o PDF para valer.");
    renderEditOverlay();
  };
  if(removeLink)removeLink.onclick=function(){
    editState.linkActions[editState.page+":"+editState.selectedExistingLink]={action:"delete"};
    editState.selectedExistingLink=null;
    setToolStatus("Link marcado para apagar. Salve o PDF para valer.");
    renderEditOverlay();
  };
  if(removeImg)removeImg.onclick=function(){
    var img=editState.existingImages[editState.selectedExistingImage];
    if(img){
      var item=editItemDefaults();
      item.type="cover";item.x=img.x;item.y=img.y;item.w=img.w;item.h=img.h;
      editState.items.push(item);
    }
    editState.selectedExistingImage=null;
    setToolStatus("Imagem marcada para apagar (coberta de branco no arquivo salvo). Salve o PDF para valer.");
    renderEditOverlay();
  };
}
function wireEditWrap(wrap,overlay,textLayer){
  var drawing=null;
  overlay.onpointerdown=function(e){
    if(e.target!==overlay)return;
    var wr=wrap.getBoundingClientRect();
    var nx=(e.clientX-wr.left)/wr.width,ny=(e.clientY-wr.top)/wr.height;
    if(editState.mode==="draw"){
      var item=editItemDefaults();
      item.type="draw";item.x=0;item.y=0;item.w=1;item.h=1;
      item.color=$("editColor").value;
      item.points=[[nx,ny]];
      editState.items.push(item);
      drawing=item;
      try{overlay.setPointerCapture(e.pointerId)}catch(err){}
      e.preventDefault();
      renderEditOverlay();
      return;
    }
    if(editState.mode==="write"||editState.mode==="edittext"){
      var text=$("editText").value.trim();
      if(editState.mode==="edittext"){
        setToolStatus("No modo Editar texto, clique sobre um trecho de texto da página. Para texto novo, use o modo Escrever.",true);
        return;
      }
      var t=editItemDefaults();
      t.type="text";t.x=nx;t.y=ny;t.w=0.42;
      t.size=parseInt($("editSize").value,10)||12;
      t.h=t.size*1.5/editState.pageH;
      t.text=text||"Texto novo";t.color=$("editColor").value;
      editState.items.push(t);
      selectEditItem(t);
      $("editText").focus();$("editText").select();
      return;
    }
    if(editState.mode==="image"){
      if(!editState.pendingImage){
        setToolStatus("Primeiro clique em “Escolher imagem…” acima.",true);
        $("editPickImage").click();
        return;
      }
      var im=editItemDefaults();
      im.type="image";im.x=nx;im.y=ny;im.w=0.32;im.h=0.2;
      im.imgBytes=editState.pendingImage.bytes;im.imgKind=editState.pendingImage.kind;
      im.imgUrl=editState.pendingImage.url;
      editState.items.push(im);
      selectEditItem(im);
      return;
    }
    if(editState.mode==="link"){
      var href=$("editHref").value.trim();
      if(!href){
        setToolStatus("Digite o endereço do link acima e clique na página onde a área clicável deve ficar.",true);
        $("editHref").focus();return;
      }
      var li=editItemDefaults();
      li.type="link";li.x=nx;li.y=ny;li.w=0.3;li.h=0.035;li.href=href;
      editState.items.push(li);
      selectEditItem(li);
      return;
    }
  };
  overlay.onpointermove=function(e){
    if(!drawing)return;
    var wr=wrap.getBoundingClientRect();
    drawing.points.push([(e.clientX-wr.left)/wr.width,(e.clientY-wr.top)/wr.height]);
    renderEditOverlay();
  };
  function endDrawing(){
    if(drawing&&drawing.points.length===1)
      drawing.points.push(drawing.points[0].slice()); /* um toque só vira um ponto */
    drawing=null;
    renderEditOverlay();
  }
  overlay.onpointerup=endDrawing;
  overlay.onpointercancel=endDrawing;
  textLayer.onclick=function(e){
    if(editState.mode!=="edittext")return;
    var span=e.target.closest?e.target.closest('span[role="presentation"]'):null;
    if(!span||!span.textContent.trim()){
      setToolStatus("Clique sobre um trecho de texto da página para editá-lo. Para texto novo, use o modo Escrever.",true);
      return;
    }
    var wr=wrap.getBoundingClientRect(),r=span.getBoundingClientRect();
    var item=editItemDefaults();
    item.type="text";
    item.x=(r.left-wr.left)/wr.width;item.y=(r.top-wr.top)/wr.height;
    item.w=Math.max(r.width/wr.width,0.05);item.h=Math.max(r.height/wr.height,0.012);
    item.cover={x:item.x,y:item.y,w:item.w,h:item.h};
    item.text=span.textContent.trim();
    item.size=Math.max(6,Math.round(item.h*editState.pageH*0.82));
    item.color=$("editColor").value;
    editState.items.push(item);
    selectEditItem(item);
    $("editText").focus();$("editText").select();
    setToolStatus("Trecho selecionado. Altere o texto acima — no PDF salvo, o trecho antigo é coberto e o novo escrito por cima, em fonte padrão (a fonte embutida original não é reutilizada).");
  };
}
function normalizeHref(href){
  href=String(href||"").trim();
  if(href&&!/^[a-z][a-z0-9+.-]*:/i.test(href))href="https://"+href;
  return href;
}
function makeLinkAnnot(doc,rect,href){
  var ctx=doc.context;
  var annot=ctx.obj({
    Type:"Annot",Subtype:"Link",
    Rect:[rect[0],rect[1],rect[2],rect[3]],
    Border:[0,0,0],
    A:{Type:"Action",S:"URI",URI:PDFLib.PDFString.of(normalizeHref(href))}
  });
  return ctx.register(annot);
}
function runEditSave(files){
  var base=baseName(files[0].name);
  if(!editState.bytes)return Promise.reject(new Error("Espere o PDF abrir na prévia antes de salvar."));
  var hasLinkActions=Object.keys(editState.linkActions).length>0;
  if(!editState.items.length&&!hasLinkActions)
    return Promise.reject(new Error("Nada para salvar ainda: edite um texto, escreva, desenhe, insira imagem/link ou destaque um trecho."));
  return pdfLibDoc(editState.bytes).then(function(doc){
    return Promise.all([doc.embedFont(PDFLib.StandardFonts.Helvetica),
      doc.embedFont(PDFLib.StandardFonts.HelveticaBold)]).then(function(fonts){
      var pages=doc.getPages();
      var chain=Promise.resolve();
      editState.items.forEach(function(item){
        chain=chain.then(function(){
          var page=pages[item.page-1];
          if(!page)return;
          var W=page.getWidth(),H=page.getHeight();
          function rectOf(r){return{x:r.x*W,y:H-(r.y+r.h)*H,w:r.w*W,h:r.h*H}}
          if(item.cover){
            var c=rectOf(item.cover);
            page.drawRectangle({x:c.x-1,y:c.y-1,width:c.w+2,height:c.h+2,color:PDFLib.rgb(1,1,1)});
          }
          if(item.type==="cover"){
            var cv=rectOf(item);
            page.drawRectangle({x:cv.x,y:cv.y,width:cv.w,height:cv.h,color:PDFLib.rgb(1,1,1)});
          }else if(item.type==="highlight"){
            var hl=rectOf(item);
            page.drawRectangle({x:hl.x,y:hl.y,width:hl.w,height:hl.h,
              color:PDFLib.rgb(1,0.85,0.25),opacity:0.4});
          }else if(item.type==="text"){
            var lines=String(item.text||"").split("\n");
            lines.forEach(function(line,li){
              page.drawText(pdfSafeText(line),{
                x:item.x*W,y:H-item.y*H-item.size*(0.9+li*1.25),
                size:item.size,font:fonts[0],color:hexColor(item.color),
                maxWidth:item.w*W+80
              });
            });
          }else if(item.type==="image"&&item.imgBytes){
            var embed=item.imgKind==="png"?doc.embedPng(item.imgBytes):doc.embedJpg(item.imgBytes);
            return embed.then(function(img){
              var r=rectOf(item);
              page.drawImage(img,{x:r.x,y:r.y,width:r.w,height:r.h});
            });
          }else if(item.type==="draw"&&item.points&&item.points.length>1){
            for(var i=1;i<item.points.length;i++){
              page.drawLine({
                start:{x:item.points[i-1][0]*W,y:H-item.points[i-1][1]*H},
                end:{x:item.points[i][0]*W,y:H-item.points[i][1]*H},
                thickness:1.8,color:hexColor(item.color)
              });
            }
          }
        });
      });
      return chain.then(function(){
        /* links: novos + edição/remoção dos existentes */
        var touched={};
        editState.items.filter(function(it){return it.type==="link"}).forEach(function(it){
          touched[it.page]=true;
        });
        Object.keys(editState.linkActions).forEach(function(k){
          touched[parseInt(k.split(":")[0],10)]=true;
        });
        Object.keys(touched).forEach(function(pageKey){
          var pageNum=parseInt(pageKey,10),page=pages[pageNum-1];
          if(!page)return;
          var W=page.getWidth(),H=page.getHeight();
          var annotsRef=page.node.Annots();
          var kept=[];
          if(annotsRef){
            var annots=doc.context.lookup(annotsRef);
            var linkIndex=0;
            for(var i=0;i<annots.size();i++){
              var ref=annots.get(i);
              var dict=doc.context.lookup(ref);
              var subtype=dict&&dict.get?dict.get(PDFLib.PDFName.of("Subtype")):null;
              var isLink=subtype&&subtype.toString()==="/Link";
              if(isLink){
                var action=editState.linkActions[pageNum+":"+linkIndex];
                linkIndex++;
                if(action&&action.action==="delete")continue;
                if(action&&action.action==="edit"){
                  var rectArr=dict.get(PDFLib.PDFName.of("Rect"));
                  var rect=[0,1,2,3].map(function(k){
                    return doc.context.lookup(rectArr.get(k)).asNumber();
                  });
                  kept.push(makeLinkAnnot(doc,rect,action.href));
                  continue;
                }
              }
              kept.push(ref);
            }
          }
          editState.items.filter(function(it){
            return it.type==="link"&&it.page===pageNum;
          }).forEach(function(it){
            kept.push(makeLinkAnnot(doc,[
              it.x*W,H-(it.y+it.h)*H,(it.x+it.w)*W,H-it.y*H
            ],it.href));
          });
          var array=doc.context.obj(kept);
          page.node.set(PDFLib.PDFName.of("Annots"),array);
        });
        return doc.save();
      });
    });
  }).then(function(out){
    addResult(new Blob([out],{type:"application/pdf"}),base+"-editado.pdf",
      editState.items.length+" edição(ões)");
    setToolStatus("Pronto: PDF editado gerado. Confira texto, imagens e links clicando neles no leitor de PDF. Lembrete: texto editado é cobertura + reescrita em fonte padrão, e imagem apagada/trocada fica coberta — o conteúdo antigo pode continuar dentro do arquivo.");
  });
}



/* ---------- leitor de e-books e documentos ----------
   EPUB, MOBI, AZW3, DjVu, FB2, TXT, RTF, ODT, PAGES, HTML/HTM, CSV, XML,
   LST, CBZ, CBR, CBT e CB7, tudo no navegador. Os limites de cada formato
   ficam declarados no painel (renderToolOpts) e nas mensagens de erro. */
var readerState={book:null,idx:0,font:100,urls:[],tab:"info",comments:[],notes:[],todos:[],selection:"",voiceList:[],vocab:[],cite:{},voiceAdvance:false,voice:{playing:false,paused:false,chunks:[],pos:0}};
function readerExt(name){
  var m=/\.([a-z0-9]+)$/i.exec(name||"");
  return m?m[1].toLowerCase():"";
}
function escAttr(s){
  return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
function decodeTextBytes(bytes){
  if(bytes.length>=2&&bytes[0]===0xFF&&bytes[1]===0xFE)
    return new TextDecoder("utf-16le").decode(bytes);
  if(bytes.length>=2&&bytes[0]===0xFE&&bytes[1]===0xFF)
    return new TextDecoder("utf-16be").decode(bytes);
  try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes)}
  catch(e){return new TextDecoder("windows-1252").decode(bytes)}
}
function readerBlobUrl(bytes,type){
  var url=URL.createObjectURL(new Blob([bytes],{type:type||"application/octet-stream"}));
  readerState.urls.push(url);
  return url;
}
function imageMime(name){
  if(/\.png$/i.test(name))return"image/png";
  if(/\.gif$/i.test(name))return"image/gif";
  if(/\.webp$/i.test(name))return"image/webp";
  if(/\.bmp$/i.test(name))return"image/bmp";
  if(/\.svg$/i.test(name))return"image/svg+xml";
  return"image/jpeg";
}
function naturalCompare(a,b){
  var pa=String(a).split(/(\d+)/),pb=String(b).split(/(\d+)/);
  for(var i=0;i<Math.max(pa.length,pb.length);i++){
    if(pa[i]===undefined)return-1;
    if(pb[i]===undefined)return 1;
    var na=parseInt(pa[i],10),nb=parseInt(pb[i],10);
    if(!isNaN(na)&&!isNaN(nb)&&na!==nb)return na-nb;
    if(pa[i]!==pb[i])return pa[i]<pb[i]?-1:1;
  }
  return 0;
}
function resolveReaderPath(baseDir,href){
  href=String(href||"").split("#")[0];
  try{href=decodeURIComponent(href)}catch(e){}
  if(!href)return"";
  var parts=(baseDir?baseDir.split("/"):[ ]).concat(href.split("/")),out=[];
  parts.forEach(function(p){
    if(p===""||p===".")return;
    if(p==="..")out.pop();else out.push(p);
  });
  return out.join("/");
}
function dirOf(path){
  var i=String(path).lastIndexOf("/");
  return i>=0?String(path).slice(0,i):"";
}
/* Limpa o HTML do livro: sem script/iframe/formulário, sem on*, sem
   javascript:. Imagens e links internos são reescritos pelos mapas. */
function sanitizeReaderHtml(html,opts){
  opts=opts||{};
  var doc=new DOMParser().parseFromString(String(html||""),"text/html");
  var bad=doc.querySelectorAll("script,iframe,object,embed,form,link,meta,base,"+
    "input,button,select,textarea,audio,video,source,style,title");
  bad.forEach(function(el){el.remove()});
  doc.body.querySelectorAll("*").forEach(function(el){
    Array.prototype.slice.call(el.attributes||[]).forEach(function(attr){
      var n=attr.name.toLowerCase();
      if(n.indexOf("on")===0||n==="style"||n==="srcset"||n==="formaction")
        el.removeAttribute(attr.name);
    });
    if(el.tagName==="IMG"){
      var src=el.getAttribute("src")||"";
      var mapped=opts.imageMap?opts.imageMap(src):null;
      if(mapped)el.setAttribute("src",mapped);
      else if(/^(data:|blob:)/i.test(src)){}
      else if(/^https?:/i.test(src)&&opts.allowExternalImages){
        el.setAttribute("loading","lazy");el.setAttribute("referrerpolicy","no-referrer");
      }else{
        el.removeAttribute("src");
        if(!el.getAttribute("alt"))el.setAttribute("alt","(imagem não carregada)");
      }
    }
    if(el.tagName==="A"){
      var href=el.getAttribute("href")||"";
      if(/^\s*javascript:/i.test(href)){el.removeAttribute("href");return}
      var internal=opts.linkMap?opts.linkMap(href):null;
      if(internal!==null&&internal!==undefined){
        el.setAttribute("href","#");
        el.setAttribute("data-reader-chapter",String(internal));
      }else if(/^https?:/i.test(href)){
        el.setAttribute("target","_blank");el.setAttribute("rel","noopener noreferrer");
      }else if(href&&href.charAt(0)!=="#"){
        el.removeAttribute("href");
      }
    }
  });
  return doc.body.innerHTML;
}
function htmlToText(html){
  var doc=new DOMParser().parseFromString(String(html||""),"text/html");
  return (doc.body.textContent||"").replace(/\n{3,}/g,"\n\n").trim();
}
function chaptersText(chapters){
  return chapters.map(function(c){
    var t=htmlToText(c.html);
    return (c.title&&t.indexOf(c.title)!==0?c.title+"\n\n":"")+t;
  }).join("\n\n").trim();
}
function loadReader(file){
  stopReaderVoice();
  readerState.book=null;readerState.idx=0;
  readerState.comments=[];readerState.notes=[];readerState.todos=[];readerState.selection="";readerState.vocab=[];readerState.cite={};
  readerState.urls.forEach(function(u){URL.revokeObjectURL(u)});
  readerState.urls=[];
  setToolStatus("Abrindo "+file.name+"…");setToolProgress(0.1);
  $("orgArea").innerHTML='<p class="tool-status" style="padding:18px">Abrindo o livro…</p>';
  fileBytes(file).then(function(bytes){
    return parseReaderFile(file,bytes);
  }).then(function(book){
    readerState.book=book;readerState.idx=0;
    setToolProgress(null);
    renderReader();
    var unit=book.kind==="pages"?"página(s)":"capítulo(s)";
    setToolStatus("Pronto: "+(book.title||file.name)+" — "+book.chapters.length+" "+unit+
      " para ler aqui. Painel lateral com informação, comentário, tarefas, dicionário e anotações; ▶ Ouvir lê em voz alta e o modo leitura limpa a tela no celular."+
      (book.note?" "+book.note:""));
  }).catch(function(err){
    setToolProgress(null);
    $("orgArea").innerHTML='<p class="tool-status err" style="padding:18px">'+
      esc((err&&err.message)||"Não consegui abrir este arquivo.")+"</p>";
    setToolStatus(toolErrMsg(err),true);
  });
}

function loadReaderSample(){
  stopReaderVoice();
  readerState.comments=[];readerState.notes=[];readerState.todos=[];readerState.selection="";
  readerState.book={
    title:"Texto de exemplo da Escrivaninha",author:"para testar o leitor",
    format:"Exemplo",kind:"chapters",
    note:"Texto de exemplo, só para testar painel, dicionário e voz. Solte um livro de verdade para ler o seu.",
    chapters:[
      {title:"Ler com o painel ao lado",html:"<h1>Ler com o painel ao lado</h1>"+
        "<p>Este é um texto de exemplo para testar o leitor da Escrivaninha. "+
        "Ao lado do texto fica o painel com informação, comentário, tarefas, dicionário e anotações.</p>"+
        "<p>Selecione uma palavra, como <strong>casa</strong> ou <strong>leitura</strong>, e abra a aba "+
        "Dicionário para consultar o significado. Selecione um trecho maior e guarde um comentário "+
        "ou uma anotação com as suas palavras.</p>"+
        "<p>No celular, o livro abre em tela cheia. O botão do lápis divide a tela "+
        "entre o texto e o painel.</p>"},
      {title:"Ouvir o capítulo",html:"<h1>Ouvir o capítulo</h1>"+
        "<p>Toque em Ouvir e a voz do aparelho lê este capítulo em voz alta. "+
        "Dá para pausar, continuar, parar, mudar a velocidade e escolher a voz.</p>"+
        "<p>Se marcar continuar no próximo capítulo, a leitura segue sozinha quando este capítulo acabar. "+
        "Em página que é só imagem, como quadrinhos, não há texto para a voz ler: "+
        "nesse caso, passe a página pelo OCR antes.</p>"}
    ]};
  readerState.idx=0;
  renderReader();
  setToolStatus("Exemplo aberto: teste as abas do painel, o dicionário e o botão Ouvir.");
}
function renderReader(){
  var book=readerState.book,area=$("orgArea");
  if(!book){area.innerHTML="";return}
  var meta=[book.format,book.author].filter(Boolean).join(" · ");
  var opts=book.chapters.map(function(c,i){
    return '<option value="'+i+'">'+escAttr((i+1)+". "+(c.title||"Sem título"))+"</option>";
  }).join("");
  area.innerHTML=
    '<p class="reader-meta"><strong>'+esc(book.title||"Sem título")+"</strong>"+
    (meta?" — "+esc(meta):"")+"</p>"+
    '<div class="reader-bar">'+
    '<button type="button" class="btn" id="readerPrev">← Anterior</button>'+
    '<select id="readerToc" aria-label="Sumário">'+opts+"</select>"+
    '<button type="button" class="btn" id="readerNext">Próximo →</button>'+
    '<button type="button" class="btn" id="readerFontDown" aria-label="Diminuir letra">A−</button>'+
    '<button type="button" class="btn" id="readerFontUp" aria-label="Aumentar letra">A+</button>'+
    '<button type="button" class="btn" id="readerFocus" aria-pressed="false">Modo leitura</button>'+
    '<button type="button" class="btn" id="readerPanelBtn">Painel</button>'+
    '<span class="reader-pos" id="readerPos"></span></div>'+
    '<div class="voice-bar" aria-label="Leitura em voz alta">'+
    '<button type="button" class="btn" id="voicePlay">▶ Ouvir</button>'+
    '<button type="button" class="btn ghost" id="voicePause">Pausar</button>'+
    '<button type="button" class="btn ghost" id="voiceStop">Parar</button>'+
    '<select id="voiceRate" aria-label="Velocidade da voz">'+
    '<option value="0.8">0,8×</option><option value="1" selected>1×</option>'+
    '<option value="1.25">1,25×</option><option value="1.5">1,5×</option></select>'+
    '<select id="voicePick" aria-label="Voz"></select>'+
    '<label class="pill"><input type="checkbox" id="voiceAuto"> continuar no próximo capítulo</label>'+
    '<span class="voice-status" id="voiceStatus" role="status" aria-live="polite">Voz do aparelho, em português quando houver.</span></div>'+
    '<div class="reader-shell" id="readerShell">'+
    '<div class="reader-main"><div class="reader-content" id="readerContent" tabindex="0"></div></div>'+
    '<aside class="reader-side" id="readerSide" aria-label="Painel lateral do leitor">'+
    '<div class="reader-tabs" role="tablist" aria-label="Abas do painel">'+
    '<button type="button" role="tab" data-rtab="info" aria-selected="true">Informação</button>'+
    '<button type="button" role="tab" data-rtab="comment" aria-selected="false">Comentário</button>'+
    '<button type="button" role="tab" data-rtab="todo" aria-selected="false">Tarefas</button>'+
    '<button type="button" role="tab" data-rtab="dict" aria-selected="false">Dicionário</button>'+
    '<button type="button" role="tab" data-rtab="notes" aria-selected="false">Anotações</button></div>'+

    '<section class="reader-panel" data-rpanel="info"><h4>Informação</h4>'+
    '<div class="reader-progress" aria-hidden="true"><i id="readerProgressBar" style="width:0%"></i></div>'+
    '<dl class="reader-info-grid" id="readerInfo"></dl>'+
    '<p id="readerInfoNote"></p>'+
    '<p>Selecione um trecho no texto e use as abas de comentário, dicionário ou anotações. '+
    'No celular, o painel fica logo abaixo do texto; no modo leitura, ele abre por cima.</p>'+
    '<div class="row"><button type="button" class="btn" id="readerDownloadNotes">Baixar comentários e anotações (.md)</button></div></section>'+

    '<section class="reader-panel" data-rpanel="comment" hidden><h4>Comentário</h4>'+
    '<p class="reader-quote" id="commentQuote"></p>'+
    '<div class="row"><button type="button" class="btn" id="commentUseSel">Usar trecho selecionado</button></div>'+
    '<textarea id="commentText" rows="4" placeholder="Escreva o comentário sobre este trecho ou capítulo…"></textarea>'+
    '<div class="row"><button type="button" class="btn primary" id="commentAdd">Adicionar comentário</button></div>'+
    '<ul class="reader-list" id="commentList"></ul></section>'+

    '<section class="reader-panel" data-rpanel="todo" hidden><h4>Tarefas</h4>'+
    '<p>Coisas para fazer a partir desta leitura: conferir uma citação, voltar a um capítulo, mandar para alguém.</p>'+
    '<input type="text" id="todoText" placeholder="Ex.: conferir esta citação no original">'+
    '<div class="row"><button type="button" class="btn primary" id="todoAdd">Adicionar tarefa</button>'+
    '<button type="button" class="btn" id="todoUseSel">Usar trecho selecionado</button></div>'+
    '<ul class="reader-list" id="todoList"></ul></section>'+

    '<section class="reader-panel" data-rpanel="dict" hidden><h4>Dicionário</h4>'+
    '<p>Selecione uma palavra no texto ou digite aqui. A consulta manda só a palavra para o '+
    'Dicionário Aberto (português); se não achar, tenta o dicionário de inglês.</p>'+
    '<input type="text" id="dictWord" placeholder="Palavra para consultar">'+
    '<div class="row"><button type="button" class="btn primary" id="dictSearch">Buscar significado</button>'+
    '<button type="button" class="btn" id="dictUseSel">Usar palavra selecionada</button></div>'+
    '<div class="dict-result" id="dictResult" role="status" aria-live="polite"></div></section>'+

    '<section class="reader-panel" data-rpanel="notes" hidden><h4>Anotações</h4>'+
    '<p class="reader-quote" id="noteQuote"></p>'+
    '<div class="row"><button type="button" class="btn" id="noteUseSel">Usar trecho selecionado</button></div>'+
    '<textarea id="noteText" rows="5" placeholder="Anote com suas palavras: ideia, dúvida, ligação com a dissertação…"></textarea>'+
    '<div class="row"><button type="button" class="btn primary" id="noteAdd">Adicionar anotação</button>'+
    '<button type="button" class="btn" id="notesDownload">Baixar tudo (.md)</button></div>'+
    '<ul class="reader-list" id="noteList"></ul></section>'+
    '</aside></div>';

  $("readerPrev").onclick=function(){showReaderChapter(readerState.idx-1)};
  $("readerNext").onclick=function(){showReaderChapter(readerState.idx+1)};
  $("readerToc").onchange=function(){showReaderChapter(parseInt(this.value,10)||0)};
  $("readerFontDown").onclick=function(){
    readerState.font=Math.max(70,readerState.font-10);applyReaderFont()};
  $("readerFontUp").onclick=function(){
    readerState.font=Math.min(200,readerState.font+10);applyReaderFont()};
  $("readerFocus").onclick=function(){
    var shell=$("readerShell"),on=!shell.classList.contains("focus");
    shell.classList.toggle("focus",on);
    if(!on)shell.classList.remove("side-open");
    this.setAttribute("aria-pressed",on?"true":"false");
    this.textContent=on?"Sair do modo leitura":"Modo leitura";
    if(on&&shell.requestFullscreen){
      try{var p=shell.requestFullscreen();if(p&&p.catch)p.catch(function(){})}catch(e){}
    }else if(!on&&document.fullscreenElement&&document.exitFullscreen){
      try{document.exitFullscreen()}catch(e){}
    }
    $("readerContent").focus();
  };
  $("readerPanelBtn").onclick=function(){
    var shell=$("readerShell");
    if(shell.classList.contains("focus"))shell.classList.toggle("side-open");
    else $("readerSide").scrollIntoView({behavior:"smooth",block:"start"});
  };
  $("readerContent").addEventListener("click",function(e){
    var a=e.target.closest?e.target.closest("a[data-reader-chapter]"):null;
    if(a){e.preventDefault();showReaderChapter(parseInt(a.getAttribute("data-reader-chapter"),10)||0)}
  });
  ["mouseup","keyup","touchend"].forEach(function(ev){
    $("readerContent").addEventListener(ev,function(){setTimeout(captureReaderSelection,30)});
  });
  area.querySelectorAll("[data-rtab]").forEach(function(btn){
    btn.onclick=function(){selectReaderTab(btn.getAttribute("data-rtab"))};
  });
  $("commentUseSel").onclick=function(){useReaderSelection("comment")};
  $("noteUseSel").onclick=function(){useReaderSelection("notes")};
  $("todoUseSel").onclick=function(){
    captureReaderSelection();
    if(readerState.selection)$("todoText").value=readerState.selection.slice(0,180);
    $("todoText").focus();
  };
  $("dictUseSel").onclick=function(){
    captureReaderSelection();
    var w=(readerState.selection||"").trim().split(/\s+/)[0]||"";
    if(w)$("dictWord").value=w.replace(/[^\p{L}\p{M}-]/gu,"");
    searchDictionary();
  };
  $("commentAdd").onclick=function(){addReaderEntry("comments")};
  $("noteAdd").onclick=function(){addReaderEntry("notes")};
  $("todoAdd").onclick=addReaderTodo;
  $("todoText").addEventListener("keydown",function(e){if(e.key==="Enter")addReaderTodo()});
  $("dictSearch").onclick=searchDictionary;
  $("dictWord").addEventListener("keydown",function(e){if(e.key==="Enter")searchDictionary()});
  $("readerDownloadNotes").onclick=downloadReaderNotes;
  $("notesDownload").onclick=downloadReaderNotes;
  $("commentList").addEventListener("click",readerListClick);
  $("noteList").addEventListener("click",readerListClick);
  $("todoList").addEventListener("click",readerListClick);
  $("voicePlay").onclick=startReaderVoice;
  $("voicePause").onclick=pauseReaderVoice;
  $("voiceStop").onclick=function(){stopReaderVoice("Leitura em voz alta parada.")};
  populateReaderVoices();
  renderReaderLists();
  showReaderChapter(readerState.idx);
}
function selectReaderTab(name){
  readerState.tab=name;
  document.querySelectorAll("[data-rtab]").forEach(function(b){
    b.setAttribute("aria-selected",b.getAttribute("data-rtab")===name?"true":"false")});
  document.querySelectorAll("[data-rpanel]").forEach(function(p){
    p.hidden=p.getAttribute("data-rpanel")!==name});
}
function captureReaderSelection(){
  var sel=window.getSelection?String(window.getSelection()):"";
  sel=sel.replace(/\s+/g," ").trim();
  if(sel)readerState.selection=sel.slice(0,1200);
  return readerState.selection;
}
function useReaderSelection(kind){
  captureReaderSelection();
  var q=kind==="comment"?$("commentQuote"):$("noteQuote");
  if(q)q.textContent=readerState.selection?
    "“"+readerState.selection+"”":"Selecione um trecho no texto primeiro.";
  var ta=kind==="comment"?$("commentText"):$("noteText");
  if(ta)ta.focus();
}
function readerChapterLabel(){
  var book=readerState.book;
  if(!book)return "";
  var c=book.chapters[readerState.idx];
  return (book.kind==="pages"?"Página ":"Capítulo ")+(readerState.idx+1)+
    (c&&c.title?" — "+c.title:"");
}
function addReaderEntry(kind){
  var ta=$(kind==="comments"?"commentText":"noteText");
  var quote=$(kind==="comments"?"commentQuote":"noteQuote");
  var text=ta.value.trim();
  if(!text){ta.focus();return}
  readerState[kind].unshift({text:text,
    quote:quote?quote.textContent.replace(/^[“"]|[”"]$/g,""):"",
    where:readerChapterLabel()});
  ta.value="";if(quote)quote.textContent="";
  renderReaderLists();
}
function addReaderTodo(){
  var input=$("todoText"),text=input.value.trim();
  if(!text){input.focus();return}
  readerState.todos.unshift({text:text,done:false,where:readerChapterLabel()});
  input.value="";renderReaderLists();
}
function renderReaderLists(){
  function entries(list){
    if(!list.length)return '<li><small>Nada aqui ainda</small>Adicione o primeiro item acima.</li>';
    return list.map(function(item,i){
      return '<li><button type="button" class="del" data-act="del" data-i="'+i+
        '" aria-label="Apagar">×</button><small>'+esc(item.where||"")+"</small>"+
        (item.quote?'<span class="reader-quote" style="display:block">“'+esc(item.quote)+'”</span>':"")+
        esc(item.text)+"</li>";
    }).join("");
  }
  var cl=$("commentList"),nl=$("noteList"),tl=$("todoList");
  if(cl){cl.innerHTML=entries(readerState.comments);
    cl.querySelectorAll(".del").forEach(function(b){b.setAttribute("data-kind","comments")})}
  if(nl){nl.innerHTML=entries(readerState.notes);
    nl.querySelectorAll(".del").forEach(function(b){b.setAttribute("data-kind","notes")})}
  if(tl){
    tl.innerHTML=readerState.todos.length?readerState.todos.map(function(item,i){
      return '<li class="'+(item.done?"done":"")+'">'+
        '<button type="button" class="del" data-act="del" data-kind="todos" data-i="'+i+'" aria-label="Apagar">×</button>'+
        '<button type="button" class="todo-toggle" data-act="toggle" data-kind="todos" data-i="'+i+
        '" aria-label="'+(item.done?"Marcar como não feita":"Marcar como feita")+'">'+(item.done?"✓":"")+"</button>"+
        '<span class="todo-text">'+esc(item.text)+"</span><small>"+esc(item.where||"")+"</small></li>";
    }).join(""):'<li><small>Nenhuma tarefa</small>Adicione a primeira acima.</li>';
  }
}
function readerListClick(e){
  var btn=e.target.closest?e.target.closest("button[data-act]"):null;
  if(!btn)return;
  var kind=btn.getAttribute("data-kind"),i=parseInt(btn.getAttribute("data-i"),10);
  if(!readerState[kind]||isNaN(i)||!readerState[kind][i])return;
  if(btn.getAttribute("data-act")==="del")readerState[kind].splice(i,1);
  else if(btn.getAttribute("data-act")==="toggle")
    readerState[kind][i].done=!readerState[kind][i].done;
  renderReaderLists();
}
function downloadReaderNotes(){
  var book=readerState.book;
  var lines=["# "+(book?(book.title||"Livro"):"Livro"),""];
  function block(title,list,check){
    lines.push("## "+title,"");
    if(!list.length)lines.push("_Nada registrado._","");
    list.slice().reverse().forEach(function(item){
      lines.push("- "+(check?(item.done?"[x] ":"[ ] "):"")+
        (item.where?"**"+item.where+"** — ":"")+item.text);
      if(item.quote)lines.push("  > "+item.quote);
    });
    lines.push("");
  }
  block("Comentários",readerState.comments,false);
  block("Anotações",readerState.notes,false);
  block("Tarefas",readerState.todos,true);
  var blob=new Blob([lines.join("\n")],{type:"text/markdown;charset=utf-8"});
  var a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download=((book&&book.title)||"leitura").replace(/[^\p{L}\p{N} -]/gu,"").trim()
    .replace(/\s+/g,"-").toLowerCase()+"-anotacoes.md";
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href)},4000);
}
function updateReaderInfo(){
  var book=readerState.book,info=$("readerInfo");
  if(!book||!info)return;
  var content=$("readerContent");
  var text=content?content.innerText.replace(/\s+/g," ").trim():"";
  var words=text?text.split(" ").length:0;
  var mins=Math.max(1,Math.round(words/180));
  var pct=book.chapters.length?
    Math.round(((readerState.idx+1)/book.chapters.length)*100):0;
  var chapter=book.chapters[readerState.idx]||{};
  var rows=[
    ["Título",book.title||"Sem título"],
    ["Autor",book.author||"—"],
    ["Formato",book.format||"—"],
    [book.kind==="pages"?"Página":"Capítulo",
      (readerState.idx+1)+" de "+book.chapters.length+(chapter.title?" — "+chapter.title:"")],
    ["Progresso",pct+"%"],
    ["Palavras aqui",words?words.toLocaleString("pt-BR"):"—"],
    ["Tempo de leitura",words?"cerca de "+mins+" min":"—"]
  ];
  info.innerHTML=rows.map(function(r){
    return "<div><dt>"+esc(r[0])+"</dt><dd>"+esc(String(r[1]))+"</dd></div>"}).join("");
  var bar=$("readerProgressBar");if(bar)bar.style.width=pct+"%";
  var note=$("readerInfoNote");if(note)note.textContent=book.note||"";
}
function searchDictionary(){
  var input=$("dictWord"),result=$("dictResult");
  var word=input.value.trim().toLowerCase().replace(/[^\p{L}\p{M}-]/gu,"");
  if(!word){result.textContent="Digite ou selecione uma palavra primeiro.";input.focus();return}
  input.value=word;
  result.textContent="Consultando “"+word+"”…";
  fetch("https://api.dicionario-aberto.net/word/"+encodeURIComponent(word))
    .then(function(r){if(!r.ok)throw new Error("http");return r.json()})
    .then(function(data){
      if(!data||!data.length)throw new Error("notfound");
      var senses=[];
      data.forEach(function(entry){
        var xml=entry.xml||"";
        var gram=(xml.match(/<gramGrp>([\s\S]*?)<\/gramGrp>/)||[])[1]||"";
        var defs=xml.match(/<def>([\s\S]*?)<\/def>/g)||[];
        defs.forEach(function(d){
          var clean=d.replace(/<[^>]+>/g,"").replace(/_/g,"")
            .replace(/\s+/g," ").trim();
          clean.split(/\n|(?<=\.)\s+(?=[A-ZÀ-Ú])/).forEach(function(part){
            part=part.trim();if(part&&senses.length<6)senses.push(part)});
        });
        if(gram&&senses.length)senses[0]="("+gram.trim()+") "+senses[0];
      });
      if(!senses.length)throw new Error("notfound");
      result.innerHTML="<strong>"+esc(word)+"</strong><ol>"+
        senses.map(function(s){return "<li>"+esc(s)+"</li>"}).join("")+
        "</ol><p>Fonte: Dicionário Aberto.</p>";
    })
    .catch(function(){
      fetch("https://api.dictionaryapi.dev/api/v2/entries/en/"+encodeURIComponent(word))
        .then(function(r){if(!r.ok)throw new Error("http");return r.json()})
        .then(function(data){
          var meanings=(data&&data[0]&&data[0].meanings)||[];
          var defs=[];
          meanings.forEach(function(m){
            (m.definitions||[]).slice(0,2).forEach(function(d){
              if(defs.length<5)defs.push("("+m.partOfSpeech+") "+d.definition)})});
          if(!defs.length)throw new Error("notfound");
          result.innerHTML="<strong>"+esc(word)+"</strong> (inglês)<ol>"+
            defs.map(function(s){return "<li>"+esc(s)+"</li>"}).join("")+
            "</ol><p>Fonte: Free Dictionary API. Não achei no dicionário de português.</p>";
        })
        .catch(function(){
          result.textContent="Não achei “"+word+"” nos dicionários consultados. "+
            "Confira a grafia ou tente a forma sem plural/conjugação.";
        });
    });
}
function populateReaderVoices(){
  var pick=$("voicePick");
  if(!pick)return;
  if(!("speechSynthesis" in window)){
    pick.innerHTML='<option value="">Sem voz neste navegador</option>';
    var st=$("voiceStatus");
    if(st)st.textContent="Este navegador não oferece leitura em voz alta.";
    return;
  }
  function fill(){
    var voices=window.speechSynthesis.getVoices()||[];
    var pt=voices.filter(function(v){return /^pt/i.test(v.lang)});
    var list=pt.length?pt.concat(voices.filter(function(v){return !/^pt/i.test(v.lang)})):voices;
    pick.innerHTML=list.length?list.map(function(v,i){
      return '<option value="'+i+'">'+esc(v.name+" ("+v.lang+")")+"</option>"}).join("")
      :'<option value="">Voz padrão do aparelho</option>';
    readerState.voiceList=list;
  }
  fill();
  window.speechSynthesis.onvoiceschanged=fill;
}
function readerVoiceChunks(){
  var content=$("readerContent");
  var text=content?content.innerText.replace(/\s+/g," ").trim():"";
  if(!text)return [];
  var parts=text.match(/[^.!?…]+[.!?…]+["”)]?\s*/g)||[text];
  var chunks=[],cur="";
  parts.forEach(function(part){
    if((cur+part).length>240&&cur){chunks.push(cur.trim());cur=part}
    else cur+=part;
  });
  if(cur.trim())chunks.push(cur.trim());
  return chunks;
}
function setVoiceStatus(msg){
  var st=$("voiceStatus");if(st)st.textContent=msg;
  var t=$("playerToggle"),v=readerState.voice,on=v.playing&&!v.paused;
  if(t){t.textContent=on?"❚❚":"▶";t.setAttribute("aria-label",on?"Pausar leitura":"Ouvir")}
  if(!v.playing)clearSpokenWord();
}
/* acende a palavra que está sendo lida, sem mexer no HTML do livro */
function clearSpokenWord(){if(window.CSS&&CSS.highlights)CSS.highlights.delete("lendo")}
function markSpokenWord(v,rest){
  var found=rest.match(/^[^\p{L}\p{N}]*([\p{L}\p{N}]+)/u),content=$("readerContent");
  if(!found||!content||!window.Highlight||!CSS.highlights)return;
  var word=found[1],walker=document.createTreeWalker(content,NodeFilter.SHOW_TEXT),node,seen=0,from=v.cursor||0;
  while((node=walker.nextNode())){
    var at=node.data.indexOf(word,Math.max(0,from-seen));
    if(at>=0){
      var range=document.createRange();range.setStart(node,at);range.setEnd(node,at+word.length);
      CSS.highlights.set("lendo",new Highlight(range));
      v.cursor=seen+at+word.length;
      var box=range.getBoundingClientRect(),view=content.closest(".reader-main").getBoundingClientRect();
      if(box.bottom>Math.min(view.bottom,innerHeight)-20||box.top<view.top)
        node.parentElement.scrollIntoView({block:"center"});
      return;
    }
    seen+=node.data.length;
  }
}
function startReaderVoice(){
  if(!("speechSynthesis" in window)){
    setVoiceStatus("Este navegador não oferece leitura em voz alta.");return;
  }
  if(readerState.voice.paused){
    window.speechSynthesis.resume();
    readerState.voice.paused=false;
    var pb=$("voicePause");if(pb)pb.textContent="Pausar";
    setVoiceStatus("Continuando a leitura…");
    return;
  }
  window.speechSynthesis.cancel();
  var chunks=readerVoiceChunks();
  if(!chunks.length){
    setVoiceStatus("Este capítulo/página não tem texto para ler em voz alta "+
      "(imagem ou quadrinho). Passe pelo OCR se precisar do texto.");
    return;
  }
  readerState.voice={playing:true,paused:false,chunks:chunks,pos:0};
  speakReaderChunk();
}
function speakReaderChunk(){
  var v=readerState.voice;
  if(!v.playing||v.pos>=v.chunks.length){finishReaderVoice();return}
  var utter=new SpeechSynthesisUtterance(v.chunks[v.pos]);
  var pick=$("voicePick"),rate=$("voiceRate");
  var chosen=pick&&readerState.voiceList?
    readerState.voiceList[parseInt(pick.value,10)]:null;
  if(chosen){utter.voice=chosen;utter.lang=chosen.lang}
  else utter.lang="pt-BR";
  utter.rate=rate?parseFloat(rate.value)||1:1;
  utter.onboundary=function(e){
    if(v!==readerState.voice)return;
    if(e.name&&e.name!=="word")return;
    markSpokenWord(v,v.chunks[v.pos].slice(e.charIndex));
  };
  utter.onend=function(){
    if(!readerState.voice.playing)return;
    readerState.voice.pos++;
    speakReaderChunk();
  };
  utter.onerror=function(e){
    if(e&&(e.error==="canceled"||e.error==="interrupted"))return;
    stopReaderVoice("A voz parou neste aparelho. Toque em Ouvir para tentar de novo.");
  };
  setVoiceStatus("Lendo "+readerChapterLabel().toLowerCase()+
    " — trecho "+(v.pos+1)+" de "+v.chunks.length+".");
  window.speechSynthesis.speak(utter);
}
function pauseReaderVoice(){
  if(!("speechSynthesis" in window)||!readerState.voice.playing)return;
  if(readerState.voice.paused){startReaderVoice();return}
  window.speechSynthesis.pause();
  readerState.voice.paused=true;
  var pb=$("voicePause");if(pb)pb.textContent="Continuar";
  setVoiceStatus("Leitura pausada.");
}
function stopReaderVoice(msg){
  if("speechSynthesis" in window)window.speechSynthesis.cancel();
  readerState.voice={playing:false,paused:false,chunks:[],pos:0};
  var pb=$("voicePause");if(pb)pb.textContent="Pausar";
  if(msg)setVoiceStatus(msg);
}
function finishReaderVoice(){
  var auto=$("voiceAuto")&&$("voiceAuto").checked;
  var book=readerState.book;
  readerState.voice={playing:false,paused:false,chunks:[],pos:0};
  if(auto&&book&&readerState.idx<book.chapters.length-1){
    readerState.voiceAdvance=true;
    showReaderChapter(readerState.idx+1);
    setTimeout(function(){
      readerState.voiceAdvance=false;
      startReaderVoice();
    },450);
  }else{
    setVoiceStatus("Fim da leitura deste capítulo/página.");
  }
}
function applyReaderFont(){
  var c=$("readerContent");
  if(c)c.style.fontSize=readerState.font+"%";
}
function showReaderChapter(i){
  var book=readerState.book;
  if(!book||!book.chapters.length)return;
  if(readerState.voice.playing&&!readerState.voiceAdvance)
    stopReaderVoice("Leitura em voz alta parada ao trocar de capítulo/página.");
  readerState.idx=Math.max(0,Math.min(book.chapters.length-1,i));
  var chapter=book.chapters[readerState.idx];
  var content=$("readerContent");
  content.scrollTop=0;
  $("readerToc").value=String(readerState.idx);
  $("readerPrev").disabled=readerState.idx===0;
  $("readerNext").disabled=readerState.idx===book.chapters.length-1;
  $("readerPos").textContent=(book.kind==="pages"?"Página ":"Capítulo ")+
    (readerState.idx+1)+" de "+book.chapters.length;
  if(chapter.html!=null){
    content.innerHTML=chapter.html;
    applyReaderFont();
    updateReaderInfo();
    return;
  }
  /* capítulo preguiçoso (ex.: página DjVu decodificada só ao abrir) */
  var wanted=readerState.idx;
  content.innerHTML='<p class="tool-status">Decodificando '+
    esc(chapter.title||"página")+"…</p>";
  chapter.load().then(function(html){
    chapter.html=html;
    if(readerState.book===book&&readerState.idx===wanted){
      content.innerHTML=html;
      applyReaderFont();
      updateReaderInfo();
    }
  }).catch(function(err){
    if(readerState.book===book&&readerState.idx===wanted)
      content.innerHTML='<p class="tool-status err">'+
        esc((err&&err.message)||"Não consegui decodificar esta página.")+"</p>";
  });
}
function runReaderText(files){
  var book=readerState.book;
  if(!book)return Promise.reject(new Error("Espere o livro abrir antes de baixar o texto."));
  var textPromise=book.text?Promise.resolve(book.text)
    :(book.getText?book.getText():Promise.resolve(""));
  return textPromise.then(function(text){
    if(!text||!text.trim())
      throw new Error("Este arquivo não tem camada de texto extraível "+
        "(quadrinhos são imagens; DjVu escaneado pode não ter texto embutido). "+
        "Para tirar texto da imagem da página, use a aba OCR.");
    book.text=text;
    addResult(new Blob([text],{type:"text/plain;charset=utf-8"}),
      baseName(files[0].name)+"-texto.txt",book.chapters.length+" capítulo(s)/página(s)");
    setToolStatus("Pronto: texto extraído do livro, pronto para baixar.");
  });
}
function parseReaderFile(file,bytes){
  var ext=readerExt(file.name);
  if(ext==="epub")return parseEpub(file,bytes);
  if(ext==="mobi"||ext==="azw3"||ext==="azw"||ext==="kfx"||ext==="azw8"||ext==="prc")
    return Promise.resolve(parseMobi(file,bytes,ext));
  if(ext==="djvu"||ext==="djv")return parseDjvu(file,bytes);
  if(ext==="fb2")return Promise.resolve(parseFb2(file,decodeTextBytes(bytes)));
  if(ext==="txt"||ext==="lst")return Promise.resolve(parsePlainText(file,bytes,ext));
  if(ext==="rtf")return Promise.resolve(parseRtf(file,bytes));
  if(ext==="odt")return parseOdt(file,bytes);
  if(ext==="pages")return parsePages(file,bytes);
  if(ext==="html"||ext==="htm")return Promise.resolve(parseHtmlFile(file,bytes));
  if(ext==="csv")return Promise.resolve(parseCsv(file,bytes));
  if(ext==="xml"){
    var text=decodeTextBytes(bytes);
    if(/<FictionBook[\s>]/.test(text))return Promise.resolve(parseFb2(file,text));
    return Promise.resolve(parseXmlFile(file,text));
  }
  if(ext==="cbz")return parseComicZip(file,bytes);
  if(ext==="cbt")return Promise.resolve(parseComicTar(file,bytes));
  if(ext==="cbr"||ext==="cb7")return parseComic7z(file,bytes,ext);
  return Promise.reject(new Error("Formato não reconhecido pelo leitor: ."+ext));
}
function zipEntries(bytes){
  if(typeof JSZip==="undefined")
    return Promise.reject(new Error("A biblioteca de arquivos compactados não carregou. Confira sua conexão e recarregue a página."));
  return JSZip.loadAsync(bytes);
}
function zipFileBytes(zip,path){
  var f=zip.file(path);
  if(!f)return Promise.resolve(null);
  return f.async("uint8array");
}
function xmlDoc(text){
  var doc=new DOMParser().parseFromString(text,"application/xml");
  if(doc.querySelector("parsererror"))throw new Error("XML inválido ou corrompido neste arquivo.");
  return doc;
}
function xmlText(doc,localName){
  var els=doc.getElementsByTagNameNS("*",localName);
  return els.length?(els[0].textContent||"").trim():"";
}
/* ----- EPUB ----- */
function parseEpub(file,bytes){
  return zipEntries(bytes).then(function(zip){
    /* DRM: encryption.xml com algoritmo de conteúdo (ofuscação de fonte,
       comum e inofensiva, não conta) ou rights.xml = livro travado.
       DRM não é removido aqui — a trava é justamente impedir ler fora
       do aplicativo da loja; a saída é abrir lá ou baixar a cópia sem
       DRM quando a editora/loja oferece uma. */
    var drmCheck=zipFileBytes(zip,"META-INF/encryption.xml").then(function(encBytes){
      if(encBytes){
        var encText=decodeTextBytes(encBytes);
        var algos=encText.match(/Algorithm\s*=\s*("[^"]+"|'[^']+')/g)||[];
        var contentDrm=algos.some(function(a){
          return !/ns\.adobe\.com\/pdf\/enc#RC|idpf\.org\/2008\/embedding/.test(a);
        });
        if(contentDrm)
          throw new Error("Este EPUB tem DRM (proteção da loja/editora) e não abre "+
            "fora do aplicativo onde foi comprado — esta ferramenta não remove DRM. "+
            "Abra no aplicativo da loja, ou baixe a cópia sem DRM se a loja/editora "+
            "oferecer essa opção na sua biblioteca.");
      }
      return zipFileBytes(zip,"META-INF/rights.xml");
    }).then(function(rightsBytes){
      if(rightsBytes&&rightsBytes.length)
        throw new Error("Este EPUB tem DRM (arquivo de direitos da loja) e não abre "+
          "fora do aplicativo onde foi comprado — esta ferramenta não remove DRM. "+
          "Abra no aplicativo da loja, ou baixe a cópia sem DRM se ela for oferecida.");
      return zipFileBytes(zip,"META-INF/license.lcpl");
    }).then(function(lcpBytes){
      if(lcpBytes&&lcpBytes.length)
        throw new Error("Este EPUB tem DRM do tipo LCP (licença da loja/editora) e "+
          "não abre fora do aplicativo onde foi comprado — esta ferramenta não "+
          "remove DRM. Abra no aplicativo da loja, ou baixe a cópia sem DRM se "+
          "ela for oferecida.");
    });
    return drmCheck.then(function(){
    return zipFileBytes(zip,"META-INF/container.xml").then(function(containerBytes){
      if(!containerBytes)throw new Error("EPUB sem META-INF/container.xml — arquivo inválido ou com DRM.");
      var container=xmlDoc(decodeTextBytes(containerBytes));
      var rootfile=container.getElementsByTagNameNS("*","rootfile")[0];
      var opfPath=rootfile&&rootfile.getAttribute("full-path");
      if(!opfPath)throw new Error("EPUB sem arquivo de conteúdo (OPF) declarado.");
      return zipFileBytes(zip,opfPath).then(function(opfBytes){
        if(!opfBytes)throw new Error("EPUB: não achei o conteúdo em "+opfPath+".");
        var opf=xmlDoc(decodeTextBytes(opfBytes));
        var opfDir=dirOf(opfPath);
        var title=xmlText(opf,"title")||baseName(file.name);
        var author=xmlText(opf,"creator");
        var manifest={};
        Array.prototype.forEach.call(opf.getElementsByTagNameNS("*","item"),function(item){
          manifest[item.getAttribute("id")]={
            path:resolveReaderPath(opfDir,item.getAttribute("href")||""),
            media:item.getAttribute("media-type")||"",
            props:item.getAttribute("properties")||""
          };
        });
        var spine=[];
        Array.prototype.forEach.call(opf.getElementsByTagNameNS("*","itemref"),function(ref){
          var item=manifest[ref.getAttribute("idref")];
          if(item)spine.push(item);
        });
        if(!spine.length)throw new Error("EPUB sem capítulos na ordem de leitura (spine vazia).");
        var imageUrls={},jobs=[];
        Object.keys(manifest).forEach(function(id){
          var item=manifest[id];
          if(item.media.indexOf("image/")===0){
            jobs.push(zipFileBytes(zip,item.path).then(function(imgBytes){
              if(imgBytes)imageUrls[item.path]=readerBlobUrl(imgBytes,item.media);
            }));
          }
        });
        var tocLabels={};
        var navItem=null,ncxItem=null;
        Object.keys(manifest).forEach(function(id){
          var item=manifest[id];
          if(/(^|\s)nav(\s|$)/.test(item.props))navItem=item;
          if(item.media==="application/x-dtbncx+xml")ncxItem=item;
        });
        function loadToc(){
          if(navItem)return zipFileBytes(zip,navItem.path).then(function(b){
            if(!b)return;
            var doc=new DOMParser().parseFromString(decodeTextBytes(b),"text/html");
            doc.querySelectorAll("a[href]").forEach(function(a){
              var p=resolveReaderPath(dirOf(navItem.path),a.getAttribute("href"));
              if(p&&!tocLabels[p])tocLabels[p]=(a.textContent||"").trim();
            });
          });
          if(ncxItem)return zipFileBytes(zip,ncxItem.path).then(function(b){
            if(!b)return;
            var doc=xmlDoc(decodeTextBytes(b));
            Array.prototype.forEach.call(doc.getElementsByTagNameNS("*","navPoint"),function(np){
              var label=np.getElementsByTagNameNS("*","text")[0];
              var content=np.getElementsByTagNameNS("*","content")[0];
              if(label&&content){
                var p=resolveReaderPath(dirOf(ncxItem.path),content.getAttribute("src")||"");
                if(p&&!tocLabels[p])tocLabels[p]=(label.textContent||"").trim();
              }
            });
          });
          return Promise.resolve();
        }
        return Promise.all(jobs).then(loadToc).then(function(){
          var pathToChapter={};
          spine.forEach(function(item,i){pathToChapter[item.path]=i});
          var chain=Promise.resolve(),chapters=[];
          spine.forEach(function(item,i){
            chain=chain.then(function(){
              return zipFileBytes(zip,item.path).then(function(chBytes){
                var raw=chBytes?decodeTextBytes(chBytes):"";
                var parsed=new DOMParser().parseFromString(raw,"text/html");
                var heading=parsed.querySelector("h1,h2,title");
                var chapterTitle=tocLabels[item.path]||
                  (heading?(heading.textContent||"").trim():"")||("Capítulo "+(i+1));
                var chapterDir=dirOf(item.path);
                var html=sanitizeReaderHtml(raw,{
                  imageMap:function(src){
                    return imageUrls[resolveReaderPath(chapterDir,src)]||null;
                  },
                  linkMap:function(href){
                    var p=resolveReaderPath(chapterDir,href);
                    return Object.prototype.hasOwnProperty.call(pathToChapter,p)
                      ?pathToChapter[p]:null;
                  }
                });
                chapters.push({title:chapterTitle,html:html});
              });
            });
          });
          return chain.then(function(){
            return{title:title,author:author,format:"EPUB",kind:"chapters",
              chapters:chapters,text:chaptersText(chapters),
              note:"Visual da editora simplificado para leitura."};
          });
        });
      });
    });
    });
  });
}
/* ----- FB2 ----- */
function parseFb2(file,text){
  var doc=xmlDoc(text);
  var binaries={};
  Array.prototype.forEach.call(doc.getElementsByTagNameNS("*","binary"),function(bin){
    var id=bin.getAttribute("id");
    var type=bin.getAttribute("content-type")||"image/jpeg";
    if(id)binaries[id]="data:"+type+";base64,"+(bin.textContent||"").replace(/\s+/g,"");
  });
  var title=xmlText(doc,"book-title")||baseName(file.name);
  var authorEl=doc.getElementsByTagNameNS("*","author")[0];
  var author="";
  if(authorEl){
    author=["first-name","middle-name","last-name"].map(function(n){
      var el=authorEl.getElementsByTagNameNS("*",n)[0];
      return el?(el.textContent||"").trim():"";
    }).filter(Boolean).join(" ");
  }
  function imageTag(node){
    var ihref=node.getAttributeNS("http://www.w3.org/1999/xlink","href")||
      node.getAttribute("href")||"";
    var src=binaries[ihref.replace(/^#/,"")];
    return src?'<img src="'+src+'" alt="Imagem do livro">':"";
  }
  function inline(node){
    var out="";
    Array.prototype.forEach.call(node.childNodes,function(child){
      if(child.nodeType===3){out+=esc(child.textContent);return}
      if(child.nodeType!==1)return;
      var name=child.localName;
      if(name==="strong")out+="<strong>"+inline(child)+"</strong>";
      else if(name==="emphasis")out+="<em>"+inline(child)+"</em>";
      else if(name==="strikethrough")out+="<s>"+inline(child)+"</s>";
      else if(name==="sub")out+="<sub>"+inline(child)+"</sub>";
      else if(name==="sup")out+="<sup>"+inline(child)+"</sup>";
      else if(name==="a"){
        var href=child.getAttributeNS("http://www.w3.org/1999/xlink","href")||
          child.getAttribute("href")||"";
        out+=/^https?:/i.test(href)
          ?'<a href="'+escAttr(href)+'" target="_blank" rel="noopener noreferrer">'+inline(child)+"</a>"
          :inline(child);
      }
      else if(name==="image")out+=imageTag(child);
      else out+=inline(child);
    });
    return out;
  }
  function block(node){
    var out="";
    Array.prototype.forEach.call(node.childNodes,function(child){
      if(child.nodeType!==1)return;
      var name=child.localName;
      if(name==="p")out+="<p>"+inline(child)+"</p>";
      else if(name==="subtitle")out+="<h3>"+inline(child)+"</h3>";
      else if(name==="empty-line")out+="<p>&nbsp;</p>";
      else if(name==="poem"||name==="cite"||name==="epigraph")
        out+="<blockquote>"+block(child)+"</blockquote>";
      else if(name==="stanza")out+=block(child);
      else if(name==="v")out+="<p>"+inline(child)+"</p>";
      else if(name==="image")out+="<p>"+imageTag(child)+"</p>";
      else if(name==="table"){
        out+="<table>";
        Array.prototype.forEach.call(child.getElementsByTagNameNS("*","tr"),function(tr){
          out+="<tr>";
          Array.prototype.forEach.call(tr.childNodes,function(td){
            if(td.nodeType===1&&(td.localName==="td"||td.localName==="th"))
              out+="<"+td.localName+">"+inline(td)+"</"+td.localName+">";
          });
          out+="</tr>";
        });
        out+="</table>";
      }
      else if(name!=="title"&&name!=="section")out+=block(child);
    });
    return out;
  }
  var chapters=[];
  Array.prototype.forEach.call(doc.getElementsByTagNameNS("*","body"),function(body){
    var isNotes=body.getAttribute("name")==="notes";
    var sections=Array.prototype.filter.call(body.childNodes,function(n){
      return n.nodeType===1&&n.localName==="section";
    });
    if(isNotes){
      var notesHtml=sections.map(function(s){return block(s)}).join("");
      if(notesHtml)chapters.push({title:"Notas",html:"<h2>Notas</h2>"+notesHtml});
      return;
    }
    if(!sections.length){
      chapters.push({title:title,html:block(body)});
      return;
    }
    sections.forEach(function(section,i){
      var titleEl=Array.prototype.filter.call(section.childNodes,function(n){
        return n.nodeType===1&&n.localName==="title";
      })[0];
      var chapterTitle=titleEl?(titleEl.textContent||"").replace(/\s+/g," ").trim():"";
      var html=(chapterTitle?"<h2>"+esc(chapterTitle)+"</h2>":"")+block(section);
      /* subseções entram no mesmo capítulo */
      Array.prototype.forEach.call(section.getElementsByTagNameNS("*","section"),function(sub){
        var subTitle=Array.prototype.filter.call(sub.childNodes,function(n){
          return n.nodeType===1&&n.localName==="title";
        })[0];
        if(subTitle)html+="<h3>"+esc((subTitle.textContent||"").replace(/\s+/g," ").trim())+"</h3>";
        html+=block(sub);
      });
      chapters.push({title:chapterTitle||("Parte "+(i+1)),html:html});
    });
  });
  if(!chapters.length)throw new Error("FB2 sem corpo de texto legível.");
  return{title:title,author:author,format:"FB2",kind:"chapters",
    chapters:chapters,text:chaptersText(chapters)};
}
/* ----- TXT / LST / HTML / XML / CSV ----- */
function parsePlainText(file,bytes,ext){
  var text=decodeTextBytes(bytes).replace(/\r\n?/g,"\n");
  var html;
  if(ext==="lst"){
    html="<ul>"+text.split("\n").filter(function(l){return l.trim()}).map(function(l){
      return "<li>"+esc(l.trim())+"</li>";
    }).join("")+"</ul>";
  }else{
    html=text.split(/\n{2,}/).map(function(p){
      return "<p>"+esc(p.trim()).replace(/\n/g,"<br>")+"</p>";
    }).join("");
  }
  var firstLine=text.split("\n").filter(function(l){return l.trim()})[0]||baseName(file.name);
  return{title:firstLine.slice(0,90),author:"",format:ext.toUpperCase(),kind:"chapters",
    chapters:[{title:baseName(file.name),html:html}],text:text.trim()};
}
function parseHtmlFile(file,bytes){
  var raw=decodeTextBytes(bytes);
  var parsed=new DOMParser().parseFromString(raw,"text/html");
  var title=(parsed.title||"").trim()||baseName(file.name);
  var html=sanitizeReaderHtml(raw,{});
  return{title:title,author:"",format:"HTML",kind:"chapters",
    chapters:[{title:title,html:html}],text:htmlToText(html),
    note:"Scripts removidos e imagens externas não baixadas."};
}
function parseXmlFile(file,text){
  var doc=xmlDoc(text);
  function pretty(node,depth){
    var pad=new Array(depth+1).join("  ");
    if(node.nodeType===3){
      var t=node.textContent.trim();
      return t?pad+esc(t)+"\n":"";
    }
    if(node.nodeType!==1)return"";
    var attrs=Array.prototype.map.call(node.attributes||[],function(a){
      return " "+a.name+'="'+escAttr(a.value)+'"';
    }).join("");
    var children=Array.prototype.slice.call(node.childNodes);
    var onlyText=children.length===1&&children[0].nodeType===3;
    if(!children.length)return pad+"&lt;"+esc(node.nodeName+attrs)+" /&gt;\n";
    if(onlyText)
      return pad+"&lt;"+esc(node.nodeName+attrs)+"&gt;"+esc(children[0].textContent.trim())+
        "&lt;/"+esc(node.nodeName)+"&gt;\n";
    var out=pad+"&lt;"+esc(node.nodeName+attrs)+"&gt;\n";
    children.forEach(function(c){out+=pretty(c,depth+1)});
    return out+pad+"&lt;/"+esc(node.nodeName)+"&gt;\n";
  }
  var html="<pre>"+pretty(doc.documentElement,0)+"</pre>";
  return{title:baseName(file.name),author:"",format:"XML",kind:"chapters",
    chapters:[{title:doc.documentElement.nodeName,html:html}],
    text:(doc.documentElement.textContent||"").replace(/\s+/g," ").trim()};
}
function parseCsv(file,bytes){
  var text=decodeTextBytes(bytes).replace(/\r\n?/g,"\n");
  var firstLine=text.split("\n")[0]||"";
  var candidates=[",",";","\t","|"];
  var delim=candidates.sort(function(a,b){
    return firstLine.split(b).length-firstLine.split(a).length;
  })[0];
  var rows=[],row=[],cell="",inQuotes=false;
  for(var i=0;i<text.length;i++){
    var c=text[i];
    if(inQuotes){
      if(c==='"'){
        if(text[i+1]==='"'){cell+='"';i++}else inQuotes=false;
      }else cell+=c;
    }else if(c==='"'&&cell==="")inQuotes=true;
    else if(c===delim){row.push(cell);cell=""}
    else if(c==="\n"){row.push(cell);rows.push(row);row=[];cell=""}
    else cell+=c;
  }
  if(cell!==""||row.length){row.push(cell);rows.push(row)}
  rows=rows.filter(function(r){return r.some(function(c){return c.trim()!==""})});
  if(!rows.length)throw new Error("CSV vazio.");
  var shown=rows.slice(0,1001);
  var html="<table>"+shown.map(function(r,ri){
    var tag=ri===0?"th":"td";
    return "<tr>"+r.map(function(c){
      return "<"+tag+">"+esc(c)+"</"+tag+">";
    }).join("")+"</tr>";
  }).join("")+"</table>"+
  (rows.length>shown.length
    ?"<p>Mostrando as primeiras 1.000 linhas de "+(rows.length-1)+".</p>":"");
  return{title:baseName(file.name),author:"",format:"CSV",kind:"chapters",
    chapters:[{title:"Tabela ("+(rows.length-1)+" linhas)",html:html}],
    text:rows.map(function(r){return r.join("\t")}).join("\n")};
}
/* ----- RTF ----- */
function parseRtf(file,bytes){
  var src=decodeTextBytes(bytes);
  if(src.indexOf("{\\rtf")!==0)
    throw new Error("Este arquivo não começa como RTF válido.");
  var skipDestinations={fonttbl:1,colortbl:1,stylesheet:1,info:1,pict:1,
    object:1,header:1,footer:1,footnote:1,annotation:1,listtable:1,
    listoverridetable:1,rsidtbl:1,generator:1,themedata:1,colorschememapping:1,
    latentstyles:1,datastore:1};
  var out=[],para="",bold=false,italic=false,underline=false,run="";
  var stack=[],skipDepth=0,ucSkip=1,pendingSkip=0;
  function flushRun(){
    if(!run)return;
    var html=esc(run);
    if(bold)html="<strong>"+html+"</strong>";
    if(italic)html="<em>"+html+"</em>";
    if(underline)html="<u>"+html+"</u>";
    para+=html;run="";
  }
  function flushPara(){
    flushRun();
    if(para.trim())out.push("<p>"+para+"</p>");
    para="";
  }
  function addText(t){
    if(skipDepth>0||!t)return;
    run+=t;
  }
  function setFormat(kind,value){
    if(kind==="b"&&bold!==value){flushRun();bold=value}
    if(kind==="i"&&italic!==value){flushRun();italic=value}
    if(kind==="u"&&underline!==value){flushRun();underline=value}
  }
  var i=0;
  while(i<src.length){
    var c=src[i];
    if(c==="{"){
      stack.push({bold:bold,italic:italic,underline:underline,skip:skipDepth});
      i++;continue;
    }
    if(c==="}"){
      flushRun();
      var state=stack.pop();
      if(state){bold=state.bold;italic=state.italic;underline=state.underline;skipDepth=state.skip}
      i++;continue;
    }
    if(c==="\\"){
      var rest=src.slice(i+1);
      var m=/^([a-zA-Z]+)(-?\d+)? ?/.exec(rest);
      if(m){
        var word=m[1],arg=m[2]!==undefined?parseInt(m[2],10):null;
        i+=1+m[0].length;
        if(skipDestinations[word]&&skipDepth===0)skipDepth=stack.length;
        if(skipDepth>0)continue;
        if(word==="par"||word==="sect")flushPara();
        else if(word==="line"){flushRun();para+="<br>"}
        else if(word==="tab")addText("\t");
        else if(word==="b")setFormat("b",arg!==0);
        else if(word==="i")setFormat("i",arg!==0);
        else if(word==="ul")setFormat("u",true);
        else if(word==="ulnone")setFormat("u",false);
        else if(word==="uc")ucSkip=arg||0;
        else if(word==="u"&&arg!==null){
          addText(String.fromCharCode(arg<0?arg+65536:arg));
          pendingSkip=ucSkip;
        }
        continue;
      }
      var symbol=rest[0];
      if(symbol==="'"){
        var hex=rest.slice(1,3);
        var byte=parseInt(hex,16);
        if(pendingSkip>0)pendingSkip--;
        else if(!isNaN(byte))
          addText(new TextDecoder("windows-1252").decode(new Uint8Array([byte])));
        i+=4;continue;
      }
      if(symbol==="*"&&skipDepth===0){
        /* destino ignorável: pula o grupo inteiro */
        skipDepth=stack.length;i+=2;continue;
      }
      if(symbol==="\\"||symbol==="{"||symbol==="}")addText(symbol);
      else if(symbol==="~")addText("\u00a0");
      else if(symbol==="-")addText("\u00ad");
      i+=2;continue;
    }
    if(c==="\r"||c==="\n"){i++;continue}
    if(pendingSkip>0){pendingSkip--;i++;continue}
    addText(c);i++;
  }
  flushPara();
  if(!out.length)throw new Error("RTF sem texto legível (tabelas e imagens não são lidas).");
  var chapters=[{title:baseName(file.name),html:out.join("")}];
  return{title:baseName(file.name),author:"",format:"RTF",kind:"chapters",
    chapters:chapters,text:chaptersText(chapters),
    note:"Tabelas, imagens e objetos do RTF não aparecem."};
}
/* ----- ODT ----- */
function parseOdt(file,bytes){
  return zipEntries(bytes).then(function(zip){
    return Promise.all([
      zipFileBytes(zip,"content.xml"),
      zipFileBytes(zip,"meta.xml"),
      zipFileBytes(zip,"styles.xml")
    ]).then(function(res){
      if(!res[0])throw new Error("ODT sem content.xml — arquivo inválido.");
      var doc=xmlDoc(decodeTextBytes(res[0]));
      var title=baseName(file.name),author="";
      if(res[1]){
        var meta=xmlDoc(decodeTextBytes(res[1]));
        title=xmlText(meta,"title")||title;
        author=xmlText(meta,"initial-creator")||xmlText(meta,"creator");
      }
      var styleMap={};
      [doc,res[2]?xmlDoc(decodeTextBytes(res[2])):null].forEach(function(d){
        if(!d)return;
        Array.prototype.forEach.call(d.getElementsByTagNameNS("*","style"),function(st){
          var name=st.getAttributeNS("urn:oasis:names:tc:opendocument:xmlns:style:1.0","name")||
            st.getAttribute("style:name");
          var props=st.getElementsByTagNameNS("*","text-properties")[0];
          if(!name||!props)return;
          var fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0";
          styleMap[name]={
            bold:props.getAttributeNS(fo,"font-weight")==="bold",
            italic:props.getAttributeNS(fo,"font-style")==="italic"
          };
        });
      });
      var imageUrls={},jobs=[];
      Object.keys(zip.files).forEach(function(path){
        if(/^Pictures\//.test(path)&&!zip.files[path].dir){
          jobs.push(zipFileBytes(zip,path).then(function(b){
            if(b)imageUrls[path]=readerBlobUrl(b,imageMime(path));
          }));
        }
      });
      return Promise.all(jobs).then(function(){
        function imageTag(node){
    var ihref=node.getAttributeNS("http://www.w3.org/1999/xlink","href")||
      node.getAttribute("href")||"";
    var src=binaries[ihref.replace(/^#/,"")];
    return src?'<img src="'+src+'" alt="Imagem do livro">':"";
  }
  function inline(node){
          var out="";
          Array.prototype.forEach.call(node.childNodes,function(child){
            if(child.nodeType===3){out+=esc(child.textContent);return}
            if(child.nodeType!==1)return;
            var name=child.localName;
            if(name==="span"){
              var styleName=child.getAttributeNS(
                "urn:oasis:names:tc:opendocument:xmlns:text:1.0","style-name")||
                child.getAttribute("text:style-name");
              var st=styleMap[styleName]||{};
              var inner=inline(child);
              if(st.bold)inner="<strong>"+inner+"</strong>";
              if(st.italic)inner="<em>"+inner+"</em>";
              out+=inner;
            }
            else if(name==="a"){
              var href=child.getAttributeNS("http://www.w3.org/1999/xlink","href")||"";
              out+=/^https?:/i.test(href)
                ?'<a href="'+escAttr(href)+'" target="_blank" rel="noopener noreferrer">'+inline(child)+"</a>"
                :inline(child);
            }
            else if(name==="s")out+=" ";
            else if(name==="tab")out+="\t";
            else if(name==="line-break")out+="<br>";
            else if(name==="frame"||name==="image"){
              var img=child.localName==="image"?child:
                child.getElementsByTagNameNS("*","image")[0];
              var ihref=img?img.getAttributeNS("http://www.w3.org/1999/xlink","href"):"";
              if(ihref&&imageUrls[ihref])
                out+='<img src="'+imageUrls[ihref]+'" alt="Imagem do documento">';
            }
            else out+=inline(child);
          });
          return out;
        }
        function block(node){
          var out="";
          Array.prototype.forEach.call(node.childNodes,function(child){
            if(child.nodeType!==1)return;
            var name=child.localName;
            if(name==="h"){
              var level=parseInt(child.getAttributeNS(
                "urn:oasis:names:tc:opendocument:xmlns:text:1.0","outline-level")||"1",10);
              var tag="h"+Math.max(1,Math.min(3,level));
              out+="<"+tag+">"+inline(child)+"</"+tag+">";
            }
            else if(name==="p")out+="<p>"+inline(child)+"</p>";
            else if(name==="list"){
              out+="<ul>";
              Array.prototype.forEach.call(child.childNodes,function(item){
                if(item.nodeType===1&&item.localName==="list-item")
                  out+="<li>"+block(item)+"</li>";
              });
              out+="</ul>";
            }
            else if(name==="table"){
              out+="<table>";
              Array.prototype.forEach.call(child.getElementsByTagNameNS("*","table-row"),function(tr){
                out+="<tr>";
                Array.prototype.forEach.call(tr.childNodes,function(td){
                  if(td.nodeType===1&&td.localName==="table-cell")
                    out+="<td>"+block(td)+"</td>";
                });
                out+="</tr>";
              });
              out+="</table>";
            }
            else if(name==="section"||name==="text")out+=block(child);
          });
          return out;
        }
        var textEl=doc.getElementsByTagNameNS("*","text")[0];
        if(!textEl)throw new Error("ODT sem corpo de texto.");
        /* capítulos por título de nível 1 */
        var chapters=[],current={title:title,html:""};
        Array.prototype.forEach.call(textEl.childNodes,function(child){
          if(child.nodeType!==1)return;
          var isH1=child.localName==="h"&&
            (child.getAttributeNS("urn:oasis:names:tc:opendocument:xmlns:text:1.0",
              "outline-level")||"1")==="1";
          if(isH1&&current.html.trim()){
            chapters.push(current);
            current={title:(child.textContent||"").trim()||title,html:""};
          }else if(isH1){
            current.title=(child.textContent||"").trim()||current.title;
          }
          var holder=document.createElement("div");
          holder.appendChild(child.cloneNode(true));
          current.html+=block(holder);
        });
        if(current.html.trim()||!chapters.length)chapters.push(current);
        return{title:title,author:author,format:"ODT",kind:"chapters",
          chapters:chapters,text:chaptersText(chapters)};
      });
    });
  });
}
/* ----- PAGES -----
   Formato novo (2013+): o conteúdo de verdade fica em Index/*.iwa —
   protobuf comprimido com Snappy (IWA). Lemos o corpo direto daí
   (TP.DocumentArchive campo 4 → TSWP.StorageArchive campo 3), com
   estilos de parágrafo/caractere, caixas de texto, notas e imagens
   de Data/. A prévia (QuickLook) vira só reserva, e o formato antigo
   (index.xml / index.xml.gz) continua lido. */
function snappyDecompressRaw(input){
  var pos=0,expected=0,shift=0;
  while(pos<input.length){
    var b=input[pos++];
    expected+=(b&0x7F)*Math.pow(2,shift);shift+=7;
    if(!(b&0x80))break;
  }
  var out=new Uint8Array(expected),outPos=0;
  while(pos<input.length){
    var tag=input[pos++],kind=tag&3;
    if(kind===0){
      var len=tag>>2;
      if(len>=60){
        var extra=len-59;len=0;
        for(var i=0;i<extra;i++)len+=input[pos++]*Math.pow(256,i);
      }
      len+=1;
      if(pos+len>input.length||outPos+len>expected)
        throw new Error("Snappy inválido no IWA.");
      out.set(input.subarray(pos,pos+len),outPos);
      pos+=len;outPos+=len;
    }else{
      var copyLen,offset;
      if(kind===1){copyLen=((tag>>2)&7)+4;offset=((tag&0xE0)<<3)|input[pos++]}
      else if(kind===2){copyLen=(tag>>2)+1;offset=input[pos]|(input[pos+1]<<8);pos+=2}
      else{copyLen=(tag>>2)+1;
        offset=(input[pos]|(input[pos+1]<<8)|(input[pos+2]<<16)|(input[pos+3]<<24))>>>0;pos+=4}
      if(!offset||offset>outPos||outPos+copyLen>expected)
        throw new Error("Snappy inválido no IWA.");
      for(var k=0;k<copyLen;k++){out[outPos]=out[outPos-offset];outPos++}
    }
  }
  if(outPos!==expected)throw new Error("Snappy incompleto no IWA.");
  return out;
}
function iwaDecompress(bytes){
  if(!bytes.length)return new Uint8Array(0);
  if(bytes[0]!==0)
    throw new Error("Componente IWA em codec não suportado (LZFSE).");
  var chunks=[],total=0,pos=0;
  while(pos+4<=bytes.length){
    var len=bytes[pos+1]|(bytes[pos+2]<<8)|(bytes[pos+3]<<16);
    pos+=4;
    var plain=snappyDecompressRaw(bytes.subarray(pos,pos+len));
    chunks.push(plain);total+=plain.length;pos+=len;
  }
  var out=new Uint8Array(total),at=0;
  chunks.forEach(function(c){out.set(c,at);at+=c.length});
  return out;
}
function protoReadVarint(bytes,pos){
  var result=0,shift=0;
  while(pos<bytes.length&&shift<63){
    var b=bytes[pos++];
    result+=(b&0x7F)*Math.pow(2,shift);shift+=7;
    if(!(b&0x80))return{value:result,pos:pos};
  }
  throw new Error("Protobuf inválido (varint).");
}
function protoFields(bytes){
  var fields=[],pos=0;
  while(pos<bytes.length){
    var key;
    try{key=protoReadVarint(bytes,pos)}catch(e){break}
    pos=key.pos;
    var field=Math.floor(key.value/8),wire=key.value%8;
    if(!field)break;
    if(wire===0){
      var v;
      try{v=protoReadVarint(bytes,pos)}catch(e){break}
      pos=v.pos;
      fields.push({field:field,wire:wire,value:v.value});
    }else if(wire===2){
      var l;
      try{l=protoReadVarint(bytes,pos)}catch(e){break}
      pos=l.pos;
      if(pos+l.value>bytes.length)break;
      fields.push({field:field,wire:wire,bytes:bytes.subarray(pos,pos+l.value)});
      pos+=l.value;
    }else if(wire===1){pos+=8}
    else if(wire===5){pos+=4}
    else break;
  }
  return fields;
}
function protoField(fields,n){
  for(var i=0;i<fields.length;i++)if(fields[i].field===n)return fields[i];
  return null;
}
function protoRefId(bytes){
  if(!bytes)return 0;
  var f=protoField(protoFields(bytes),1);
  return f?f.value:0;
}
/* objetos IWA: id -> {type, payload} */
function iwaObjects(streams){
  var objects={};
  streams.forEach(function(stream){
    var bytes;
    try{bytes=iwaDecompress(stream)}catch(e){return}
    var pos=0;
    while(pos<bytes.length){
      var headerLen;
      try{var h=protoReadVarint(bytes,pos);headerLen=h.value;pos=h.pos}
      catch(e){break}
      if(!headerLen||pos+headerLen>bytes.length)break;
      var info=protoFields(bytes.subarray(pos,pos+headerLen));
      pos+=headerLen;
      var idField=protoField(info,1);
      var id=idField?idField.value:0;
      var infos=info.filter(function(f){return f.field===2&&f.bytes});
      var ok=true;
      infos.forEach(function(mi){
        var m=protoFields(mi.bytes);
        var typeF=protoField(m,1),lenF=protoField(m,3);
        var type=typeF?typeF.value:0,len=lenF?lenF.value:0;
        if(pos+len>bytes.length){ok=false;return}
        var payload=bytes.subarray(pos,pos+len);
        pos+=len;
        if(id&&type&&(!objects[id]||payload.length>objects[id].payload.length))
          objects[id]={type:type,payload:payload};
      });
      if(!ok)break;
    }
  });
  return objects;
}
function pagesStyleInfo(objects,id,depth){
  var info={name:"",bold:undefined,italic:undefined,underline:undefined};
  if(!id||depth>8||!objects[id])return info;
  var fields=protoFields(objects[id].payload);
  var superF=protoField(fields,1);
  if(superF&&superF.bytes){
    var sup=protoFields(superF.bytes);
    var nameF=protoField(sup,1);
    if(nameF&&nameF.bytes)info.name=decodeTextBytes(nameF.bytes);
    var parentF=protoField(sup,3);
    if(parentF&&parentF.bytes){
      var parent=pagesStyleInfo(objects,protoRefId(parentF.bytes),depth+1);
      if(!info.name)info.name=parent.name;
      info.bold=parent.bold;info.italic=parent.italic;info.underline=parent.underline;
    }
  }
  var charProps=protoField(fields,11);
  if(charProps&&charProps.bytes){
    var cp=protoFields(charProps.bytes);
    var b=protoField(cp,1),it=protoField(cp,2),un=protoField(cp,11);
    if(b)info.bold=!!b.value;
    if(it)info.italic=!!it.value;
    if(un)info.underline=!!un.value;
  }
  return info;
}
function pagesAttrEntries(fields,tableField){
  var table=protoField(fields,tableField);
  if(!table||!table.bytes)return[];
  return protoFields(table.bytes)
    .filter(function(f){return f.field===1&&f.bytes})
    .map(function(f){
      var e=protoFields(f.bytes);
      var idx=protoField(e,1),obj=protoField(e,2);
      return{index:idx?idx.value:0,ref:obj&&obj.bytes?protoRefId(obj.bytes):0};
    })
    .sort(function(a,b){return a.index-b.index});
}
function pagesCleanText(s){
  return String(s||"").replace(/[\uFFFC\u000E]/g,"")
    .replace(/\u000C/g,"\n").replace(/\u000B/g,"\n")
    .replace(/[\u0000-\u0008\u000F-\u001F\u007F]/g,"");
}
/* um StorageArchive → {kind, text, paragraphs:[{text,styleName,html}]} */
function pagesParseStorage(objects,obj){
  var fields=protoFields(obj.payload);
  var kindF=protoField(fields,1);
  var kind=kindF?kindF.value:0;
  var text=fields.filter(function(f){return f.field===3&&f.bytes})
    .map(function(f){return decodeTextBytes(f.bytes)}).join("");
  if(!text)return{kind:kind,text:"",paragraphs:[]};
  var paraEntries=pagesAttrEntries(fields,5);
  var charEntries=pagesAttrEntries(fields,8);
  function paraStyleAt(start){
    var current=0;
    paraEntries.forEach(function(e){
      if(e.index<=start&&e.ref)current=e.ref; /* sem ref = mantém o anterior */
    });
    return current?pagesStyleInfo(objects,current,0).name:"";
  }
  function runHtml(start,end){
    var bounds=[start];
    charEntries.forEach(function(e){
      if(e.index>start&&e.index<end)bounds.push(e.index);
    });
    bounds.push(end);
    var html="";
    for(var i=0;i+1<bounds.length;i++){
      var s=bounds[i],e2=bounds[i+1];
      if(s>=e2)continue;
      var ref=0;
      charEntries.forEach(function(en){if(en.index<=s)ref=en.ref});
      var seg=pagesCleanText(text.slice(s,e2));
      if(!seg)continue;
      var out=esc(seg);
      if(ref){
        var st=pagesStyleInfo(objects,ref,0);
        if(st.bold)out="<strong>"+out+"</strong>";
        if(st.italic)out="<em>"+out+"</em>";
        if(st.underline)out="<u>"+out+"</u>";
      }
      html+=out;
    }
    return html;
  }
  var paragraphs=[],pos=0;
  text.split("\n").forEach(function(line){
    var start=pos,end=pos+line.length;
    pos=end+1;
    paragraphs.push({
      text:pagesCleanText(line),
      styleName:paraStyleAt(start),
      html:runHtml(start,end)
    });
  });
  return{kind:kind,text:pagesCleanText(text),paragraphs:paragraphs};
}
function pagesParagraphsHtml(paragraphs){
  var html="",listOpen=false;
  function closeList(){if(listOpen){html+="</ul>";listOpen=false}}
  paragraphs.forEach(function(p){
    if(!p.text.trim()&&!p.html.trim()){closeList();return}
    var name=p.styleName||"";
    var heading=/^(heading|t[íi]tulo|title|subtitle|subt[íi]tulo)\s*([1-6])?/i.exec(name);
    var isList=/list|bullet|numbered|lista|marcador/i.test(name);
    if(isList&&!heading){
      if(!listOpen){html+="<ul>";listOpen=true}
      html+="<li>"+p.html+"</li>";
      return;
    }
    closeList();
    if(heading){
      var level=heading[2]?parseInt(heading[2],10):1;
      if(/subtitle|subt/i.test(name))level=Math.max(level,2);
      level=Math.max(1,Math.min(3,level));
      html+="<h"+level+">"+p.html+"</h"+level+">";
    }else if(/quote|cita[çc][ãa]o|block/i.test(name)){
      html+="<blockquote>"+p.html+"</blockquote>";
    }else{
      html+="<p>"+p.html+"</p>";
    }
  });
  closeList();
  return html;
}
function pagesInternalBook(file,zip,names){
  function norm(n){
    var i=n.indexOf("Index/");
    return i>=0?n.slice(i):n;
  }
  var iwaNames=names.filter(function(n){return /\.iwa$/i.test(n)});
  var indexZipName=names.filter(function(n){
    return /(^|\/)Index\.zip$/i.test(n);
  })[0];
  var collect=iwaNames.length
    ?Promise.all(iwaNames.map(function(n){return zipFileBytes(zip,n)}))
    :(indexZipName
      ?zipFileBytes(zip,indexZipName).then(function(innerBytes){
          return zipEntries(innerBytes).then(function(inner){
            var innerNames=Object.keys(inner.files)
              .filter(function(n){return !inner.files[n].dir&&/\.iwa$/i.test(n)});
            return Promise.all(innerNames.map(function(n){
              return zipFileBytes(inner,n);
            }));
          });
        })
      :Promise.resolve([]));
  return collect.then(function(streams){
    streams=streams.filter(Boolean);
    if(!streams.length)return null;
    var objects=iwaObjects(streams);
    var bodyObj=null;
    Object.keys(objects).forEach(function(id){
      if(objects[id].type===10000){
        var f4=protoField(protoFields(objects[id].payload),4);
        if(f4&&f4.bytes){
          var ref=protoRefId(f4.bytes);
          if(objects[ref])bodyObj=objects[ref];
        }
      }
    });
    var storages=Object.keys(objects)
      .filter(function(id){return objects[id].type===2001})
      .map(function(id){return pagesParseStorage(objects,objects[id])})
      .filter(function(s){return s.text.trim()});
    if(!bodyObj){
      var bodies=storages.filter(function(s){return s.kind===0});
      bodies.sort(function(a,b){return b.text.length-a.text.length});
      var bodyStorage=bodies[0]||storages.slice()
        .sort(function(a,b){return b.text.length-a.text.length})[0];
      if(!bodyStorage)return null;
      return finishPagesBook(file,zip,names,bodyStorage,storages);
    }
    var body=pagesParseStorage(objects,bodyObj);
    if(!body.text.trim()&&storages.length){
      body=storages.slice().sort(function(a,b){
        return b.text.length-a.text.length;
      })[0];
    }
    if(!body.text.trim())return null;
    return finishPagesBook(file,zip,names,body,storages);
  });
}
function finishPagesBook(file,zip,names,body,storages){
  /* capítulos por Título 1, quando houver mais de um */
  var chapters=[],current=null;
  body.paragraphs.forEach(function(p){
    var isH1=/^(heading|t[íi]tulo|title)\s*1?\s*$/i.test(p.styleName||"")&&p.text.trim();
    if(isH1&&(current&&current.paragraphs.some(function(q){return q.text.trim()}))){
      chapters.push(current);
      current={title:p.text.trim().slice(0,90),paragraphs:[p]};
    }else{
      if(!current)current={title:isH1?p.text.trim().slice(0,90):baseName(file.name),
        paragraphs:[]};
      current.paragraphs.push(p);
    }
  });
  if(current)chapters.push(current);
  chapters=chapters.filter(function(c){
    return c.paragraphs.some(function(p){return p.text.trim()});
  }).map(function(c){
    return{title:c.title,html:pagesParagraphsHtml(c.paragraphs)};
  });
  if(!chapters.length)
    chapters=[{title:baseName(file.name),html:pagesParagraphsHtml(body.paragraphs)}];
  var textParts=[body.text.trim()];
  /* caixas de texto, notas, cabeçalhos/rodapés, células */
  var kindLabels={1:"Cabeçalhos e rodapés",2:"Notas de rodapé/fim",
    3:"Caixas de texto",4:"Notas",5:"Células de tabela",7:"Sumário"};
  var extras={};
  storages.forEach(function(s){
    if(s===body||s.text.trim()===body.text.trim())return;
    var label=kindLabels[s.kind];
    if(!label)return;
    if(!extras[label])extras[label]=[];
    if(extras[label].some(function(x){return x.text.trim()===s.text.trim()}))return;
    extras[label].push(s);
  });
  Object.keys(extras).forEach(function(label){
    var html=extras[label].map(function(s){
      return pagesParagraphsHtml(s.paragraphs);
    }).join("<hr>");
    chapters.push({title:label,html:"<h2>"+esc(label)+"</h2>"+html});
    textParts.push(label+"\n"+extras[label].map(function(s){
      return s.text.trim();
    }).join("\n\n"));
  });
  var imageNames=names.filter(function(n){
    return /(^|\/)Data\//.test(n)&&/\.(jpe?g|png|gif|webp)$/i.test(n);
  });
  var imageJob=imageNames.length
    ?Promise.all(imageNames.slice(0,60).map(function(n){
        return zipFileBytes(zip,n).then(function(b){
          return b?{name:n,url:readerBlobUrl(b,imageMime(n))}:null;
        });
      })).then(function(imgs){
        imgs=imgs.filter(Boolean);
        if(imgs.length)
          chapters.push({title:"Imagens do documento",
            html:"<h2>Imagens do documento</h2>"+imgs.map(function(im){
              return '<img class="reader-page-img" src="'+im.url+
                '" alt="Imagem do documento Pages">';
            }).join("")});
      })
    :Promise.resolve();
  return imageJob.then(function(){
    var firstHeading=body.paragraphs.filter(function(p){
      return /^(heading|t[íi]tulo|title)/i.test(p.styleName||"")&&p.text.trim();
    })[0];
    return{title:firstHeading?firstHeading.text.trim().slice(0,90):baseName(file.name),
      author:"",format:"PAGES",kind:"chapters",chapters:chapters,
      text:textParts.join("\n\n").replace(/\n{3,}/g,"\n\n").trim(),
      note:"Texto lido do conteúdo interno do arquivo (IWA), não só da prévia."};
  });
}
function parsePages(file,bytes){
  return zipEntries(bytes).catch(function(){
    throw new Error("Este .pages não é um pacote legível aqui. No Pages, exporte para PDF e solte o PDF.");
  }).then(function(zip){
    var names=Object.keys(zip.files).filter(function(n){return!zip.files[n].dir});
    if(names.some(function(n){return /\.(iwph|iwpv2)$/i.test(n)}))
      throw new Error("Este Pages está protegido por senha e não abre aqui. "+
        "Remova a senha no Pages (Arquivo → Definir senha) ou exporte para PDF.");
    return pagesInternalBook(file,zip,names).catch(function(){return null})
    .then(function(internal){
      if(internal)return internal;
      return parsePagesFallback(file,zip,names);
    });
  });
}
var pakoLibPromise=null;
function loadPakoLib(){
  if(pakoLibPromise)return pakoLibPromise;
  pakoLibPromise=new Promise(function(resolve,reject){
    if(typeof pako!=="undefined"&&pako.ungzip){resolve(pako);return}
    var script=document.createElement("script");
    script.src="https://cdnjs.cloudflare.com/ajax/libs/pako/2.1.0/pako.min.js";
    script.onload=function(){
      if(typeof pako!=="undefined"&&pako.ungzip)resolve(pako);
      else reject(new Error("Não consegui descompactar o PAGES antigo neste navegador. Exporte para PDF no Pages."));
    };
    script.onerror=function(){
      pakoLibPromise=null;
      reject(new Error("Não consegui baixar o descompactador do PAGES antigo. Confira a internet ou exporte para PDF no Pages."));
    };
    document.head.appendChild(script);
  });
  return pakoLibPromise;
}
function parsePagesFallback(file,zip,names){
    var previewPdf=names.filter(function(n){return /quicklook\/preview\.pdf$/i.test(n)})[0]||
      names.filter(function(n){return /\.pdf$/i.test(n)})[0];
    if(previewPdf){
      return zipFileBytes(zip,previewPdf).then(function(pdfBytes){
        return loadPdf(pdfBytes.slice(0)).then(function(pdf){
          var chain=Promise.resolve(),chapters=[],texts=[];
          for(var n=1;n<=pdf.numPages;n++)(function(pageNum){
            chain=chain.then(function(){
              return pdf.getPage(pageNum).then(function(page){
                return Promise.all([
                  renderPageCanvas(page,900),
                  page.getTextContent().catch(function(){return{items:[]}})
                ]).then(function(res){
                  texts.push(res[1].items.map(function(it){return it.str}).join(" "));
                  return canvasBlob(res[0],"image/jpeg",0.85);
                }).then(function(blob){
                  return blob.arrayBuffer();
                }).then(function(buf){
                  var url=readerBlobUrl(new Uint8Array(buf),"image/jpeg");
                  chapters.push({title:"Página "+pageNum,
                    html:'<img class="reader-page-img" src="'+url+'" alt="Página '+pageNum+' do Pages">'});
                });
              });
            });
          })(n);
          return chain.then(function(){
            return{title:baseName(file.name),author:"",format:"PAGES",kind:"pages",
              chapters:chapters,text:texts.join("\n\n").trim(),
              note:"Conteúdo interno não legível neste arquivo; lido pela prévia em PDF gravada nele."};
          });
        });
      });
    }
    var indexXml=names.filter(function(n){return /(^|\/)index\.xml(\.gz)?$/i.test(n)})[0];
    if(indexXml){
      return zipFileBytes(zip,indexXml).then(function(xmlBytes){
        var rawPromise;
        if(/\.gz$/i.test(indexXml)){
          if(typeof DecompressionStream!=="undefined"){
            rawPromise=new Response(new Blob([xmlBytes]).stream()
                .pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
                .then(function(buf){return decodeTextBytes(new Uint8Array(buf))});
          }else{
            /* navegador antigo sem DecompressionStream: baixa o pako
               (mesmo esquema do motor DjVu) em vez de mostrar lixo */
            rawPromise=loadPakoLib().then(function(pako){
              return decodeTextBytes(pako.ungzip(xmlBytes));
            });
          }
        }else rawPromise=Promise.resolve(decodeTextBytes(xmlBytes));
        return rawPromise.then(function(raw){
          var paragraphs=[];
          try{
            var doc=xmlDoc(raw);
            Array.prototype.forEach.call(doc.getElementsByTagNameNS("*","p"),
              function(p){
                var t=(p.textContent||"").replace(/\s+/g," ").trim();
                if(t)paragraphs.push(t);
              });
          }catch(e){/* cai para o texto corrido abaixo */}
          var text=paragraphs.length?paragraphs.join("\n\n")
            :raw.replace(/<[^>]+>/g,"\n").replace(/\n{2,}/g,"\n\n").trim();
          var ctrl=(text.match(/[\u0000-\u0008\u000E-\u001F]/g)||[]).length;
          if(!text||ctrl>Math.max(8,text.length/20))
            throw new Error("PAGES sem conteúdo nem prévia legível. Exporte para PDF no Pages.");
          var chapters=[{title:baseName(file.name),
            html:text.split(/\n{2,}/).map(function(p){return"<p>"+esc(p)+"</p>"}).join("")}];
          return{title:baseName(file.name),author:"",format:"PAGES",kind:"chapters",
            chapters:chapters,text:text,note:"Texto extraído do formato antigo do Pages."};
        });
      });
    }
    var previewImg=names.filter(function(n){
      return /quicklook\/(preview|thumbnail)\.(jpe?g|png)$/i.test(n);
    })[0]||names.filter(function(n){return /(^|\/)preview[^\/]*\.(jpe?g|png)$/i.test(n)})[0]||
      names.filter(function(n){return /\.(jpe?g|png)$/i.test(n)})[0];
    if(previewImg){
      return zipFileBytes(zip,previewImg).then(function(imgBytes){
        var url=readerBlobUrl(imgBytes,imageMime(previewImg));
        return{title:baseName(file.name),author:"",format:"PAGES",kind:"pages",
          chapters:[{title:"Prévia",html:'<img class="reader-page-img" src="'+url+'" alt="Prévia do Pages">'}],
          text:"",note:"Só a imagem de prévia (primeira página) estava legível neste arquivo."};
      });
    }
    throw new Error("Não consegui ler o conteúdo deste .pages. "+
      "Abra no Pages e exporte para PDF, depois solte o PDF aqui.");
}
/* ----- quadrinhos: CBZ / CBT / CBR / CB7 ----- */
function comicBook(file,format,images){
  var imgs=images.filter(function(im){
    return /\.(jpe?g|png|gif|webp|bmp)$/i.test(im.name);
  }).sort(function(a,b){return naturalCompare(a.name,b.name)});
  if(!imgs.length)
    throw new Error("Não achei páginas-imagem (JPG/PNG) dentro deste "+format+".");
  var chapters=imgs.map(function(im,i){
    var url=readerBlobUrl(im.bytes,imageMime(im.name));
    return{title:"Página "+(i+1)+" · "+im.name.split("/").pop(),
      html:'<img class="reader-page-img" src="'+url+'" alt="Página '+(i+1)+' dos quadrinhos">'};
  });
  return{title:baseName(file.name),author:"",format:format,kind:"pages",
    chapters:chapters,text:""};
}
function parseComicZip(file,bytes){
  return zipEntries(bytes).then(function(zip){
    var names=Object.keys(zip.files).filter(function(n){return!zip.files[n].dir});
    var chain=Promise.resolve(),images=[];
    names.forEach(function(name){
      chain=chain.then(function(){
        return zipFileBytes(zip,name).then(function(b){
          if(b)images.push({name:name,bytes:b});
        });
      });
    });
    return chain.then(function(){return comicBook(file,"CBZ",images)});
  });
}
function parseComicTar(file,bytes){
  var images=[],offset=0,longName=null;
  function readString(start,len){
    var end=start;
    while(end<start+len&&bytes[end]!==0)end++;
    return decodeTextBytes(bytes.slice(start,end));
  }
  while(offset+512<=bytes.length){
    var header=bytes.slice(offset,offset+512);
    if(header.every(function(b){return b===0}))break;
    var name=readString(offset,100);
    var prefix=readString(offset+345,155);
    if(prefix)name=prefix+"/"+name;
    var sizeText=readString(offset+124,12).trim();
    var size=parseInt(sizeText,8)||0;
    var type=String.fromCharCode(bytes[offset+156]||48);
    var dataStart=offset+512;
    var data=bytes.slice(dataStart,dataStart+size);
    if(type==="L"){longName=decodeTextBytes(data).replace(/\0.*$/,"")}
    else if(type==="x"){
      var pax=decodeTextBytes(data);
      var m=/path=([^\n]+)/.exec(pax);
      if(m)longName=m[1];
    }else if(type==="0"||type==="\0"||type===""){
      images.push({name:longName||name,bytes:data});
      longName=null;
    }
    offset=dataStart+Math.ceil(size/512)*512;
  }
  return comicBook(file,"CBT",images);
}
var sevenZipPromise=null;
function loadSevenZip(){
  if(sevenZipPromise)return sevenZipPromise;
  sevenZipPromise=new Promise(function(resolve,reject){
    if(typeof SevenZip!=="undefined"){resolve(SevenZip);return}
    var script=document.createElement("script");
    script.src="https://cdn.jsdelivr.net/npm/7z-wasm@1.2.0/7zz.umd.js";
    script.onload=function(){
      if(typeof SevenZip!=="undefined")resolve(SevenZip);
      else reject(new Error("O motor de descompactação (7-Zip) não carregou."));
    };
    script.onerror=function(){
      reject(new Error("Não consegui baixar o motor de descompactação (7-Zip) "+
        "para abrir CBR/CB7. Confira a internet e tente de novo."));
    };
    document.head.appendChild(script);
  });
  return sevenZipPromise;
}
function parseComic7z(file,bytes,ext){
  setToolStatus("Descompactando "+ext.toUpperCase()+" com o 7-Zip no navegador…");
  return loadSevenZip().then(function(SevenZipFactory){
    var log=[];
    return SevenZipFactory({
      locateFile:function(path){
        return "https://cdn.jsdelivr.net/npm/7z-wasm@1.2.0/"+path;
      },
      print:function(){},
      printErr:function(t){log.push(t)}
    }).then(function(sz){
      var archive="/livro."+ext;
      sz.FS.writeFile(archive,bytes);
      try{sz.FS.mkdir("/out")}catch(e){}
      try{
        sz.callMain(["x","-y","-p-","-o/out",archive]);
      }catch(e){/* 7z sai com código de erro via exceção */}
      var images=[];
      (function walk(dir){
        var entries;
        try{entries=sz.FS.readdir(dir)}catch(e){return}
        entries.forEach(function(name){
          if(name==="."||name==="..")return;
          var path=dir+"/"+name;
          var stat;
          try{stat=sz.FS.stat(path)}catch(e){return}
          if(sz.FS.isDir(stat.mode))walk(path);
          else{
            try{images.push({name:path.replace(/^\/out\//,""),
              bytes:sz.FS.readFile(path)})}catch(e){}
          }
        });
      })("/out");
      if(!images.length)
        throw new Error("Não consegui descompactar este "+ext.toUpperCase()+
          " (arquivo com senha, corrompido ou formato interno não suportado).");
      return comicBook(file,ext.toUpperCase(),images);
    });
  });
}
/* ----- MOBI / AZW3 ----- */
function palmdocDecompress(data){
  var out=[];
  var i=0;
  while(i<data.length){
    var c=data[i++];
    if(c>=1&&c<=8){
      for(var j=0;j<c&&i<data.length;j++)out.push(data[i++]);
    }else if(c<0x80){
      out.push(c);
    }else if(c<0xC0){
      if(i>=data.length)break;
      var next=data[i++];
      var distance=((c<<8)|next)>>3&0x7FF;
      var length=(next&0x07)+3;
      var start=out.length-distance;
      if(distance===0||start<0)throw new Error("MOBI corrompido (compressão PalmDOC inválida).");
      for(var k=0;k<length;k++)out.push(out[start+k]);
    }else{
      out.push(0x20);out.push(c^0x80);
    }
  }
  return new Uint8Array(out);
}
function mobiTrailingSize(record,extraFlags){
  function variableWidth(end){
    var result=0,bitpos=0,pos=end-1;
    while(pos>=0&&bitpos<28){
      var v=record[pos];
      result|=(v&0x7F)<<bitpos;
      bitpos+=7;pos--;
      if(v&0x80)break;
    }
    return result;
  }
  var num=0,test=extraFlags>>1;
  while(test){
    if(test&1)num+=variableWidth(record.length-num);
    test>>=1;
  }
  if(extraFlags&1)num+=(record[record.length-num-1]&0x03)+1;
  return Math.min(num,record.length);
}
function parseMobi(file,bytes,ext){
  var format=(ext==="mobi"||ext==="prc")?"MOBI":"AZW3";
  /* KFX (Kindle atual): contêiner Ion "CONT", marcador Ion binário ou
     pacote zip — formato fechado da Amazon, quase sempre com DRM.
     Não é MOBI/AZW3 e não abre aqui; dizer isso em vez de "inválido". */
  var isKfx=ext==="kfx"||ext==="azw8"||
    (bytes.length>=4&&bytes[0]===0x43&&bytes[1]===0x4F&&bytes[2]===0x4E&&bytes[3]===0x54)||
    (bytes.length>=4&&bytes[0]===0xE0&&bytes[1]===0x01&&bytes[2]===0x00&&bytes[3]===0xEA);
  if(isKfx)
    throw new Error("Este livro está em KFX, o formato atual do Kindle — "+
      "fechado e quase sempre com DRM da Amazon, então não abre neste leitor "+
      "e DRM não é removido aqui. Leia no Kindle/app da Amazon, ou use uma "+
      "cópia sem DRM em EPUB/AZW3, se a loja/editora oferecer.");
  function u16(o){return (bytes[o]<<8)|bytes[o+1]}
  function u32(o){return ((bytes[o]<<24)|(bytes[o+1]<<16)|(bytes[o+2]<<8)|bytes[o+3])>>>0}
  function ascii(o,len){
    return Array.prototype.map.call(bytes.slice(o,o+len),function(b){
      return String.fromCharCode(b);
    }).join("");
  }
  if(bytes.length<78||ascii(60,8)!=="BOOKMOBI")
    throw new Error("Este arquivo não é um "+format+" válido (cabeçalho BOOKMOBI não encontrado).");
  var numRecords=u16(76);
  var offsets=[];
  for(var i=0;i<numRecords;i++)offsets.push(u32(78+i*8));
  function record(n){
    if(n<0||n>=numRecords)return new Uint8Array(0);
    var start=offsets[n];
    var end=n+1<numRecords?offsets[n+1]:bytes.length;
    return bytes.slice(start,end);
  }
  var rec0=record(0);
  function r16(o){return (rec0[o]<<8)|rec0[o+1]}
  function r32(o){return ((rec0[o]<<24)|(rec0[o+1]<<16)|(rec0[o+2]<<8)|rec0[o+3])>>>0}
  var compression=r16(0),textLength=r32(4),textRecords=r16(8),encryption=r16(12);
  if(encryption!==0)
    throw new Error(format+" com DRM/criptografia não abre neste leitor — "+
      "DRM não é removido aqui. Livro comprado na Amazon fica preso ao "+
      "Kindle/app da Amazon; para ler aqui, use uma cópia sem DRM.");
  if(compression===17480)
    throw new Error(format+" com compressão Huff/CDIC não é decodificado neste leitor. "+
      "Converta para EPUB (ex.: no Calibre, sem DRM) e solte o EPUB.");
  if(compression!==1&&compression!==2)
    throw new Error(format+" com compressão desconhecida ("+compression+").");
  var mobiAt=16;
  if(ascii(offsets[0]+mobiAt,4)!=="MOBI")
    throw new Error(format+" sem cabeçalho MOBI interno.");
  var headerLen=r32(mobiAt+4);
  var encoding=r32(mobiAt+12);
  var version=r32(mobiAt+20);
  var firstImage=r32(mobiAt+92);
  var exthFlags=r32(mobiAt+112);
  var extraFlags=headerLen>226?r16(242):0; /* 0xF2 no registro 0 */
  var fullNameOffset=r32(mobiAt+68),fullNameLength=r32(mobiAt+72);
  var title="";
  if(fullNameOffset&&fullNameLength&&fullNameOffset+fullNameLength<=rec0.length)
    title=decodeTextBytes(rec0.slice(fullNameOffset,fullNameOffset+fullNameLength)).trim();
  var author="";
  if(exthFlags&0x40){
    var exthAt=mobiAt+headerLen;
    if(ascii(offsets[0]+exthAt,4)==="EXTH"){
      var exthLen=r32(exthAt+4),exthCount=r32(exthAt+8),pos=exthAt+12;
      for(var e=0;e<exthCount&&pos+8<=exthAt+exthLen;e++){
        var type=r32(pos),len=r32(pos+4);
        if(len<8)break;
        var value=decodeTextBytes(rec0.slice(pos+8,pos+len)).trim();
        if(type===100&&!author)author=value;
        if(type===503&&value)title=value;
        pos+=len;
      }
    }
  }
  if(!title)title=baseName(file.name);
  var parts=[],total=0;
  for(var r=1;r<=textRecords;r++){
    var rec=record(r);
    var cut=extraFlags?mobiTrailingSize(rec,extraFlags):0;
    var chunk=rec.slice(0,rec.length-cut);
    var plain=compression===2?palmdocDecompress(chunk):chunk;
    parts.push(plain);total+=plain.length;
  }
  var textBytes=new Uint8Array(Math.min(total,textLength||total));
  var at=0;
  parts.forEach(function(p){
    var take=Math.min(p.length,textBytes.length-at);
    if(take>0){textBytes.set(p.slice(0,take),at);at+=take}
  });
  var html=encoding===65001
    ?new TextDecoder("utf-8").decode(textBytes)
    :new TextDecoder("windows-1252").decode(textBytes);
  /* imagens: registros a partir de firstImage */
  var imageUrls={};
  if(firstImage>0&&firstImage<numRecords){
    for(var im=firstImage;im<numRecords;im++){
      var imgBytes=record(im);
      if(imgBytes.length<4)continue;
      var isJpeg=imgBytes[0]===0xFF&&imgBytes[1]===0xD8;
      var isPng=imgBytes[0]===0x89&&imgBytes[1]===0x50;
      var isGif=ascii(offsets[im],3)==="GIF";
      if(isJpeg||isPng||isGif)
        imageUrls[im-firstImage+1]=readerBlobUrl(imgBytes,
          isPng?"image/png":isGif?"image/gif":"image/jpeg");
    }
  }
  html=html.replace(/<img([^>]*)>/gi,function(tag,attrs){
    var rec=/recindex\s*=\s*"?(\d+)"?/i.exec(attrs);
    var embed=/kindle:embed:([0-9A-Za-z]+)/i.exec(attrs);
    var url=null;
    if(rec)url=imageUrls[parseInt(rec[1],10)];
    else if(embed){
      var idx=parseInt(embed[1],32);
      url=imageUrls[idx]||imageUrls[idx+1]||imageUrls[idx-1];
    }
    if(!url)return tag;
    /* só a URL gerada aqui entra: nenhum atributo vindo do livro
       (onerror etc.) é reaproveitado */
    return '<img src="'+url+'" alt="Imagem do livro">';
  });
  var chunks;
  if(/<mbp:pagebreak|<pagebreak/i.test(html))
    chunks=html.split(/<mbp:pagebreak[^>]*>|<pagebreak[^>]*>/i);
  else if((html.match(/<\?xml/gi)||[]).length>1)
    chunks=html.split(/(?=<\?xml)/i);
  else chunks=[html];
  chunks=chunks.filter(function(c){return htmlToText(c).length>0||/<img/i.test(c)});
  if(!chunks.length)throw new Error(format+" sem texto legível.");
  var chapters=chunks.map(function(chunk,i){
    var parsed=new DOMParser().parseFromString(chunk,"text/html");
    var heading=parsed.querySelector("h1,h2");
    var chapterTitle=heading?(heading.textContent||"").replace(/\s+/g," ").trim():"";
    return{title:chapterTitle||("Capítulo "+(i+1)),
      html:sanitizeReaderHtml(chunk,{})};
  });
  return{title:title,author:author,format:format+(version>=8?" (KF8)":""),
    kind:"chapters",chapters:chapters,text:chaptersText(chapters),
    note:"Layout do Kindle simplificado para leitura."};
}
/* ----- DjVu -----
   A imagem da página (JB2/IW44) e o texto comprimido (TXTz) são
   decodificados no navegador pela biblioteca DjVu.js (baixada na
   primeira vez, como o motor do CBR/CB7). Cada página só decodifica
   quando é aberta, para livro grande não travar nem estourar a
   memória. Se o motor não baixar, cai para a leitura antiga
   (dados + texto sem compressão). */
var djvuLibPromise=null;
function loadDjvuLib(){
  if(djvuLibPromise)return djvuLibPromise;
  djvuLibPromise=new Promise(function(resolve,reject){
    if(typeof DjVu!=="undefined"&&DjVu.Document){resolve(DjVu);return}
    var script=document.createElement("script");
    script.src="https://djvu.js.org/assets/dist/djvu.js";
    /* versão conferida (0.5.4) travada por integridade: se o arquivo
       mudar no servidor, o navegador recusa e cai para a leitura antiga */
    script.integrity="sha384-2L4uchU1kPKhHq+pfHZRZC4Aa0iSaT8GV8fX1oUuvmIJJaBguw2+zwG1sheMRee4";
    script.crossOrigin="anonymous";
    script.onload=function(){
      if(typeof DjVu!=="undefined"&&DjVu.Document)resolve(DjVu);
      else reject(new Error("O motor DjVu não carregou."));
    };
    script.onerror=function(){
      djvuLibPromise=null;
      reject(new Error("Não consegui baixar o motor DjVu (DjVu.js). "+
        "Confira a internet e tente de novo."));
    };
    document.head.appendChild(script);
  });
  return djvuLibPromise;
}
function djvuPageImageUrl(imageData){
  var canvas=document.createElement("canvas");
  canvas.width=imageData.width;canvas.height=imageData.height;
  var ctx=canvas.getContext("2d");
  var data=imageData.data instanceof Uint8ClampedArray
    ?imageData.data:new Uint8ClampedArray(imageData.data);
  ctx.putImageData(new ImageData(data,imageData.width,imageData.height),0,0);
  var maxW=1800;
  if(canvas.width>maxW){
    var scaled=document.createElement("canvas");
    scaled.width=maxW;
    scaled.height=Math.round(canvas.height*maxW/canvas.width);
    var sctx=scaled.getContext("2d");
    sctx.fillStyle="#fff";sctx.fillRect(0,0,scaled.width,scaled.height);
    sctx.drawImage(canvas,0,0,scaled.width,scaled.height);
    canvas=scaled;
  }
  return canvasBlob(canvas,"image/jpeg",0.92).then(function(blob){
    return blob.arrayBuffer();
  }).then(function(buf){
    return readerBlobUrl(new Uint8Array(buf),"image/jpeg");
  });
}
function parseDjvu(file,bytes){
  if(bytes.length<16||
     String.fromCharCode.apply(null,bytes.slice(0,4))!=="AT&T")
    return Promise.reject(new Error(
      "Este arquivo não é um DjVu válido (cabeçalho AT&TFORM não encontrado)."));
  setToolStatus("Abrindo DjVu e decodificando a primeira página…");
  return loadDjvuLib().catch(function(loadErr){
    /* sem internet/motor: leitura antiga, declarada */
    var legacy=parseDjvuLegacy(file,bytes);
    legacy.note="Motor DjVu não baixou ("+
      ((loadErr&&loadErr.message)||"erro")+") — mostrando só dados e texto sem compressão.";
    return legacy;
  }).then(function(DjVuLib){
    if(!DjVuLib||!DjVuLib.Document)return DjVuLib; /* já é o livro reserva */
    var doc=new DjVuLib.Document(bytes.buffer.slice(
      bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
    if(doc.isBundled&&!doc.isBundled())
      throw new Error("Este DjVu é indireto: as páginas ficam em arquivos "+
        "separados que não vieram junto. Junte tudo num arquivo só "+
        "(DjVuLibre/Calibre) ou solte o PDF convertido.");
    var total=doc.getPagesQuantity();
    if(!total)throw new Error("DjVu sem páginas legíveis.");
    var queue=Promise.resolve();
    function enqueue(fn){
      var run=queue.then(fn,fn);
      queue=run.then(function(){},function(){});
      return run;
    }
    function cleanDjvuText(t){
      return String(t||"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g," ");
    }
    function pageText(n){
      return enqueue(function(){
        return doc.getPage(n).then(function(page){
          try{return cleanDjvuText(page.getText())}catch(e){return""}
        });
      });
    }
    var chapters=[];
    for(var n=1;n<=total;n++)(function(pageNum){
      chapters.push({title:"Página "+pageNum,html:null,load:function(){
        return enqueue(function(){
          return doc.getPage(pageNum).then(function(page){
            var text="";
            try{text=cleanDjvuText(page.getText())}catch(e){}
            var imageData=page.getImageData();
            return djvuPageImageUrl(imageData).then(function(url){
              var html='<img class="reader-page-img" src="'+url+
                '" alt="Página '+pageNum+' do DjVu">';
              if(text.trim())
                html+="<h3>Texto da página</h3>"+text.trim()
                  .split(/\n{2,}/).map(function(par){
                    return "<p>"+esc(par).replace(/\n/g,"<br>")+"</p>";
                  }).join("");
              return html;
            });
          });
        });
      }});
    })(n);
    return{title:baseName(file.name),author:"",format:"DjVu",kind:"pages",
      chapters:chapters,text:"",
      getText:function(){
        var parts=[],chain=Promise.resolve();
        for(var i=1;i<=total;i++)(function(pageNum){
          chain=chain.then(function(){
            setToolStatus("Lendo o texto da página "+pageNum+" de "+total+"…");
            setToolProgress(pageNum/total);
            return pageText(pageNum).then(function(t){
              parts.push(t.trim());
            });
          });
        })(i);
        return chain.then(function(){
          setToolProgress(null);
          return parts.join("\n\n").trim();
        });
      },
      note:"Imagem da página decodificada no navegador (DjVu.js); "+
        "cada página abre ao navegar."};
  }).catch(function(err){
    if(err&&/indireto|sem páginas|não é um DjVu/.test(err.message))throw err;
    throw new Error("Não consegui decodificar este DjVu — o arquivo pode "+
      "estar corrompido ou usar um recurso que o motor não cobre. "+
      "Tente abrir no visualizador DjVu/Calibre ou converter para PDF e "+
      "soltar o PDF aqui. ("+((err&&err.message)||"erro")+")");
  });
}
function parseDjvuLegacy(file,bytes){
  function ascii(o,len){
    return Array.prototype.map.call(bytes.slice(o,o+len),function(b){
      return String.fromCharCode(b);
    }).join("");
  }
  function u32(o){return ((bytes[o]<<24)|(bytes[o+1]<<16)|(bytes[o+2]<<8)|bytes[o+3])>>>0}
  if(bytes.length<16||ascii(0,4)!=="AT&T"||ascii(4,4)!=="FORM")
    throw new Error("Este arquivo não é um DjVu válido (cabeçalho AT&TFORM não encontrado).");
  var pages=[],formType=ascii(12,4);
  function walkForm(start,end){
    var page={width:0,height:0,dpi:0,text:"",hasCompressedText:false};
    var i=start;
    while(i+8<=end){
      var cid=ascii(i,4),size=u32(i+4);
      var dataStart=i+8,dataEnd=Math.min(end,dataStart+size);
      if(cid==="FORM"){
        var type=ascii(dataStart,4);
        if(type==="DJVU")walkForm(dataStart+4,dataEnd);
      }else if(cid==="INFO"&&size>=8){
        page.width=(bytes[dataStart]<<8)|bytes[dataStart+1];
        page.height=(bytes[dataStart+2]<<8)|bytes[dataStart+3];
        page.dpi=bytes[dataStart+6]|(bytes[dataStart+7]<<8);
      }else if(cid==="TXT "&&size>=3){
        var textLen=(bytes[dataStart]<<16)|(bytes[dataStart+1]<<8)|bytes[dataStart+2];
        var textBytes=bytes.slice(dataStart+3,
          Math.min(dataEnd,dataStart+3+textLen));
        page.text=decodeTextBytes(textBytes).trim();
      }else if(cid==="TXTz"){
        page.hasCompressedText=true;
      }
      i=dataStart+size+(size%2);
    }
    if(page.width||page.text||page.hasCompressedText)pages.push(page);
  }
  walkForm(16,bytes.length);
  var indirect=!pages.length;
  if(indirect)pages.push({width:0,height:0,dpi:0,text:"",hasCompressedText:false});
  var withText=pages.filter(function(p){return p.text});
  var infoHtml="<h2>"+esc(baseName(file.name))+"</h2>"+
    "<p><strong>Formato:</strong> DjVu ("+esc(formType)+") · <strong>Páginas:</strong> "+
    (indirect?"não achei páginas neste arquivo (DjVu indireto, com páginas em arquivos separados, ou arquivo corrompido)"
      :String(pages.length))+"</p>"+
    "<p>Sem o motor DjVu (precisa baixar na primeira vez), este leitor mostra "+
    "só os dados do documento e a camada de texto sem compressão. Com internet, "+
    "solte o arquivo de novo que a imagem de cada página é decodificada aqui.</p>";
  var chapters=[{title:"Sobre este DjVu",html:infoHtml}];
  pages.forEach(function(p,i){
    if(p.text)
      chapters.push({title:"Texto da página "+(i+1),
        html:p.text.split(/\n{2,}/).map(function(par){
          return "<p>"+esc(par).replace(/\n/g,"<br>")+"</p>";
        }).join("")});
  });
  return{title:baseName(file.name),author:"",format:"DjVu",kind:"chapters",
    chapters:chapters,
    text:withText.map(function(p){return p.text}).join("\n\n"),
    note:"Imagem da página não decodificada sem o motor DjVu."};
}

/* ---------- formatação de texto e referências ---------- */
var fmtRefs=[]; /* referências estruturadas {type,authors,year,title,source,...} */
var FMT_PRESETS={
  apa7:{font:"Times New Roman",size:"12",spacing:"2",margins:"apa",align:"left",pageNum:"top-right",indent:true},
  abnt:{font:"Times New Roman",size:"12",spacing:"1.5",margins:"abnt",align:"justify",pageNum:"top-right",indent:true},
  vancouver:{font:"Times New Roman",size:"12",spacing:"2",margins:"apa",align:"left",pageNum:"bottom-center",indent:false},
  chicago:{font:"Times New Roman",size:"12",spacing:"2",margins:"apa",align:"left",pageNum:"top-right",indent:true},
  mla:{font:"Times New Roman",size:"12",spacing:"2",margins:"apa",align:"left",pageNum:"top-right",indent:true}
};
function fmtManual(){return $("fmtManual").value}
function fmtStyle(){
  var m=fmtManual();
  return m==="revista"?$("fmtJournalBase").value:m;
}
function fmtApplyPreset(){
  var type=$("fmtType").value,manual=fmtManual();
  $("fmtJournalBox").hidden=manual!=="revista";
  var preset=FMT_PRESETS[fmtStyle()]||FMT_PRESETS.apa7;
  var p={font:preset.font,size:preset.size,spacing:preset.spacing,margins:preset.margins,
    align:preset.align,pageNum:preset.pageNum,indent:preset.indent};
  if(type==="resumo"){p.spacing="1";p.size="12"}
  if(type==="relatorio"&&manual==="apa7")p.spacing="1.15";
  if((type==="tcc"||type==="dissertacao")&&manual==="apa7"){
    /* dissertação em APA mantém a página APA; capa simples */
  }
  $("fmtFont").value=p.font;$("fmtSize").value=p.size;$("fmtSpacing").value=p.spacing;
  $("fmtMargins").value=p.margins;$("fmtAlign").value=p.align;$("fmtPageNum").value=p.pageNum;
  $("fmtIndent").checked=p.indent;
  fmtRender();
}
function fmtMarginsCm(){
  var v=$("fmtMargins").value;
  if(v==="abnt")return{top:3,left:3,bottom:2,right:2};
  if(v==="estreita")return{top:1.9,left:1.9,bottom:1.9,right:1.9};
  if(v==="larga")return{top:3.2,left:3.2,bottom:3.2,right:3.2};
  return{top:2.54,left:2.54,bottom:2.54,right:2.54};
}
function parseBodyBlocks(text){
  var blocks=[],lines=String(text||"").split(/\r?\n/),para=[],list=[];
  function flushPara(){if(para.length){blocks.push({kind:"p",text:para.join(" ")});para=[]}}
  function flushList(){if(list.length){blocks.push({kind:"list",items:list});list=[]}}
  lines.forEach(function(line){
    var t=line.trim();
    if(!t){flushPara();flushList();return}
    var h=t.match(/^(#{1,3})\s+(.*)$/);
    if(h){flushPara();flushList();blocks.push({kind:"h"+h[1].length,text:h[2]});return}
    if(/^>\s?/.test(t)){flushPara();flushList();blocks.push({kind:"quote",text:t.replace(/^>\s?/,"")});return}
    var li=t.match(/^[-*]\s+(.*)$/);
    if(li){flushPara();list.push(li[1]);return}
    flushList();para.push(t);
  });
  flushPara();flushList();
  return blocks;
}
function inlineHtml(t){
  return esc(t).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<em>$2</em>");
}
function inlinePlain(t){return t.replace(/\*\*([^*]+)\*\*/g,"$1").replace(/\*([^*\n]+)\*/g,"$1")}
/* ----- referências ----- */
function parseAuthors(str){
  return String(str||"").split(";").map(function(a){return a.trim()}).filter(Boolean).map(function(a){
    var parts=a.split(",");
    if(parts.length>=2)return{family:parts[0].trim(),initials:parts.slice(1).join(",").trim()};
    var words=a.split(/\s+/);
    return{family:words[words.length-1],given:words.slice(0,-1).join(" "),
      initials:words.slice(0,-1).map(function(w){return w[0]+"."}).join(" ")};
  });
}
function sentenceCase(t){
  t=String(t||"").trim();
  if(!t)return t;
  var lower=t.charAt(0).toUpperCase()+t.slice(1);
  return lower.replace(/:\s*([A-ZÀ-Ú])/g,function(m,c){return": "+c.toUpperCase()});
}
function titleCase(t){
  return String(t||"").replace(/[A-Za-zÀ-ÿ]+/g,function(w){
    if(w.length>1&&w===w.toUpperCase())return w;
    return /^(de|da|do|das|dos|e|em|a|o|the|of|and|in|on|for)$/i.test(w)?w.toLowerCase():
      w.charAt(0).toUpperCase()+w.slice(1);
  }).replace(/^./,function(c){return c.toUpperCase()});
}
function doiLink(doi){
  doi=String(doi||"").trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i,"").replace(/^doi:\s*/i,"");
  if(!doi)return"";
  return /^https?:\/\//i.test(doi)?doi:"https://doi.org/"+doi;
}
function formatStructuredRef(ref,style,index){
  var authors=parseAuthors(ref.authors);
  var year=ref.year||"s.d.",title=(ref.title||"").trim(),source=(ref.source||"").trim();
  var vol=ref.volume||"",issue=ref.issue||"",pages=ref.pages||"",link=doiLink(ref.doi);
  var out="";
  if(style==="apa7"){
    var aParts=authors.map(function(a){return a.family+", "+a.initials});
    var aList=aParts.length>1
      ?aParts.slice(0,-1).join(", ")+", & "+aParts[aParts.length-1]
      :(aParts[0]||"");
    if(ref.type==="article")
      out=aList+" ("+year+"). "+sentenceCase(title)+". *"+titleCase(source)+"*"+
        (vol?", *"+vol+"*":"")+(issue?"("+issue+")":"")+(pages?", "+pages:"")+"."+(link?" "+link:"");
    else if(ref.type==="book")
      out=aList+" ("+year+"). *"+sentenceCase(title)+"*."+(ref.publisher?" "+ref.publisher+".":"")+(link?" "+link:"");
    else if(ref.type==="chapter")
      out=aList+" ("+year+"). "+sentenceCase(title)+". Em "+(ref.editors||"")+
        (ref.editors?" (Org.), ":"")+"*"+sentenceCase(source)+"*"+(pages?" (pp. "+pages+")":"")+"."+
        (ref.publisher?" "+ref.publisher+".":"")+(link?" "+link:"");
    else
      out=aList+" ("+year+"). *"+sentenceCase(title)+"*."+(source?" "+source+".":"")+(link?" "+link:"");
  }else if(style==="abnt"){
    var aAbnt=authors.map(function(a,i){
      return i===0?a.family.toUpperCase()+", "+a.initials:a.family+", "+a.initials;
    }).join("; ");
    if(ref.type==="article")
      out=aAbnt+". "+title+". *"+source+"*"+(vol?", v. "+vol:"")+(issue?", n. "+issue:"")+
        (pages?", p. "+pages:"")+", "+year+"."+(link?" DOI: "+link.replace("https://doi.org/","")+".":"");
    else if(ref.type==="book")
      out=aAbnt+". *"+title+"*."+(ref.publisher?" "+ref.publisher+",":"")+" "+year+"."+(link?" "+link:"");
    else if(ref.type==="chapter")
      out=aAbnt+". "+title+". In: "+(ref.editors?ref.editors.toUpperCase()+" (org.). ":"")+
        "*"+source+"*."+(ref.publisher?" "+ref.publisher+",":"")+" "+year+(pages?", p. "+pages:"")+".";
    else
      out=aAbnt+". *"+title+"*."+(source?" "+source+",":"")+" "+year+"."+(link?" Disponível em: "+link+".":"");
  }else if(style==="vancouver"){
    var aVan=authors.map(function(a){
      return a.family+" "+String(a.initials||"").replace(/\./g,"").replace(/\s+/g,"");
    }).join(", ");
    var num=(index+1)+". ";
    if(ref.type==="article")
      out=num+aVan+". "+sentenceCase(title)+". "+source+". "+year+
        (vol?";"+vol:"")+(issue?"("+issue+")":"")+(pages?":"+pages:"")+"."+
        (ref.doi?" doi:"+String(ref.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i,""):"");
    else if(ref.type==="book")
      out=num+aVan+". "+sentenceCase(title)+"."+(ref.publisher?" "+ref.publisher+";":"")+" "+year+".";
    else if(ref.type==="chapter")
      out=num+aVan+". "+sentenceCase(title)+". Em: "+(ref.editors||"")+", organizador. "+
        source+"."+(ref.publisher?" "+ref.publisher+";":"")+" "+year+(pages?". p. "+pages:"")+".";
    else
      out=num+aVan+". "+sentenceCase(title)+" [internet]."+(source?" "+source+";":"")+" "+year+"."+
        (link?" Disponível em: "+link:"");
  }else if(style==="chicago"){
    var aChi=authors.map(function(a,i){
      return i===0?a.family+", "+(a.given||a.initials):(a.given||a.initials)+" "+a.family;
    }).join(", ").replace(/, ([^,]*)$/,", e $1");
    if(authors.length===1)aChi=authors[0].family+", "+(authors[0].given||authors[0].initials);
    if(ref.type==="article")
      out=aChi+". "+year+". “"+titleCase(title)+".” *"+titleCase(source)+"*"+
        (vol?" "+vol:"")+(issue?" ("+issue+")":"")+(pages?": "+pages:"")+"."+(link?" "+link+".":"");
    else if(ref.type==="book")
      out=aChi+". "+year+". *"+titleCase(title)+"*."+(ref.publisher?" "+ref.publisher+".":"");
    else if(ref.type==="chapter")
      out=aChi+". "+year+". “"+titleCase(title)+".” Em *"+titleCase(source)+"*"+
        (ref.editors?", organizado por "+ref.editors:"")+(pages?", "+pages:"")+"."+
        (ref.publisher?" "+ref.publisher+".":"");
    else
      out=aChi+". "+year+". “"+titleCase(title)+".”"+(source?" "+source+".":"")+(link?" "+link+".":"");
  }else{ /* mla */
    var aMla=authors.map(function(a,i){
      return i===0?a.family+", "+(a.given||a.initials):(a.given||a.initials)+" "+a.family;
    }).join(", ").replace(/, ([^,]*)$/,", e $1");
    if(authors.length===1)aMla=authors[0].family+", "+(authors[0].given||authors[0].initials);
    if(authors.length>2)aMla=authors[0].family+", "+(authors[0].given||authors[0].initials)+", et al.";
    if(ref.type==="article")
      out=aMla+". “"+titleCase(title)+".” *"+titleCase(source)+"*"+
        (vol?", vol. "+vol:"")+(issue?", no. "+issue:"")+", "+year+(pages?", pp. "+pages:"")+"."+
        (link?" "+link+".":"");
    else if(ref.type==="book")
      out=aMla+". *"+titleCase(title)+"*."+(ref.publisher?" "+ref.publisher+",":"")+" "+year+".";
    else if(ref.type==="chapter")
      out=aMla+". “"+titleCase(title)+".” *"+titleCase(source)+"*"+
        (ref.editors?", editado por "+ref.editors:"")+(ref.publisher?", "+ref.publisher:"")+
        ", "+year+(pages?", pp. "+pages:"")+".";
    else
      out=aMla+". “"+titleCase(title)+".”"+(source?" *"+source+"*,":"")+" "+year+"."+(link?" "+link+".":"");
  }
  out=out.replace(/\s+/g," ").replace(/\.\./g,".").trim();
  if(ref.unverified)out+=" [referência não verificada — conferir]";
  return out;
}
function transformRawRef(raw,style,index){
  var r=raw.trim();
  if(style==="vancouver"&&!/^\d+[.)]\s/.test(r))r=(index+1)+". "+r;
  if(style==="abnt"){
    r=r.replace(/^([^,.;]+),/,function(m,surname){return surname.toUpperCase()+","});
  }
  r=r.replace(/\bdoi:\s*(10\.\S+)/i,"https://doi.org/$1");
  return r;
}
function fmtReferences(){
  var style=fmtStyle();
  var structured=fmtRefs.map(function(ref,i){return formatStructuredRef(ref,style,i)});
  var raw=$("fmtRefsRaw").value.split(/\n\s*\n|\r?\n/).map(function(s){return s.trim()}).filter(Boolean);
  var rawFormatted=raw.map(function(r,i){return transformRawRef(r,style,structured.length+i)});
  var all=structured.concat(rawFormatted);
  if(style!=="vancouver"){
    all=all.slice().sort(function(a,b){
      return a.replace(/^\d+[.)]\s*/,"").localeCompare(b.replace(/^\d+[.)]\s*/,""),"pt-BR");
    });
  }
  return all;
}
function fmtHeadingLabel(level,text,number){
  return number?number+" "+text:text;
}
function fmtDocument(){
  var blocks=parseBodyBlocks($("fmtBody").value);
  var counters=[0,0,0];
  if($("fmtNumberHeadings").checked){
    blocks.forEach(function(b){
      if(b.kind==="h1"){counters[0]++;counters[1]=0;counters[2]=0;b.number=String(counters[0])}
      if(b.kind==="h2"){counters[1]++;counters[2]=0;b.number=counters[0]+"."+counters[1]}
      if(b.kind==="h3"){counters[2]++;b.number=counters[0]+"."+counters[1]+"."+counters[2]}
    });
  }
  return{
    type:$("fmtType").value,manual:fmtManual(),style:fmtStyle(),
    title:$("fmtTitle").value.trim(),
    authors:$("fmtAuthors").value.split(/\r?\n/).map(function(s){return s.trim()}).filter(Boolean),
    institution:$("fmtInstitution").value.trim(),
    abstract:$("fmtAbstract").value.trim(),
    keywords:$("fmtKeywords").value.trim(),
    blocks:blocks,refs:fmtReferences()
  };
}
function fmtRender(){
  var sheet=$("fmtPreview");
  if(!sheet)return;
  var doc=fmtDocument();
  var font=$("fmtFont").value,size=parseInt($("fmtSize").value,10);
  var spacing=parseFloat($("fmtSpacing").value);
  var align=$("fmtAlign").value,indent=$("fmtIndent").checked;
  var margins=fmtMarginsCm();
  sheet.style.fontFamily='"'+font+'",serif';
  sheet.style.fontSize=(size*1.08)+"px";
  sheet.style.lineHeight=String(spacing*1.18);
  sheet.style.padding=(margins.top/29.7*100)+"% "+(margins.right/21*100)+"% "+
    (margins.bottom/29.7*100)+"% "+(margins.left/21*100)+"%";
  var hasContent=doc.title||doc.blocks.length||doc.refs.length||doc.abstract;
  if(!hasContent){
    sheet.innerHTML='<div class="fmt-empty">Cole o texto ao lado e a página formatada aparece aqui.<br>'+
      'Padrão atual: '+esc($("fmtManual").selectedOptions[0].textContent)+' · '+
      esc($("fmtType").selectedOptions[0].textContent)+'.</div>';
    $("fmtStats").textContent="";
    return;
  }
  var html="";
  var pageNum=$("fmtPageNum").value;
  if(pageNum==="top-right")html+='<div class="fmt-pagenum">1</div>';
  if(doc.title)html+="<h1>"+inlineHtml(doc.title)+"</h1>";
  doc.authors.forEach(function(a){html+='<p class="fmt-authors">'+esc(a)+"</p>"});
  if(doc.institution)html+='<p class="fmt-inst">'+esc(doc.institution)+"</p>";
  var absLabel=doc.style==="abnt"?"RESUMO":doc.style==="mla"?"Resumo":"Resumo";
  if(doc.abstract){
    html+="<h2 style=\"text-align:center\">"+absLabel+"</h2>"+
      '<p style="text-align:'+align+'">'+inlineHtml(doc.abstract)+"</p>";
    if(doc.keywords)
      html+='<p><strong>'+(doc.style==="abnt"?"Palavras-chave:":"Palavras-chave:")+"</strong> "+
        esc(doc.keywords.replace(/,/g,doc.style==="abnt"?".":","))+(doc.style==="abnt"?".":"")+"</p>";
  }
  doc.blocks.forEach(function(b){
    if(b.kind==="h1")html+='<h2 style="text-align:'+(doc.style==="apa7"?"center":"left")+'">'+
      inlineHtml(fmtHeadingLabel(1,b.text,b.number))+"</h2>";
    else if(b.kind==="h2")html+="<h3>"+inlineHtml(fmtHeadingLabel(2,b.text,b.number))+"</h3>";
    else if(b.kind==="h3")html+="<h3><em>"+inlineHtml(fmtHeadingLabel(3,b.text,b.number))+"</em></h3>";
    else if(b.kind==="quote")html+="<blockquote>"+inlineHtml(b.text)+"</blockquote>";
    else if(b.kind==="list")html+="<ul>"+b.items.map(function(i){return"<li>"+inlineHtml(i)+"</li>"}).join("")+"</ul>";
    else html+='<p style="text-align:'+align+(indent?";text-indent:1.27cm":"")+'">'+inlineHtml(b.text)+"</p>";
  });
  if(doc.refs.length){
    var refLabel=doc.style==="abnt"?"REFERÊNCIAS":doc.style==="mla"?"Obras citadas":"Referências";
    html+='<h2 style="text-align:center">'+refLabel+"</h2>"+
      doc.refs.map(function(r){return'<p class="fmt-ref">'+inlineHtml(r)+"</p>"}).join("");
  }
  if(pageNum.indexOf("bottom")===0)
    html+='<div class="fmt-pagenum bottom" style="text-align:'+(pageNum==="bottom-right"?"right":"center")+'">1</div>';
  sheet.innerHTML=html;
  var words=($("fmtBody").value+" "+$("fmtAbstract").value).trim().split(/\s+/).filter(Boolean).length;
  var unverified=fmtRefs.filter(function(r){return r.unverified}).length;
  $("fmtStats").textContent=words.toLocaleString("pt-BR")+" palavras no texto · "+
    doc.refs.length+" referência(s) · "+$("fmtManual").selectedOptions[0].textContent+
    (unverified?" · ⚠ "+unverified+" referência(s) não verificada(s)":"");
}
function fmtPlainText(){
  var doc=fmtDocument(),out=[];
  if(doc.title)out.push(doc.title,"");
  doc.authors.forEach(function(a){out.push(a)});
  if(doc.institution)out.push(doc.institution);
  if(doc.abstract)out.push("","Resumo","",doc.abstract);
  if(doc.keywords)out.push("Palavras-chave: "+doc.keywords);
  doc.blocks.forEach(function(b){
    out.push("");
    if(b.kind.indexOf("h")===0)out.push(fmtHeadingLabel(1,inlinePlain(b.text),b.number));
    else if(b.kind==="list")b.items.forEach(function(i){out.push("- "+inlinePlain(i))});
    else out.push(inlinePlain(b.text));
  });
  if(doc.refs.length){
    out.push("","Referências","");
    doc.refs.forEach(function(r){out.push(inlinePlain(r),"")});
  }
  return out.join("\n");
}
function fmtMarkdown(){
  var doc=fmtDocument(),out=[];
  if(doc.title)out.push("# "+doc.title,"");
  doc.authors.forEach(function(a){out.push(a)});
  if(doc.institution)out.push(doc.institution);
  if(doc.abstract)out.push("","## Resumo","",doc.abstract);
  if(doc.keywords)out.push("","**Palavras-chave:** "+doc.keywords);
  doc.blocks.forEach(function(b){
    out.push("");
    if(b.kind==="h1")out.push("## "+fmtHeadingLabel(1,b.text,b.number));
    else if(b.kind==="h2")out.push("### "+fmtHeadingLabel(2,b.text,b.number));
    else if(b.kind==="h3")out.push("#### "+fmtHeadingLabel(3,b.text,b.number));
    else if(b.kind==="quote")out.push("> "+b.text);
    else if(b.kind==="list")b.items.forEach(function(i){out.push("- "+i)});
    else out.push(b.text);
  });
  if(doc.refs.length){
    out.push("","## Referências","");
    doc.refs.forEach(function(r){out.push(r,"")});
  }
  return out.join("\n")+"\n";
}
function xmlEsc(s){
  return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;");
}
function docxRuns(text,font,size,boldAll){
  var parts=String(text||"").split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g).filter(Boolean);
  return parts.map(function(part){
    var bold=boldAll||/^\*\*/.test(part),italic=/^\*[^*]/.test(part);
    var clean=part.replace(/^\*\*|\*\*$/g,"").replace(/^\*|\*$/g,"");
    return "<w:r><w:rPr><w:rFonts w:ascii=\""+xmlEsc(font)+"\" w:hAnsi=\""+xmlEsc(font)+"\"/>"+
      (bold?"<w:b/>":"")+(italic?"<w:i/>":"")+
      "<w:sz w:val=\""+(size*2)+"\"/><w:szCs w:val=\""+(size*2)+"\"/></w:rPr>"+
      "<w:t xml:space=\"preserve\">"+xmlEsc(clean)+"</w:t></w:r>";
  }).join("");
}
function docxPara(text,opts){
  opts=opts||{};
  var spacing=Math.round((opts.spacing||1.5)*240);
  var pPr="<w:pPr>"+
    (opts.align?"<w:jc w:val=\""+opts.align+"\"/>":"")+
    "<w:spacing w:line=\""+spacing+"\" w:lineRule=\"auto\""+
      (opts.before?" w:before=\""+opts.before+"\"":"")+
      (opts.after!==undefined?" w:after=\""+opts.after+"\"":"")+"/>" ;
  if(opts.firstLine)pPr+="<w:ind w:firstLine=\"720\"/>";
  if(opts.hanging)pPr+="<w:ind w:left=\"720\" w:hanging=\"720\"/>";
  if(opts.leftIndent)pPr+="<w:ind w:left=\""+opts.leftIndent+"\"/>";
  pPr+="</w:pPr>";
  return "<w:p>"+pPr+docxRuns(text,opts.font,opts.size,opts.bold)+"</w:p>";
}
function fmtExportDocx(){
  if(typeof JSZip==="undefined")throw new Error("A biblioteca de arquivos não carregou.");
  var doc=fmtDocument(),font=$("fmtFont").value,size=parseInt($("fmtSize").value,10);
  var spacing=parseFloat($("fmtSpacing").value);
  var align=$("fmtAlign").value==="justify"?"both":"left";
  var indent=$("fmtIndent").checked,margins=fmtMarginsCm();
  var paras=[];
  if(doc.title)paras.push(docxPara(doc.title,{font:font,size:size,bold:true,align:"center",spacing:spacing,after:240}));
  doc.authors.forEach(function(a){paras.push(docxPara(a,{font:font,size:size,align:"center",spacing:spacing,after:60}))});
  if(doc.institution)paras.push(docxPara(doc.institution,{font:font,size:size,align:"center",spacing:spacing,after:360}));
  if(doc.abstract){
    paras.push(docxPara(doc.style==="abnt"?"RESUMO":"Resumo",{font:font,size:size,bold:true,align:"center",spacing:spacing,before:240,after:120}));
    paras.push(docxPara(doc.abstract,{font:font,size:size,align:align,spacing:spacing,after:120}));
    if(doc.keywords)paras.push(docxPara("**Palavras-chave:** "+doc.keywords,{font:font,size:size,spacing:spacing,after:240}));
  }
  doc.blocks.forEach(function(b){
    if(b.kind==="h1")paras.push(docxPara(fmtHeadingLabel(1,b.text,b.number),
      {font:font,size:size,bold:true,align:doc.style==="apa7"?"center":"left",spacing:spacing,before:360,after:120}));
    else if(b.kind==="h2")paras.push(docxPara(fmtHeadingLabel(2,b.text,b.number),
      {font:font,size:size,bold:true,spacing:spacing,before:300,after:120}));
    else if(b.kind==="h3")paras.push(docxPara("*"+fmtHeadingLabel(3,b.text,b.number)+"*",
      {font:font,size:size,bold:true,spacing:spacing,before:240,after:120}));
    else if(b.kind==="quote")paras.push(docxPara(b.text,
      {font:font,size:Math.max(10,size-2),align:align,spacing:1,leftIndent:2268,after:160}));
    else if(b.kind==="list")b.items.forEach(function(i){
      paras.push(docxPara("•  "+i,{font:font,size:size,align:align,spacing:spacing,leftIndent:720,after:60}));
    });
    else paras.push(docxPara(b.text,{font:font,size:size,align:align,spacing:spacing,firstLine:indent,after:80}));
  });
  if(doc.refs.length){
    paras.push(docxPara(doc.style==="abnt"?"REFERÊNCIAS":doc.style==="mla"?"Obras citadas":"Referências",
      {font:font,size:size,bold:true,align:"center",spacing:spacing,before:480,after:240}));
    doc.refs.forEach(function(r){
      paras.push(docxPara(r,{font:font,size:size,align:"left",spacing:spacing,hanging:true,after:120}));
    });
  }
  function cmTwips(cm){return Math.round(cm*567)}
  var pageNum=$("fmtPageNum").value;
  var isTop=pageNum==="top-right";
  var footerRef=pageNum!=="none"
    ?"<w:"+(isTop?"header":"footer")+"Reference w:type=\"default\" r:id=\"rId10\"/>":"";
  var sectPr="<w:sectPr>"+footerRef+
    "<w:pgSz w:w=\"11906\" w:h=\"16838\"/>"+
    "<w:pgMar w:top=\""+cmTwips(margins.top)+"\" w:right=\""+cmTwips(margins.right)+
    "\" w:bottom=\""+cmTwips(margins.bottom)+"\" w:left=\""+cmTwips(margins.left)+
    "\" w:header=\"720\" w:footer=\"720\"/></w:sectPr>";
  var documentXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+
    "<w:document xmlns:w=\""+W_NS+"\" xmlns:r=\""+R_NS+"\"><w:body>"+
    paras.join("")+sectPr+"</w:body></w:document>";
  var zip=new JSZip();
  var overrides="<Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/>";
  if(pageNum!=="none"){
    var kind=isTop?"header":"footer",alignNum=pageNum==="bottom-center"?"center":"right";
    var partXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+
      "<w:"+(isTop?"hdr":"ftr")+" xmlns:w=\""+W_NS+"\">"+
      "<w:p><w:pPr><w:jc w:val=\""+alignNum+"\"/></w:pPr>"+
      "<w:r><w:rPr><w:rFonts w:ascii=\""+xmlEsc(font)+"\" w:hAnsi=\""+xmlEsc(font)+"\"/>"+
      "<w:sz w:val=\""+(size*2)+"\"/></w:rPr><w:fldChar w:fldCharType=\"begin\"/></w:r>"+
      "<w:r><w:instrText xml:space=\"preserve\"> PAGE </w:instrText></w:r>"+
      "<w:r><w:fldChar w:fldCharType=\"end\"/></w:r></w:p></w:"+(isTop?"hdr":"ftr")+">";
    zip.file("word/"+kind+"1.xml",partXml);
    overrides+="<Override PartName=\"/word/"+kind+"1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml."+kind+"+xml\"/>";
  }
  zip.file("[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+
    "<Types xmlns=\""+CT_NS+"\">"+
    "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"+
    "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"+overrides+"</Types>");
  zip.file("_rels/.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+
    "<Relationships xmlns=\""+REL_NS+"\">"+
    "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/>"+
    "</Relationships>");
  zip.file("word/_rels/document.xml.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+
    "<Relationships xmlns=\""+REL_NS+"\">"+
    (pageNum!=="none"
      ?"<Relationship Id=\"rId10\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/"+(isTop?"header":"footer")+"\" Target=\""+(isTop?"header":"footer")+"1.xml\"/>"
      :"")+"</Relationships>");
  zip.file("word/document.xml",documentXml);
  return zip.generateAsync({type:"blob",compression:"DEFLATE",compressionOptions:{level:9}});
}
function fmtExportPdf(){
  var doc=fmtDocument(),size=parseInt($("fmtSize").value,10);
  var spacing=parseFloat($("fmtSpacing").value),indent=$("fmtIndent").checked;
  var margins=fmtMarginsCm(),fontName=$("fmtFont").value;
  var pdfFont=/times|georgia/i.test(fontName)?PDFLib.StandardFonts.TimesRoman:
    /courier/i.test(fontName)?PDFLib.StandardFonts.Courier:PDFLib.StandardFonts.Helvetica;
  var pdfBold=/times|georgia/i.test(fontName)?PDFLib.StandardFonts.TimesRomanBold:
    /courier/i.test(fontName)?PDFLib.StandardFonts.CourierBold:PDFLib.StandardFonts.HelveticaBold;
  var pdfItalic=/times|georgia/i.test(fontName)?PDFLib.StandardFonts.TimesRomanItalic:
    /courier/i.test(fontName)?PDFLib.StandardFonts.CourierOblique:PDFLib.StandardFonts.HelveticaOblique;
  return PDFLib.PDFDocument.create().then(function(pdf){
    return Promise.all([pdf.embedFont(pdfFont),pdf.embedFont(pdfBold),pdf.embedFont(pdfItalic)])
    .then(function(fonts){
      var regular=fonts[0],bold=fonts[1];
      var W=595.28,H=841.89,cm=28.3465;
      var left=margins.left*cm,right=W-margins.right*cm;
      var top=H-margins.top*cm,bottom=margins.bottom*cm;
      var page=pdf.addPage([W,H]),y=top,pageCount=1;
      function newPage(){page=pdf.addPage([W,H]);y=top;pageCount++}
      function drawWrapped(text,opts){
        opts=opts||{};
        var f=opts.bold?bold:regular,sz=opts.size||size;
        var lineH=sz*(opts.spacing||spacing)*1.22;
        var x0=opts.x!==undefined?opts.x:left;
        var maxW=(opts.maxRight||right)-x0;
        var words=pdfSafeText(inlinePlain(text)).split(/\s+/).filter(Boolean);
        var line="",first=true;
        function emit(l){
          if(y-lineH<bottom)newPage();
          var lx=x0+(first&&opts.firstLine?36:0)+(opts.hanging&&!first?36:0);
          var tx=lx;
          if(opts.align==="center")tx=(W-f.widthOfTextAtSize(l,sz))/2;
          if(opts.align==="right")tx=right-f.widthOfTextAtSize(l,sz);
          page.drawText(l,{x:tx,y:y-sz,size:sz,font:f,color:PDFLib.rgb(0.08,0.07,0.06)});
          y-=lineH;first=false;
        }
        words.forEach(function(word){
          var trial=line?line+" "+word:word;
          var avail=maxW-(first&&opts.firstLine?36:0)-(opts.hanging&&!first?36:0);
          if(f.widthOfTextAtSize(trial,sz)>avail&&line){emit(line);line=word}
          else line=trial;
        });
        if(line)emit(line);
        y-=(opts.after||0);
      }
      if(doc.title)drawWrapped(doc.title,{bold:true,align:"center",after:14});
      doc.authors.forEach(function(a){drawWrapped(a,{align:"center",after:2})});
      if(doc.institution)drawWrapped(doc.institution,{align:"center",after:22});
      if(doc.abstract){
        drawWrapped(doc.style==="abnt"?"RESUMO":"Resumo",{bold:true,align:"center",after:8});
        drawWrapped(doc.abstract,{after:8});
        if(doc.keywords)drawWrapped("Palavras-chave: "+doc.keywords,{after:16});
      }
      doc.blocks.forEach(function(b){
        if(b.kind==="h1"){y-=10;drawWrapped(fmtHeadingLabel(1,b.text,b.number),
          {bold:true,align:doc.style==="apa7"?"center":"left",after:8})}
        else if(b.kind==="h2"||b.kind==="h3"){y-=8;drawWrapped(fmtHeadingLabel(2,b.text,b.number),{bold:true,after:6})}
        else if(b.kind==="quote")drawWrapped(b.text,{size:Math.max(10,size-2),spacing:1,x:left+113,after:10});
        else if(b.kind==="list")b.items.forEach(function(i){drawWrapped("•  "+i,{x:left+24,after:2})});
        else drawWrapped(b.text,{firstLine:indent,after:4});
      });
      if(doc.refs.length){
        y-=16;
        drawWrapped(doc.style==="abnt"?"REFERÊNCIAS":doc.style==="mla"?"Obras citadas":"Referências",
          {bold:true,align:"center",after:12});
        doc.refs.forEach(function(r){drawWrapped(r,{hanging:true,after:8})});
      }
      var pageNum=$("fmtPageNum").value;
      if(pageNum!=="none"){
        pdf.getPages().forEach(function(p,i){
          var label=String(i+1),w=regular.widthOfTextAtSize(label,size);
          var x=pageNum==="bottom-center"?(W-w)/2:right-w;
          var yy=pageNum==="top-right"?H-margins.top*cm+18:margins.bottom*cm-24;
          p.drawText(label,{x:x,y:yy,size:size,font:regular,color:PDFLib.rgb(0.08,0.07,0.06)});
        });
      }
      return pdf.save();
    });
  });
}
function fmtBaseName(){
  var t=$("fmtTitle").value.trim();
  return t?baseName(t):"texto-formatado";
}
function fmtStatusMsg(msg,isErr){
  var s=$("fmtStatus");s.textContent=msg||"";s.classList.toggle("err",!!isErr);
}
function renderRefList(){
  var ul=$("refList");ul.innerHTML="";
  fmtRefs.forEach(function(ref,i){
    var li=document.createElement("li");
    var label=formatStructuredRef(ref,fmtStyle(),i);
    var sourceNote=ref.sourceNote?(" · "+ref.sourceNote):"";
    li.innerHTML='<span class="fn"></span><span class="fs"></span>';
    li.querySelector(".fn").textContent=inlinePlain(label);
    li.querySelector(".fs").textContent=sourceNote.replace(/^ · /,"");
    var b=document.createElement("button");
    b.textContent="✕";b.title="Remover referência";
    b.setAttribute("aria-label","Remover referência "+(i+1));
    b.addEventListener("click",function(){fmtRefs.splice(i,1);renderRefList();fmtRender()});
    li.appendChild(b);
    ul.appendChild(li);
  });
}
/* ----- DOI: busca de metadados (Crossref / DataCite) ----- */
function extractDois(text){
  var found={},out=[];
  var re=/10\.\d{4,9}\/[^\s"'<>\]\)]+/gi,m;
  while((m=re.exec(String(text||"")))){
    var doi=m[0].replace(/[.,;]+$/,"");
    var key=doi.toLowerCase();
    if(!found[key]){found[key]=true;out.push(doi)}
  }
  return out;
}
function initialsOf(given){
  return String(given||"").split(/[\s-]+/).filter(Boolean)
    .map(function(w){return w[0].toUpperCase()+"."}).join(" ");
}
function crossrefToRef(item,doi){
  var authors=(item.author||[]).map(function(a){
    return (a.family||a.name||"")+", "+initialsOf(a.given);
  }).join("; ");
  var editors=(item.editor||[]).map(function(a){
    return (a.family||"")+", "+initialsOf(a.given);
  }).join("; ");
  var dateParts=(item.published&&item.published["date-parts"]&&item.published["date-parts"][0])||
    (item.issued&&item.issued["date-parts"]&&item.issued["date-parts"][0])||[];
  var type=item.type==="book-chapter"?"chapter":
    item.type==="book"||item.type==="monograph"?"book":
    item.type==="journal-article"?"article":"web";
  return{type:type,authors:authors,year:dateParts[0]?String(dateParts[0]):"",
    title:(item.title&&item.title[0])||"",
    source:(item["container-title"]&&item["container-title"][0])||"",
    editors:editors,publisher:item.publisher||"",
    volume:item.volume||"",issue:item.issue||"",pages:item.page||"",
    doi:doi,sourceNote:"metadados: Crossref, conferidos em "+new Date().toLocaleDateString("pt-BR"),
    unverified:false};
}
function dataciteToRef(data,doi){
  var a=data.attributes||{};
  var authors=(a.creators||[]).map(function(c){
    return (c.familyName||c.name||"")+", "+initialsOf(c.givenName);
  }).join("; ");
  return{type:"web",authors:authors,year:a.publicationYear?String(a.publicationYear):"",
    title:(a.titles&&a.titles[0]&&a.titles[0].title)||"",
    source:a.publisher||"",editors:"",publisher:a.publisher||"",
    volume:"",issue:"",pages:"",doi:doi,
    sourceNote:"metadados: DataCite, conferidos em "+new Date().toLocaleDateString("pt-BR"),
    unverified:false};
}
function fetchJsonTimeout(url,ms){
  return new Promise(function(resolve,reject){
    var timer=setTimeout(function(){reject(new Error("tempo esgotado"))},ms||12000);
    fetch(url,{headers:{"Accept":"application/json"}}).then(function(res){
      clearTimeout(timer);
      if(!res.ok)throw new Error("HTTP "+res.status);
      return res.json();
    }).then(resolve,reject);
  });
}
function lookupDoi(doi){
  var clean=doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i,"").replace(/^doi:\s*/i,"").trim();
  return fetchJsonTimeout("https://api.crossref.org/works/"+encodeURIComponent(clean))
    .then(function(data){return crossrefToRef(data.message,clean)})
    .catch(function(){
      return fetchJsonTimeout("https://api.datacite.org/dois/"+encodeURIComponent(clean))
        .then(function(data){return dataciteToRef(data.data,clean)});
    })
    .catch(function(){
      return{type:"article",authors:"",year:"",title:"",source:"",editors:"",publisher:"",
        volume:"",issue:"",pages:"",doi:clean,
        sourceNote:"não verificado: não consegui buscar os metadados deste DOI",
        unverified:true};
    });
}
function addDois(dois){
  if(!dois.length){
    fmtStatusMsg("Não achei nenhum DOI válido aí (formato 10.xxxx/…). Confira e tente de novo.",true);
    return Promise.resolve();
  }
  var existing={};
  fmtRefs.forEach(function(r){if(r.doi)existing[String(r.doi).toLowerCase()]=true});
  var fresh=dois.filter(function(d){return!existing[d.toLowerCase()]});
  if(!fresh.length){fmtStatusMsg("Esses DOIs já estão na lista de referências.");return Promise.resolve()}
  fmtStatusMsg("Buscando metadados de "+fresh.length+" DOI(s) no Crossref/DataCite…");
  var chain=Promise.resolve(),ok=0,fail=0;
  fresh.forEach(function(doi){
    chain=chain.then(function(){return lookupDoi(doi)}).then(function(ref){
      fmtRefs.push(ref);
      if(ref.unverified)fail++;else ok++;
      renderRefList();fmtRender();
    });
  });
  return chain.then(function(){
    fmtStatusMsg("Pronto: "+ok+" referência(s) formatada(s) a partir dos metadados (fonte indicada em cada uma)"+
      (fail?"; "+fail+" não verificada(s) — marcadas na lista e na exportação, complete os campos ou confira o DOI.":"")+
      " Confira autor, ano e título antes de enviar: metadado de editora também erra.",fail>0);
  });
}
function parseBibRis(text){
  var refs=[];
  var bibEntries=String(text).split(/@\w+\s*\{/).slice(1);
  bibEntries.forEach(function(entry){
    function field(name){
      var m=entry.match(new RegExp(name+"\\s*=\\s*[{\"]([^}\"]+)[}\"]","i"));
      return m?m[1].replace(/\s+/g," ").trim():"";
    }
    var authors=field("author").split(/\s+and\s+/i).map(function(a){
      a=a.trim();
      if(a.indexOf(",")>=0){
        var p=a.split(",");
        return p[0].trim()+", "+initialsOf(p.slice(1).join(" "));
      }
      var w=a.split(/\s+/);
      return w[w.length-1]+", "+initialsOf(w.slice(0,-1).join(" "));
    }).join("; ");
    if(field("title"))refs.push({type:field("journal")?"article":"book",authors:authors,
      year:field("year"),title:field("title"),source:field("journal")||field("booktitle"),
      editors:"",publisher:field("publisher"),volume:field("volume"),issue:field("number"),
      pages:field("pages").replace(/--/g,"–"),doi:field("doi"),
      sourceNote:"do arquivo .bib colado — não verificado em fonte externa",unverified:true});
  });
  if(refs.length)return refs;
  var risBlocks=String(text).split(/\nER\s*-/);
  risBlocks.forEach(function(block){
    function fields(tag){
      var out=[],re=new RegExp("^"+tag+"\\s*-\\s*(.+)$","gim"),m;
      while((m=re.exec(block)))out.push(m[1].trim());
      return out;
    }
    var title=fields("TI")[0]||fields("T1")[0]||"";
    if(!title)return;
    var authors=fields("AU").map(function(a){
      var p=a.split(",");
      return p.length>1?p[0].trim()+", "+initialsOf(p.slice(1).join(" ")):a;
    }).join("; ");
    var sp=fields("SP")[0]||"",ep=fields("EP")[0]||"";
    refs.push({type:fields("JO")[0]||fields("JF")[0]?"article":"book",authors:authors,
      year:(fields("PY")[0]||fields("Y1")[0]||"").slice(0,4),title:title,
      source:fields("JO")[0]||fields("JF")[0]||fields("T2")[0]||"",
      editors:"",publisher:fields("PB")[0]||"",volume:fields("VL")[0]||"",
      issue:fields("IS")[0]||"",pages:sp&&ep?sp+"–"+ep:sp,
      doi:fields("DO")[0]||"",
      sourceNote:"do arquivo .ris colado — não verificado em fonte externa",unverified:true});
  });
  return refs;
}
function handleRefFile(file){
  var isText=/\.(txt|md|markdown|bib|ris|csv)$/i.test(file.name);
  var getText=isText?file.text():extractAnyText(file);
  fmtStatusMsg("Lendo "+file.name+" e procurando DOIs/referências…");
  return getText.then(function(text){
    var dois=extractDois(text);
    var parsed=parseBibRis(text);
    if(parsed.length){
      var withDoi=parsed.filter(function(r){return r.doi});
      var withoutDoi=parsed.filter(function(r){return!r.doi});
      withoutDoi.forEach(function(r){fmtRefs.push(r)});
      renderRefList();fmtRender();
      if(withDoi.length)
        return addDois(withDoi.map(function(r){return r.doi})).then(function(){
          if(withoutDoi.length)
            fmtStatusMsg($("fmtStatus").textContent+" Mais "+withoutDoi.length+
              " referência(s) sem DOI entraram como estão no arquivo, marcadas não verificadas.");
        });
      fmtStatusMsg("Pronto: "+parsed.length+" referência(s) do arquivo formatada(s) no manual escolhido. "+
        "Sem DOI para conferir, estão marcadas como não verificadas.");
      return;
    }
    if(dois.length)return addDois(dois);
    fmtStatusMsg("Não achei DOI nem referência estruturada (.bib/.ris) neste arquivo. "+
      "Cole as referências na caixa de referências coladas, ou informe um DOI.",true);
  }).catch(function(err){
    fmtStatusMsg("Não consegui ler este arquivo: "+((err&&err.message)||err),true);
  });
}
function wireFormatacao(){
  if(!$("fmtPreview"))return;
  ["fmtType","fmtManual"].forEach(function(id){
    $(id).addEventListener("change",fmtApplyPreset);
  });
  $("fmtJournalBase").addEventListener("change",fmtApplyPreset);
  ["fmtFont","fmtSize","fmtSpacing","fmtMargins","fmtAlign","fmtPageNum","fmtIndent",
   "fmtNumberHeadings","fmtTitle","fmtAuthors","fmtInstitution","fmtAbstract",
   "fmtKeywords","fmtBody","fmtRefsRaw"].forEach(function(id){
    $(id).addEventListener("input",fmtRender);
    $(id).addEventListener("change",fmtRender);
  });
  $("fmtSample").addEventListener("click",function(){
    $("fmtTitle").value="Sentir antes de decidir: um exemplo de formatação";
    $("fmtAuthors").value="Nome Sobrenome";
    $("fmtInstitution").value="Universidade Exemplo · Programa de Pós-Graduação";
    $("fmtAbstract").value="Este é um exemplo ilustrativo para você ver a página formatada. Apague e cole o seu texto: o título, o resumo, as seções e as referências seguem o manual escolhido acima.";
    $("fmtKeywords").value="exemplo, formatação, referências";
    $("fmtBody").value="# Introdução\n\nCole o corpo do texto aqui. Parágrafo novo é só deixar uma linha em branco entre eles, e o recuo, o espaçamento e as margens seguem o manual.\n\n## Um subtítulo\n\nUse **negrito** e *itálico* com asteriscos, como no Markdown. Citação longa entra com o sinal de maior no começo da linha:\n\n> Uma citação longa de exemplo, recuada e em fonte menor, do jeito que os manuais pedem.\n\n# Método\n\n- Primeiro item da lista\n- Segundo item da lista\n\nTroque o manual acima e veja a página e as referências mudarem na prévia.";
    $("fmtRefsRaw").value="";
    if(!fmtRefs.length){
      fmtRefs.push({type:"article",authors:"Silva, J. A.; Exemplo, M. B.",year:"2020",
        title:"Um artigo de exemplo sobre formatação",source:"Revista Exemplo de Psicologia",
        volume:"10",issue:"2",pages:"100–120",doi:"10.0000/exemplo.2020",
        sourceNote:"exemplo ilustrativo — não verificado",unverified:true});
      renderRefList();
    }
    fmtRender();
    fmtStatusMsg("Exemplo preenchido (referência fictícia, marcada não verificada). Apague e cole o seu texto.");
  });
  $("refAdd").addEventListener("click",function(){
    var ref={type:$("refType").value,authors:$("refAuthors").value.trim(),
      year:$("refYear").value.trim(),title:$("refTitle").value.trim(),
      source:$("refSource").value.trim(),editors:$("refEditors").value.trim(),
      publisher:$("refPublisher").value.trim(),volume:$("refVolume").value.trim(),
      issue:$("refIssue").value.trim(),pages:$("refPages").value.trim(),
      doi:$("refDoi").value.trim(),
      sourceNote:"preenchida à mão — confira nos dados originais",unverified:false};
    if(!ref.title){fmtStatusMsg("Informe pelo menos o título da referência.",true);return}
    fmtRefs.push(ref);
    renderRefList();fmtRender();
    fmtStatusMsg("Referência adicionada e formatada em "+$("fmtManual").selectedOptions[0].textContent+".");
  });
  $("doiAdd").addEventListener("click",function(){
    var dois=extractDois($("doiInput").value);
    if(!dois.length&&$("doiInput").value.trim())
      dois=[$("doiInput").value.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i,"")];
    addDois(dois).then(function(){$("doiInput").value=""});
  });
  $("doiInput").addEventListener("keydown",function(e){
    if(e.key==="Enter"){e.preventDefault();$("doiAdd").click()}
  });
  $("refFileBtn").addEventListener("click",function(){$("refFileInput").click()});
  $("refFileInput").addEventListener("change",function(){
    var files=Array.prototype.slice.call(this.files);
    var chain=Promise.resolve();
    files.forEach(function(f){chain=chain.then(function(){return handleRefFile(f)})});
    this.value="";
  });
  $("doiPasteAdd").addEventListener("click",function(){
    var text=$("doiPaste").value;
    var dois=extractDois(text);
    var parsed=parseBibRis(text);
    if(parsed.length&&!dois.length){
      parsed.forEach(function(r){fmtRefs.push(r)});
      renderRefList();fmtRender();
      fmtStatusMsg("Pronto: "+parsed.length+" referência(s) colada(s) formatada(s), marcadas não verificadas (sem busca externa).");
    }else if(dois.length){
      addDois(dois);
    }else{
      fmtStatusMsg("Não achei DOI nem referência .bib/.ris no texto colado.",true);
    }
  });
  $("fmtDocx").addEventListener("click",function(){
    fmtExportDocx().then(function(blob){
      downloadBlob(blob,fmtBaseName()+".docx");
      fmtStatusMsg("DOCX formatado baixado. Abra no Word e confira capa, sumário (se o manual pedir) e quebras de página — esta exportação formata página, texto e referências, não monta elementos pré-textuais completos de TCC/dissertação.");
    }).catch(function(err){fmtStatusMsg(err.message,true)});
  });
  $("fmtPdf").addEventListener("click",function(){
    try{requirePdfLib()}catch(e){fmtStatusMsg(e.message,true);return}
    fmtExportPdf().then(function(bytes){
      downloadBlob(new Blob([bytes],{type:"application/pdf"}),fmtBaseName()+".pdf");
      fmtStatusMsg("PDF baixado com a formatação da prévia (alinhamento justificado sai à esquerda no PDF; no DOCX ele vai justificado).");
    }).catch(function(err){fmtStatusMsg(err.message,true)});
  });
  $("fmtMd").addEventListener("click",function(){
    downloadBlob(new Blob([fmtMarkdown()],{type:"text/markdown;charset=utf-8"}),fmtBaseName()+".md");
    fmtStatusMsg("Markdown baixado, com as referências já formatadas no manual escolhido.");
  });
  $("fmtHtml").addEventListener("click",function(){
    var sheet=$("fmtPreview");
    var html="<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\"><title>"+
      esc($("fmtTitle").value||"Texto formatado")+"</title></head><body style=\"font-family:"+
      esc($("fmtFont").value)+",serif;max-width:21cm;margin:2cm auto;line-height:"+
      esc($("fmtSpacing").value)+"\">"+sheet.innerHTML+"</body></html>";
    downloadBlob(new Blob([html],{type:"text/html;charset=utf-8"}),fmtBaseName()+".html");
    fmtStatusMsg("HTML baixado com a prévia formatada.");
  });
  $("fmtCopy").addEventListener("click",function(){
    var text=fmtPlainText();
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(function(){
        fmtStatusMsg("Texto formatado copiado (sem a formatação visual — para manter fonte e margens, baixe o DOCX).");
      },function(){fmtStatusMsg("Não consegui copiar automaticamente.",true)});
    }else fmtStatusMsg("Cópia automática indisponível neste navegador — baixe o DOCX ou o Markdown.",true);
  });
  fmtApplyPreset();
}
wireFormatacao();

/* ---------- sample ---------- */
$("sampleBtn").addEventListener("click",function(){
  if(state.busy)return;
  setMode("pdfmd");
  state.file=null;state.base="exemplo";state.statsExtra="exemplo · 1 página";
  showWorkspace(null);
  setView(false);
  var doc=document.createElement("div");
  doc.className="sample-doc";
  doc.innerHTML="<h3>Sentir antes de decidir</h3>"+
    '<div class="authors">Exemplo ilustrativo · artigo fictício</div>'+
    "<p><strong>Resumo.</strong> Este é um exemplo para você ver o formato do resultado sem precisar de um arquivo. "+
    "Solte um PDF de verdade na caixa acima e o texto dele aparece aqui do lado, em Markdown.</p>"+
    "<p><strong>1. Introdução</strong></p>"+
    "<p>Quando um artigo tem duas colunas, a leitura segue a coluna da esquerda inteira e depois a da direita. "+
    "Títulos são reconhecidos pelo tamanho da fonte e os parágrafos são juntados de novo.</p>"+
    "<p>As imagens do PDF saem em arquivos separados, numa pasta <em>images/</em>, para o .md continuar leve.</p>";
  addOriginalFigure(doc,"EXEMPLO");
  $("output").value=
    "# Sentir antes de decidir\n\n"+
    "Exemplo ilustrativo · artigo fictício\n\n"+
    "## Resumo\n\n"+
    "Este é um exemplo para você ver o formato do resultado sem precisar de um arquivo. "+
    "Solte um PDF de verdade na caixa acima e o texto dele aparece aqui do lado, em Markdown.\n\n"+
    "## 1. Introdução\n\n"+
    "Quando um artigo tem duas colunas, a leitura segue a coluna da esquerda inteira e depois a da direita. "+
    "Títulos são reconhecidos pelo tamanho da fonte e os parágrafos são juntados de novo.\n\n"+
    "As imagens do PDF saem em arquivos separados, numa pasta *images/*, para o .md continuar leve.\n";
  updateStats(state.statsExtra);
  setStatus("Exemplo carregado. Agora solte um PDF seu na caixa acima para converter de verdade.");
});
/* ---------- leitura em tela cheia no celular ---------- */
(function(){
  var phone=window.matchMedia("(max-width:640px), (max-height:500px) and (pointer:coarse)"),home=null,original=renderReader;
  function exit(){
    var area=$("orgArea");
    if(!home)return;
    stopReaderVoice();
    home.parentNode.insertBefore(area,home);home.remove();home=null;
    area.classList.remove("reading-full","reading-opts");
    document.body.classList.remove("is-reading");
    area.scrollIntoView({block:"start"});
  }
  function button(label,aria,fn){
    var b=document.createElement("button");
    b.type="button";b.className="btn";b.textContent=label;b.setAttribute("aria-label",aria);b.onclick=fn;
    return b;
  }
  renderReader=function(){
    original();
    var area=$("orgArea");
    if(!readerState.book){exit();return}
    if(!phone.matches)return;
    if(!home){
      home=document.createComment("orgArea");
      area.parentNode.insertBefore(home,area);
      document.body.appendChild(area);
    }
    area.classList.add("reading-full");
    document.body.classList.add("is-reading");
    $("readerShell").classList.add("focus");
    var top=document.createElement("div");top.className="reading-top";
    var title=document.createElement("strong");title.textContent=readerState.book.title||"Sem título";
    top.appendChild(button("←","Voltar para as ferramentas",exit));
    top.appendChild(title);
    top.appendChild(button("Aa","Letra, sumário e voz",function(){area.classList.toggle("reading-opts")}));
    top.appendChild(button("✎","Comentários e anotações",function(){$("readerPanelBtn").click()}));
    area.insertBefore(top,area.firstChild);
    var bottom=document.createElement("div");bottom.className="reading-bottom";
    bottom.appendChild(button("← Anterior","Capítulo anterior",function(){$("readerPrev").click()}));
    bottom.appendChild($("readerPos"));
    bottom.appendChild(button("Próximo →","Próximo capítulo",function(){$("readerNext").click()}));
    var player=document.createElement("div");player.className="reading-player";
    var toggle=button("▶","Ouvir",function(){
      var v=readerState.voice;
      if(v.playing&&!v.paused)pauseReaderVoice();else startReaderVoice();
    });
    toggle.id="playerToggle";toggle.className="btn primary";
    player.appendChild(toggle);
    player.appendChild(button("■","Parar leitura",function(){stopReaderVoice("Leitura em voz alta parada.")}));
    player.appendChild($("voiceRate"));
    player.appendChild($("voicePick"));
    area.appendChild(player);
    area.appendChild(bottom);
    /* divisória arrastável da tela dividida */
    var shell=$("readerShell"),grip=document.createElement("div");
    grip.className="reading-grip";grip.setAttribute("role","separator");grip.setAttribute("aria-label","Arraste para mudar o tamanho das metades");
    shell.insertBefore(grip,$("readerSide"));
    grip.onpointerdown=function(e){grip.setPointerCapture(e.pointerId)};
    grip.onpointermove=function(e){
      if(!grip.hasPointerCapture(e.pointerId))return;
      var r=shell.getBoundingClientRect(),wide=window.matchMedia("(orientation:landscape)").matches;
      var part=wide?(r.right-e.clientX)/r.width:(r.bottom-e.clientY)/r.height;
      shell.style.setProperty("--split",Math.round(Math.min(.75,Math.max(.25,part))*100)+"%");
    };
  };
})();


/* ---------- guardar no aparelho: livro, posição, marcas, notas; cópia em arquivo ---------- */
(function(){
  var dbp=new Promise(function(ok,no){
    var r=indexedDB.open("escrivaninha",1);
    r.onupgradeneeded=function(){r.result.createObjectStore("livros");r.result.createObjectStore("arquivos")};
    r.onsuccess=function(){ok(r.result)};r.onerror=function(){no(r.error)};
  });
  function run(store,mode,fn){
    return dbp.then(function(db){return new Promise(function(ok,no){
      var t=db.transaction(store,mode),req=fn(t.objectStore(store));
      t.oncomplete=function(){ok(req&&req.result)};t.onerror=t.onabort=function(){no(t.error)};
    })});
  }
  function get(s,k){return run(s,"readonly",function(o){return o.get(k)})}
  function put(s,k,v){return run(s,"readwrite",function(o){return o.put(v,k)})}
  function warn(){setToolStatus("Não consegui guardar neste navegador (aba anônima ou sem espaço). Baixe uma cópia antes de fechar.",true)}

  var pending=null,marks=[];
  function keyOf(){return readerState.book&&readerState.book.saveKey}
  function snapshot(){
    var b=readerState.book;
    return {title:b.title||"",idx:readerState.idx,font:readerState.font,comments:readerState.comments,
      notes:readerState.notes,todos:readerState.todos,marks:marks,vocab:readerState.vocab,cite:readerState.cite,
      total:b.chapters.length,when:Date.now()};
  }
  function save(){if(keyOf())put("livros",keyOf(),snapshot()).catch(warn)}
  function apply(d){
    d=d||{};
    readerState.idx=d.idx||0;readerState.font=d.font||readerState.font;
    readerState.comments=d.comments||[];readerState.notes=d.notes||[];readerState.todos=d.todos||[];
    marks=d.marks||[];readerState.vocab=d.vocab||[];readerState.cite=d.cite||{};
  }

  var load0=loadReader;
  loadReader=function(file){
    var key=file.name+"|"+file.size;
    hideResume();
    get("livros",key).catch(function(){return null}).then(function(d){
      pending={key:key,data:d};
      put("arquivos",key,{name:file.name,type:file.type,blob:file,key:key}).catch(warn);
      load0(file);
    });
  };
  var sample0=loadReaderSample;
  loadReaderSample=function(){
    hideResume();
    get("livros","exemplo").catch(function(){return null}).then(function(d){
      pending={key:"exemplo",data:d};sample0();
    });
  };

  var KINDS={ideia:"Ideia",importante:"Importante",citacao:"Citação"};
  function paint(){
    var c=$("readerContent");
    if(!c||!window.Highlight||!CSS.highlights)return;
    Object.keys(KINDS).forEach(function(kind){
      var ranges=[];
      marks.filter(function(m){return m.idx===readerState.idx&&(m.kind||"ideia")===kind}).forEach(function(m){
        var w=document.createTreeWalker(c,NodeFilter.SHOW_TEXT),n,seen=0,r=document.createRange(),started=false;
        while((n=w.nextNode())){
          var end=seen+n.data.length;
          if(!started&&m.start<end){r.setStart(n,m.start-seen);started=true}
          if(started&&m.end<=end){r.setEnd(n,m.end-seen);ranges.push(r);break}
          seen=end;
        }
      });
      if(ranges.length)CSS.highlights.set("m-"+kind,new (Function.prototype.bind.apply(Highlight,[null].concat(ranges)))());
      else CSS.highlights.delete("m-"+kind);
    });
  }
  function selectedSpan(){
    var c=$("readerContent"),s=window.getSelection();
    if(!c||!s.rangeCount||s.isCollapsed)return null;
    var r=s.getRangeAt(0);
    if(!c.contains(r.startContainer)||!c.contains(r.endContainer))return null;
    var pre=document.createRange();pre.selectNodeContents(c);pre.setEnd(r.startContainer,r.startOffset);
    var start=pre.toString().length,text=r.toString();
    return text.trim()?{idx:readerState.idx,start:start,end:start+text.length,text:text.replace(/\s+/g," ").trim()}:null;
  }
  /* caderno de citações */
  var filter="todas";
  function cite(m){
    var c=readerState.cite,pages=readerState.book.format==="PDF em modo texto",abnt=c.style==="abnt";
    var last=(c.last||"").trim()||"AUTOR",year=(c.year||"").trim()||(abnt?"[s.d.]":"s.d.");
    var where=pages?"p. "+(m.idx+1):(abnt?"cap. ":"Capítulo ")+(m.idx+1);
    return "“"+m.text+"” ("+(abnt?last.toUpperCase():last)+", "+year+", "+where+").";
  }
  function reference(){
    var c=readerState.cite,abnt=c.style==="abnt",last=(c.last||"").trim()||"AUTOR",first=(c.first||"").trim();
    var title=(c.title||"").trim()||readerState.book.title||"Sem título",year=(c.year||"").trim()||(abnt?"[s.d.]":"s.d.");
    return abnt?last.toUpperCase()+(first?", "+first:"")+". "+title+". "+year+"."
      :last+(first?", "+first.split(/\s+/).map(function(n){return n.charAt(0)+"."}).join(" "):"")+" ("+year+"). "+title+".";
  }
  function copy(t){
    (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){setVoiceStatus("Citação copiada.");setToolStatus("Citação copiada.")})
      .catch(function(){prompt("Copie a citação:",t)});
  }
  function shown(){return marks.filter(function(m){return filter==="todas"||(m.kind||"ideia")===filter})}
  function renderMarks(){
    var ul=$("markList");if(!ul)return;
    var list=shown();
    ul.innerHTML=list.length?list.map(function(m){
      var i=marks.indexOf(m),k=m.kind||"ideia";
      return '<li class="k-'+k+'"><button type="button" class="del" data-mark="'+i+'" aria-label="Apagar marca">×</button>'+
        '<small>'+KINDS[k]+" · "+esc(m.where)+'</small><span class="reader-quote" style="display:block">“'+esc(m.text)+'”</span>'+
        '<button type="button" class="btn" data-copy="'+i+'">Copiar citação</button></li>';
    }).join(""):'<li><small>Nenhum trecho marcado</small>Selecione no texto e escolha uma cor.</li>';
    var v=$("vocabList");
    if(v)v.innerHTML=readerState.vocab.length?readerState.vocab.map(function(w,i){
      return '<li><button type="button" class="del" data-vocab="'+i+'" aria-label="Apagar palavra">×</button><button type="button" class="btn" data-word="'+i+'">'+esc(w)+'</button></li>';
    }).join(""):'<li><small>Nenhuma palavra</small>As que você consultar no dicionário aparecem aqui.</li>';
  }
  function downloadCites(){
    var lines=["# Citações — "+(readerState.book.title||"Livro"),"",reference(),"","_Confira a referência: falta editora, cidade ou DOI._",""];
    shown().slice().reverse().forEach(function(m){lines.push("- **"+KINDS[m.kind||"ideia"]+"** — "+cite(m))});
    downloadBlob(new Blob([lines.join("\n")],{type:"text/markdown;charset=utf-8"}),"citacoes.md");
  }

  var markBar=document.createElement("div");
  markBar.id="markBar";markBar.hidden=true;
  markBar.innerHTML=Object.keys(KINDS).map(function(k){return '<button type="button" class="btn k-'+k+'" data-kind="'+k+'">'+KINDS[k]+'</button>'}).join("");
  document.body.appendChild(markBar);
  var span=null;
  document.addEventListener("selectionchange",function(){
    var s=selectedSpan();if(s)span=s;
    markBar.hidden=!s;
  });
  markBar.addEventListener("pointerdown",function(e){e.preventDefault()});
  markBar.onclick=function(e){
    var k=e.target.getAttribute("data-kind");
    if(!k||!span)return;
    span.kind=k;span.where=readerChapterLabel();marks.unshift(span);span=null;
    window.getSelection().removeAllRanges();markBar.hidden=true;
    paint();renderMarks();save();
  };

  function download(){
    run("livros","readonly",function(o){
      var out={};o.openCursor().onsuccess=function(e){var c=e.target.result;if(c){out[c.key]=c.value;c.continue()}};
      return {result:out};
    }).catch(function(){var o={};if(keyOf())o[keyOf()]=snapshot();return o}).then(function(books){
      if(keyOf())books[keyOf()]=snapshot();
      downloadBlob(new Blob([JSON.stringify({app:"escrivaninha",versao:1,livros:books},null,1)],{type:"application/json"}),
        "escrivaninha-copia-"+new Date().toISOString().slice(0,10)+".json");
    });
  }
  function restore(file){
    file.text().then(function(t){
      var d=JSON.parse(t);
      if(!d||d.app!=="escrivaninha"||!d.livros)throw 0;
      var keys=Object.keys(d.livros);
      if(!confirm("Restaurar a cópia de "+keys.length+" livro(s)? O que estiver guardado desses livros será substituído."))return;
      return Promise.all(keys.map(function(k){return put("livros",k,d.livros[k])})).then(function(){
        var k=keyOf();
        if(k&&d.livros[k]){apply(d.livros[k]);renderReaderLists();renderMarks();showReaderChapter(readerState.idx)}
        setToolStatus("Cópia restaurada: "+keys.length+" livro(s).");
      });
    }).catch(function(){setToolStatus("Esse arquivo não é uma cópia da Escrivaninha.",true)});
  }

  var render0=renderReader;
  renderReader=function(){
    var b=readerState.book;
    if(b&&pending){b.saveKey=pending.key;marks=[];apply(pending.data);pending=null}
    render0.apply(this,arguments);
    if(!readerState.book)return;
    var panel=document.querySelector('[data-rpanel="notes"]');
    var c=readerState.cite;
    if(!c.title){
      var names=(readerState.book.author||"").trim().split(/\s+/);
      c.title=readerState.book.title||"";c.last=names.length&&names[0]?names.pop():"";c.first=names.join(" ");c.style=c.style||"apa";
    }
    var field=function(k,label){return '<label>'+label+' <input type="text" data-cite="'+k+'" value="'+escAttr(c[k]||"")+'"></label>'};
    panel.insertAdjacentHTML("beforeend",'<h4>Caderno de citações</h4>'+
      '<details><summary>Dados da obra (confira)</summary>'+field("last","Sobrenome")+field("first","Nome")+field("title","Título")+field("year","Ano")+'</details>'+
      '<div class="row"><select data-cite="style" aria-label="Norma"><option value="apa">APA 7</option><option value="abnt">ABNT</option></select>'+
      '<select id="markFilter" aria-label="Filtrar por tipo"><option value="todas">Todas as marcas</option><option value="ideia">Ideia</option><option value="importante">Importante</option><option value="citacao">Citação</option></select>'+
      '<button type="button" class="btn" id="citesDown">Baixar citações</button></div>'+
      '<ul class="reader-list" id="markList"></ul><h4>Vocabulário</h4><ul class="reader-list" id="vocabList"></ul>'+
      '<h4>Cópia de segurança</h4><p>Tudo fica guardado só neste aparelho. A cópia leva marcas e notas, não o arquivo do livro.</p>'+
      '<div class="row"><button type="button" class="btn" id="backupDown">Baixar cópia</button>'+
      '<label class="btn">Restaurar cópia<input type="file" id="backupUp" accept=".json,application/json" hidden></label></div>');
    panel.querySelector('select[data-cite]').value=c.style;
    panel.querySelectorAll("[data-cite]").forEach(function(f){f.onchange=function(){readerState.cite[f.getAttribute("data-cite")]=f.value;save()}});
    filter="todas";
    $("markFilter").onchange=function(){filter=this.value;renderMarks()};
    $("citesDown").onclick=downloadCites;
    $("backupDown").onclick=download;
    $("backupUp").onchange=function(){if(this.files[0])restore(this.files[0]);this.value=""};
    $("markList").onclick=function(e){
      var t=e.target,i=t.getAttribute("data-mark"),j=t.getAttribute("data-copy");
      if(j!==null)copy(cite(marks[+j]));
      if(i!==null){marks.splice(+i,1);paint();renderMarks();save()}
    };
    $("vocabList").onclick=function(e){
      var i=e.target.getAttribute("data-vocab"),j=e.target.getAttribute("data-word");
      if(j!==null){$("dictWord").value=readerState.vocab[+j];selectReaderTab("dict");searchDictionary()}
      if(i!==null){readerState.vocab.splice(+i,1);renderMarks();save()}
    };
    new MutationObserver(paint).observe($("readerContent"),{childList:true});
    paint();renderMarks();save();
  };
  var show0=showReaderChapter;
  showReaderChapter=function(i){show0(i);paint();save()};
  var lists0=renderReaderLists;
  renderReaderLists=function(){lists0();renderMarks();save()};
  var font0=applyReaderFont;
  applyReaderFont=function(){font0();save()};

  var shelf=document.createElement("div");
  shelf.id="shelf";shelf.className="float-panel";shelf.hidden=true;document.body.appendChild(shelf);
  var resume=null;
  function hideResume(){if(resume){resume.remove();resume=null}shelf.hidden=true}
  function all(store){
    var out=[];
    return run(store,"readonly",function(o){
      o.openCursor().onsuccess=function(e){var c=e.target.result;if(c){out.push({key:c.key,value:c.value});c.continue()}};
    }).then(function(){return out});
  }
  function open(f){selectTool("reader");loadReader(new File([f.blob],f.name,{type:f.type}))}
  function showShelf(){
    Promise.all([all("arquivos"),all("livros")]).then(function(r){
      var data={};r[1].forEach(function(x){data[x.key]=x.value});
      var books=r[0].filter(function(x){return x.key!=="ultimo"}).sort(function(a,b){return ((data[b.key]||{}).when||0)-((data[a.key]||{}).when||0)});
      shelf.innerHTML='<div class="row"><strong>Biblioteca</strong><button type="button" class="btn" data-x aria-label="Fechar">×</button></div><div class="shelf-grid"></div>';
      var grid=shelf.querySelector(".shelf-grid");
      books.forEach(function(x){
        var d=data[x.key]||{},pct=d.total?Math.round((d.idx+1)/d.total*100):0,card=document.createElement("div");
        var title=d.title||x.value.name,hue=Array.prototype.reduce.call(title,function(a,c){return (a+c.charCodeAt(0)*7)%360},0);
        card.innerHTML='<button type="button" class="cover" style="background:hsl('+hue+',35%,32%)">'+esc(title)+'</button><small>'+pct+'%</small>'+
          '<button type="button" class="btn" aria-label="Tirar '+escAttr(title)+' da biblioteca">Tirar</button>';
        card.children[0].onclick=function(){open(x.value)};
        card.children[2].onclick=function(){
          if(confirm("Tirar este livro da biblioteca? O arquivo guardado aqui é apagado; marcas e notas ficam."))
            run("arquivos","readwrite",function(o){return o.delete(x.key)}).then(showShelf);
        };
        grid.appendChild(card);
      });
      if(!books.length)grid.textContent="Nenhum livro guardado ainda.";
      shelf.querySelector("[data-x]").onclick=function(){shelf.hidden=true};
      shelf.hidden=false;
    }).catch(warn);
  }
  all("arquivos").then(function(list){
    if(!list.length||readerState.book)return;
    resume=document.createElement("button");
    resume.type="button";resume.id="resumeBtn";resume.className="btn primary";
    resume.textContent="📚 Biblioteca e continuar lendo";
    resume.onclick=showShelf;
    document.body.appendChild(resume);
  }).catch(function(){});
})();

/* ---------- extras do leitor: busca, tocar para ler, vocabulário, conforto, PDF ---------- */
(function(){
  function el(tag,attrs,html){var e=document.createElement(tag);for(var k in attrs||{})e.setAttribute(k,attrs[k]);if(html!=null)e.innerHTML=html;return e}
  function pref(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem("esc."+k));localStorage.setItem("esc."+k,JSON.stringify(v))}catch(e){return null}}
  function flat(s){return Array.prototype.map.call(s,function(c){return c.normalize("NFD").charAt(0).toLowerCase().charAt(0)}).join("")}
  function reading(){var c=$("readerContent");return !!(c&&c.offsetParent!==null&&readerState.book)}
  function rangeAt(root,start,end){
    var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),n,seen=0,r=document.createRange(),on=false;
    while((n=w.nextNode())){
      var e=seen+n.data.length;
      if(!on&&start<e){r.setStart(n,start-seen);on=true}
      if(on&&end<=e){r.setEnd(n,end-seen);return r}
      seen=e;
    }
    return null;
  }

  /* busca no livro inteiro */
  var find=el("div",{id:"findPanel","class":"float-panel",role:"search"},
    '<div class="row"><input type="search" id="findInput" placeholder="Buscar no livro" aria-label="Buscar no livro">'+
    '<button type="button" class="btn" id="findClose" aria-label="Fechar busca">×</button></div>'+
    '<p id="findCount" role="status"></p><ul id="findList"></ul>');
  find.hidden=true;document.body.appendChild(find);
  function openFind(){find.hidden=false;$("findInput").focus();$("findInput").select()}
  function closeFind(){find.hidden=true;if(window.CSS&&CSS.highlights)CSS.highlights.delete("achado")}
  function doFind(){
    var q=flat($("findInput").value.trim()),list=$("findList"),hits=[],lazy=0;
    list.innerHTML="";
    if(q.length<2){$("findCount").textContent="Digite ao menos 2 letras.";return}
    readerState.book.chapters.forEach(function(ch,i){
      if(ch.html==null){lazy++;return}
      var text=new DOMParser().parseFromString(ch.html,"text/html").body.textContent,low=flat(text),at=low.indexOf(q);
      while(at>=0&&hits.length<300){hits.push({i:i,at:at,len:q.length,text:text});at=low.indexOf(q,at+q.length)}
    });
    $("findCount").textContent=(hits.length?hits.length+(hits.length>=300?" ou mais":"")+" resultado(s)":"Nada encontrado")+
      (lazy?" — "+lazy+" página(s) ainda não abertas ficaram fora":"");
    hits.forEach(function(h){
      var li=el("li"),b=el("button",{type:"button"},"<small>"+(h.i+1)+"</small> "+
        esc(h.text.slice(Math.max(0,h.at-30),h.at))+"<mark>"+esc(h.text.substr(h.at,h.len))+"</mark>"+esc(h.text.slice(h.at+h.len,h.at+h.len+40)));
      b.onclick=function(){
        if(h.i!==readerState.idx)showReaderChapter(h.i);
        if(window.innerWidth<700)find.hidden=true;
        var r=rangeAt($("readerContent"),h.at,h.at+h.len);
        if(!r)return;
        if(window.Highlight&&CSS.highlights)CSS.highlights.set("achado",new Highlight(r));
        r.startContainer.parentElement.scrollIntoView({block:"center"});
      };
      li.appendChild(b);list.appendChild(li);
    });
  }
  $("findInput").oninput=doFind;
  $("findClose").onclick=closeFind;
  document.addEventListener("keydown",function(e){
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="f"&&reading()){e.preventDefault();openFind()}
    else if(e.key==="Escape"&&!find.hidden)closeFind();
  });

  /* tocar na palavra: a voz continua (ou começa, com dois toques) dali */
  function offsetAt(x,y){
    var c=$("readerContent"),node,off;
    if(document.caretPositionFromPoint){var p=document.caretPositionFromPoint(x,y);if(!p)return null;node=p.offsetNode;off=p.offset}
    else{var r=document.caretRangeFromPoint(x,y);if(!r)return null;node=r.startContainer;off=r.startOffset}
    if(node.nodeType!==3||!c.contains(node))return null;
    while(off>0&&/[\p{L}\p{N}]/u.test(node.data.charAt(off-1)))off--;
    var pre=document.createRange();pre.selectNodeContents(c);pre.setEnd(node,off);
    return pre.toString().length;
  }
  function readFrom(offset){
    if(!("speechSynthesis" in window))return;
    var w=document.createTreeWalker($("readerContent"),NodeFilter.SHOW_TEXT),n,seen=0,text="";
    while((n=w.nextNode())){
      var e=seen+n.data.length;
      if(e>offset)text+=n.data.slice(Math.max(0,offset-seen))+(/^(P|H\d|LI|DIV)$/.test(n.parentElement.tagName)?" ":"");
      seen=e;
    }
    var parts=text.replace(/\s+/g," ").trim().match(/[^.!?…]+[.!?…]*\s*/g),chunks=[],cur="";
    if(!parts)return;
    parts.forEach(function(p){if((cur+p).length>240&&cur){chunks.push(cur.trim());cur=p}else cur+=p});
    if(cur.trim())chunks.push(cur.trim());
    stopReaderVoice();
    setTimeout(function(){readerState.voice={playing:true,paused:false,chunks:chunks,pos:0,cursor:offset};speakReaderChunk()},60);
  }
  function wireTap(){
    var c=$("readerContent");
    c.addEventListener("click",function(e){
      if(!readerState.voice.playing||e.target.closest("a")||!window.getSelection().isCollapsed)return;
      var o=offsetAt(e.clientX,e.clientY);if(o!=null)readFrom(o);
    });
    c.addEventListener("dblclick",function(e){
      var o=offsetAt(e.clientX,e.clientY);if(o!=null){window.getSelection().removeAllRanges();readFrom(o)}
    });
  }

  /* conforto: temporizador, régua, meta diária */
  var timer=null;
  var ruler=el("div",{id:"ruler","aria-hidden":"true"});ruler.hidden=true;document.body.appendChild(ruler);
  function moveRuler(e){if(!ruler.hidden&&e.target.closest&&e.target.closest("#readerContent"))ruler.style.top=(e.clientY-18)+"px"}
  document.addEventListener("pointermove",moveRuler);document.addEventListener("pointerdown",moveRuler);
  function today(d){d=d||new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate()}
  function goalText(){
    var log=pref("dias")||{},goal=pref("meta")||30,streak=0,d=new Date();
    if(!log[today(d)])d.setDate(d.getDate()-1);
    while(log[today(d)]>=60){streak++;d.setDate(d.getDate()-1)}
    return "Hoje: "+Math.floor((log[today()]||0)/60)+" de "+goal+" min · "+streak+" dia(s) seguido(s)";
  }
  var touched=Date.now();
  ["pointerdown","keydown","wheel","touchmove"].forEach(function(ev){document.addEventListener(ev,function(){touched=Date.now()},{passive:true})});
  setInterval(function(){
    if(reading()&&!document.hidden&&(Date.now()-touched<120000||(readerState.voice.playing&&!readerState.voice.paused))){
      var log=pref("dias")||{};log[today()]=(log[today()]||0)+15;pref("dias",log);
      var g=$("goalLine");if(g)g.textContent=goalText();
    }
  },15000);

  var tools=el("div",{id:"comfortPanel","class":"float-panel"},
    '<div class="row"><strong>Leitura</strong><button type="button" class="btn" id="comfortClose" aria-label="Fechar">×</button></div>'+
    '<p id="goalLine"></p><label>Meta diária (min) <input type="number" id="goalInput" min="5" max="600" step="5"></label>'+
    '<label><input type="checkbox" id="rulerOn"> Régua de leitura</label>'+
    '<label>Parar a voz em <select id="sleepPick"><option value="0">sem limite</option><option value="5">5 min</option><option value="15">15 min</option><option value="30">30 min</option><option value="60">60 min</option></select></label>'+
    '<p><small>Toque numa palavra com a voz ligada para continuar dali (dois toques para começar).</small></p>');
  tools.hidden=true;document.body.appendChild(tools);
  $("comfortClose").onclick=function(){tools.hidden=true};
  $("goalInput").onchange=function(){pref("meta",Math.max(5,+this.value||30));$("goalLine").textContent=goalText()};
  $("rulerOn").onchange=function(){ruler.hidden=!this.checked;ruler.style.top="40%"};
  $("sleepPick").onchange=function(){
    clearTimeout(timer);
    if(+this.value)timer=setTimeout(function(){stopReaderVoice("Temporizador: leitura parada.");$("sleepPick").value="0"},this.value*60000);
  };
  function openComfort(){$("goalLine").textContent=goalText();$("goalInput").value=pref("meta")||30;tools.hidden=!tools.hidden}

  var render0=renderReader;
  renderReader=function(){
    closeFind();
    render0.apply(this,arguments);
    if(!readerState.book){tools.hidden=true;ruler.hidden=true;return}
    wireTap();
    var top=document.querySelector("#orgArea .reading-top"),host=top||document.querySelector("#orgArea .reader-bar");
    var a=el("button",{type:"button","class":"btn",id:"findBtn","aria-label":"Buscar no livro"},"🔍");a.onclick=openFind;
    var b=el("button",{type:"button","class":"btn",id:"comfortBtn","aria-label":"Meta, régua e temporizador"},"☾");b.onclick=openComfort;
    if(top){host.insertBefore(a,host.children[2]);host.insertBefore(b,host.children[3])}else{host.appendChild(a);host.appendChild(b)}
  };

  /* vocabulário: palavras consultadas */
  var search0=searchDictionary;
  searchDictionary=function(){
    var w=$("dictWord").value.trim().toLowerCase().replace(/[^\p{L}\p{M}-]/gu,"");
    search0();
    if(w&&readerState.book&&readerState.vocab.indexOf(w)<0){readerState.vocab.unshift(w);renderReaderLists()}
  };

  /* PDF em modo texto: uma página por trecho, para citar pelo número */
  var parse0=parseReaderFile;
  parseReaderFile=function(file,bytes){
    if(readerExt(file.name)!=="pdf")return parse0(file,bytes);
    return loadPdf(bytes.slice(0)).then(function(pdf){
      var chapters=[],chain=Promise.resolve(),chars=0,meta={};
      chain=chain.then(function(){return pdf.getMetadata().then(function(m){meta=m.info||{}}).catch(function(){})});
      for(var n=1;n<=pdf.numPages;n++)(function(num){
        chain=chain.then(function(){
          setToolProgress(num/pdf.numPages);
          return pdf.getPage(num).then(function(page){
            return page.getTextContent().then(function(tc){
              var parsed=pageLines(tc.items,page.getViewport({scale:1}).width);
              var md=linesToMarkdown([{lines:parsed.lines,bodySize:parsed.bodySize,pageImages:[]}]);
              md=md.replace(/<!--[^>]*-->/g,"").trim();chars+=md.length;
              chapters[num-1]={title:"Página "+num,html:md?md.split(/\n\n+/).map(function(p){
                var h=p.match(/^(#{1,4})\s+(.*)$/);
                return h?"<h2>"+esc(h[2])+"</h2>":"<p>"+esc(p)+"</p>";
              }).join(""):"<p><em>Página sem texto selecionável.</em></p>"};
            });
          });
        });
      })(n);
      return chain.then(function(){
        if(chars/pdf.numPages<40)throw new Error("Este PDF parece escaneado: não há texto para mostrar. Passe pelo OCR antes.");
        return {title:meta.Title||baseName(file.name),author:meta.Author||"",format:"PDF em modo texto",kind:"pages",chapters:chapters,
          note:"O número é o da página do arquivo, que pode diferir do impresso. Tabelas e fórmulas podem sair erradas."};
      });
    });
  };
  TOOL_CFG.reader.accept=".pdf,"+TOOL_CFG.reader.accept;
  TOOL_CFG.reader.dropSub="PDF · "+TOOL_CFG.reader.dropSub;
})();

/* ---------- arrastar páginas; OCR que devolve PDF pesquisável ---------- */
(function(){
  var grid0=renderOrgGrid;
  renderOrgGrid=function(){
    grid0();
    var cards=Array.prototype.slice.call(document.querySelectorAll("#orgGrid .org-page"));
    cards.forEach(function(card,i){
      var cv=card.querySelector("canvas");
      cv.style.touchAction="none";cv.style.cursor="grab";cv.title="Arraste para mudar de lugar";
      cv.onpointerdown=function(e){cv.setPointerCapture(e.pointerId);card.style.opacity=".5"};
      cv.onpointercancel=function(){card.style.opacity=""};
      cv.onpointerup=function(e){
        card.style.opacity="";
        var hit=document.elementFromPoint(e.clientX,e.clientY),over=hit&&hit.closest("#orgGrid .org-page"),j=cards.indexOf(over);
        if(j<0||j===i)return;
        toolState.org.splice(j,0,toolState.org.splice(i,1)[0]);renderOrgGrid();
      };
    });
  };

  var btn=document.createElement("button");
  btn.type="button";btn.className="btn";btn.id="searchablePdf";btn.textContent="Gerar PDF pesquisável";
  $("ocrOptions").appendChild(btn);
  btn.onclick=function(){
    var file=state.file;
    if(!file){setStatus("Primeiro escolha um PDF ou uma imagem.",true);return}
    if(state.busy){setStatus("Espere a conversão atual terminar.",true);return}
    var isPdf=isPdfFile(file);
    state.busy=true;btn.disabled=true;setProgress(0.03);setStatus("Preparando o PDF pesquisável…");
    requirePdfLib();
    Promise.all([fileBytes(file),getOcrWorker($("ocrLang").value)]).then(function(r){
      var worker=r[1],parts=[];
      function ocr(canvas,dpi){
        return worker.setParameters({user_defined_dpi:String(Math.round(dpi))})
          .then(function(){return worker.recognize(canvas,{},{pdf:true})})
          .then(function(res){parts.push(new Uint8Array(res.data.pdf))});
      }
      var work;
      if(isPdf){
        work=loadPdf(r[0].slice(0)).then(function(pdf){
          var chain=Promise.resolve();
          for(var n=1;n<=pdf.numPages;n++)(function(num){
            chain=chain.then(function(){
              setStatus("Página "+num+" de "+pdf.numPages+"…");
              return pdf.getPage(num).then(function(page){
                var w=page.getViewport({scale:1}).width;
                return renderPageCanvas(page,Math.min(w*200/72,2000),4).then(function(c){return ocr(c,c.width/(w/72))});
              });
            });
          })(n);
          return chain;
        });
      }else{
        work=createImageBitmap(file).then(function(img){
          var c=document.createElement("canvas");c.width=img.width;c.height=img.height;
          c.getContext("2d").drawImage(img,0,0);return ocr(c,200);
        });
      }
      return work.then(function(){return parts.length>1?mergePdfs(parts):parts[0]});
    }).then(function(bytes){
      downloadBlob(new Blob([bytes],{type:"application/pdf"}),baseName(file.name)+"-pesquisavel.pdf");
      setStatus("Pronto: PDF com o texto pesquisável por cima da imagem. O OCR pode errar palavras.");
    }).catch(function(err){setStatus("Não consegui gerar o PDF: "+((err&&err.message)||err),true)})
      .then(function(){state.busy=false;btn.disabled=false;setProgress(null)});
  };
})();

/* ---------- Word no leitor: .docx e .doc ---------- */
(function(){
  function para(text,level){
    if(!text.trim())return "";
    return level?"<h"+level+">"+esc(text)+"</h"+level+">":"<p>"+esc(text)+"</p>";
  }
  function book(file,format,sections,note){
    var chapters=sections.filter(function(s){return s.html}).map(function(s,i){return {title:s.title||"Parte "+(i+1),html:s.html}});
    if(!chapters.length)throw new Error("Não encontrei texto neste arquivo.");
    return {title:baseName(file.name),author:"",format:format,kind:"chapters",chapters:chapters,note:note};
  }
  function parseDocx(file,bytes){
    return docxLoad(bytes).then(function(zip){
      return zip.file("word/document.xml").async("string");
    }).then(function(xml){
      var doc=new DOMParser().parseFromString(xml,"application/xml"),sections=[{title:"",html:""}];
      docxChildren(doc).forEach(function(n){
        var sec=sections[sections.length-1];
        if(n.localName==="tbl"){
          sec.html+="<table>"+wEls(n,"tr").map(function(tr){
            return "<tr>"+wEls(tr,"tc").map(function(tc){return "<td>"+esc(wEls(tc,"p").map(docxNodeText).join(" "))+"</td>"}).join("")+"</tr>";
          }).join("")+"</table>";
          return;
        }
        var text=docxNodeText(n),m=String(docxParaStyle(n)||"").match(/^(?:heading|t[ií]tulo|ttulo)\s*([1-6])?/i);
        if(!text.trim())return;
        if(m&&(+m[1]||1)===1&&sec.html){sec={title:"",html:""};sections.push(sec)}
        if(m&&!sec.title)sec.title=text.trim().slice(0,80);
        sec.html+=para(text,m?Math.min((+m[1]||1)+1,4):0);
      });
      return book(file,"Word (DOCX) em modo texto",sections,"Só o texto: imagens, notas de rodapé e a paginação do Word não aparecem.");
    });
  }

  /* .doc (Word 97–2003): contêiner OLE; o texto é montado pela tabela de trechos */
  function docText(bytes){
    var u=new Uint8Array(bytes),d=new DataView(u.buffer,u.byteOffset,u.byteLength);
    function u16(o){return d.getUint16(o,true)}
    function u32(o){return d.getUint32(o,true)}
    if(u32(0)!==0xE011CFD0)throw new Error("Este arquivo não é um .doc do Word que eu consiga ler. Abra no Word e salve como .docx.");
    var size=1<<u16(30),mini=1<<u16(32),cutoff=u32(56);
    function at(s){return (s+1)*size}
    var difat=[],i,s;
    for(i=0;i<109;i++)difat.push(u32(76+i*4));
    s=u32(68);
    for(var k=u32(72);k>0&&s<0xFFFFFFFA;k--){for(i=0;i<size/4-1;i++)difat.push(u32(at(s)+i*4));s=u32(at(s)+size-4)}
    var fat=[];
    difat.forEach(function(x){if(x<0xFFFFFFFA)for(var j=0;j<size/4;j++)fat.push(u32(at(x)+j*4))});
    function chain(start,table,read,unit,len){
      var out=new Uint8Array(len),pos=0,x=start;
      while(x<0xFFFFFFFA&&pos<len){var p=read(x).subarray(0,Math.min(unit,len-pos));out.set(p,pos);pos+=p.length;x=table[x]}
      return out;
    }
    function sector(x){return u.subarray(at(x),at(x)+size)}
    function count(x){var n=0;while(x<0xFFFFFFFA&&n<fat.length){n++;x=fat[x]}return n}
    var dirStart=u32(48),dir=chain(dirStart,fat,sector,size,count(dirStart)*size),dv=new DataView(dir.buffer),entries={},root;
    for(i=0;i+128<=dir.length;i+=128){
      var nl=dv.getUint16(i+64,true),name="";
      for(var c=0;c<nl/2-1;c++)name+=String.fromCharCode(dv.getUint16(i+c*2,true));
      var e={start:dv.getUint32(i+116,true),len:dv.getUint32(i+120,true)};
      if(dir[i+66]===5)root=e;else if(dir[i+66]===2)entries[name]=e;
    }
    var ms=root?chain(root.start,fat,sector,size,root.len):null,mfat=[];
    var mb=chain(u32(60),fat,sector,size,u32(64)*size),mv=new DataView(mb.buffer);
    for(i=0;i+4<=mb.length;i+=4)mfat.push(mv.getUint32(i,true));
    function stream(n){
      var e=entries[n];if(!e)return null;
      if(e.len>=cutoff)return chain(e.start,fat,sector,size,e.len);
      return chain(e.start,mfat,function(x){return ms.subarray(x*mini,(x+1)*mini)},mini,e.len);
    }
    var wd=stream("WordDocument");
    if(!wd)throw new Error("Este arquivo não é um documento do Word.");
    var w=new DataView(wd.buffer,wd.byteOffset,wd.byteLength),flags=w.getUint16(10,true);
    if(flags&0x100)throw new Error("Este .doc está protegido por senha.");
    if(w.getUint16(2,true)<101)throw new Error("Este .doc é de uma versão muito antiga do Word. Salve como .docx.");
    var tb=stream(flags&0x200?"1Table":"0Table"),t=new DataView(tb.buffer,tb.byteOffset,tb.byteLength);
    var o=w.getUint32(418,true),end=o+w.getUint32(422,true),ccp=w.getUint32(76,true);
    while(o<end&&tb[o]===1)o+=3+t.getInt16(o+1,true);
    if(tb[o]!==2)throw new Error("Não consegui ler o texto deste .doc. Salve como .docx.");
    var lcb=t.getUint32(o+1,true),n=(lcb-4)/12,cps=o+5,pcd=cps+(n+1)*4,text="";
    var ansi=new TextDecoder("windows-1252"),uni=new TextDecoder("utf-16le");
    for(i=0;i<n;i++){
      var a=t.getUint32(cps+i*4,true),b=Math.min(t.getUint32(cps+(i+1)*4,true),ccp);
      if(b<=a)continue;
      var fc=t.getUint32(pcd+i*8+2,true);
      if(fc&0x40000000){var p=(fc&0x3fffffff)/2;text+=ansi.decode(wd.subarray(p,p+b-a))}
      else text+=uni.decode(wd.subarray(fc,fc+(b-a)*2));
    }
    /* campos: fica o resultado, sai o código */
    var prev;
    do{prev=text;text=text.replace(/\x13[^\x13\x14\x15]*(?:\x14([^\x13\x14\x15]*))?\x15/g,"$1")}while(text!==prev);
    return text.replace(/\x07\x07/g,"\r").replace(/\x07/g," | ").replace(/[\x0b\x0c]/g,"\r").replace(/\x1e/g,"-").replace(/[\x00-\x08\x0e-\x1f]/g,"");
  }
  function parseDoc(file,bytes){
    var html=docText(bytes).split("\r").map(function(p){return para(p,0)}).filter(Boolean),sections=[];
    for(var i=0;i<html.length;i+=40)sections.push({title:"",html:html.slice(i,i+40).join("")});
    return book(file,"Word antigo (DOC) em modo texto",sections,"Só o texto: títulos, tabelas e imagens perdem a formatação.");
  }

  var parse0=parseReaderFile;
  parseReaderFile=function(file,bytes){
    var ext=readerExt(file.name);
    if(ext!=="docx"&&ext!=="doc")return parse0(file,bytes);
    return new Promise(function(ok){ok(ext==="docx"?parseDocx(file,bytes):parseDoc(file,bytes))});
  };
  TOOL_CFG.reader.accept=".docx,.doc,"+TOOL_CFG.reader.accept;
  TOOL_CFG.reader.dropSub="DOCX · DOC · "+TOOL_CFG.reader.dropSub;
})();

/* ---------- quadrinhos: deslizar, zoom, modo mangá, páginas lado a lado ---------- */
(function(){
  function get(k){try{return localStorage.getItem("esc."+k)==="1"}catch(e){return false}}
  function set(k,v){try{localStorage.setItem("esc."+k,v?"1":"0")}catch(e){}}
  var manga=get("manga"),dupla=get("dupla");
  function isComic(){var b=readerState.book;return !!(b&&b.chapters[0]&&b.chapters[0].html&&b.chapters[0].html.indexOf("reader-page-img")>=0)}
  function two(){return dupla&&window.innerWidth>=900}
  function go(dir){
    var i=readerState.idx+dir*(two()?2:1),last=readerState.book.chapters.length-1;
    if(i>last&&dir>0)return;
    showReaderChapter(Math.max(0,i));
  }
  var show0=showReaderChapter;
  showReaderChapter=function(i){
    show0.apply(this,arguments);
    if(!isComic())return;
    var c=$("readerContent"),ch=readerState.book.chapters,n=readerState.idx;
    c.classList.remove("zoomed");
    c.classList.toggle("dupla",two()&&n+1<ch.length);
    c.classList.toggle("manga",manga);
    if(two()&&n+1<ch.length){
      c.insertAdjacentHTML("beforeend",ch[n+1].html);
      $("readerPos").textContent="Páginas "+(n+1)+"–"+(n+2)+" de "+ch.length;
      $("readerNext").disabled=n+2>=ch.length;
    }
    c.scrollTop=0;
  };
  function toggle(label,on,fn){
    var b=document.createElement("button");b.type="button";b.className="btn comic-opt";b.textContent=label;
    b.setAttribute("aria-pressed",on);b.onclick=function(){var v=fn();b.setAttribute("aria-pressed",v);showReaderChapter(readerState.idx)};
    return b;
  }
  var render0=renderReader;
  renderReader=function(){
    render0.apply(this,arguments);
    var comic=isComic();
    document.body.classList.toggle("is-comic",comic);
    if(!comic)return;
    $("readerPrev").onclick=function(){go(-1)};
    $("readerNext").onclick=function(){go(1)};
    var bar=document.createElement("div");bar.className="comic-bar";
    bar.appendChild(toggle("Modo mangá",manga,function(){manga=!manga;set("manga",manga);return manga}));
    bar.appendChild(toggle("Duas páginas",dupla,function(){dupla=!dupla;set("dupla",dupla);return dupla})).classList.add("only-wide");
    var shell=$("readerShell");shell.parentNode.insertBefore(bar,shell);
    var c=$("readerContent"),x=null,y=0,tap=0;
    c.addEventListener("pointerdown",function(e){x=e.isPrimary?e.clientX:null;y=e.clientY});
    c.addEventListener("pointercancel",function(){x=null});
    c.addEventListener("pointerup",function(e){
      if(x===null)return;
      var dx=e.clientX-x,dy=e.clientY-y;x=null;
      if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){
        if(!c.classList.contains("zoomed"))go((dx<0?1:-1)*(manga?-1:1));
        return;
      }
      if(Math.abs(dx)<10&&Math.abs(dy)<10){
        if(e.timeStamp-tap<350){
          var r=c.getBoundingClientRect(),fx=(e.clientX-r.left)/r.width,fy=(e.clientY-r.top)/r.height;
          c.classList.toggle("zoomed");
          if(c.classList.contains("zoomed")){c.scrollLeft=(c.scrollWidth-c.clientWidth)*fx;c.scrollTop=(c.scrollHeight-c.clientHeight)*fy}
          tap=0;
        }else tap=e.timeStamp;
      }
    });
    c.addEventListener("dragstart",function(e){e.preventDefault()});
    showReaderChapter(readerState.idx);
  };
  document.addEventListener("keydown",function(e){
    var c=$("readerContent");
    if(!c||c.offsetParent===null||!isComic()||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
    if(e.key==="ArrowRight")go(manga?-1:1);
    else if(e.key==="ArrowLeft")go(manga?1:-1);
  });
})();
})();

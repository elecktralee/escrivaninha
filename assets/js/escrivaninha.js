(function(){
"use strict";
var $=function(id){return document.getElementById(id)};
var state={mode:"pdfmd",file:null,base:"documento",images:[],busy:false,pdfBytes:null};

/* ---------- tabs ---------- */
function setMode(mode){
  state.mode=mode;
  $("tabPdf").setAttribute("aria-selected",mode==="pdfmd"?"true":"false");
  $("tabDocx").setAttribute("aria-selected",mode==="docxmd"?"true":"false");
  $("tabOcr").setAttribute("aria-selected",mode==="ocr"?"true":"false");
  $("pdfOptions").hidden=mode!=="pdfmd";
  $("docxOptions").hidden=mode!=="docxmd";
  $("ocrOptions").hidden=mode!=="ocr";
  if(mode==="pdfmd"){
    $("dropTitle").textContent="Solte um PDF aqui";
    $("dropSub").textContent="ou clique para escolher — seu arquivo fica no seu aparelho";
    $("chooseBtn").textContent="Escolher PDF";
    $("cardFoot").textContent="PDF · sem cadastro · roda no navegador";
    $("fileInput").accept="application/pdf,.pdf";
  }else if(mode==="docxmd"){
    $("dropTitle").textContent="Solte um DOCX aqui";
    $("dropSub").textContent="Word atual (.docx) — títulos, listas, links e tabelas viram Markdown";
    $("chooseBtn").textContent="Escolher DOCX";
    $("cardFoot").textContent="DOCX · sem cadastro · roda no navegador · .doc antigo: salve como .docx antes";
    $("fileInput").accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }else{
    $("dropTitle").textContent="Solte um PDF, JPG ou PNG";
    $("dropSub").textContent="escaneado, foto ou print — o OCR extrai o texto aqui mesmo";
    $("chooseBtn").textContent="Escolher arquivo";
    $("cardFoot").textContent="PDF · JPG · PNG · OCR roda no navegador";
    $("fileInput").accept="application/pdf,.pdf,image/jpeg,image/png,.jpg,.jpeg,.png";
  }
}
$("tabPdf").addEventListener("click",function(){setMode("pdfmd")});
$("tabDocx").addEventListener("click",function(){setMode("docxmd")});
$("tabOcr").addEventListener("click",function(){setMode("ocr")});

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
  var lines=md.split("\n"),html="",listType=null,inTable=false;
  function closeList(){if(listType){html+="</"+listType+">";listType=null}}
  function inline(t){
    t=esc(t);
    t=t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g,function(m,alt,src){
      var real=imgMap[src];
      if(!real)return m; /* only images extracted by this page render */
      var safeAlt=alt.replace(/"/g,"&quot;");
      return '<img alt="'+safeAlt+'" src="'+real+'">';
    });
    t=t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+|#[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    t=t.replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>");
    t=t.replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<em>$2</em>");
    t=t.replace(/~~([^~]+)~~/g,"<s>$1</s>");
    t=t.replace(/`([^`]+)`/g,"<code>$1</code>");
    return t;
  }
  for(var i=0;i<lines.length;i++){
    var line=lines[i];
    var pg=line.match(/^<!--\s*(Página\s+\d+)\s*-->$/);
    if(pg){closeList();if(inTable){html+="</table>";inTable=false}
      html+='<div class="pgmark">'+esc(pg[1].toUpperCase())+"</div>";continue}
    if(/^\|.*\|$/.test(line.trim())){
      if(/^\|[\s:\-|]+\|$/.test(line.trim()))continue;
      var cells=line.trim().replace(/^\||\|$/g,"").split("|");
      if(!inTable){html+="<table>";inTable=true;
        html+="<tr>"+cells.map(function(c){return "<th>"+inline(c.trim())+"</th>"}).join("")+"</tr>";continue}
      html+="<tr>"+cells.map(function(c){return "<td>"+inline(c.trim())+"</td>"}).join("")+"</tr>";continue;
    }
    if(inTable){html+="</table>";inTable=false}
    var h=line.match(/^(#{1,6})\s+(.*)$/);
    if(h){closeList();
      html+="<h"+h[1].length+">"+inline(h[2])+"</h"+h[1].length+">";continue}
    var quote=line.match(/^>\s?(.*)$/);
    if(quote){closeList();html+="<blockquote>"+inline(quote[1])+"</blockquote>";continue}
    var li=line.match(/^\s*[-*]\s+(.*)$/);
    var oli=line.match(/^\s*\d+[.)]\s+(.*)$/);
    if(li||oli){
      var wanted=oli?"ol":"ul";
      if(listType!==wanted){closeList();html+="<"+wanted+">";listType=wanted}
      html+="<li>"+inline((oli||li)[1])+"</li>";continue;
    }
    closeList();
    if(/^---+$/.test(line.trim())){html+="<hr>";continue}
    if(!line.trim())continue;
    html+="<p>"+inline(line)+"</p>";
  }
  closeList();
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
  var isDocx=/\.docx$/i.test(file.name)||
    file.type==="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  var isOldDoc=/\.doc$/i.test(file.name)||file.type==="application/msword";
  if(isOldDoc){
    showWorkspace(file);
    setStatus("Arquivo .doc antigo não abre aqui. Abra no Word (ou LibreOffice), salve como .docx e solte o .docx de novo.",true);
    return;
  }
  if(!keepMode&&isDocx&&state.mode!=="docxmd"){
    setMode("docxmd");
    setStatus("DOCX detectado — mudei para a aba DOCX → Markdown.");
  }else if(!keepMode&&isPdf&&state.mode==="docxmd"){
    setMode("pdfmd");
    setStatus("PDF detectado — mudei para a aba PDF → Markdown.");
  }else if(!keepMode&&isImg&&state.mode!=="ocr"){
    setMode("ocr");
    setStatus("Imagem detectada — mudei para a aba OCR.");
  }
  if(state.mode==="pdfmd"&&!isPdf){
    showWorkspace(file);
    setStatus("Este arquivo não é um PDF. Na aba PDF → Markdown, solte um .pdf; DOCX vai na aba DOCX → Markdown e JPG/PNG no OCR.",true);
    return;
  }
  if(state.mode==="docxmd"&&!isDocx){
    showWorkspace(file);
    setStatus("Este arquivo não é um DOCX. Solte um .docx (Word atual); .doc antigo precisa ser salvo como .docx antes.",true);
    return;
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
  if(state.mode==="docxmd"){
    work=file.arrayBuffer().then(function(buf){
      return convertDocxToMd(file,new Uint8Array(buf));
    });
  }else if(isPdf){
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
 {id:"docxmd",cat:"Converter",icon:"DOC",color:"#2b579a",title:"DOCX para Markdown",
  desc:"Word atual (.docx) com títulos, negrito/itálico, listas, links, tabelas e notas; perdas declaradas."},
 {id:"ocr",cat:"Converter",icon:"OCR",color:"#8a5a2b",title:"OCR · texto de imagem",
  desc:"Extrai texto de PDF escaneado, JPG e PNG."},
 {id:"docxpdf",cat:"Converter",icon:"PDF",color:"#b3372a",title:"DOCX para PDF",
  desc:"Word atual vira PDF com títulos, listas e tabelas. .doc antigo precisa ser salvo como .docx."},
 {id:"scanpdf",cat:"Converter",icon:"🔍",color:"#8a5a2b",title:"PDF escaneado pesquisável",
  desc:"Mantém a imagem e acrescenta texto invisível para buscar e copiar (OCR)."},
 {id:"watermark",cat:"Editar e assinar",icon:"◈",color:"#5b5ea6",title:"Marca d'água",
  desc:"Texto ou imagem em todas as páginas, no centro ou em mosaico, com opacidade e ângulo."},
 {id:"printlayout",cat:"Páginas",icon:"▤",color:"#2b7a8a",title:"Layout de impressão",
  desc:"Várias páginas por folha, livreto, margem de encadernação e tamanho de papel personalizado."},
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
 {id:"latex",cat:"Ler e formatar",icon:"Σ",color:"#6b4fa1",title:"Editor de fórmulas LaTeX",
  desc:"Escolha o modelo, preencha os campos como no papel e veja a prévia grande. Código LaTeX só para copiar/baixar."},
 {id:"table",cat:"Ler e formatar",icon:"▤",color:"#2e6b4f",title:"Gerador de tabelas APA/LaTeX",
  desc:"Monte clicando nas células ou cole da planilha: prévia APA 7, LaTeX booktabs e Markdown para copiar/baixar."},
 {id:"pdfjpg",cat:"Converter",icon:"JPG",color:"#a03d63",title:"PDF para JPG",
  desc:"Cada página vira uma imagem JPG, baixada em .zip."},
 {id:"imgpdf",cat:"Converter",icon:"PDF",color:"#6b4fa1",title:"JPG/PNG para PDF",
  desc:"Transforme imagens num PDF, uma por página."},
 {id:"reader",cat:"Ler e formatar",icon:"LER",color:"#17505c",title:"Ler e-book e documento",
  desc:"PDF, Markdown, DOCX, DOC, CSS, SVG, EPUB, MOBI, AZW3, DjVu, FB2, TXT, RTF, ODT, PAGES, HTML, CSV, XML, LST e quadrinhos — com painel lateral (informação, comentário, tarefas, dicionário, anotações), modo leitura no celular e voz lendo. DRM/KFX é detectado e explicado."}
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
 docxpdf:{accept:".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document",multiple:false,runLabel:"Converter para PDF",
   title:"DOCX para PDF",desc:"Refaz o texto do Word em PDF A4: títulos, negrito/itálico, listas, tabelas e quebras de página. Imagens e cabeçalhos não entram; para fidelidade total use Salvar como PDF no Word.",
   dropTitle:"Solte o DOCX aqui",dropSub:"um arquivo por vez"},
 scanpdf:{accept:"application/pdf,.pdf",multiple:false,runLabel:"Tornar pesquisável",
   title:"PDF escaneado pesquisável",desc:"Lê cada página com OCR e coloca o texto invisível sobre a imagem original. Demora cerca de 10 a 30 s por página e baixa o idioma na primeira vez.",
   dropTitle:"Solte o PDF escaneado aqui",dropSub:"um arquivo por vez"},
 watermark:{accept:"application/pdf,.pdf",multiple:false,runLabel:"Aplicar marca d'água",
   title:"Marca d'água no PDF",desc:"Escreva um texto (ex.: RASCUNHO, CONFIDENCIAL) ou use uma imagem/logo. Escolha opacidade, ângulo e páginas.",
   dropTitle:"Solte o PDF aqui",dropSub:"um arquivo por vez"},
 printlayout:{accept:"application/pdf,.pdf",multiple:false,runLabel:"Montar para impressão",
   title:"Layout de impressão",desc:"Páginas por folha (2, 4, 6, 9…), livreto dobrado ao meio, margens, espaço entre páginas, margem de encadernação e tamanho de papel (A4, A3, Carta, personalizado).",
   dropTitle:"Solte o PDF aqui",dropSub:"um arquivo por vez"},
 reader:{accept:".pdf,.md,.markdown,.docx,.doc,.css,.svg,.epub,.mobi,.azw3,.azw,.kfx,.azw8,.prc,.djvu,.djv,.fb2,.txt,.rtf,.odt,.pages,.html,.htm,.csv,.xml,.lst,.cbz,.cbr,.cbt,.cb7",
   multiple:false,runLabel:"Baixar texto do livro (.txt)",
   title:"Ler e-book e documento",
   desc:"Solte o arquivo e leia aqui mesmo, com capítulos/páginas, sumário quando o livro traz um, e tamanho de letra ajustável. Nada é enviado para servidor. Cada formato tem limites próprios (DRM, layout fixo, compressões raras) — a lista completa fica em “Limites de cada formato neste leitor”, e o botão abaixo baixa o texto extraído quando o formato tem texto.",
   dropTitle:"Solte o e-book ou documento aqui",
   dropSub:"PDF · MD · DOCX · DOC · CSS · SVG · EPUB · MOBI · AZW3 · DjVu · FB2 · TXT · RTF · ODT · PAGES · HTML · CSV · XML · LST · CBZ · CBR · CBT · CB7"}
};
var toolState={id:null,files:[],org:[],busy:false};

(function renderToolGrid(){
  var grid=$("toolGrid");
  var order=["Converter","Páginas","Editar e assinar","Ler e formatar"];
  var CAT_SVG={
    "Converter":'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
    "Páginas":'<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    "Editar e assinar":'<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
    "Ler e formatar":'<path d="M4 5h6a3 3 0 013 3v12a2 2 0 00-2-2H4zM20 5h-6a3 3 0 00-3 3v12a2 2 0 012-2h7z"/>'
  };
  grid.className="tool-menu";grid.setAttribute("data-cat",order[0]);
  var rail=document.createElement("div");rail.className="tm-rail";
  rail.innerHTML='<span class="tm-star" aria-hidden="true">✦</span>';
  var panel=document.createElement("div");panel.className="tm-panel";
  panel.innerHTML='<h3 class="tm-title">Ferramentas <small id="tmCat"></small></h3>';
  grid.appendChild(rail);grid.appendChild(panel);
  function setCat(cat){
    grid.setAttribute("data-cat",cat);
    rail.querySelectorAll("button").forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-cat")===cat?"true":"false")});
    var t=$("tmCat");if(t)t.textContent=cat;
  }
  order.forEach(function(cat,i){
    var rb=document.createElement("button");rb.type="button";rb.setAttribute("data-cat",cat);
    rb.setAttribute("aria-label",cat);rb.title=cat;rb.setAttribute("aria-pressed","false");
    rb.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+CAT_SVG[cat]+"</svg>";
    rb.addEventListener("click",function(){setCat(cat);var sb=$("toolSearch");if(sb&&sb.value){sb.value="";sb.dispatchEvent(new Event("input"))}});
    rail.appendChild(rb);
    if(i===order.length-1)return;
  });
  setCat(order[0]);
  order.forEach(function(cat){
    var group=document.createElement("div");
    group.className="tool-group";group.setAttribute("data-cat",cat);
    group.innerHTML="<h3>"+cat+'</h3><div class="tool-grid"></div>';
    var inner=group.querySelector(".tool-grid");
    TOOLS.filter(function(t){return t.cat===cat}).forEach(function(t){
      var b=document.createElement("button");
      b.className="tool-card";b.setAttribute("aria-pressed","false");
      b.setAttribute("data-tool-id",t.id);
      b.innerHTML='<span class="ic" style="background:'+t.color+'">'+t.icon+"</span>"+
        "<span><h3>"+t.title+"</h3><p>"+t.desc+"</p></span>";
      b.addEventListener("click",function(){setCat(t.cat);selectTool(t.id,b)});
      inner.appendChild(b);
    });
    panel.appendChild(group);
  });
  var search=$("toolSearch"),count=$("toolSearchCount");
  function norm(x){return x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")}
  search.addEventListener("input",function(){
    var q=norm(search.value.trim()),shown=0;
    grid.classList.toggle("searching",!!q);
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
    var empty=panel.querySelector(".tool-empty");
    if(q&&!shown&&!empty){
      empty=document.createElement("p");empty.className="tool-empty";
      empty.textContent="Nenhuma ferramenta com esse nome. Tente “juntar”, “epub” ou “referência”.";
      panel.appendChild(empty);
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
  if(id==="latex"){
    $("toolPanel").classList.remove("show");
    var calm=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("formulas").scrollIntoView({behavior:calm?"auto":"smooth",block:"start"});
    setTimeout(function(){var f=document.querySelector("#latexFields input");if(f)f.focus({preventScroll:true})},calm?50:450);
    return;
  }
  if(id==="table"){
    $("toolPanel").classList.remove("show");
    var calmT=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("tabelas").scrollIntoView({behavior:calmT?"auto":"smooth",block:"start"});
    setTimeout(function(){var f=document.querySelector("#tableGrid input");if(f)f.focus({preventScroll:true})},calmT?50:450);
    return;
  }
  if(id==="md"||id==="docxmd"||id==="ocr"){
    setMode(id==="md"?"pdfmd":id==="docxmd"?"docxmd":"ocr");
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
      '<li><strong>PDF</strong> — texto extraído página a página; com sumário interno, páginas viram capítulos simples. Painel, anotações e voz usam o texto extraído. PDF com senha pede a senha aqui no navegador. PDF escaneado/sem texto aparece como imagem da página e avisa para usar OCR; layout, colunas, tabelas e fórmulas podem sair simplificados.</li>'+
      '<li><strong>Markdown (.md)</strong> — títulos viram capítulos, com listas, tabelas, citações, código e notas; HTML cru aparece como texto, sem executar, e imagens externas não são baixadas.</li>'+
      '<li><strong>DOCX</strong> — estrutura do Word simplificada para leitura, com títulos, listas, tabelas, links, notas e imagens; equações, caixas de texto, comentários e cabeçalho/rodapé são declarados como perda.</li>'+
      '<li><strong>DOC antigo</strong> — tenta extrair texto legível do binário, sem executar macro; a extração é heurística e pode falhar ou vir incompleta. Se não der confiável, salve como .docx no Word/LibreOffice.</li>'+
      '<li><strong>CSS</strong> — código legível com destaque simples e resumo de regras/variáveis/mídia; não é aplicado à página e importações externas não são baixadas.</li>'+
      '<li><strong>SVG</strong> — imagem sanitizada, texto embutido e código original como texto; scripts, eventos, animações e links/imagens externos são removidos.</li>'+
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
  }else if(id==="scanpdf"){
    o.innerHTML=
      field("Idioma do texto",'<select id="optScanLang"><option value="por">Português</option><option value="eng">Inglês</option><option value="por+eng">Português + inglês</option><option value="spa">Espanhol</option></select>')+
      '<label class="pill"><input type="checkbox" id="optScanOnly" checked> Pular páginas que já têm texto</label>';
  }else if(id==="watermark"){
    o.innerHTML=
      field("Texto",'<input type="text" id="optWmText" value="RASCUNHO" placeholder="deixe vazio para usar só imagem">')+
      field("ou imagem/logo (PNG ou JPG)",'<input type="file" id="optWmImg" accept="image/png,image/jpeg">')+
      field("Posição",'<select id="optWmMode"><option value="center">Centro</option><option value="tile">Mosaico (repetida)</option></select>')+
      field("Tamanho (texto em pt; imagem em % da largura)",'<input type="number" id="optWmSize" value="72" min="8" max="400" style="width:96px">')+
      field("Opacidade %",'<input type="number" id="optWmOpacity" value="25" min="3" max="100" style="width:96px">')+
      field("Ângulo",'<input type="number" id="optWmAngle" value="45" min="-180" max="180" style="width:96px">')+
      field("Cor do texto",'<input type="color" id="optWmColor" value="#888888">')+
      field("Páginas (ex.: 1, 3-5)",'<input type="text" id="optWmPages" placeholder="vazio = todas">');
  }else if(id==="printlayout"){
    o.innerHTML=
      field("Montagem",'<select id="optPlMode"><option value="nup">Várias páginas por folha</option><option value="booklet">Livreto (frente e verso, dobrado)</option></select>')+
      field("Páginas por folha",'<select id="optPlPer"><option>1</option><option selected>2</option><option>4</option><option>6</option><option>8</option><option>9</option><option>12</option><option>16</option></select>')+
      field("Papel",'<select id="optPlSheet"><option value="a4">A4</option><option value="a3">A3</option><option value="a5">A5</option><option value="letter">Carta</option><option value="legal">Ofício</option><option value="custom">Personalizado…</option></select>')+
      field("Largura × altura (mm, se personalizado)",'<span style="display:flex;gap:6px"><input type="number" id="optPlW" value="210" min="50" style="width:84px"><input type="number" id="optPlH" value="297" min="50" style="width:84px"></span>')+
      field("Orientação",'<select id="optPlOrient"><option value="auto">Automática</option><option value="portrait">Retrato</option><option value="landscape">Paisagem</option></select>')+
      field("Margem (mm)",'<input type="number" id="optPlMargin" value="10" min="0" max="60" style="width:84px">')+
      field("Espaço entre páginas (mm)",'<input type="number" id="optPlGap" value="4" min="0" max="40" style="width:84px">')+
      field("Margem de encadernação (mm)",'<input type="number" id="optPlGutter" value="0" min="0" max="40" style="width:84px">')+
      '<label class="pill"><input type="checkbox" id="optPlBorder"> Moldura em volta de cada página</label>'+
      '<label class="pill"><input type="checkbox" id="optPlMarks" checked> Marca de dobra (livreto)</label>';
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
    if(id==="docxpdf")return isDocxFile(f);
    if(id==="merge"||id==="split"||id==="compress"||id==="removepages"||id==="pagenum"||id==="sign")
      return isPdfFile(f)||isDocxFile(f);
    if(id==="reader")
      return /\.(pdf|md|markdown|docx|doc|css|svg|epub|mobi|azw3|azw|kfx|azw8|prc|djvu|djv|fb2|txt|rtf|odt|pages|html|htm|csv|xml|lst|cbz|cbr|cbt|cb7)$/i.test(f.name)||f.type==="application/pdf";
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
/* ---------- leva 1: DOCX→PDF, PDF de varredura pesquisável, marca d'água, layout de impressão ---------- */
var PT_MM=72/25.4;
function winAnsi(s){return String(s||"").replace(/[\u2010-\u2012]/g,"-").replace(/\u00a0/g," ").replace(/[^\u0020-\u007e\u00a1-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u20ac]/g,"?")}
function sheetSizePt(kind,wMm,hMm){
  var m={a4:[595.28,841.89],a3:[841.89,1190.55],a5:[419.53,595.28],letter:[612,792],legal:[612,1008]};
  if(kind==="custom")return [Math.max(50,(+wMm||210))*PT_MM,Math.max(50,(+hMm||297))*PT_MM];
  return m[kind]||m.a4;
}
/* --- DOCX -> blocos --- */
function docxToPdfBlocks(bytes){
  if(typeof JSZip==="undefined")return Promise.reject(new Error("A biblioteca de .zip não carregou."));
  var W="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  return JSZip.loadAsync(bytes).then(function(zip){
    var f=zip.file("word/document.xml");
    if(!f)throw new Error("Este arquivo não parece um DOCX válido.");
    return f.async("string");
  }).then(function(xml){
    var doc=new DOMParser().parseFromString(xml,"application/xml");
    var body=doc.getElementsByTagNameNS(W,"body")[0];
    if(!body)throw new Error("Não achei o corpo do documento.");
    function kids(el,name){return Array.prototype.filter.call(el.childNodes,function(n){return n.nodeType===1&&n.localName===name})}
    function on(el){if(!el)return false;var v=el.getAttributeNS(W,"val");return v!=="0"&&v!=="false"&&v!=="none"}
    function para(p){
      var runs=[],pPr=kids(p,"pPr")[0],style="",jc="left",bullet=false,pb=false;
      if(pPr){
        var ps=kids(pPr,"pStyle")[0];if(ps)style=ps.getAttributeNS(W,"val")||"";
        var j=kids(pPr,"jc")[0];if(j)jc=j.getAttributeNS(W,"val")||"left";
        bullet=!!kids(pPr,"numPr")[0]||/list|lista|marcador/i.test(style);pb=!!kids(pPr,"pageBreakBefore")[0];
      }
      function collect(node,inherit){
        Array.prototype.forEach.call(node.childNodes,function(n){
          if(n.nodeType!==1)return;
          if(n.localName==="r"){
            var rPr=kids(n,"rPr")[0],b=inherit.b,i=inherit.i;
            if(rPr){var rb=kids(rPr,"b")[0],ri=kids(rPr,"i")[0];if(rb)b=on(rb);if(ri)i=on(ri)}
            Array.prototype.forEach.call(n.childNodes,function(c){
              if(c.nodeType!==1)return;
              if(c.localName==="t")runs.push({t:c.textContent,b:b,i:i});
              else if(c.localName==="tab")runs.push({t:"    ",b:b,i:i});
              else if(c.localName==="br"){
                if(c.getAttributeNS(W,"type")==="page")runs.push({pagebreak:true});else runs.push({t:"\n",b:b,i:i});
              }
            });
          }else if(n.localName==="hyperlink"||n.localName==="smartTag"||n.localName==="sdt"||n.localName==="sdtContent"||n.localName==="ins")collect(n,inherit);
        });
      }
      collect(p,{b:false,i:false});
      var m=style.match(/^(?:heading|t[ií]tulo)\s*([1-6])/i),level=m?+m[1]:(/^title$|^t[ií]tulo$/i.test(style)?1:0);
      return {kind:"p",runs:runs,jc:jc,level:level,bullet:bullet,pagebreak:pb};
    }
    var blocks=[];
    Array.prototype.forEach.call(body.childNodes,function(n){
      if(n.nodeType!==1)return;
      if(n.localName==="p")blocks.push(para(n));
      else if(n.localName==="tbl"){
        var rows=kids(n,"tr").map(function(tr){
          return kids(tr,"tc").map(function(tc){
            return kids(tc,"p").map(function(p){return para(p).runs.map(function(r){return r.t||""}).join("")}).join("\n");
          });
        });
        if(rows.length)blocks.push({kind:"table",rows:rows});
      }
    });
    return blocks;
  });
}
function blocksToPdf(blocks,opts){
  opts=opts||{};
  var PL=PDFLib;
  return PL.PDFDocument.create().then(function(pdf){
    return Promise.all([pdf.embedFont(PL.StandardFonts.TimesRoman),pdf.embedFont(PL.StandardFonts.TimesRomanBold),
      pdf.embedFont(PL.StandardFonts.TimesRomanItalic),pdf.embedFont(PL.StandardFonts.TimesRomanBoldItalic)]).then(function(F){
      var size=sheetSizePt("a4"),PW=size[0],PH=size[1],M=opts.margin||72;
      var page=pdf.addPage([PW,PH]),y=PH-M,pageNo=1;
      function fnt(b,i){return F[(b?1:0)+(i?2:0)]}
      function newPage(){page=pdf.addPage([PW,PH]);y=PH-M;pageNo++}
      function need(h){if(y-h<M)newPage()}
      function layout(runs,width,fs){
        var lines=[[]],lineW=0,sp;
        runs.forEach(function(r){
          if(r.pagebreak)return;
          String(r.t||"").split(/(\n)/).forEach(function(seg){
            if(seg==="\n"){lines.push([]);lineW=0;return}
            seg.split(/(\s+)/).forEach(function(tok){
              if(!tok)return;
              var f=fnt(r.b,r.i),t=winAnsi(tok),w=f.widthOfTextAtSize(t,fs);
              if(/^\s+$/.test(tok)){if(lineW===0)return;lines[lines.length-1].push({t:" ",f:f,w:f.widthOfTextAtSize(" ",fs),sp:true});lineW+=f.widthOfTextAtSize(" ",fs);return}
              if(lineW+w>width&&lineW>0){
                var last=lines[lines.length-1];while(last.length&&last[last.length-1].sp){lineW-=last.pop().w}
                lines.push([]);lineW=0;
              }
              lines[lines.length-1].push({t:t,f:f,w:w});lineW+=w;
            });
          });
        });
        return lines;
      }
      function drawLines(lines,x0,width,fs,lh,jc,blockIdx){
        lines.forEach(function(line,li){
          need(lh);
          var total=line.reduce(function(a,t){return a+t.w},0),x=x0,gap=0;
          if(jc==="center")x=x0+(width-total)/2;
          else if(jc==="right")x=x0+width-total;
          else if(jc==="both"&&li<lines.length-1){
            var sps=line.filter(function(t){return t.sp}).length;
            if(sps)gap=(width-total)/sps;
          }
          line.forEach(function(t){
            if(!t.sp||gap===0){if(!t.sp)page.drawText(t.t,{x:x,y:y-fs,size:fs,font:t.f})}
            x+=t.w+(t.sp?gap:0);
          });
          y-=lh;
        });
      }
      blocks.forEach(function(b){
        if(b.kind==="p"){
          if(b.pagebreak||b.runs.some(function(r){return r.pagebreak}))newPage();
          var lvl=b.level,fs=lvl===1?18:lvl===2?15:lvl>=3?13:12;
          var runs=b.runs.map(function(r){return lvl?{t:r.t,b:true,i:r.i,pagebreak:r.pagebreak}:r});
          if(b.bullet)runs=[{t:"\u2022 "}].concat(runs);
          var txt=runs.map(function(r){return r.t||""}).join("").trim();
          if(!txt){y-=fs*0.8;return}
          var lines=layout(runs,PW-2*M-(b.bullet?14:0),fs),lh=fs*1.32;
          if(lvl)need(lh*2+8);
          drawLines(lines,M+(b.bullet?14:0),PW-2*M-(b.bullet?14:0),fs,lh,b.jc==="both"&&!lvl?"both":b.jc==="center"?"center":b.jc==="right"?"right":"left");
          y-=lvl?6:4;
        }else if(b.kind==="table"){
          var cols=Math.max.apply(null,b.rows.map(function(r){return r.length})),cw=(PW-2*M)/cols,fs2=10,pad=4;
          b.rows.forEach(function(r,ri){
            var cells=[];for(var c=0;c<cols;c++)cells.push(layout([{t:r[c]||"",b:ri===0}],cw-2*pad,fs2));
            var h=Math.max.apply(null,cells.map(function(l){return l.length}))*fs2*1.3+2*pad;
            need(h);
            for(var c2=0;c2<cols;c2++){
              var x=M+c2*cw;
              page.drawRectangle({x:x,y:y-h,width:cw,height:h,borderColor:PL.rgb(0.35,0.35,0.35),borderWidth:0.6});
              var yy=y-pad;
              cells[c2].forEach(function(line){
                var xx=x+pad;line.forEach(function(t){if(!t.sp)page.drawText(t.t,{x:xx,y:yy-fs2,size:fs2,font:t.f});xx+=t.w});
                yy-=fs2*1.3;
              });
            }
            y-=h;
          });
          y-=8;
        }
      });
      var pages=pdf.getPages();
      pages.forEach(function(pg,i){
        var s=String(i+1),w=F[0].widthOfTextAtSize(s,10);
        pg.drawText(s,{x:(PW-w)/2,y:M/2-4,size:10,font:F[0],color:PL.rgb(0.35,0.35,0.35)});
      });
      return pdf.save();
    });
  });
}
function runDocxPdf(files){
  var f=files[0];
  if(/\.doc$/i.test(f.name)&&!isDocxFile(f))throw new Error("Este é um .doc antigo (Word 97-2003). Abra no Word, use Arquivo → Salvar como → .docx e envie de novo.");
  return fileBytes(f).then(docxToPdfBlocks).then(function(blocks){
    setToolProgress(0.6);return blocksToPdf(blocks);
  }).then(function(bytes){
    addResult(new Blob([bytes],{type:"application/pdf"}),baseName(f.name)+".pdf","texto, títulos, listas e tabelas");
    setToolStatus("Pronto. Esta conversão refaz o texto no navegador: imagens, caixas de texto, cabeçalho/rodapé e a fonte original do Word não entram. Para fidelidade total, use Salvar como PDF no Word.");
  });
}
/* --- PDF de varredura -> pesquisável --- */
function ocrWordsOf(data){
  var out=[];
  (data.blocks||[]).forEach(function(b){(b.paragraphs||[]).forEach(function(p){(p.lines||[]).forEach(function(l){(l.words||[]).forEach(function(w){
    if(w.text&&w.text.trim()&&w.bbox)out.push(w);
  })})})});
  return out;
}
function runScanPdf(files){
  var f=files[0],lang=$("optScanLang").value,only=$("optScanOnly").checked;
  var inBytes,pdfjs,outDoc,font,pageCount,total=0;
  return fileBytes(f).then(function(bytes){
    inBytes=bytes;
    return Promise.all([loadPdf(bytes.slice(0)),pdfLibDoc(bytes.slice(0))]);
  }).then(function(r){
    pdfjs=r[0];outDoc=r[1];pageCount=pdfjs.numPages;
    return outDoc.embedFont(PDFLib.StandardFonts.Helvetica);
  }).then(function(fo){
    font=fo;
    var chain=Promise.resolve(),skipped=0;
    for(var n=1;n<=pageCount;n++)(function(num){
      chain=chain.then(function(){
        setToolProgress(0.05+0.9*(num-1)/pageCount);
        setToolStatus("Página "+num+" de "+pageCount+" — lendo o texto…");
        return pdfjs.getPage(num).then(function(page){
          var hasText=only?page.getTextContent().then(function(tc){return tc.items.filter(function(i){return i.str&&i.str.trim()}).length>20}):Promise.resolve(false);
          return hasText.then(function(has){
            if(has){skipped++;return}
            return renderPageCanvas(page,2200,3.5).then(function(canvas){
              return getOcrWorker(lang).then(function(w){
                return w.setParameters({tessedit_pageseg_mode:"1",user_defined_dpi:"300"}).then(function(){
                  return w.recognize(canvas,{},{text:true,blocks:true});
                });
              }).then(function(res){
                var op=outDoc.getPage(num-1),sz=op.getSize();
                var rot=op.getRotation().angle%360;
                var sx=sz.width/canvas.width,sy=sz.height/canvas.height;
                if(rot!==0)return;
                ocrWordsOf(res.data).forEach(function(w){
                  var t=winAnsi(w.text);
                  var bw=(w.bbox.x1-w.bbox.x0)*sx,bh=(w.bbox.y1-w.bbox.y0)*sy;
                  var fw=font.widthOfTextAtSize(t,1)||1;
                  var size=Math.max(2,Math.min(bw/fw,bh*1.25));
                  try{op.drawText(t,{x:w.bbox.x0*sx,y:sz.height-w.bbox.y1*sy+bh*0.2,size:size,font:font,opacity:0});total++}catch(e){}
                });
              });
            });
          });
        });
      });
    })(n);
    return chain.then(function(){return skipped});
  }).then(function(skipped){
    return outDoc.save().then(function(bytes){
      addResult(new Blob([bytes],{type:"application/pdf"}),baseName(f.name)+"-pesquisavel.pdf",total+" palavras reconhecidas");
      setToolStatus("Pronto: o PDF mantém a imagem original e ganhou uma camada de texto invisível, então dá para buscar e copiar."+(skipped?" "+skipped+" página(s) já tinham texto e foram deixadas como estavam.":"")+" Confira a leitura em trechos importantes: OCR pode errar.");
    });
  });
}
/* --- marca d'água --- */
function hexRgb(h){var m=/^#?([0-9a-f]{6})$/i.exec(h||"");var n=m?parseInt(m[1],16):0x888888;return PDFLib.rgb((n>>16&255)/255,(n>>8&255)/255,(n&255)/255)}
function runWatermark(files){
  var f=files[0],text=winAnsi($("optWmText").value.trim()),imgFile=$("optWmImg").files[0];
  if(!text&&!imgFile)throw new Error("Escreva o texto da marca d'água ou escolha uma imagem.");
  var op=Math.max(0.03,Math.min(1,(+$("optWmOpacity").value||25)/100)),angle=+$("optWmAngle").value||0;
  var mode=$("optWmMode").value,sizeOpt=+$("optWmSize").value||60,color=hexRgb($("optWmColor").value);
  var pagesText=$("optWmPages").value.trim();
  return Promise.all([fileBytes(f),imgFile?fileBytes(imgFile):null]).then(function(r){
    return pdfLibDoc(r[0]).then(function(doc){
      var total=doc.getPageCount(),sel=null;
      if(pagesText){sel=[];parseRanges(pagesText,total).forEach(function(g){g.forEach(function(i){if(sel.indexOf(i)<0)sel.push(i)})});
        if(!sel.length)throw new Error("Páginas inválidas para um PDF de "+total+" páginas.")}
      return Promise.all([doc.embedFont(PDFLib.StandardFonts.HelveticaBold),
        r[1]?(/png$/i.test(imgFile.name)||imgFile.type==="image/png"?doc.embedPng(r[1]):doc.embedJpg(r[1])):null]).then(function(res){
        var font=res[0],img=res[1];
        doc.getPages().forEach(function(pg,i){
          if(sel&&sel.indexOf(i)<0)return;
          var s=pg.getSize(),rad=angle*Math.PI/180;
          function stamp(cx,cy){
            var w,h;
            if(img){
              w=s.width*sizeOpt/100;h=w*img.height/img.width;
            }else{w=font.widthOfTextAtSize(text,sizeOpt);h=sizeOpt}
            /* ponto de origem tal que o centro do desenho fique em (cx,cy) depois de girar */
            var ox=cx-(w/2*Math.cos(rad)-h/2*Math.sin(rad)),oy=cy-(w/2*Math.sin(rad)+h/2*Math.cos(rad));
            if(img)pg.drawImage(img,{x:ox,y:oy,width:w,height:h,rotate:PDFLib.degrees(angle),opacity:op});
            else pg.drawText(text,{x:ox,y:oy,size:sizeOpt,font:font,color:color,opacity:op,rotate:PDFLib.degrees(angle)});
          }
          if(mode==="tile"){
            var stepX=Math.max(120,(img?s.width*sizeOpt/100:font.widthOfTextAtSize(text,sizeOpt))*1.5),stepY=stepX*0.7;
            for(var yy=-s.height*0.1;yy<s.height*1.1;yy+=stepY)for(var xx=-s.width*0.1;xx<s.width*1.1;xx+=stepX)stamp(xx,yy);
          }else stamp(s.width/2,s.height/2);
        });
        return doc.save();
      });
    });
  }).then(function(bytes){
    addResult(new Blob([bytes],{type:"application/pdf"}),baseName(f.name)+"-marca.pdf",pagesText?"páginas "+pagesText:"todas as páginas");
    setToolStatus("Pronto. A marca fica desenhada por cima do conteúdo (não é uma camada removível).");
  });
}
/* --- layout de impressão --- */
function runPrintLayout(files){
  var f=files[0],mode=$("optPlMode").value,per=+$("optPlPer").value||1,sheet=$("optPlSheet").value;
  var orient=$("optPlOrient").value,mar=(+$("optPlMargin").value||0)*PT_MM,gap=(+$("optPlGap").value||0)*PT_MM;
  var gut=(+$("optPlGutter").value||0)*PT_MM,border=$("optPlBorder").checked,marks=$("optPlMarks").checked;
  var sz=sheetSizePt(sheet,$("optPlW").value,$("optPlH").value),sw=Math.min(sz[0],sz[1]),sh=Math.max(sz[0],sz[1]);
  return fileBytes(f).then(function(bytes){
    return PDFLib.PDFDocument.load(bytes,{ignoreEncryption:false}).then(function(src){
      return PDFLib.PDFDocument.create().then(function(out){
        var srcPages=src.getPages(),n=srcPages.length;
        return out.embedPages(srcPages).then(function(emb){
          var cols,rows,order=[];
          if(mode==="booklet"){
            cols=2;rows=1;var N=Math.ceil(n/4)*4;
            for(var k=0;k<N/4;k++){order.push([N-1-2*k,2*k]);order.push([2*k+1,N-2-2*k])}
            order=order.map(function(p){return p.map(function(i){return i<n?i:-1})});
          }else{
            var g={1:[1,1],2:[2,1],4:[2,2],6:[3,2],8:[4,2],9:[3,3],12:[4,3],16:[4,4]}[per]||[1,1];
            cols=g[0];rows=g[1];
            for(var i=0;i<n;i+=per){var grp=[];for(var j=0;j<per;j++)grp.push(i+j<n?i+j:-1);order.push(grp)}
          }
          var landscape=orient==="landscape"||(orient==="auto"&&cols>rows);
          var PW=landscape?sh:sw,PH=landscape?sw:sh;
          order.forEach(function(grp,si){
            var page=out.addPage([PW,PH]);
            var left=mar+((si%2===0)?gut:0),right=mar+((si%2===1)?gut:0);
            var cw=(PW-left-right-(cols-1)*gap)/cols,ch=(PH-2*mar-(rows-1)*gap)/rows;
            grp.forEach(function(idx,k){
              var c=k%cols,r=Math.floor(k/cols),x0=left+c*(cw+gap),y0=PH-mar-(r+1)*ch-r*gap;
              if(border)page.drawRectangle({x:x0,y:y0,width:cw,height:ch,borderColor:PDFLib.rgb(0.6,0.6,0.6),borderWidth:0.5});
              if(idx<0)return;
              var e=emb[idx],pw=e.width,ph=e.height,s=Math.min(cw/pw,ch/ph);
              page.drawPage(e,{x:x0+(cw-pw*s)/2,y:y0+(ch-ph*s)/2,xScale:s,yScale:s});
            });
            if(marks&&mode==="booklet"){
              page.drawLine({start:{x:PW/2,y:PH-mar/2},end:{x:PW/2,y:PH-mar/4},thickness:0.5,color:PDFLib.rgb(0.4,0.4,0.4)});
              page.drawLine({start:{x:PW/2,y:mar/4},end:{x:PW/2,y:mar/2},thickness:0.5,color:PDFLib.rgb(0.4,0.4,0.4)});
            }
          });
          return out.save().then(function(b){return {bytes:b,sheets:order.length,n:n}});
        });
      });
    });
  }).then(function(r){
    addResult(new Blob([r.bytes],{type:"application/pdf"}),baseName(f.name)+(mode==="booklet"?"-livreto":"-impressao")+".pdf",r.sheets+" folha(s)");
    setToolStatus(mode==="booklet"
      ?"Pronto: "+r.sheets+" lados de folha. Imprima frente e verso (virando na borda curta), dobre ao meio e grampeie."
      :"Pronto: "+r.n+" página(s) em "+r.sheets+" folha(s). Na impressora, escolha tamanho real (100%), não 'ajustar à página'.");
  });
}
function runTool(id,files){
  var base=baseName(files[0].name);
  if(id==="docxpdf")return Promise.resolve().then(function(){return runDocxPdf(files)});
  if(id==="scanpdf")return runScanPdf(files);
  if(id==="watermark")return Promise.resolve().then(function(){return runWatermark(files)});
  if(id==="printlayout")return runPrintLayout(files);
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

/* ---------- DOCX → Markdown ----------
   Lê a estrutura interna do .docx (word/document.xml e partes ligadas)
   no navegador, reaproveitando docxLoad/zipText acima. Não é o layout
   do Word: é o conteúdo estruturado — títulos, parágrafos, ênfase,
   listas, links, tabelas, notas e imagens separadas — com as perdas
   declaradas no painel do original, no status e, se a opção estiver
   ligada, no fim do Markdown. */
/*DOCX-MD-START*/
function docxMdEscape(s){
  return String(s||"")
    .replace(/\\/g,"\\\\").replace(/`/g,"\\`").replace(/\*/g,"\\*")
    .replace(/_/g,"\\_").replace(/\[/g,"\\[").replace(/\]/g,"\\]")
    .replace(/</g,"\\<").replace(/>/g,"\\>");
}
function docxMdWrap(md,html,plain,before,after,tag){
  if(!md.trim())return {md:md,html:html,plain:plain};
  var lead=(md.match(/^\s+/)||[""])[0],trail=(md.match(/\s+$/)||[""])[0];
  var core=md.slice(lead.length,md.length-trail.length);
  return {
    md:lead+before+core+after+trail,
    html:tag?("<"+tag+">"+html+"</"+tag+">"):html,
    plain:plain
  };
}
function docxMdHeadingLevel(styleName,outline){
  var name=String(styleName||"").trim();
  var m=name.match(/^(?:heading|t[ií]tulo|titre|überschrift)\s*([1-9])$/i);
  if(m)return Math.min(6,parseInt(m[1],10));
  if(/^(title|t[ií]tulo do documento)$/i.test(name))return 1;
  if(outline!==null&&outline!==undefined&&outline!==""&&!isNaN(parseInt(outline,10))){
    var n=parseInt(outline,10);
    if(n>=0&&n<=5)return n+1;
  }
  return 0;
}
function docxMdIsQuoteStyle(styleName){
  return /^(quote|intense quote|cita[cç][aã]o|cita[cç][aã]o intensa|block quote)$/i
    .test(String(styleName||"").trim());
}
/*DOCX-MD-END*/

var A_NS="http://schemas.openxmlformats.org/drawingml/2006/main";
var WP_NS="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
var M_NS="http://schemas.openxmlformats.org/officeDocument/2006/math";
var CP_NS="http://schemas.openxmlformats.org/package/2006/metadata/core-properties";
var DC_NS="http://purl.org/dc/elements/1.1/";

function docxAttr(node,name){
  if(!node)return "";
  return node.getAttributeNS(W_NS,name)||node.getAttribute("w:"+name)||
    node.getAttribute(name)||"";
}
function docxChildEls(node){
  return Array.prototype.slice.call(node.childNodes).filter(function(n){return n.nodeType===1});
}
function docxDirectChild(node,tag){
  var kids=docxChildEls(node);
  for(var i=0;i<kids.length;i++)if(kids[i].localName===tag)return kids[i];
  return null;
}
function docxDesc(node,ns,tag){
  return Array.prototype.slice.call(node.getElementsByTagNameNS(ns,tag));
}
function docxOnOff(parent,tag){
  var el=parent?docxDirectChild(parent,tag):null;
  if(!el)return null;
  var v=docxAttr(el,"val");
  if(/^(false|0|off|none)$/i.test(v))return false;
  return true;
}
function docxParseStyles(xml){
  var map={};
  if(!xml)return map;
  var doc=parseXml(xml);
  docxDesc(doc,W_NS,"style").forEach(function(st){
    var id=docxAttr(st,"styleId");
    if(!id)return;
    var nameEl=docxDirectChild(st,"name");
    var basedEl=docxDirectChild(st,"basedOn");
    var pPr=docxDirectChild(st,"pPr"),rPr=docxDirectChild(st,"rPr");
    var outlineEl=pPr?docxDirectChild(pPr,"outlineLvl"):null;
    map[id]={
      id:id,
      name:nameEl?docxAttr(nameEl,"val"):id,
      basedOn:basedEl?docxAttr(basedEl,"val"):"",
      outline:outlineEl?docxAttr(outlineEl,"val"):"",
      pPr:pPr,rPr:rPr
    };
  });
  return map;
}
function docxStyleChain(styles,id){
  var chain=[],seen={},cur=id;
  while(cur&&styles[cur]&&!seen[cur]){
    seen[cur]=true;chain.push(styles[cur]);cur=styles[cur].basedOn;
  }
  return chain;
}
function docxStyleName(styles,id){
  var chain=docxStyleChain(styles,id);
  return chain.length?chain[0].name:(id||"");
}
function docxStyleProp(styles,id,part,tag){
  var chain=docxStyleChain(styles,id);
  for(var i=0;i<chain.length;i++){
    var holder=part==="p"?chain[i].pPr:chain[i].rPr;
    if(holder){
      var v=docxOnOff(holder,tag);
      if(v!==null)return v;
    }
  }
  return null;
}
function docxParseNumbering(xml){
  var nums={},abstracts={};
  if(!xml)return {nums:nums,abstracts:abstracts};
  var doc=parseXml(xml);
  docxDesc(doc,W_NS,"abstractNum").forEach(function(ab){
    var id=docxAttr(ab,"abstractNumId"),levels={};
    docxChildEls(ab).filter(function(n){return n.localName==="lvl"}).forEach(function(lvl){
      var ilvl=docxAttr(lvl,"ilvl")||"0";
      var fmt=docxDirectChild(lvl,"numFmt"),start=docxDirectChild(lvl,"start");
      levels[ilvl]={
        format:fmt?docxAttr(fmt,"val"):"bullet",
        start:start?parseInt(docxAttr(start,"val"),10)||1:1
      };
    });
    abstracts[id]=levels;
  });
  docxDesc(doc,W_NS,"num").forEach(function(num){
    var id=docxAttr(num,"numId"),ab=docxDirectChild(num,"abstractNumId");
    if(id&&ab)nums[id]=docxAttr(ab,"val");
  });
  return {nums:nums,abstracts:abstracts};
}
function docxParseRels(xml){
  var map={};
  if(!xml)return map;
  var doc=parseXml(xml);
  Array.prototype.slice.call(doc.getElementsByTagNameNS(REL_NS,"Relationship"))
    .forEach(function(rel){
      map[rel.getAttribute("Id")]={
        type:rel.getAttribute("Type")||"",
        target:rel.getAttribute("Target")||"",
        mode:rel.getAttribute("TargetMode")||""
      };
    });
  return map;
}
function docxResolveTarget(target){
  var t=String(target||"").replace(/\\/g,"/");
  if(t.charAt(0)==="/")return t.slice(1);
  var parts=("word/"+t).split("/"),out=[];
  parts.forEach(function(part){
    if(part===".." )out.pop();
    else if(part&&part!==".")out.push(part);
  });
  return out.join("/");
}
function docxMimeFor(name){
  var ext=(String(name).split(".").pop()||"").toLowerCase();
  return {png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",
    bmp:"image/bmp",webp:"image/webp",svg:"image/svg+xml",tif:"image/tiff",
    tiff:"image/tiff"}[ext]||"application/octet-stream";
}
function docxSafeImageName(path,n,used){
  var base=String(path||"imagem").split("/").pop()||("imagem-"+n);
  base=base.replace(/[^\w.\-]+/g,"-").replace(/^-+|-+$/g,"")||("imagem-"+n+".png");
  if(!/\.[a-z0-9]+$/i.test(base))base+=".png";
  var name=base,i=2;
  while(used[name]){
    name=base.replace(/(\.[^.]+)$/,"-"+i+"$1");i++;
  }
  used[name]=true;
  return name;
}
function docxLoss(ctx,key,label){
  ctx.losses[key]=ctx.losses[key]||{label:label,count:0};
  ctx.losses[key].count++;
}
function docxInlineJoin(parts){
  return {
    md:parts.map(function(p){return p.md}).join(""),
    html:parts.map(function(p){return p.html}).join(""),
    plain:parts.map(function(p){return p.plain}).join("")
  };
}
function docxRunFormat(r,ctx){
  var rPr=docxDirectChild(r,"rPr");
  var styleEl=rPr?docxDirectChild(rPr,"rStyle"):null;
  var styleId=styleEl?docxAttr(styleEl,"val"):"";
  function prop(tag){
    var direct=rPr?docxOnOff(rPr,tag):null;
    if(direct!==null)return direct;
    return docxStyleProp(ctx.styles,styleId,"r",tag)===true;
  }
  var fonts=rPr?docxDirectChild(rPr,"rFonts"):null;
  var font=fonts?(docxAttr(fonts,"ascii")||docxAttr(fonts,"hAnsi")||""):"";
  var vert=rPr?docxDirectChild(rPr,"vertAlign"):null;
  var u=rPr?docxDirectChild(rPr,"u"):null;
  return {
    bold:prop("b"),italic:prop("i"),strike:prop("strike"),
    underline:!!u&&!/^(none|false|0)$/i.test(docxAttr(u,"val")),
    code:/consolas|courier|menlo|monaco|source code|fira code/i.test(font),
    vert:vert?docxAttr(vert,"val"):"",
    caps:prop("caps")
  };
}
function docxImageInline(node,ctx){
  var blips=docxDesc(node,A_NS,"blip");
  var docPr=docxDesc(node,WP_NS,"docPr")[0]||null;
  var alt=docPr?(docPr.getAttribute("descr")||docPr.getAttribute("title")||
    docPr.getAttribute("name")||""):"";
  alt=String(alt).trim();
  if(!blips.length){
    docxLoss(ctx,"shapes","formas/desenhos sem imagem extraível omitidos");
    return {md:"",html:"",plain:""};
  }
  var rid=blips[0].getAttributeNS(R_NS,"embed")||blips[0].getAttribute("r:embed")||"";
  var image=ctx.imagesByRel[rid];
  if(image&&image.name){
    ctx.counts.images++;
    var label=alt||image.alt||"Imagem do documento";
    return {
      md:"!["+docxMdEscape(label)+"](images/"+image.name+")",
      html:'<img class="docx-original-img" src="'+image.dataUrl+'" alt="'+
        esc(label).replace(/"/g,"&quot;")+'">',
      plain:"[Imagem: "+label+"]"
    };
  }
  docxLoss(ctx,"imagesOmitted","imagens omitidas (opção desligada ou formato não exibível)");
  var shown=alt||"sem texto alternativo";
  return {
    md:"*[Imagem omitida: "+docxMdEscape(shown)+"]*",
    html:'<span class="docx-loss">[Imagem omitida: '+esc(shown)+"]</span>",
    plain:"[Imagem omitida: "+shown+"]"
  };
}
function docxRunInline(r,ctx){
  var fmt=docxRunFormat(r,ctx),parts=[];
  docxChildEls(r).forEach(function(child){
    if(child.localName==="t"||child.localName==="delText"){
      if(child.localName==="delText")return;
      var text=child.textContent||"";
      if(fmt.caps)text=text.toUpperCase();
      parts.push({md:docxMdEscape(text),html:esc(text),plain:text});
    }else if(child.localName==="tab"){
      parts.push({md:"\t",html:"&emsp;",plain:"\t"});
    }else if(child.localName==="br"||child.localName==="cr"){
      if(docxAttr(child,"type")==="page"){
        parts.push({md:"\n\n<!-- Quebra de página -->\n\n",
          html:'<span class="docx-pagebreak">— quebra de página —</span>',
          plain:"\n[Quebra de página]\n"});
      }else{
        parts.push({md:"  \n",html:"<br>",plain:"\n"});
      }
    }else if(child.localName==="drawing"||child.localName==="pict"||
        child.localName==="object"){
      if(docxDesc(child,W_NS,"txbxContent").length)
        docxLoss(ctx,"textboxes","caixas de texto/formas omitidas para não duplicar o texto");
      else parts.push(docxImageInline(child,ctx));
    }else if(child.localName==="footnoteReference"||
        child.localName==="endnoteReference"){
      var kind=child.localName==="footnoteReference"?"fn":"en";
      var id=docxAttr(child,"id");
      var notes=kind==="fn"?ctx.footnotes:ctx.endnotes;
      if(ctx.options.notes&&notes[id]){
        ctx.usedNotes.push({kind:kind,id:id});
        parts.push({md:"[^"+kind+id+"]",
          html:"<sup>["+(kind==="fn"?"nota":"nota de fim")+" "+esc(id)+"]</sup>",
          plain:"[nota "+id+"]"});
      }else{
        docxLoss(ctx,"notesOmitted","notas de rodapé/fim omitidas");
      }
    }else if(child.localName==="commentReference"){
      docxLoss(ctx,"comments","comentários do Word não incluídos");
    }else if(child.localName==="instrText"||child.localName==="fldChar"){
      docxLoss(ctx,"fields","campos automáticos simplificados para o texto visível");
    }else if(child.localName==="sym"){
      var code=docxAttr(child,"char");
      var ch=code?String.fromCharCode(parseInt(code,16)):"";
      if(ch)parts.push({md:docxMdEscape(ch),html:esc(ch),plain:ch});
    }
  });
  var out=docxInlineJoin(parts);
  if(fmt.code&&out.plain.trim()){
    var ticks=out.plain.indexOf("`")>=0?"``":"`";
    out={md:ticks+out.plain.trim()+ticks,
      html:"<code>"+esc(out.plain.trim())+"</code>",plain:out.plain};
  }
  if(fmt.vert==="superscript")out=docxMdWrap(out.md,out.html,out.plain,"<sup>","</sup>","sup");
  if(fmt.vert==="subscript")out=docxMdWrap(out.md,out.html,out.plain,"<sub>","</sub>","sub");
  if(fmt.underline)out=docxMdWrap(out.md,out.html,out.plain,"<u>","</u>","u");
  if(fmt.strike)out=docxMdWrap(out.md,out.html,out.plain,"~~","~~","s");
  if(fmt.bold&&fmt.italic)out=docxMdWrap(out.md,out.html,out.plain,"***","***","strong");
  else if(fmt.bold)out=docxMdWrap(out.md,out.html,out.plain,"**","**","strong");
  else if(fmt.italic)out=docxMdWrap(out.md,out.html,out.plain,"*","*","em");
  return out;
}
function docxInline(node,ctx){
  var parts=[];
  docxChildEls(node).forEach(function(child){
    if(child.localName==="r"){
      parts.push(docxRunInline(child,ctx));
    }else if(child.localName==="hyperlink"){
      var inner=docxInline(child,ctx);
      var rid=child.getAttributeNS(R_NS,"id")||child.getAttribute("r:id")||"";
      var anchor=docxAttr(child,"anchor");
      var rel=ctx.rels[rid];
      var href=rel&&rel.target?rel.target:(anchor?"#"+anchor:"");
      ctx.counts.links++;
      if(href&&inner.plain.trim()){
        var safeHref=href.replace(/\)/g,"%29").replace(/\s/g,"%20");
        parts.push({
          md:"["+inner.md.trim()+"]("+safeHref+")",
          html:/^(https?:|mailto:|#)/i.test(href)
            ?'<a href="'+esc(href).replace(/"/g,"&quot;")+
              '" target="_blank" rel="noopener noreferrer">'+inner.html+"</a>"
            :inner.html,
          plain:inner.plain
        });
      }else parts.push(inner);
    }else if(child.localName==="del"){
      docxLoss(ctx,"tracked","revisões controladas simplificadas (texto apagado fora)");
    }else if(child.localName==="ins"){
      docxLoss(ctx,"tracked","revisões controladas simplificadas (texto apagado fora)");
      parts.push(docxInline(child,ctx));
    }else if(child.localName==="oMath"||child.localName==="oMathPara"){
      docxLoss(ctx,"equations","equações do Word não convertidas fielmente");
      var eqText=docxDesc(child,M_NS,"t").map(function(t){return t.textContent}).join("");
      var label=eqText?("Equação omitida: "+eqText):"Equação omitida";
      parts.push({md:"*["+docxMdEscape(label)+"]*",
        html:'<span class="docx-loss">['+esc(label)+"]</span>",
        plain:"["+label+"]"});
    }else if(child.localName==="sdt"){
      var content=docxDirectChild(child,"sdtContent");
      if(content)parts.push(docxInline(content,ctx));
    }else if(child.localName==="smartTag"||child.localName==="customXml"||
        child.localName==="fldSimple"){
      if(child.localName==="fldSimple")
        docxLoss(ctx,"fields","campos automáticos simplificados para o texto visível");
      parts.push(docxInline(child,ctx));
    }
  });
  return docxInlineJoin(parts);
}
function docxParaInfo(p,ctx){
  var pPr=docxDirectChild(p,"pPr");
  var styleEl=pPr?docxDirectChild(pPr,"pStyle"):null;
  var styleId=styleEl?docxAttr(styleEl,"val"):"";
  var chain=docxStyleChain(ctx.styles,styleId);
  var styleName=docxStyleName(ctx.styles,styleId);
  var outline="";
  var directOutline=pPr?docxDirectChild(pPr,"outlineLvl"):null;
  if(directOutline)outline=docxAttr(directOutline,"val");
  else{
    for(var i=0;i<chain.length;i++){
      var holder=chain[i].pPr;
      var el=holder?docxDirectChild(holder,"outlineLvl"):null;
      if(el){outline=docxAttr(el,"val");break}
    }
  }
  var numPr=pPr?docxDirectChild(pPr,"numPr"):null;
  if(!numPr){
    for(var j=0;j<chain.length;j++){
      if(chain[j].pPr&&docxDirectChild(chain[j].pPr,"numPr")){
        numPr=docxDirectChild(chain[j].pPr,"numPr");break;
      }
    }
  }
  var numId="",ilvl="0";
  if(numPr){
    var numEl=docxDirectChild(numPr,"numId"),lvlEl=docxDirectChild(numPr,"ilvl");
    numId=numEl?docxAttr(numEl,"val"):"";
    ilvl=lvlEl?docxAttr(lvlEl,"val")||"0":"0";
  }
  var borders=pPr?docxDirectChild(pPr,"pBdr"):null;
  return {
    styleId:styleId,styleName:styleName,outline:outline,
    heading:docxMdHeadingLevel(styleName,outline),
    quote:docxMdIsQuoteStyle(styleName),
    numId:numId,ilvl:parseInt(ilvl,10)||0,
    rule:!!(borders&&docxDirectChild(borders,"bottom"))
  };
}
function docxListMarker(info,ctx){
  var abstractId=ctx.numbering.nums[info.numId];
  var levels=ctx.numbering.abstracts[abstractId]||{};
  var level=levels[String(info.ilvl)]||levels["0"]||{format:"bullet",start:1};
  var ordered=! /^(bullet|none)$/i.test(level.format||"bullet");
  var marker="-";
  if(ordered){
    var key=info.numId+":"+info.ilvl;
    if(ctx.listCounters[key]===undefined)ctx.listCounters[key]=level.start||1;
    marker=ctx.listCounters[key]+".";
    ctx.listCounters[key]++;
    Object.keys(ctx.listCounters).forEach(function(k){
      var bits=k.split(":");
      if(bits[0]===info.numId&&parseInt(bits[1],10)>info.ilvl)
        delete ctx.listCounters[k];
    });
  }
  return {marker:marker,ordered:ordered,indent:info.ilvl};
}
function docxParagraphBlock(p,ctx){
  var info=docxParaInfo(p,ctx);
  var inline=docxInline(p,ctx);
  var md=inline.md.replace(/[ \t]+\n/g,"\n").trim();
  var plain=inline.plain.trim();
  if(!plain&&!md){
    if(info.rule)return {kind:"rule",md:"---",html:"<hr>",plain:""};
    return null;
  }
  ctx.counts.paragraphs++;
  if(info.heading){
    ctx.counts.headings++;
    var hashes="";for(var i=0;i<info.heading;i++)hashes+="#";
    return {kind:"heading",level:info.heading,
      md:hashes+" "+md.replace(/\s*\n\s*/g," "),
      html:"<h"+info.heading+">"+inline.html+"</h"+info.heading+">",
      plain:plain};
  }
  if(info.numId&&info.numId!=="0"){
    ctx.counts.listItems++;
    var list=docxListMarker(info,ctx);
    var indent="";for(var j=0;j<list.indent;j++)indent+="  ";
    return {kind:"list",ordered:list.ordered,indent:list.indent,
      md:indent+list.marker+" "+md.replace(/\n/g,"\n"+indent+"  "),
      html:"<li>"+inline.html+"</li>",plain:plain};
  }
  ctx.listCounters={};
  if(info.quote){
    ctx.counts.quotes++;
    return {kind:"quote",
      md:md.split("\n").map(function(line){return "> "+line}).join("\n"),
      html:"<blockquote>"+inline.html+"</blockquote>",plain:plain};
  }
  return {kind:"paragraph",md:md,html:"<p>"+inline.html+"</p>",plain:plain};
}
function docxTableBlock(tbl,ctx){
  var rows=[];
  docxChildEls(tbl).filter(function(n){return n.localName==="tr"}).forEach(function(tr){
    var cells=[];
    docxChildEls(tr).filter(function(n){return n.localName==="tc"}).forEach(function(tc){
      var tcPr=docxDirectChild(tc,"tcPr");
      var gridSpan=tcPr?docxDirectChild(tcPr,"gridSpan"):null;
      var span=gridSpan?parseInt(docxAttr(gridSpan,"val"),10)||1:1;
      var vMerge=tcPr?docxDirectChild(tcPr,"vMerge"):null;
      if(span>1||vMerge)
        docxLoss(ctx,"mergedCells","células mescladas achatadas na tabela Markdown");
      var cellBlocks=[];
      docxChildEls(tc).forEach(function(child){
        if(child.localName==="p"){
          var block=docxParagraphBlock(child,ctx);
          if(block)cellBlocks.push(block);
        }else if(child.localName==="tbl"){
          docxLoss(ctx,"nestedTables","tabelas dentro de células achatadas em texto");
          var nested=docxTableBlock(child,ctx);
          if(nested)cellBlocks.push({md:nested.plain,html:nested.html,plain:nested.plain});
        }
      });
      var cell={
        md:cellBlocks.map(function(b){
          return b.md.replace(/^#{1,6}\s+/,"").replace(/^>\s?/gm,"")
            .replace(/\n/g,"<br>").replace(/\|/g,"\\|");
        }).join("<br>"),
        html:cellBlocks.map(function(b){return b.html}).join(""),
        plain:cellBlocks.map(function(b){return b.plain}).join(" ")
      };
      cells.push(cell);
      for(var i=1;i<span;i++)cells.push({md:"",html:"",plain:""});
    });
    if(cells.length)rows.push(cells);
  });
  if(!rows.length)return null;
  ctx.counts.tables++;
  ctx.listCounters={};
  var width=Math.max.apply(null,rows.map(function(r){return r.length}));
  rows.forEach(function(r){
    while(r.length<width)r.push({md:"",html:"",plain:""});
  });
  var mdLines=[];
  mdLines.push("| "+rows[0].map(function(c){return c.md||" "}).join(" | ")+" |");
  mdLines.push("| "+rows[0].map(function(){return "---"}).join(" | ")+" |");
  rows.slice(1).forEach(function(r){
    mdLines.push("| "+r.map(function(c){return c.md||" "}).join(" | ")+" |");
  });
  var html="<table>"+rows.map(function(r,ri){
    return "<tr>"+r.map(function(c){
      var tag=ri===0?"th":"td";
      return "<"+tag+">"+(c.html||esc(c.plain))+"</"+tag+">";
    }).join("")+"</tr>";
  }).join("")+"</table>";
  return {kind:"table",md:mdLines.join("\n"),html:html,
    plain:rows.map(function(r){
      return r.map(function(c){return c.plain}).join(" | ");
    }).join("\n")};
}
function docxBlocksFromChildren(children,ctx){
  var blocks=[];
  children.forEach(function(child){
    if(child.localName==="p"){
      var block=docxParagraphBlock(child,ctx);
      if(block)blocks.push(block);
    }else if(child.localName==="tbl"){
      var table=docxTableBlock(child,ctx);
      if(table)blocks.push(table);
    }else if(child.localName==="sdt"){
      var content=docxDirectChild(child,"sdtContent");
      if(content)blocks=blocks.concat(docxBlocksFromChildren(docxChildEls(content),ctx));
    }else if(child.localName==="oMathPara"){
      var holder={childNodes:[child]};
      var inline=docxInline(holder,ctx);
      if(inline.md.trim())blocks.push({kind:"paragraph",md:inline.md.trim(),
        html:"<p>"+inline.html+"</p>",plain:inline.plain.trim()});
    }
  });
  return blocks;
}
function docxParseNotes(xml,tag){
  var map={};
  if(!xml)return map;
  var doc=parseXml(xml);
  docxDesc(doc,W_NS,tag).forEach(function(note){
    var id=docxAttr(note,"id"),type=docxAttr(note,"type");
    if(!id||/^(separator|continuationSeparator|continuationNotice)$/.test(type))return;
    map[id]=docxChildEls(note).filter(function(n){
      return n.localName==="p"||n.localName==="tbl";
    });
  });
  return map;
}
function docxLossList(ctx){
  return Object.keys(ctx.losses).map(function(k){
    var item=ctx.losses[k];
    return item.label+" ("+item.count+")";
  });
}
function docxRenderOriginal(file,meta,blocks,ctx){
  var pane=$("originalPane");
  pane.innerHTML="";
  var wrap=document.createElement("article");
  wrap.className="docx-original";
  var info=document.createElement("section");
  info.className="docx-info";
  var title=document.createElement("h3");
  title.textContent=meta.title||baseName(file.name);
  info.appendChild(title);
  var facts=[
    ["Arquivo",file.name+" · "+fmtSize(file.size)],
    ["Autor",meta.author||"não informado no DOCX"],
    ["Conteúdo",ctx.counts.paragraphs+" parágrafo(s) · "+
      ctx.counts.headings+" título(s) · "+ctx.counts.tables+" tabela(s) · "+
      ctx.counts.listItems+" item(ns) de lista · "+ctx.counts.links+" link(s)"],
    ["Imagens",ctx.counts.images+" extraída(s) separada(s)"],
    ["Notas",ctx.usedNotes.length+" nota(s) de rodapé/fim incluída(s)"]
  ];
  var dl=document.createElement("dl");
  facts.forEach(function(pair){
    var dt=document.createElement("dt");dt.textContent=pair[0];
    var dd=document.createElement("dd");dd.textContent=pair[1];
    dl.appendChild(dt);dl.appendChild(dd);
  });
  info.appendChild(dl);
  var losses=docxLossList(ctx);
  var lossBox=document.createElement("div");
  lossBox.className="docx-losses";
  var lossTitle=document.createElement("strong");
  lossTitle.textContent=losses.length?"Perdas e simplificações":"Perdas";
  lossBox.appendChild(lossTitle);
  var lossText=document.createElement("p");
  lossText.textContent=losses.length?losses.join("; ")+".":
    "Nenhuma perda estrutural detectada. Fonte, cor, margens e paginação do Word não vão para o Markdown.";
  lossBox.appendChild(lossText);
  info.appendChild(lossBox);
  var note=document.createElement("p");
  note.className="docx-original-note";
  note.textContent="Leitura simplificada do original para conferir o conteúdo; não é a paginação do Word.";
  info.appendChild(note);
  wrap.appendChild(info);

  var body=document.createElement("div");
  body.className="docx-original-body";
  var listEl=null,listType=null;
  blocks.forEach(function(block){
    if(block.kind==="list"){
      var wanted=block.ordered?"ol":"ul";
      if(!listEl||listType!==wanted){
        listEl=document.createElement(wanted);listType=wanted;body.appendChild(listEl);
      }
      var li=document.createElement("li");
      li.style.marginLeft=(block.indent*1.4)+"em";
      li.innerHTML=block.html.replace(/^<li>|<\/li>$/g,"");
      listEl.appendChild(li);
      return;
    }
    listEl=null;listType=null;
    var holder=document.createElement("div");
    holder.innerHTML=block.html;
    while(holder.firstChild)body.appendChild(holder.firstChild);
  });
  wrap.appendChild(body);
  pane.appendChild(wrap);
}
function convertDocxToMd(file,bytes){
  setStatus("Abrindo o DOCX…");setProgress(0.05);
  return docxLoad(bytes).then(function(zip){
    var paths=["word/document.xml","word/styles.xml","word/numbering.xml",
      "word/_rels/document.xml.rels","word/footnotes.xml","word/endnotes.xml",
      "docProps/core.xml"];
    return Promise.all(paths.map(function(path){return zipText(zip,path)}))
      .then(function(texts){
        var rels=docxParseRels(texts[3]);
        var options={
          images:$("docxOptImages").checked,
          notes:$("docxOptNotes").checked,
          losses:$("docxOptLosses").checked
        };
        var usedNames={},imageJobs=[],imagesByRel={};
        Object.keys(rels).forEach(function(rid){
          var rel=rels[rid];
          if(!/\/image$/.test(rel.type)||rel.mode==="External")return;
          var path=docxResolveTarget(rel.target);
          var entry=zip.file(path);
          var mime=docxMimeFor(path);
          if(!options.images||!entry||!/^image\/(png|jpeg|gif|bmp|webp|svg\+xml)$/.test(mime)){
            imagesByRel[rid]={omitted:true};
            return;
          }
          var name=docxSafeImageName(path,imageJobs.length+1,usedNames);
          imageJobs.push(entry.async("blob").then(function(blob){
            var typed=new Blob([blob],{type:mime});
            return new Promise(function(resolve){
              var reader=new FileReader();
              reader.onload=function(){
                imagesByRel[rid]={name:name,blob:typed,dataUrl:reader.result,alt:""};
                resolve();
              };
              reader.onerror=function(){imagesByRel[rid]={omitted:true};resolve()};
              reader.readAsDataURL(typed);
            });
          }));
        });
        return Promise.all(imageJobs).then(function(){
          setProgress(0.55);
          var ctx={
            styles:docxParseStyles(texts[1]),
            numbering:docxParseNumbering(texts[2]),
            rels:rels,imagesByRel:imagesByRel,options:options,
            footnotes:docxParseNotes(texts[4],"footnote"),
            endnotes:docxParseNotes(texts[5],"endnote"),
            usedNotes:[],losses:{},listCounters:{},
            counts:{paragraphs:0,headings:0,tables:0,listItems:0,quotes:0,
              links:0,images:0}
          };
          var names=Object.keys(zip.files);
          var headers=names.filter(function(n){
            return /^word\/(header|footer)\d*\.xml$/.test(n);
          }).length;
          if(headers){
            ctx.losses.headers={label:"cabeçalhos/rodapés não incluídos",count:headers};
          }
          if(zip.file("word/comments.xml")){
            var commentsXml=null;
            /* contagem fina vem das referências no corpo; aqui só marca a parte */
            ctx.losses.comments=ctx.losses.comments||
              {label:"comentários do Word não incluídos",count:1};
          }
          var doc=parseXml(texts[0]);
          var blocks=docxBlocksFromChildren(docxChildren(doc),ctx);
          var mdParts=[],previousList=false;
          blocks.forEach(function(block){
            if(block.kind==="list"&&previousList)mdParts.push(block.md);
            else mdParts.push((mdParts.length?"\n\n":"")+block.md);
            previousList=block.kind==="list";
          });
          var md=mdParts.join("\n").replace(/\n{3,}/g,"\n\n").trim();
          if(options.notes&&ctx.usedNotes.length){
            var seen={},defs=[];
            ctx.usedNotes.forEach(function(ref){
              var key=ref.kind+ref.id;
              if(seen[key])return;seen[key]=true;
              var children=(ref.kind==="fn"?ctx.footnotes:ctx.endnotes)[ref.id]||[];
              var noteBlocks=docxBlocksFromChildren(children,ctx);
              var noteMd=noteBlocks.map(function(b){
                return b.md.replace(/^#{1,6}\s+/,"").replace(/\n/g,"\n    ");
              }).join("\n\n    ");
              if(noteMd)defs.push("[^"+key+"]: "+noteMd);
            });
            if(defs.length)md+=(md?"\n\n":"")+defs.join("\n\n");
          }
          var losses=docxLossList(ctx);
          if(options.losses&&losses.length){
            md+=(md?"\n\n":"")+
              "> **Perdas na conversão DOCX → Markdown:** "+
              losses.join("; ")+". Confira no original.";
          }
          md=md?md+"\n":"";
          var meta={title:"",author:""};
          if(texts[6]){
            var core=parseXml(texts[6]);
            var titleEl=core.getElementsByTagNameNS(DC_NS,"title")[0];
            var authorEl=core.getElementsByTagNameNS(DC_NS,"creator")[0];
            meta.title=titleEl?titleEl.textContent.trim():"";
            meta.author=authorEl?authorEl.textContent.trim():"";
          }
          state.images=Object.keys(imagesByRel).map(function(rid){
            return imagesByRel[rid];
          }).filter(function(im){return im.name}).map(function(im){
            return {name:im.name,alt:im.alt||"Imagem do DOCX",
              blob:im.blob,dataUrl:im.dataUrl};
          });
          $("output").value=md;
          docxRenderOriginal(file,meta,blocks,ctx);
          state.statsExtra="DOCX · "+ctx.counts.paragraphs+" parágrafos";
          updateStats(state.statsExtra);
          showImages();
          setProgress(null);
          if(!md.trim()){
            setStatus("Conversão pronta, mas não achei texto no corpo deste DOCX. Confira se o conteúdo está em caixas de texto, cabeçalho/rodapé ou imagem.",true);
          }else if(losses.length){
            setStatus("Pronto, com perdas declaradas: "+losses.join("; ")+
              ". Confira ao lado do original e copie ou baixe o .md"+
              (state.images.length?" (ou o .zip com as imagens)":"")+".");
          }else{
            setStatus("Pronto. Confira ao lado do original, ajuste o que precisar e copie ou baixe o .md"+
              (state.images.length?" (ou o .zip com as imagens)":"")+".");
          }
        });
      });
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
   PDF, Markdown, DOCX, DOC, CSS, SVG, EPUB, MOBI, AZW3, DjVu, FB2, TXT, RTF,
   ODT, PAGES, HTML/HTM, CSV, XML,
   LST, CBZ, CBR, CBT e CB7, tudo no navegador. Os limites de cada formato
   ficam declarados no painel (renderToolOpts) e nas mensagens de erro. */
var readerState={book:null,idx:0,bookMode:false,zoom:100,font:100,urls:[],tab:"info",comments:[],notes:[],todos:[],selection:"",voiceList:[],voiceAdvance:false,voice:{playing:false,paused:false,chunks:[],pos:0}};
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
  readerState.comments=[];readerState.notes=[];readerState.todos=[];readerState.selection="";
  readerState.urls.forEach(function(u){URL.revokeObjectURL(u)});
  readerState.urls=[];
  setToolStatus("Abrindo "+file.name+"…");setToolProgress(0.1);
  $("orgArea").innerHTML='<p class="tool-status" style="padding:18px">Abrindo o livro…</p>';
  fileBytes(file).then(function(bytes){
    return parseReaderFile(file,bytes);
  }).then(function(book){
    readerState.book=book;readerState.idx=0;
    setToolProgress(null);
    renderReader();setReaderFull(true);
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
        "<p>No celular, o painel fica logo abaixo do texto. O botão Modo leitura limpa a tela "+
        "e deixa só o livro, com o painel abrindo por cima quando você tocar em Painel.</p>"},
      {title:"Ouvir o capítulo",html:"<h1>Ouvir o capítulo</h1>"+
        "<p>Toque em Ouvir e a voz do aparelho lê este capítulo em voz alta. "+
        "Dá para pausar, continuar, parar, mudar a velocidade e escolher a voz.</p>"+
        "<p>Se marcar continuar no próximo capítulo, a leitura segue sozinha quando este capítulo acabar. "+
        "Em página que é só imagem, como quadrinhos, não há texto para a voz ler: "+
        "nesse caso, passe a página pelo OCR antes.</p>"}
    ]};
  readerState.idx=0;
  renderReader();setReaderFull(true);
  setToolStatus("Exemplo aberto: teste as abas do painel, o dicionário e o botão Ouvir.");
}
function setReaderFull(on){
  var wrap=$("readerWrap"),shell=$("readerShell");
  if(!wrap||!shell)return;
  wrap.classList.toggle("full",!!on);
  shell.classList.toggle("focus",!!on);
  if(on){shell.classList.remove("side-open");
    var pb0=$("readerPanelBtn");if(pb0)pb0.setAttribute("aria-expanded","false")}
  if(!on){shell.classList.remove("side-open");shell.classList.remove("side-collapsed");
    wrap.classList.remove("show-voice");
    var pb=$("readerPanelBtn");if(pb)pb.setAttribute("aria-expanded","true");
    if(document.fullscreenElement&&document.exitFullscreen){try{document.exitFullscreen()}catch(e){}}}
  document.documentElement.classList.toggle("reader-open",!!on);
  var b=$("readerFocus");
  if(b){b.setAttribute("aria-pressed",on?"true":"false");b.textContent=on?"Reduzir":"Ampliar"}
  var c=$("readerContent");if(c)c.focus({preventScroll:true});
}
document.addEventListener("keydown",function(e){
  var wrap=$("readerWrap");
  if(!wrap||!wrap.classList.contains("full"))return;
  var tag=(e.target&&e.target.tagName)||"";
  if(e.key==="Escape"&&!document.fullscreenElement){
    var shell=$("readerShell");
    if(shell&&shell.classList.contains("side-open")){shell.classList.remove("side-open");
      var pb=$("readerPanelBtn");if(pb)pb.setAttribute("aria-expanded","false");return}
    setReaderFull(false);return}
  if(/INPUT|TEXTAREA|SELECT/.test(tag))return;
  if(e.key==="ArrowRight"||e.key==="PageDown"&&e.target===document.body){if(e.key==="ArrowRight")readerStep(1)}
  else if(e.key==="ArrowLeft")readerStep(-1);
});
function renderReader(){
  var book=readerState.book,area=$("orgArea");
  if(!book){area.innerHTML="";return}
  var meta=[book.format,book.author].filter(Boolean).join(" · ");
  var opts=book.chapters.map(function(c,i){
    return '<option value="'+i+'">'+escAttr((i+1)+". "+(c.title||"Sem título"))+"</option>";
  }).join("");
  area.innerHTML='<div class="reader-wrap" id="readerWrap">'+
    '<p class="reader-meta"><strong>'+esc(book.title||"Sem título")+"</strong>"+
    (meta?" — "+esc(meta):"")+"</p>"+
    '<div class="reader-bar">'+
    '<button type="button" class="btn" id="readerPrev">← Anterior</button>'+
    '<select id="readerToc" aria-label="Sumário">'+opts+"</select>"+
    '<button type="button" class="btn" id="readerNext">Próximo →</button>'+
    '<button type="button" class="btn" id="readerFontDown" aria-label="Diminuir letra">A−</button>'+
    '<button type="button" class="btn" id="readerFontUp" aria-label="Aumentar letra">A+</button>'+
    '<span class="reader-zoom" role="group" aria-label="Zoom do leitor">'+
    '<button type="button" class="btn" id="readerZoomOut" aria-label="Afastar zoom: ver grade de páginas">−</button>'+
    '<input type="range" id="readerZoom" min="40" max="160" step="10" value="100" aria-label="Zoom: afastar mostra a grade, aproximar mostra duas páginas">'+
    '<button type="button" class="btn" id="readerZoomIn" aria-label="Aproximar zoom: duas páginas">+</button>'+
    '<span class="reader-zoom-val" id="readerZoomVal">100%</span></span>'+
    '<button type="button" class="btn primary" id="readerFocus" aria-pressed="false">Ampliar</button>'+
    '<button type="button" class="btn" id="readerBook" aria-pressed="false" title="Duas páginas lado a lado">Modo livro</button>'+
    '<button type="button" class="btn" id="readerFs" title="Usa a tela cheia do navegador">Tela cheia</button>'+
    '<button type="button" class="btn" id="readerVoiceBtn">Voz</button>'+
    '<button type="button" class="btn" id="readerPanelBtn" aria-expanded="true" aria-controls="readerSide">Painel</button>'+
    '<span class="reader-pos" id="readerPos"></span></div>'+
    '<div class="voice-bar" aria-label="Leitura em voz alta">'+
    '<button type="button" class="btn" id="voicePlay">▶ Ouvir</button>'+
    '<button type="button" class="btn ghost" id="voicePause">Pausar</button>'+
    '<button type="button" class="btn ghost" id="voiceStop">Parar</button>'+
    '<select id="voiceRate" aria-label="Velocidade da voz">'+
    '<option value="0.8">0,8×</option><option value="1" selected>1×</option>'+
    '<option value="1.25">1,25×</option><option value="1.5">1,5×</option></select>'+
    '<select id="voicePick" aria-label="Voz"></select>'+
    '<label class="pill"><input type="checkbox" id="voiceAuto"> continuar no próximo</label>'+
    '<span class="voice-status" id="voiceStatus" role="status" aria-live="polite">Faber e Rafael baixam na 1ª vez · créditos Kyutai/MediaPipe/Piper/eSpeak-NG.</span></div>'+
    '<div class="reader-shell" id="readerShell">'+
    '<div class="reader-main"><div class="reader-content" id="readerContent" tabindex="0"></div></div>'+
    '<aside class="reader-side" id="readerSide" aria-label="Painel lateral do leitor">'+
    '<div class="reader-side-head"><strong>Painel</strong>'+
    '<button type="button" class="reader-collapse" id="readerPanelClose" aria-label="Recolher painel">Recolher ▾</button></div>'+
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
    '</aside></div></div>';

  $("readerPrev").onclick=function(){readerStep(-1)};
  $("readerNext").onclick=function(){readerStep(1)};
  $("readerBook").onclick=function(){
    setReaderZoom(readerState.bookMode?100:140)};
  $("readerZoom").oninput=function(){setReaderZoom(parseInt(this.value,10)||100)};
  $("readerZoomOut").onclick=function(){setReaderZoom(readerState.zoom-20)};
  $("readerZoomIn").onclick=function(){setReaderZoom(readerState.zoom+20)};
  $("readerToc").onchange=function(){readerState.idx=parseInt(this.value,10)||0;if(readerState.zoom<=60)setReaderZoom(100);else showReaderChapter(readerState.idx)};
  $("readerFontDown").onclick=function(){
    readerState.font=Math.max(70,readerState.font-10);applyReaderFont()};
  $("readerFontUp").onclick=function(){
    readerState.font=Math.min(200,readerState.font+10);applyReaderFont()};
  $("readerFocus").onclick=function(){setReaderFull(!$("readerWrap").classList.contains("full"))};
  $("readerFs").onclick=function(){
    var w=$("readerWrap");
    if(!w.classList.contains("full"))setReaderFull(true);
    if(document.fullscreenElement){try{document.exitFullscreen()}catch(e){}}
    else if(w.requestFullscreen){try{var pr=w.requestFullscreen();if(pr&&pr.catch)pr.catch(function(){})}catch(e){}}
  };
  $("readerVoiceBtn").onclick=function(){
    var w=$("readerWrap");w.classList.toggle("show-voice");
    this.setAttribute("aria-pressed",w.classList.contains("show-voice")?"true":"false");
  };
  function syncPanelBtn(){
    var shell=$("readerShell"),btn=$("readerPanelBtn");if(!shell||!btn)return;
    var open=shell.classList.contains("focus")?shell.classList.contains("side-open")
      :!shell.classList.contains("side-collapsed");
    btn.setAttribute("aria-expanded",open?"true":"false");
  }
  $("readerPanelBtn").onclick=function(){
    var shell=$("readerShell");
    if(shell.classList.contains("focus"))shell.classList.toggle("side-open");
    else{
      shell.classList.toggle("side-collapsed");
      if(!shell.classList.contains("side-collapsed"))
        $("readerSide").scrollIntoView({behavior:"smooth",block:"start"});
    }
    syncPanelBtn();
  };
  $("readerPanelClose").onclick=function(){
    var shell=$("readerShell");
    if(shell.classList.contains("focus"))shell.classList.remove("side-open");
    else shell.classList.add("side-collapsed");
    syncPanelBtn();
    var btn=$("readerPanelBtn");if(btn)btn.focus({preventScroll:true});
  };
  $("readerContent").addEventListener("click",function(e){
    var th=e.target.closest?e.target.closest("[data-reader-thumb]"):null;
    if(th){readerState.idx=parseInt(th.getAttribute("data-reader-thumb"),10)||0;
      setReaderZoom(100);return}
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
  var chapter=book.chapters[readerState.idx]||{};
  var pct=book.totalPages&&chapter.pageEnd?
    Math.round((chapter.pageEnd/book.totalPages)*100):
    (book.chapters.length?Math.round(((readerState.idx+1)/book.chapters.length)*100):0);
  var rows=[
    ["Título",book.title||"Sem título"],
    ["Autor",book.author||"—"],
    ["Formato",book.format||"—"],
    [book.kind==="pages"?"Página":"Capítulo",
      (readerState.idx+1)+" de "+book.chapters.length+(chapter.title?" — "+chapter.title:"")],
    ["Progresso",pct+"%"+(book.totalPages&&chapter.pageStart?
      " · página "+chapter.pageStart+(chapter.pageEnd>chapter.pageStart?"–"+chapter.pageEnd:"")+
      " de "+book.totalPages:"")],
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
function specialVoiceKind(){
  var pick=$("voicePick");
  return pick&&(pick.value==="piper"||pick.value==="pocket")?pick.value:null;
}
function populateReaderVoices(){
  var pick=$("voicePick");
  if(!pick)return;
  var previous=pick.value;
  var special='<option value="piper">Piper Faber (baixa ~93 MB na primeira vez)</option>'+
    '<option value="pocket">Pocket Rafael (baixa ~150 MB na primeira vez)</option>';
  if(!("speechSynthesis" in window)){
    pick.innerHTML=special;
    if(previous)pick.value=previous;
    readerState.voiceList=[];
    return;
  }
  function fill(){
    var voices=window.speechSynthesis.getVoices()||[];
    var pt=voices.filter(function(v){return /^pt/i.test(v.lang)});
    var list=pt.length?pt.concat(voices.filter(function(v){return !/^pt/i.test(v.lang)})):voices;
    pick.innerHTML=special+(list.length?list.map(function(v,i){
      return '<option value="d:'+i+'">'+esc(v.name+" ("+v.lang+")")+"</option>"}).join("")
      :'<option value="d:-1">Voz padrão do aparelho</option>');
    readerState.voiceList=list;
    if(previous&&pick.querySelector('option[value="'+previous+'"]'))pick.value=previous;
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
function setVoiceStatus(msg){var st=$("voiceStatus");if(st)st.textContent=msg}
function startReaderVoice(){
  var kind=specialVoiceKind();
  if(readerState.voice.paused){
    if(readerState.voice.kind&&readerState.voice.audio){
      readerState.voice.audio.play().catch(function(){});
    }else if("speechSynthesis" in window){
      window.speechSynthesis.resume();
    }
    readerState.voice.paused=false;
    var pb=$("voicePause");if(pb)pb.textContent="Pausar";
    setVoiceStatus("Continuando a leitura…");
    return;
  }
  var chunks=readerVoiceChunks();
  if(!chunks.length){
    setVoiceStatus("Este capítulo/página não tem texto para ler em voz alta "+
      "(imagem ou quadrinho). Passe pelo OCR se precisar do texto.");
    return;
  }
  if("speechSynthesis" in window)window.speechSynthesis.cancel();
  readerState.voice={playing:true,paused:false,chunks:chunks,pos:0,kind:kind,
    audio:null,urls:[],token:(readerState.voice.token||0)+1,prefetch:null};
  if(kind)speakSpecialChunk();
  else speakReaderChunk();
}
async function speakSpecialChunk(){
  var v=readerState.voice,token=v.token;
  if(!v.playing||v.pos>=v.chunks.length){finishReaderVoice();return}
  try{
    var mod=await import("./vozes-leitor.js");
    var progress=function(p){
      if(readerState.voice.token!==token)return;
      if(p&&p.label)setVoiceStatus(p.label);
      else if(p&&p.total)setVoiceStatus("Baixando voz: "+
        Math.round(100*p.loaded/p.total)+"% ("+(p.loaded/1048576).toFixed(1)+
        " de "+(p.total/1048576).toFixed(1)+" MB)…");
    };
    setVoiceStatus("Preparando "+(v.kind==="piper"?"Piper Faber":"Pocket Rafael")+
      " — trecho "+(v.pos+1)+" de "+v.chunks.length+"…");
    var blob;
    if(v.prefetch&&v.prefetch.pos===v.pos)blob=await v.prefetch.promise;
    else blob=await mod.synthesizeSpecialVoice(v.kind,v.chunks[v.pos],progress);
    if(readerState.voice.token!==token||!readerState.voice.playing)return;
    if(v.pos+1<v.chunks.length){
      var nextPos=v.pos+1;
      v.prefetch={pos:nextPos,promise:mod.synthesizeSpecialVoice(v.kind,v.chunks[nextPos],null)};
      v.prefetch.promise.catch(function(){});
    }else v.prefetch=null;
    var url=URL.createObjectURL(blob);v.urls.push(url);
    var audio=new Audio(url);v.audio=audio;
    var rate=$("voiceRate");audio.playbackRate=rate?parseFloat(rate.value)||1:1;
    audio.onended=function(){
      if(readerState.voice.token!==token||!readerState.voice.playing)return;
      readerState.voice.pos++;speakSpecialChunk();
    };
    audio.onerror=function(){
      if(readerState.voice.token===token)
        stopReaderVoice("O áudio da voz especial falhou. Toque em Ouvir para tentar de novo.");
    };
    setVoiceStatus("Lendo "+readerChapterLabel().toLowerCase()+
      " — trecho "+(v.pos+1)+" de "+v.chunks.length+".");
    await audio.play();
  }catch(e){
    if(readerState.voice.token!==token)return;
    var pick=$("voicePick");
    var device=pick&&pick.querySelector('option[value^="d:"]');
    readerState.voice={playing:false,paused:false,chunks:[],pos:0,kind:null,audio:null,urls:[],token:token+1};
    if(device){
      pick.value=device.value;
      setVoiceStatus("A voz especial não carregou neste aparelho/rede. Voltei para a voz do aparelho e vou tentar por ela.");
      setTimeout(startReaderVoice,350);
    }else{
      setVoiceStatus("A voz especial não carregou neste aparelho/rede. Confira a conexão e toque em Ouvir para tentar de novo.");
    }
  }
}
function speakReaderChunk(){
  var v=readerState.voice;
  if(!v.playing||v.pos>=v.chunks.length){finishReaderVoice();return}
  if(!("speechSynthesis" in window)){
    stopReaderVoice("Este navegador não oferece voz do aparelho.");return;
  }
  var utter=new SpeechSynthesisUtterance(v.chunks[v.pos]);
  var pick=$("voicePick"),rate=$("voiceRate");
  var idx=pick&&/^d:/.test(pick.value)?parseInt(pick.value.slice(2),10):-1;
  var chosen=idx>=0&&readerState.voiceList?readerState.voiceList[idx]:null;
  if(chosen){utter.voice=chosen;utter.lang=chosen.lang}
  else utter.lang="pt-BR";
  utter.rate=rate?parseFloat(rate.value)||1:1;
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
  if(!readerState.voice.playing)return;
  if(readerState.voice.paused){startReaderVoice();return}
  if(readerState.voice.kind&&readerState.voice.audio)readerState.voice.audio.pause();
  else if("speechSynthesis" in window)window.speechSynthesis.pause();
  readerState.voice.paused=true;
  var pb=$("voicePause");if(pb)pb.textContent="Continuar";
  setVoiceStatus("Leitura pausada.");
}
function stopReaderVoice(msg){
  if("speechSynthesis" in window)window.speechSynthesis.cancel();
  var old=readerState.voice;
  if(old.audio){try{old.audio.pause()}catch(e){}}
  (old.urls||[]).forEach(function(u){try{URL.revokeObjectURL(u)}catch(e){}});
  readerState.voice={playing:false,paused:false,chunks:[],pos:0,kind:null,audio:null,urls:[],token:(old.token||0)+1};
  var pb=$("voicePause");if(pb)pb.textContent="Pausar";
  if(msg)setVoiceStatus(msg);
}
function finishReaderVoice(){
  var auto=$("voiceAuto")&&$("voiceAuto").checked;
  var book=readerState.book,old=readerState.voice;
  (old.urls||[]).forEach(function(u){try{URL.revokeObjectURL(u)}catch(e){}});
  readerState.voice={playing:false,paused:false,chunks:[],pos:0,kind:null,audio:null,urls:[],token:(old.token||0)+1};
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
function readerGridSnippet(ch){
  if(!ch||ch.html==null)return esc((ch&&ch.title)||"Página");
  var d=document.createElement("div");d.innerHTML=ch.html.replace(/></g,"> <");
  var t=(d.textContent||"").replace(/\s+/g," ").trim();
  return esc(t.slice(0,220)||ch.title||"Página");
}
function showReaderGrid(){
  var book=readerState.book,content=$("readerContent");
  if(!book||!content)return;
  if(readerState.voice.playing)stopReaderVoice("Leitura em voz alta parada ao abrir a grade.");
  content.className="reader-content grid";content.scrollTop=0;
  content.innerHTML='<div class="reader-grid" role="list" aria-label="Grade de páginas">'+
    book.chapters.map(function(ch,i){
      return '<button type="button" class="reader-thumb'+(i===readerState.idx?" current":"")+
        '" data-reader-thumb="'+i+'" aria-label="Abrir '+
        escAttr((book.kind==="pages"?"página ":"capítulo ")+(i+1)+
        (ch.title?": "+ch.title:""))+'"'+(i===readerState.idx?' aria-current="true"':"")+'>'+
        '<span class="reader-thumb-page">'+readerGridSnippet(ch)+"</span>"+
        '<span class="reader-thumb-num">'+(i+1)+"</span></button>";
    }).join("")+"</div>";
  var toc=$("readerToc");if(toc)toc.value=String(readerState.idx);
  $("readerPrev").disabled=readerState.idx===0;
  $("readerNext").disabled=readerState.idx>=book.chapters.length-1;
  $("readerPos").textContent="Grade · "+book.chapters.length+
    (book.kind==="pages"?" páginas":" capítulos");
  var bb=$("readerBook");if(bb)bb.setAttribute("aria-pressed","false");
  updateReaderInfo();
  var cur=content.querySelector(".reader-thumb.current");
  if(cur)cur.scrollIntoView({block:"center"});
}
function setReaderZoom(z){
  readerState.zoom=Math.max(40,Math.min(160,Math.round(z/10)*10));
  var wrap=$("readerWrap"),slider=$("readerZoom"),val=$("readerZoomVal");
  if(wrap)wrap.style.setProperty("--rz",String(readerState.zoom/100));
  if(slider)slider.value=String(readerState.zoom);
  if(val)val.textContent=readerState.zoom+"%";
  var content=$("readerContent");
  if(content){content.classList.remove("zooming");void content.offsetWidth;
    content.classList.add("zooming")}
  if(readerState.zoom<=60){readerState.bookMode=false;showReaderGrid();return}
  readerState.bookMode=readerState.zoom>=120;
  if(readerState.bookMode)readerState.idx=readerState.idx-(readerState.idx%2);
  showReaderChapter(readerState.idx);
}
function readerStep(dir){
  if(readerState.zoom<=60){
    var n=readerState.book?readerState.book.chapters.length:0;
    readerState.idx=Math.max(0,Math.min(n-1,readerState.idx+dir));
    showReaderGrid();return}
  showReaderChapter(readerState.idx+dir*(readerState.bookMode?2:1))}
function fillBookPage(el,ch,wanted){
  if(!ch){el.innerHTML="";el.classList.add("empty");return}
  el.classList.remove("empty");
  if(ch.html!=null){el.innerHTML=ch.html;return}
  el.innerHTML='<p class="tool-status">Decodificando…</p>';
  ch.load().then(function(html){ch.html=html;if(readerState.idx===wanted)el.innerHTML=html})
    .catch(function(){el.innerHTML='<p class="tool-status">Não foi possível abrir esta página.</p>'});
}
function showReaderBook(i){
  var book=readerState.book,n=book.chapters.length;
  readerState.idx=Math.max(0,Math.min(n-1,i-(i%2)));
  var a=readerState.idx,content=$("readerContent");
  content.classList.remove("grid");content.classList.add("book");content.scrollTop=0;
  content.innerHTML='<div class="bk-page" id="bkL"></div><div class="bk-page" id="bkR"></div>';
  fillBookPage($("bkL"),book.chapters[a],a);
  fillBookPage($("bkR"),book.chapters[a+1],a);
  $("readerToc").value=String(a);
  $("readerPrev").disabled=a===0;
  $("readerNext").disabled=a+2>=n;
  $("readerPos").textContent=(a+1)+(a+1<n?"-"+(a+2):"")+"/"+n;
  $("readerBook").setAttribute("aria-pressed","true");
  applyReaderFont();updateReaderInfo();
}
function showReaderChapter(i){
  var book=readerState.book;
  if(!book||!book.chapters.length)return;
  var bb=$("readerBook");
  if(readerState.bookMode){
    if(readerState.voice.playing&&!readerState.voiceAdvance)
      stopReaderVoice("Leitura em voz alta parada ao trocar de página.");
    showReaderBook(i);return;
  }
  if(bb)bb.setAttribute("aria-pressed","false");
  $("readerContent").classList.remove("book","grid");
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

/* ----- PDF no leitor -----
   Reaproveita PDF.js/loadPdf (inclusive senha) e pageLines do conversor.
   Cada página vira unidade de leitura; se o PDF traz sumário (outline),
   as páginas são agrupadas em capítulos simples pelos destinos. Página
   sem camada de texto é mostrada como imagem e avisada como escaneada:
   voz/dicionário/anotação por trecho precisam do OCR antes. */
/*PDF-READER-START*/
function pdfReaderHeading(line,bodySize){
  if(!line||!line.text||line.text.length>110)return 0;
  var ratio=(line.size||bodySize)/(bodySize||10);
  if(ratio>=1.55)return 1;
  if(ratio>=1.28)return 2;
  if(ratio>=1.13&&(line.bold||line.text.length<70))return 3;
  if(line.bold&&line.text.length>=3&&line.text.length<70&&
      line.text===line.text.toUpperCase()&&/[A-ZÀ-Ú]/.test(line.text))return 3;
  return 0;
}
function pdfReaderPageHtml(lines,bodySize,escapeHtml){
  var blocks=[],para="",prev=null,listType=null,tableRows=[];
  function flushPara(){
    if(para.trim())blocks.push("<p>"+escapeHtml(para.trim())+"</p>");
    para="";
  }
  function closeList(){
    if(listType){blocks.push("</"+listType+">");listType=null}
  }
  function flushTable(){
    if(tableRows.length>=2){
      blocks.push("<table>"+tableRows.map(function(row,ri){
        var tag=ri===0?"th":"td";
        return "<tr>"+row.map(function(cell){
          return "<"+tag+">"+escapeHtml(cell)+"</"+tag+">";
        }).join("")+"</tr>";
      }).join("")+"</table>");
    }else if(tableRows.length===1){
      blocks.push("<p>"+escapeHtml(tableRows[0].join(" "))+"</p>");
    }
    tableRows=[];
  }
  (lines||[]).forEach(function(line){
    if(!line.text)return;
    var heading=pdfReaderHeading(line,bodySize);
    var bullet=line.text.match(/^[•·▪◦]\s+(.*)$/)||line.text.match(/^[-–]\s+(.*)$/);
    var numbered=line.text.match(/^(\d{1,2})[.)]\s+(.*)$/);
    var tableLike=line.cells&&line.cells.length>=3&&!heading&&
      line.cells.reduce(function(a,c){return a+c.length},0)/line.cells.length<30;
    if(tableLike){
      flushPara();closeList();tableRows.push(line.cells);prev=line;return;
    }
    flushTable();
    if(heading){
      flushPara();closeList();
      blocks.push("<h"+heading+">"+escapeHtml(line.text)+"</h"+heading+">");
    }else if(bullet||numbered){
      flushPara();
      var wanted=numbered?"ol":"ul";
      if(listType!==wanted){closeList();blocks.push("<"+wanted+">");listType=wanted}
      blocks.push("<li>"+escapeHtml(numbered?numbered[2]:bullet[1])+"</li>");
    }else{
      closeList();
      var gap=prev?Math.abs(prev.y-line.y):0;
      var newPara=!para||(prev&&prev.col!==line.col)||gap>(line.size||bodySize)*1.95;
      if(newPara){flushPara();para=line.text}
      else if(/-$/.test(para)&&/^[a-zà-ú]/.test(line.text))
        para=para.slice(0,-1)+line.text;
      else para+=" "+line.text;
    }
    prev=line;
  });
  flushTable();flushPara();closeList();
  return blocks.join("\n");
}
function pdfReaderIsScanned(chars,pages){
  if(!pages)return false;
  return chars/Math.max(pages,1)<90;
}
/*PDF-READER-END*/

function pdfReaderOutlineEntries(pdf){
  if(!pdf.getOutline)return Promise.resolve([]);
  return pdf.getOutline().then(function(outline){
    var flat=[];
    function walk(items,depth){
      (items||[]).forEach(function(item){
        if(item&&item.title)flat.push({title:String(item.title).trim(),
          dest:item.dest,depth:depth});
        if(item&&item.items)walk(item.items,depth+1);
      });
    }
    walk(outline,0);
    var chain=Promise.resolve(),resolved=[];
    flat.forEach(function(entry){
      chain=chain.then(function(){
        function add(pageIndex){
          if(pageIndex!==null&&pageIndex!==undefined&&pageIndex>=0)
            resolved.push({title:entry.title,depth:entry.depth,page:pageIndex+1});
        }
        if(!entry.dest)return;
        if(typeof entry.dest==="string"){
          return pdf.getDestination(entry.dest).then(function(dest){
            if(dest&&dest[0])return pdf.getPageIndex(dest[0]).then(add);
          }).catch(function(){});
        }
        if(Array.isArray(entry.dest)&&entry.dest[0]){
          if(typeof entry.dest[0]==="number"){add(entry.dest[0]);return}
          return pdf.getPageIndex(entry.dest[0]).then(add).catch(function(){});
        }
      });
    });
    return chain.then(function(){
      resolved.sort(function(a,b){return a.page-b.page});
      var seen={},out=[];
      resolved.forEach(function(entry){
        var key=entry.page+"|"+entry.title;
        if(!seen[key]){seen[key]=true;out.push(entry)}
      });
      return out;
    });
  }).catch(function(){return []});
}
function parsePdfReader(file,bytes){
  setToolStatus("Abrindo PDF no leitor…");setToolProgress(0.15);
  return loadPdf(bytes.slice(0)).then(function(pdf){
    var total=pdf.numPages;
    if(!total)throw new Error("Este PDF não tem páginas legíveis.");
    var pageCache={};
    function loadPage(pageNum){
      if(pageCache[pageNum])return Promise.resolve(pageCache[pageNum]);
      return pdf.getPage(pageNum).then(function(page){
        return page.getTextContent().then(function(content){
          var vp=page.getViewport({scale:1});
          var parsed=pageLines(content.items,vp.width);
          var text=parsed.lines.map(function(line){return line.text}).join("\n");
          var data={
            page:pageNum,pageObj:page,lines:parsed.lines,
            bodySize:parsed.bodySize,text:text,chars:text.replace(/\s/g,"").length
          };
          pageCache[pageNum]=data;
          return data;
        });
      });
    }
    function pageHtml(pageNum){
      return loadPage(pageNum).then(function(data){
        var heading='<p class="reader-page-label">Página '+pageNum+" de "+total+"</p>";
        if(data.chars<30){
          return renderPageCanvas(data.pageObj,900).then(function(canvas){
            return heading+
              '<p class="reader-scan-note"><strong>Página escaneada ou sem texto selecionável.</strong> '+
              "Ela aparece como imagem para você ver; voz, dicionário e seleção de trecho não funcionam aqui. "+
              "Para extrair o texto, use a aba OCR do conversor.</p>"+
              '<img class="reader-page-img" src="'+canvas.toDataURL("image/jpeg",0.88)+
              '" alt="Imagem da página '+pageNum+' do PDF">';
          }).catch(function(){
            return heading+
              '<p class="reader-scan-note"><strong>Página escaneada ou sem texto selecionável.</strong> '+
              "Não consegui desenhar a imagem dela aqui. Para extrair o texto, use a aba OCR do conversor.</p>";
          });
        }
        return heading+pdfReaderPageHtml(data.lines,data.bodySize,esc);
      });
    }
    function chapterLoad(start,end){
      return function(){
        var chain=Promise.resolve(),parts=[];
        for(var n=start;n<=end;n++)(function(pageNum){
          chain=chain.then(function(){
            setToolStatus("Lendo página "+pageNum+" de "+total+" do PDF…");
            return pageHtml(pageNum).then(function(html){parts.push(html)});
          });
        })(n);
        return chain.then(function(){
          setToolStatus("PDF aberto no leitor: página(s) "+start+
            (end>start?"–"+end:"")+" de "+total+".");
          return parts.join("\n");
        });
      };
    }
    var sampleCount=Math.min(total,5),sampleChain=Promise.resolve(),sampleChars=0;
    for(var s=1;s<=sampleCount;s++)(function(pageNum){
      sampleChain=sampleChain.then(function(){
        return loadPage(pageNum).then(function(data){sampleChars+=data.chars});
      });
    })(s);
    return sampleChain.then(function(){
      return Promise.all([
        pdf.getMetadata?pdf.getMetadata().catch(function(){return null}):null,
        pdfReaderOutlineEntries(pdf)
      ]).then(function(res){
        var info=(res[0]&&res[0].info)||{};
        var outline=res[1]||[];
        var scanned=pdfReaderIsScanned(sampleChars,sampleCount);
        var chapters=[],kind="pages";
        var usableOutline=outline.filter(function(entry,i){
          return entry.page>=1&&entry.page<=total&&
            (i===0||entry.page>outline[i-1].page);
        });
        if(usableOutline.length>=2){
          kind="chapters";
          if(usableOutline[0].page>1){
            chapters.push({
              title:"Início (páginas 1–"+(usableOutline[0].page-1)+")",
              pageStart:1,pageEnd:usableOutline[0].page-1,
              load:chapterLoad(1,usableOutline[0].page-1)
            });
          }
          usableOutline.forEach(function(entry,i){
            var end=i+1<usableOutline.length?usableOutline[i+1].page-1:total;
            if(end<entry.page)end=entry.page;
            chapters.push({
              title:entry.title+" (pág. "+entry.page+
                (end>entry.page?"–"+end:"")+")",
              pageStart:entry.page,pageEnd:end,
              load:chapterLoad(entry.page,end)
            });
          });
        }else{
          for(var n=1;n<=total;n++){
            chapters.push({
              title:"Página "+n,pageStart:n,pageEnd:n,load:chapterLoad(n,n)
            });
          }
        }
        var note=scanned
          ?"Este PDF parece escaneado: pouco ou nenhum texto selecionável nas primeiras páginas. "+
            "As páginas sem texto aparecem como imagem; para voz, dicionário e anotações por trecho, passe pelo OCR."
          :"Texto extraído página a página; layout, colunas, tabelas e fórmulas podem sair simplificados. "+
            "Confira citação e número no PDF original.";
        if(kind==="chapters")
          note+=" Capítulos simples vieram do sumário interno do PDF.";
        return {
          title:String(info.Title||"").trim()||baseName(file.name),
          author:String(info.Author||"").trim(),
          format:"PDF",kind:kind,totalPages:total,scanned:scanned,
          chapters:chapters,note:note,
          getText:function(){
            var chain=Promise.resolve(),parts=[],chars=0;
            for(var p=1;p<=total;p++)(function(pageNum){
              chain=chain.then(function(){
                setToolStatus("Extraindo texto da página "+pageNum+" de "+total+"…");
                setToolProgress(pageNum/total);
                return loadPage(pageNum).then(function(data){
                  chars+=data.chars;
                  parts.push("Página "+pageNum+"\n\n"+data.text);
                });
              });
            })(p);
            return chain.then(function(){
              setToolProgress(null);
              if(pdfReaderIsScanned(chars,total))
                throw new Error("Este PDF parece escaneado e não tem texto extraível suficiente. "+
                  "Use a aba OCR do conversor para tirar o texto das páginas como imagem.");
              return parts.join("\n\n").trim();
            });
          }
        };
      });
    });
  }).catch(function(err){
    var msg=(err&&err.message)||"";
    if(/password/i.test(msg))
      throw new Error("Não foi possível abrir o PDF: senha incorreta ou abertura cancelada.");
    if(/Invalid PDF|Missing PDF/i.test(msg))
      throw new Error("Este arquivo não parece um PDF válido (pode estar corrompido).");
    throw err;
  });
}
function parseReaderFile(file,bytes){
  var ext=readerExt(file.name);
  if(ext==="pdf")return parsePdfReader(file,bytes);
  if(ext==="md"||ext==="markdown")return Promise.resolve(parseMarkdownReader(file,bytes));
  if(ext==="docx")return parseDocxReader(file,bytes);
  if(ext==="doc")return Promise.resolve(parseDocReader(file,bytes));
  if(ext==="css")return Promise.resolve(parseCssReader(file,bytes));
  if(ext==="svg")return Promise.resolve(parseSvgReader(file,bytes));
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

/* ----- MD / DOCX / DOC / CSS / SVG no leitor ----- */
/*READER-FORMATS-START*/
function readerMdInline(text){
  var codes=[];
  var s=String(text||"").replace(/`([^`]+)`/g,function(m,code){
    codes.push(code);return "\u0000"+(codes.length-1)+"\u0000";
  });
  s=esc(s);
  s=s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g,function(m,alt,src){
    if(/^data:image\/(png|jpeg|gif|webp);base64,/i.test(src))
      return '<img src="'+src+'" alt="'+alt.replace(/"/g,"&quot;")+'">';
    return '<span class="reader-md-image">[Imagem não carregada: '+(alt||src)+"]</span>";
  });
  s=s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g,function(m,label,href){
    href=href.replace(/&amp;/g,"&");
    if(/^(https?:|mailto:|#)/i.test(href))
      return '<a href="'+escAttr(href)+'" target="_blank" rel="noopener noreferrer">'+label+"</a>";
    return label;
  });
  s=s.replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>");
  s=s.replace(/__([^_]+)__/g,"<strong>$1</strong>");
  s=s.replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<em>$2</em>");
  s=s.replace(/(^|[^_])_([^_\n]+)_/g,"$1<em>$2</em>");
  s=s.replace(/~~([^~]+)~~/g,"<s>$1</s>");
  s=s.replace(/\[\^([^\]]+)\]/g,"<sup>[$1]</sup>");
  s=s.replace(/\u0000(\d+)\u0000/g,function(m,i){
    return "<code>"+esc(codes[parseInt(i,10)]||"")+"</code>";
  });
  return s;
}
function readerMdPlain(text){
  return String(text||"")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g,"$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g,"$1")
    .replace(/[*_`~>#]/g,"").trim();
}
function readerCssHighlight(css){
  var token=/(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(@[a-z-]+)|(--[a-z0-9-]+)|([a-z-]+)(?=\s*:)|([.#][a-z0-9_-]+)|(\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|deg)?\b)|(#[0-9a-f]{3,8}\b)/gi;
  var out="",last=0,m;
  while((m=token.exec(css))){
    out+=esc(css.slice(last,m.index));
    var cls=m[1]?"css-comment":m[2]?"css-string":m[3]?"css-at":
      m[4]?"css-var":m[5]?"css-prop":m[6]?"css-selector":
      m[7]?"css-number":"css-color";
    out+='<span class="'+cls+'">'+esc(m[0])+"</span>";
    last=m.index+m[0].length;
  }
  return out+esc(css.slice(last));
}
function readerDocTextScore(text){
  var clean=String(text||"").replace(/\s+/g," ").trim();
  if(clean.length<80)return 0;
  var letters=(clean.match(/[A-Za-zÀ-ÿ]/g)||[]).length;
  var spaces=(clean.match(/ /g)||[]).length;
  var common=(clean.toLowerCase().match(/\b(de|da|do|das|dos|e|em|para|com|que|uma|um|os|as|o|a|the|and|of|to|in)\b/g)||[]).length;
  var weird=(clean.match(/[^\w\sÀ-ÿ.,;:!?()[\]{}'"“”‘’\-–—\/\\@#%&*+=<>|]/g)||[]).length;
  return letters+spaces*2+common*18-weird*8;
}
/*READER-FORMATS-END*/

function parseMarkdownReader(file,bytes){
  var raw=decodeTextBytes(bytes).replace(/\r\n?/g,"\n");
  var title=baseName(file.name),frontTitle="";
  if(/^---\n/.test(raw)){
    var end=raw.indexOf("\n---",4);
    if(end>0){
      var fm=raw.slice(4,end);
      var tm=fm.match(/^title:\s*["']?(.+?)["']?\s*$/mi);
      if(tm)frontTitle=tm[1].trim();
      raw=raw.slice(end+4).replace(/^\n+/,"");
    }
  }
  var lines=raw.split("\n"),chapters=[],current=null,footnotes={};
  function ensureChapter(heading){
    if(!current||heading){
      current={title:heading||frontTitle||title,htmlParts:[],textParts:[]};
      chapters.push(current);
    }
    return current;
  }
  ensureChapter("");
  var i=0,para=[],listType=null,quote=[];
  function flushPara(){
    if(para.length){
      var text=para.join(" ").trim();
      if(text){
        current.htmlParts.push("<p>"+readerMdInline(text)+"</p>");
        current.textParts.push(readerMdPlain(text));
      }
      para=[];
    }
  }
  function closeList(){
    if(listType){current.htmlParts.push("</"+listType+">");listType=null}
  }
  function flushQuote(){
    if(quote.length){
      var text=quote.join(" ").trim();
      current.htmlParts.push("<blockquote>"+readerMdInline(text)+"</blockquote>");
      current.textParts.push(readerMdPlain(text));
      quote=[];
    }
  }
  function flushAll(){flushPara();closeList();flushQuote()}
  while(i<lines.length){
    var line=lines[i];
    var fence=line.match(/^```\s*([a-z0-9_-]*)\s*$/i);
    if(fence){
      flushAll();i++;
      var code=[];
      while(i<lines.length&&!/^```\s*$/.test(lines[i]))code.push(lines[i++]);
      i++;
      current.htmlParts.push('<pre class="reader-code"><code>'+esc(code.join("\n"))+"</code></pre>");
      current.textParts.push(code.join("\n"));
      continue;
    }
    var foot=line.match(/^\[\^([^\]]+)\]:\s*(.*)$/);
    if(foot){footnotes[foot[1]]=foot[2];i++;continue}
    var heading=line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if(heading){
      flushAll();
      var level=heading[1].length,headingText=readerMdPlain(heading[2]);
      if(level===1&&(chapters.length>1||current.htmlParts.length||current.textParts.length))
        ensureChapter(headingText);
      else if(level===1)current.title=headingText;
      if(level===1&&!frontTitle)title=headingText;
      current.htmlParts.push("<h"+level+">"+readerMdInline(heading[2])+"</h"+level+">");
      current.textParts.push(headingText);
      i++;continue;
    }
    if(/^\s*(---|\*\*\*|___)\s*$/.test(line)){
      flushAll();current.htmlParts.push("<hr>");i++;continue;
    }
    if(/^\|.*\|\s*$/.test(line.trim())&&i+1<lines.length&&
        /^\|?[\s:\-|]+\|?$/.test(lines[i+1].trim())){
      flushAll();
      var rows=[];
      while(i<lines.length&&/^\|.*\|\s*$/.test(lines[i].trim())){
        if(!/^\|?[\s:\-|]+\|?$/.test(lines[i].trim()))
          rows.push(lines[i].trim().replace(/^\||\|$/g,"").split("|")
            .map(function(c){return c.trim()}));
        i++;
      }
      current.htmlParts.push("<table>"+rows.map(function(row,ri){
        var tag=ri===0?"th":"td";
        return "<tr>"+row.map(function(cell){
          return "<"+tag+">"+readerMdInline(cell)+"</"+tag+">";
        }).join("")+"</tr>";
      }).join("")+"</table>");
      current.textParts.push(rows.map(function(r){return r.join(" | ")}).join("\n"));
      continue;
    }
    var quoteLine=line.match(/^>\s?(.*)$/);
    if(quoteLine){flushPara();closeList();quote.push(quoteLine[1]);i++;continue}
    flushQuote();
    var bullet=line.match(/^(\s*)[-*+]\s+(?:\[([ xX])\]\s+)?(.*)$/);
    var numbered=line.match(/^(\s*)\d+[.)]\s+(.*)$/);
    if(bullet||numbered){
      flushPara();
      var wanted=numbered?"ol":"ul";
      if(listType!==wanted){closeList();current.htmlParts.push("<"+wanted+">");listType=wanted}
      var itemText=numbered?numbered[2]:bullet[3];
      var indent=Math.floor(((numbered?numbered[1]:bullet[1])||"").length/2);
      var check=bullet&&bullet[2]!==undefined
        ?(bullet[2].toLowerCase()==="x"?"☑ ":"☐ "):"";
      current.htmlParts.push('<li style="margin-left:'+(indent*1.4)+'em">'+
        check+readerMdInline(itemText)+"</li>");
      current.textParts.push(readerMdPlain(itemText));
      i++;continue;
    }
    closeList();
    if(!line.trim()){flushPara();i++;continue}
    para.push(line.trim());i++;
  }
  flushAll();
  var noteKeys=Object.keys(footnotes);
  if(noteKeys.length){
    var last=chapters[chapters.length-1];
    last.htmlParts.push("<h2>Notas</h2>"+noteKeys.map(function(k){
      return "<p><sup>["+esc(k)+"]</sup> "+readerMdInline(footnotes[k])+"</p>";
    }).join(""));
    last.textParts.push(noteKeys.map(function(k){return footnotes[k]}).join("\n"));
  }
  chapters=chapters.filter(function(c){return c.htmlParts.length||c.textParts.length});
  if(!chapters.length)throw new Error("Markdown vazio ou sem texto legível.");
  return{
    title:frontTitle||title,author:"",format:"Markdown",kind:"chapters",
    chapters:chapters.map(function(c){
      return{title:c.title,html:c.htmlParts.join("\n")};
    }),
    text:chapters.map(function(c){return c.textParts.join("\n\n")}).join("\n\n"),
    note:"HTML cru do Markdown é mostrado como texto, sem executar. Imagens externas não são baixadas."
  };
}

function parseDocxReader(file,bytes){
  return docxLoad(bytes).then(function(zip){
    var paths=["word/document.xml","word/styles.xml","word/numbering.xml",
      "word/_rels/document.xml.rels","word/footnotes.xml","word/endnotes.xml",
      "docProps/core.xml"];
    return Promise.all(paths.map(function(path){return zipText(zip,path)}))
      .then(function(texts){
        var rels=docxParseRels(texts[3]),imagesByRel={},jobs=[];
        Object.keys(rels).forEach(function(rid){
          var rel=rels[rid];
          if(!/\/image$/.test(rel.type)||rel.mode==="External")return;
          var path=docxResolveTarget(rel.target),entry=zip.file(path);
          var mime=docxMimeFor(path);
          if(!entry||!/^image\/(png|jpeg|gif|bmp|webp|svg\+xml)$/.test(mime)){
            imagesByRel[rid]={omitted:true};return;
          }
          jobs.push(entry.async("blob").then(function(blob){
            return new Promise(function(resolve){
              var reader=new FileReader();
              reader.onload=function(){
                imagesByRel[rid]={name:path.split("/").pop(),dataUrl:reader.result,alt:""};
                resolve();
              };
              reader.onerror=function(){imagesByRel[rid]={omitted:true};resolve()};
              reader.readAsDataURL(new Blob([blob],{type:mime}));
            });
          }));
        });
        return Promise.all(jobs).then(function(){
          var ctx={
            styles:docxParseStyles(texts[1]),
            numbering:docxParseNumbering(texts[2]),
            rels:rels,imagesByRel:imagesByRel,
            options:{images:true,notes:true,losses:true},
            footnotes:docxParseNotes(texts[4],"footnote"),
            endnotes:docxParseNotes(texts[5],"endnote"),
            usedNotes:[],losses:{},listCounters:{},
            counts:{paragraphs:0,headings:0,tables:0,listItems:0,quotes:0,links:0,images:0}
          };
          var names=Object.keys(zip.files);
          var headers=names.filter(function(n){
            return /^word\/(header|footer)\d*\.xml$/.test(n);
          }).length;
          if(headers)ctx.losses.headers={
            label:"cabeçalhos/rodapés não incluídos",count:headers};
          if(zip.file("word/comments.xml"))ctx.losses.comments={
            label:"comentários do Word não incluídos",count:1};
          var blocks=docxBlocksFromChildren(docxChildren(parseXml(texts[0])),ctx);
          if(ctx.usedNotes.length){
            var seen={},noteBlocks=[];
            ctx.usedNotes.forEach(function(ref){
              var key=ref.kind+ref.id;
              if(seen[key])return;seen[key]=true;
              var children=(ref.kind==="fn"?ctx.footnotes:ctx.endnotes)[ref.id]||[];
              docxBlocksFromChildren(children,ctx).forEach(function(block){
                noteBlocks.push(block);
              });
            });
            if(noteBlocks.length){
              blocks.push({kind:"heading",level:2,md:"## Notas",
                html:"<h2>Notas</h2>",plain:"Notas"});
              blocks=blocks.concat(noteBlocks);
            }
          }
          var meta={title:"",author:""};
          if(texts[6]){
            var core=parseXml(texts[6]);
            var titleEl=core.getElementsByTagNameNS(DC_NS,"title")[0];
            var authorEl=core.getElementsByTagNameNS(DC_NS,"creator")[0];
            meta.title=titleEl?titleEl.textContent.trim():"";
            meta.author=authorEl?authorEl.textContent.trim():"";
          }
          var chapters=[],current=null;
          function ensure(title){
            if(!current){
              current={title:title||meta.title||baseName(file.name),htmlParts:[],textParts:[]};
              chapters.push(current);
            }
            return current;
          }
          ensure("");
          var listType=null;
          blocks.forEach(function(block){
            if(block.kind==="heading"&&block.level===1&&
                (current.htmlParts.length||current.textParts.length)){
              current=null;ensure(block.plain);listType=null;
            }
            if(block.kind==="list"){
              var wanted=block.ordered?"ol":"ul";
              if(listType!==wanted){
                if(listType)current.htmlParts.push("</"+listType+">");
                current.htmlParts.push("<"+wanted+">");listType=wanted;
              }
              current.htmlParts.push(block.html.replace("<li>",
                '<li style="margin-left:'+(block.indent*1.4)+'em">'));
            }else{
              if(listType){current.htmlParts.push("</"+listType+">");listType=null}
              current.htmlParts.push(block.html);
            }
            if(block.plain)current.textParts.push(block.plain);
          });
          if(listType)current.htmlParts.push("</"+listType+">");
          chapters=chapters.filter(function(c){
            return c.htmlParts.length||c.textParts.length;
          });
          if(!chapters.length)
            throw new Error("DOCX sem texto legível no corpo do documento.");
          var losses=docxLossList(ctx);
          return{
            title:meta.title||baseName(file.name),author:meta.author,
            format:"DOCX",kind:"chapters",
            chapters:chapters.map(function(c){
              return{title:c.title,html:c.htmlParts.join("\n")};
            }),
            text:chapters.map(function(c){
              return c.textParts.join("\n\n");
            }).join("\n\n"),
            note:"Estrutura do Word simplificada para leitura."+
              (losses.length?" Perdas: "+losses.join("; ")+".":"")
          };
        });
      });
  });
}

function readerDocExtractText(bytes){
  function allowed(ch){
    return /[A-Za-zÀ-ÿ0-9\s.,;:!?()[\]{}'"“”‘’\-–—\/\\@#%&*+=<>|]/.test(ch);
  }
  function runsFromText(text){
    var runs=[],cur="";
    for(var i=0;i<text.length;i++){
      var ch=text[i];
      if(allowed(ch))cur+=ch;
      else{
        if(cur.trim().length>=4)runs.push(cur);
        cur="";
      }
    }
    if(cur.trim().length>=4)runs.push(cur);
    return runs;
  }
  function cleanRuns(runs){
    var seen={},lines=[];
    runs.forEach(function(run){
      run.replace(/\r/g,"\n").split("\n").forEach(function(line){
        line=line.replace(/\s+/g," ").trim();
        if(line.length<3)return;
        var letters=(line.match(/[A-Za-zÀ-ÿ]/g)||[]).length;
        if(letters<3||letters/line.length<0.45)return;
        if(/^(Microsoft Word|Normal|Default Paragraph Font|Table Normal|No List)$/i.test(line))return;
        if(seen[line])return;
        seen[line]=true;lines.push(line);
      });
    });
    return lines.join("\n");
  }
  var utf16="";
  try{utf16=new TextDecoder("utf-16le").decode(bytes)}catch(e){}
  var ansi="";
  try{ansi=new TextDecoder("windows-1252").decode(bytes)}catch(e){}
  var candidates=[cleanRuns(runsFromText(utf16)),cleanRuns(runsFromText(ansi))];
  candidates.sort(function(a,b){
    return readerDocTextScore(b)-readerDocTextScore(a);
  });
  return candidates[0]||"";
}
function parseDocReader(file,bytes){
  var isOle=bytes.length>=8&&bytes[0]===0xD0&&bytes[1]===0xCF&&
    bytes[2]===0x11&&bytes[3]===0xE0;
  var head=decodeTextBytes(bytes.slice(0,Math.min(bytes.length,64)));
  if(/^\s*\{\\rtf/i.test(head)){
    var rtf=parseRtf(file,bytes);
    rtf.format="DOC (RTF disfarçado)";
    rtf.note="O arquivo .doc era RTF por dentro; foi lido como RTF, sem executar nada.";
    return rtf;
  }
  if(bytes.length>=2&&bytes[0]===0x50&&bytes[1]===0x4B){
    return parseDocxReader(file,bytes).then(function(book){
      book.format="DOC (DOCX disfarçado)";
      book.note="O arquivo .doc era DOCX por dentro. "+(book.note||"");
      return book;
    });
  }
  if(!isOle)
    throw new Error("Este .doc não parece o formato binário antigo do Word nem RTF/DOCX disfarçado. "+
      "Abra no Word/LibreOffice e salve como .docx para ler com estrutura confiável.");
  var text=readerDocExtractText(bytes);
  if(readerDocTextScore(text)<180||text.replace(/\s/g,"").length<120)
    throw new Error("Não consegui extrair texto confiável deste .doc antigo sem inventar conteúdo. "+
      "Abra no Word/LibreOffice e salve como .docx; aí o leitor preserva títulos, listas e tabelas.");
  var paras=text.split(/\n+/).map(function(p){return p.trim()}).filter(Boolean);
  var html=paras.map(function(p){return "<p>"+esc(p)+"</p>"}).join("");
  return{
    title:baseName(file.name),author:"",format:"DOC antigo (texto extraído)",
    kind:"chapters",
    chapters:[{title:baseName(file.name),html:html}],
    text:paras.join("\n\n"),
    note:"Extração heurística e somente leitura do binário antigo: pode faltar trecho, vir ordem trocada ou sobrar lixo. "+
      "Nenhuma macro foi executada. Para leitura confiável, salve como .docx."
  };
}

function parseCssReader(file,bytes){
  var css=decodeTextBytes(bytes).replace(/\r\n?/g,"\n");
  var rules=(css.match(/\{/g)||[]).length;
  var vars=(css.match(/--[a-z0-9-]+\s*:/gi)||[]).length;
  var media=(css.match(/@media\b/gi)||[]).length;
  var imports=(css.match(/@import\b/gi)||[]).length;
  var summary="<h1>"+esc(baseName(file.name))+".css</h1>"+
    "<p><strong>"+rules+"</strong> bloco(s) de regra · <strong>"+vars+
    "</strong> variável(is) · <strong>"+media+"</strong> consulta(s) de mídia"+
    (imports?" · <strong>"+imports+"</strong> importação(ões) externa(s), não carregada(s)":"")+
    ".</p><p>O CSS é mostrado como código legível; ele não é aplicado a esta página.</p>";
  return{
    title:baseName(file.name),author:"",format:"CSS",kind:"chapters",
    chapters:[{title:baseName(file.name)+".css",
      html:summary+'<pre class="reader-code reader-css"><code>'+
        readerCssHighlight(css)+"</code></pre>"}],
    text:css,
    note:"Destaque simples de sintaxe; @import e url() externos não são baixados nem aplicados."
  };
}

function parseSvgReader(file,bytes){
  var raw=decodeTextBytes(bytes);
  var doc=new DOMParser().parseFromString(raw,"image/svg+xml");
  if(doc.querySelector("parsererror")||!doc.documentElement||
      doc.documentElement.localName!=="svg")
    throw new Error("Este arquivo não parece um SVG válido.");
  var svg=doc.documentElement.cloneNode(true);
  var removed=0;
  Array.prototype.slice.call(svg.querySelectorAll(
    "script,foreignObject,iframe,object,embed,link,meta,base,style,"+
    "animate,animateTransform,animateMotion,set,handler,listener"
  )).forEach(function(el){removed++;el.remove()});
  Array.prototype.slice.call(svg.querySelectorAll("*")).concat([svg])
    .forEach(function(el){
      Array.prototype.slice.call(el.attributes||[]).forEach(function(attr){
        var name=attr.name.toLowerCase(),value=attr.value||"";
        var href=name==="href"||name==="xlink:href";
        if(name.indexOf("on")===0||
            (name==="style"&&/(url\s*\(|expression|javascript:)/i.test(value))||
            (href&&!/^#/.test(value)&&
             !/^data:image\/(png|jpeg|gif|webp);base64,/i.test(value))){
          removed++;el.removeAttribute(attr.name);
        }
      });
    });
  svg.setAttribute("class","reader-svg");
  svg.setAttribute("role","img");
  if(!svg.getAttribute("aria-label"))
    svg.setAttribute("aria-label","Imagem SVG "+baseName(file.name));
  var texts=Array.prototype.map.call(svg.querySelectorAll("text,title,desc"),
    function(el){return (el.textContent||"").replace(/\s+/g," ").trim()})
    .filter(Boolean);
  var safeSvg=new XMLSerializer().serializeToString(svg);
  var html="<h1>"+esc(baseName(file.name))+".svg</h1>"+
    '<div class="reader-svg-wrap">'+safeSvg+"</div>"+
    (texts.length?"<h2>Texto dentro do SVG</h2>"+texts.map(function(t){
      return "<p>"+esc(t)+"</p>";
    }).join(""):"<p>Sem texto embutido no SVG.</p>")+
    "<h2>Código original</h2>"+
    '<pre class="reader-code"><code>'+esc(raw)+"</code></pre>";
  return{
    title:baseName(file.name),author:"",format:"SVG",kind:"chapters",
    chapters:[{title:baseName(file.name)+".svg",html:html}],
    text:(texts.join("\n")+"\n\n"+raw).trim(),
    note:"SVG sanitizado para leitura: scripts, eventos, animações e links/imagens externos removidos"+
      (removed?" ("+removed+" item(ns))":"")+". O código original aparece só como texto."
  };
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
var edApi=null;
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
var fmtFigures={}; /* id -> {name,mime,dataUrl,w,h} */
var fmtTableApi=null; /* preenchido por wireTable */
function mathHtml(tex,display){
  if(typeof window.katex!=="undefined"&&window.katex.renderToString){
    try{return window.katex.renderToString(tex,{throwOnError:false,displayMode:!!display,output:"html"})}catch(e){}
  }
  return '<code class="fmt-mathsrc">'+esc(tex)+"</code>";
}
function splitMath(t){
  var out=[],re=/(^|[^\\$\w])\$(?=\S)([^$\n]*?\S)\$(?![\w$])/g,last=0,m;
  while((m=re.exec(t))){
    var start=m.index+m[1].length;
    if(start>last)out.push({text:t.slice(last,start)});
    out.push({math:m[2]});
    last=m.index+m[0].length;
  }
  if(last<t.length)out.push({text:t.slice(last)});
  return out;
}
function inlineHtmlText(t){
  return esc(t).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<em>$2</em>");
}
function inlineHtml(t){
  t=String(t==null?"":t);
  if(t.indexOf("$")<0)return inlineHtmlText(t);
  return splitMath(t).map(function(p){return p.math!==undefined?mathHtml(p.math,false):inlineHtmlText(p.text)}).join("");
}
function inlinePlain(t){return t.replace(/\*\*([^*]+)\*\*/g,"$1").replace(/\*([^*\n]+)\*/g,"$1")}
function parseBodyBlocks(text){
  var blocks=[],lines=String(text||"").split(/\r?\n/),para=[],list=[],tbl=[],eq=null;
  var pending=null,adj=null;
  function flushPara(){if(para.length){blocks.push({kind:"p",text:para.join(" ")});para=[]}}
  function flushList(){if(list.length){blocks.push({kind:"list",items:list});list=[]}}
  function splitRow(l){
    l=l.trim().replace(/^\|/,"").replace(/\|$/,"");
    return l.split(/(?<!\\)\|/).map(function(c){return c.replace(/\\\|/g,"|").trim()});
  }
  function flushTable(){
    if(!tbl.length)return;
    var rows=tbl.filter(function(r){return !/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(r)}).map(splitRow);
    var w=Math.max.apply(null,rows.map(function(r){return r.length}));
    rows.forEach(function(r){while(r.length<w)r.push("")});
    var b={kind:"table",rows:rows,caption:pending&&pending.kind==="tabela"?pending.text:"",note:"",
      label:pending&&pending.kind==="tabela"?pending.label||"":""};
    pending=null;blocks.push(b);adj=b;tbl=[];
  }
  function flushAll(){flushPara();flushList();flushTable()}
  lines.forEach(function(line){
    var t=line.trim();
    if(eq){
      var cl=t.match(/\$\$(?:\s*\{#([\w-]+)\})?$/);
      if(/^\$\$/.test(t)||cl){
        var tail=t.replace(/\$\$(?:\s*\{#([\w-]+)\})?$/,"").replace(/^\$\$/,"");
        if(tail.trim())eq.push(tail);
        blocks.push({kind:"eq",tex:eq.join("\n").trim(),label:cl&&cl[1]||""});eq=null;
      }else eq.push(line);
      return;
    }
    if(!t){flushAll();adj=null;return}
    var one=t.match(/^\$\$(.+)\$\$(?:\s*\{#([\w-]+)\})?$/);
    if(one){flushAll();adj=null;blocks.push({kind:"eq",tex:one[1].trim(),label:one[2]||""});return}
    if(/^\[\[sum[aá]rio\]\]$/i.test(t)){flushAll();adj=null;blocks.push({kind:"toc"});return}
    if(t==="$$"||/^\$\$[^$]*$/.test(t)){flushAll();adj=null;eq=[];var first=t.replace(/^\$\$/,"");if(first.trim())eq.push(first);return}
    if(/^\|/.test(t)){flushPara();flushList();tbl.push(t);return}
    flushTable();
    var cap=t.match(/^(tabela|quadro|figura|gráfico|grafico)\s*[:.]\s*(.*?)(?:\s*\{#([\w-]+)\})?$/i);
    if(cap&&!para.length){flushList();pending={kind:/^(tabela|quadro)/i.test(cap[1])?"tabela":"figura",text:cap[2],label:cap[3]||""};return}
    var fig=t.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if(fig){flushPara();flushList();
      var f={kind:"fig",caption:fig[1]||(pending&&pending.kind==="figura"?pending.text:""),id:fig[2],source:"",
        label:pending&&pending.kind==="figura"?pending.label||"":""};
      pending=null;blocks.push(f);adj=f;return}
    var nt=t.match(/^(nota|fonte)\s*[:.]\s*(.+)$/i);
    if(nt&&adj&&!para.length){
      if(adj.kind==="table"&&/^nota/i.test(nt[1]))adj.note=nt[2];
      else if(adj.kind==="fig"||adj.kind==="table")adj.source=nt[2];
      return;
    }
    adj=null;
    var h=t.match(/^(#{1,3})\s+(.*)$/);
    if(h){flushPara();flushList();blocks.push({kind:"h"+h[1].length,text:h[2]});return}
    if(/^>\s?/.test(t)){flushPara();flushList();blocks.push({kind:"quote",text:t.replace(/^>\s?/,"")});return}
    var li=t.match(/^[-*]\s+(.*)$/);
    if(li){flushPara();list.push(li[1]);return}
    flushList();para.push(t);
  });
  if(eq&&eq.length)blocks.push({kind:"eq",tex:eq.join("\n").trim()});
  flushAll();
  return blocks;
}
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
var REF_OTHER={thesis:1,report:1,conference:1,law:1,norm:1,newspaper:1,video:1,slides:1};
function refAuthorsFor(ref,style){
  var org=(ref.org||"").trim();
  var authors=parseAuthors(ref.authors);
  if(!authors.length&&org)return style==="abnt"?org.toUpperCase():org;
  if(style==="abnt"){
    return authors.map(function(a,i){return(i===0?a.family.toUpperCase():a.family)+", "+a.initials}).join("; ");
  }
  var parts=authors.map(function(a){return a.family+", "+a.initials});
  return parts.length>1?parts.slice(0,-1).join(", ")+", & "+parts[parts.length-1]:(parts[0]||"");
}
function formatOtherRef(ref,style){
  var A=refAuthorsFor(ref,style==="abnt"?"abnt":"apa7"),T=(ref.title||"").trim(),Y=ref.year||"s.d.";
  var place=ref.place||"",inst=ref.institution||"",pub=ref.publisher||"",det=ref.degree||"",src=(ref.source||"").trim();
  var link=doiLink(ref.doi),date=ref.date||"",acc=ref.access||"",pg=ref.pages||"",ed=ref.edition||"";
  var out="";
  if(style==="abnt"){
    var tail=(link?" Disponível em: "+link+".":"")+(link&&acc?" Acesso em: "+acc+".":"");
    var pp=function(a,b){return[a,b].filter(Boolean).join(": ")};
    if(ref.type==="thesis")
      out=A+". *"+T+"*. "+Y+". "+(det?det+" – ":"")+[inst,place,Y].filter(Boolean).join(", ")+"."+tail;
    else if(ref.type==="report")
      out=(A?A+". ":"")+"*"+T+"*. "+(ed?ed+" ed. ":"")+pp(place,pub)+(pp(place,pub)?", ":"")+Y+"."+(det?" ("+det+")":"")+tail;
    else if(ref.type==="conference")
      out=A+". "+T+". In: "+(inst?inst.toUpperCase()+", ":"")+Y+(place?", "+place:"")+". *"+(src||"Anais")+"*. "+
        pp(place,pub)+(pp(place,pub)?", ":"")+Y+(pg?". p. "+pg:"")+"."+tail;
    else if(ref.type==="law")
      out=(A?A+". ":"")+T+"."+(src?" *"+src+"*,":"")+(place?" "+place+",":"")+(date?" "+date+".":(Y?" "+Y+".":""))+tail;
    else if(ref.type==="norm")
      out=(A?A+". ":"")+T+". "+(place?place+", ":"")+Y+"."+tail;
    else if(ref.type==="newspaper")
      out=A+". "+T+". *"+src+"*, "+(place?place+", ":"")+(date||Y)+(det?", "+det:"")+(pg?", p. "+pg:"")+"."+tail;
    else if(ref.type==="video")
      out="*"+T.toUpperCase()+"*."+(A?" Direção: "+A+".":"")+" "+pp(place,pub)+(pp(place,pub)?", ":"")+Y+"."+(det?" "+det+".":"")+tail;
    else /* slides */
      out=A+". *"+T+"*. "+(place?place+", ":"")+Y+"."+(det?" "+det+".":" Slides.")+tail;
  }else if(style==="apa7"){
    var linkA=link?" "+link:"";
    if(ref.type==="thesis")
      out=A+" ("+Y+"). *"+sentenceCase(T)+"* ["+(det||"Tese")+(inst?", "+inst:"")+"]."+linkA;
    else if(ref.type==="report")
      out=A+" ("+Y+"). *"+sentenceCase(T)+"*"+(det?" ("+det+")":"")+"."+(pub?" "+pub+".":(inst?" "+inst+".":""))+linkA;
    else if(ref.type==="conference")
      out=A+" ("+Y+"). "+sentenceCase(T)+" ["+(det||"Trabalho apresentado")+"]. "+(inst||src)+(place?", "+place:"")+"."+linkA;
    else if(ref.type==="law")
      out=(A?A+" ":"")+sentenceCase(T)+". ("+(date||Y)+")."+(src?" *"+src+"*.":"")+linkA;
    else if(ref.type==="norm")
      out=A+" ("+Y+"). *"+sentenceCase(T)+"*"+(det?" ("+det+")":"")+"."+linkA;
    else if(ref.type==="newspaper")
      out=A+" ("+(date||Y)+"). "+sentenceCase(T)+". *"+src+"*."+linkA;
    else if(ref.type==="video")
      out=(A?A+" (Dir.). ":"")+"("+Y+"). *"+sentenceCase(T)+"* ["+(det||"Filme")+"]."+(pub?" "+pub+".":"")+linkA;
    else
      out=A+" ("+Y+"). *"+sentenceCase(T)+"* ["+(det||"Slides")+"]."+(src?" "+src+".":"")+linkA;
  }else{
    out=[A,T,src,[place,pub,inst].filter(Boolean).join(", "),date||Y,link].filter(Boolean).join(". ")+". [formato aproximado para este tipo de fonte — conferir no manual]";
  }
  return out;
}
function formatStructuredRef(ref,style,index){
  var authors=parseAuthors(ref.authors);
  var year=ref.year||"s.d.",title=(ref.title||"").trim(),source=(ref.source||"").trim();
  var vol=ref.volume||"",issue=ref.issue||"",pages=ref.pages||"",link=doiLink(ref.doi);
  var out="";
  if(REF_OTHER[ref.type]){
    out=formatOtherRef(ref,style);
  }else if(style==="apa7"){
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
      out=aAbnt+". *"+title+"*."+(source?" "+source+",":"")+" "+year+"."+(link?" Disponível em: "+link+".":"")+(link&&ref.access?" Acesso em: "+ref.access+".":"");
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
var fmtLabels={};
function fmtLabelText(id){
  var l=fmtLabels[id];
  if(!l)return "?";
  return l.kind==="table"?"Tabela "+l.num:l.kind==="fig"?"Figura "+l.num:"Equação ("+l.num+")";
}
function fmtMapBlockTexts(blocks,fn){
  blocks.forEach(function(b){
    ["text","caption","note","source"].forEach(function(k){if(typeof b[k]==="string")b[k]=fn(b[k])});
    if(b.items)b.items=b.items.map(fn);
    if(b.rows)b.rows=b.rows.map(function(r){return r.map(fn)});
  });
}
function fmtDocument(opts){
  opts=opts||{};
  var blocks=parseBodyBlocks($("fmtBody").value);
  var counters=[0,0,0];
  if($("fmtNumberHeadings").checked){
    blocks.forEach(function(b){
      if(b.kind==="h1"){counters[0]++;counters[1]=0;counters[2]=0;b.number=String(counters[0])}
      if(b.kind==="h2"){counters[1]++;counters[2]=0;b.number=counters[0]+"."+counters[1]}
      if(b.kind==="h3"){counters[2]++;b.number=counters[0]+"."+counters[1]+"."+counters[2]}
    });
  }
  var nT=0,nF=0,nE=0,toc=[];
  fmtLabels={};
  blocks.forEach(function(b){
    if(b.kind==="table")b.num=++nT;
    else if(b.kind==="fig")b.num=++nF;
    else if(b.kind==="eq")b.num=++nE;
    if(b.num){b.key=b.label||String(b.num);if(b.label)fmtLabels[b.label]={kind:b.kind,num:b.num,key:b.key}}
    if(/^h[123]$/.test(b.kind))toc.push({level:+b.kind.charAt(1),text:b.text,number:b.number||""});
  });
  var notes=[];
  if(!opts.raw){
    fmtMapBlockTexts(blocks,function(t){
      return t.replace(/\{ref:([\w-]+)\}/g,function(m,id){return fmtLabelText(id)})
        .replace(/\^\[([^\]]*)\]/g,function(m,n){notes.push(n);return"["+notes.length+"]"});
    });
  }
  if(!opts.raw&&!opts.keepToc){
    blocks=blocks.map(function(b){
      return b.kind==="toc"?{kind:"list",items:toc.map(function(t){return (t.number?t.number+" ":"")+t.text})}:b;
    });
    if(notes.length){blocks.push({kind:"p",text:"**Notas**"});blocks.push({kind:"list",items:notes.map(function(n,i){return "["+(i+1)+"] "+n})})}
  }
  return{toc:toc,notes:notes,
    type:$("fmtType").value,manual:fmtManual(),style:fmtStyle(),
    title:$("fmtTitle").value.trim(),
    authors:$("fmtAuthors").value.split(/\r?\n/).map(function(s){return s.trim()}).filter(Boolean),
    institution:$("fmtInstitution").value.trim(),
    abstract:$("fmtAbstract").value.trim(),
    keywords:$("fmtKeywords").value.trim(),
    blocks:blocks,refs:fmtReferences()
  };
}
function fmtTableHtml(b,style){
  var h='<div class="fmt-float"><p class="fmt-cap"><strong>Tabela '+b.num+"</strong>"+
    (b.caption?(style==="apa7"?'</p><p class="fmt-cap"><em>'+inlineHtml(b.caption)+"</em>":". "+inlineHtml(b.caption)):"")+"</p>";
  if(style==="apa7"&&!b.caption)h+="";
  h+='<table class="fmt-table"><thead><tr>'+b.rows[0].map(function(c){return"<th>"+inlineHtml(c)+"</th>"}).join("")+"</tr></thead><tbody>";
  b.rows.slice(1).forEach(function(r){h+="<tr>"+r.map(function(c){return"<td>"+inlineHtml(c)+"</td>"}).join("")+"</tr>"});
  h+="</tbody></table>";
  if(b.note)h+='<p class="fmt-note"><em>Nota.</em> '+inlineHtml(b.note)+"</p>";
  if(b.source)h+='<p class="fmt-note">Fonte: '+inlineHtml(b.source)+"</p>";
  return h+"</div>";
}
function fmtFigHtml(b,style){
  var f=fmtFigures[b.id],h='<div class="fmt-float">';
  h+='<p class="fmt-cap"><strong>Figura '+b.num+"</strong>"+(b.caption?(style==="apa7"?'</p><p class="fmt-cap"><em>'+inlineHtml(b.caption)+"</em>":". "+inlineHtml(b.caption)):"")+"</p>";
  h+=f?'<img class="fmt-img" src="'+f.dataUrl+'" alt="'+escAttr(b.caption||b.id)+'">'
    :'<p class="fmt-missing">[figura "'+esc(b.id)+'" não encontrada — envie a imagem pelo botão Figura]</p>';
  if(b.source)h+='<p class="fmt-note">Fonte: '+inlineHtml(b.source)+"</p>";
  return h+"</div>";
}
/* ----- exportação LaTeX ----- */
function fmtFigExt(f){return f&&f.mime==="image/jpeg"?"jpg":"png"}
function fmtFigFile(b){return "fig"+b.num+"."+fmtFigExt(fmtFigures[b.id])}
function latexInlineText(t){
  var parts=[],re=/https?:\/\/[^\s<>]*[^\s<>.,;:)\]]/g,last=0,m;
  while((m=re.exec(t))){
    if(m.index>last)parts.push(["t",t.slice(last,m.index)]);
    parts.push(["u",m[0]]);last=m.index+m[0].length;
  }
  if(last<t.length)parts.push(["t",t.slice(last)]);
  return parts.map(function(p){
    if(p[0]==="u")return"\\url{"+p[1]+"}";
    return escapeLatexText(p[1])
      .replace(/\*\*([^*]+)\*\*/g,"\\textbf{$1}")
      .replace(/(^|[^*])\*([^*\n]+)\*/g,"$1\\textit{$2}");
  }).join("");
}
function latexInline(t){
  t=String(t==null?"":t);
  if(/\{ref:[\w-]+\}|\^\[/.test(t)){
    var out="",re=/\{ref:([\w-]+)\}|\^\[([^\]]*)\]/g,last=0,m;
    while((m=re.exec(t))){
      out+=latexInline(t.slice(last,m.index));
      if(m[1]){var l=fmtLabels[m[1]];
        out+=!l?"?":l.kind==="table"?"Tabela~\\ref{tab:"+l.key+"}":l.kind==="fig"?"Figura~\\ref{fig:"+l.key+"}":"Equação~(\\ref{eq:"+l.key+"})"}
      else out+="\\footnote{"+latexInline(m[2])+"}";
      last=m.index+m[0].length;
    }
    return out+latexInline(t.slice(last));
  }
  return splitMath(t).map(function(p){return p.math!==undefined?"$"+p.math+"$":latexInlineText(p.text)}).join("");
}
function fmtLatexDocument(opts){
  opts=opts||{};
  var doc=fmtDocument({raw:true}),font=$("fmtFont").value,size=parseInt($("fmtSize").value,10);
  var spacing=parseFloat($("fmtSpacing").value),indent=$("fmtIndent").checked;
  var justify=$("fmtAlign").value==="justify",margins=fmtMarginsCm(),pageNum=$("fmtPageNum").value;
  var numbered=$("fmtNumberHeadings").checked;
  var lang=doc.style==="abnt"||true?"brazilian":"brazilian";
  var out=[],used={};
  function L(x){out.push(x)}
  if(!opts.bodyOnly){
    L("% Gerado pela Escrivaninha — compile com pdfLaTeX (ou LaTeX Workshop, Overleaf, TeX Live).");
    L("\\documentclass["+(size>=12?"12pt":size+"pt")+",a4paper]{article}");
    L("\\usepackage[utf8]{inputenc}");L("\\usepackage[T1]{fontenc}");
    L("\\usepackage["+lang+"]{babel}");
    if(/times/i.test(font))L("\\usepackage{mathptmx}");
    else if(/arial|calibri/i.test(font))L("\\usepackage{helvet}\n\\renewcommand{\\familydefault}{\\sfdefault}");
    else if(/courier/i.test(font))L("\\usepackage{courier}");
    else if(/georgia/i.test(font))L("\\usepackage{charter}");
    L("\\usepackage[top="+margins.top+"cm,bottom="+margins.bottom+"cm,left="+margins.left+"cm,right="+margins.right+"cm]{geometry}");
    L("\\usepackage{setspace}\n\\setstretch{"+(spacing===2?"1.9":String(spacing))+"}");
    L("\\usepackage{amsmath,amssymb}");L("\\usepackage{booktabs}");L("\\usepackage{graphicx}");
    L("\\usepackage{caption}");L("\\usepackage{float}");L("\\usepackage{url}");L("\\usepackage{indentfirst}");
    if(!justify)L("\\usepackage[document]{ragged2e}\n\\RaggedRight");
    L("\\setlength{\\parindent}{"+(indent?"1.27cm":"0cm")+"}");
    if(pageNum==="none")L("\\pagestyle{empty}");
    else{
      L("\\usepackage{fancyhdr}\n\\pagestyle{fancy}\n\\fancyhf{}\n\\renewcommand{\\headrulewidth}{0pt}");
      L(pageNum==="top-right"?"\\fancyhead[R]{\\thepage}":pageNum==="bottom-center"?"\\fancyfoot[C]{\\thepage}":"\\fancyfoot[R]{\\thepage}");
    }
    L("\\captionsetup{font=small,labelfont=bf}");
    L("\\begin{document}");L("");
  }else{
    L("% Trecho gerado pela Escrivaninha. Pacotes necessários no preâmbulo:");
    L("% amsmath, amssymb, booktabs, graphicx, caption, float, url, babel (brazilian)");L("");
  }
  var head=[];
  if(doc.title)head.push("{\\bfseries "+latexInline(doc.title)+"}");
  doc.authors.forEach(function(a){head.push(latexInline(a))});
  if(doc.institution)head.push(latexInline(doc.institution));
  if(head.length){L("\\begin{center}");L(head.join(" \\\\[0.4em]\n"));L("\\end{center}");L("")}
  if(doc.abstract){
    L("\\begin{center}\\textbf{"+(doc.style==="abnt"?"RESUMO":"Resumo")+"}\\end{center}");
    L(latexInline(doc.abstract));L("");
    if(doc.keywords)L("\\noindent\\textbf{Palavras-chave:} "+latexInline(doc.keywords)+".");
    L("");
  }
  doc.blocks.forEach(function(b){
    if(b.kind==="h1")L("\\section"+(numbered?"":"*")+"{"+latexInline(b.text)+"}");
    else if(b.kind==="h2")L("\\subsection"+(numbered?"":"*")+"{"+latexInline(b.text)+"}");
    else if(b.kind==="h3")L("\\subsubsection"+(numbered?"":"*")+"{"+latexInline(b.text)+"}");
    else if(b.kind==="toc")L("\\tableofcontents\n\\newpage");
    else if(b.kind==="quote")L("\\begin{quote}\n"+latexInline(b.text)+"\n\\end{quote}");
    else if(b.kind==="list"){L("\\begin{itemize}");b.items.forEach(function(i){L("  \\item "+latexInline(i))});L("\\end{itemize}")}
    else if(b.kind==="eq"){
      var multi=/\\\\/.test(b.tex)&&!/\\begin\{/.test(b.tex);
      L("\\begin{equation}\n\\label{eq:"+b.key+"}\n"+(multi?"\\begin{aligned}\n"+b.tex+"\n\\end{aligned}":b.tex)+"\n\\end{equation}");
    }
    else if(b.kind==="table"){
      var cols=b.rows[0].length,al="l"+new Array(cols).join("c");
      L("\\begin{table}[htbp]\n\\centering");
      if(b.caption)L("\\caption{"+latexInline(b.caption)+"}");
      L("\\label{tab:"+b.key+"}");
      L("\\begin{tabular}{"+al+"}\n\\toprule");
      L(b.rows[0].map(latexInline).join(" & ")+" \\\\\n\\midrule");
      b.rows.slice(1).forEach(function(r){L(r.map(latexInline).join(" & ")+" \\\\")});
      L("\\bottomrule\n\\end{tabular}");
      if(b.note)L("\\par\\smallskip{\\small \\textit{Nota.} "+latexInline(b.note)+"}");
      if(b.source)L("\\par\\smallskip{\\small Fonte: "+latexInline(b.source)+"}");
      L("\\end{table}");
    }
    else if(b.kind==="fig"){
      var f=fmtFigures[b.id];
      L("\\begin{figure}[htbp]\n\\centering");
      if(f){used[fmtFigFile(b)]=f;L("\\includegraphics[width=0.8\\linewidth]{figuras/"+fmtFigFile(b)+"}")}
      else L("\\fbox{figura \""+escapeLatexText(b.id)+"\" não enviada}");
      if(b.caption)L("\\caption{"+latexInline(b.caption)+"}");
      L("\\label{fig:"+b.key+"}");
      if(b.source)L("\\par\\smallskip{\\small Fonte: "+latexInline(b.source)+"}");
      L("\\end{figure}");
    }
    else L(latexInline(b.text));
    L("");
  });
  if(doc.refs.length){
    L("\\section*{"+(doc.style==="abnt"?"REFERÊNCIAS":doc.style==="mla"?"Obras citadas":"Referências")+"}");
    L("\\begin{list}{}{\\setlength{\\leftmargin}{1.27cm}\\setlength{\\itemindent}{-1.27cm}\\setlength{\\itemsep}{0.5em}}");
    doc.refs.forEach(function(r){L("\\item "+latexInline(r))});
    L("\\end{list}");L("");
  }
  if(!opts.bodyOnly)L("\\end{document}");
  return{tex:out.join("\n")+"\n",figures:used};
}
function fmtUpdateLatexOut(){
  var box=$("fmtLatexOut");
  if(!box)return;
  try{box.value=fmtLatexDocument({bodyOnly:$("fmtLatexBody")&&$("fmtLatexBody").checked}).tex}
  catch(e){box.value="% erro ao gerar LaTeX: "+e.message}
}
function fmtRender(){
  var sheet=$("fmtPreview");
  if(!sheet)return;
  var doc=fmtDocument({keepToc:true});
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
    fmtUpdateLatexOut();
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
    else if(b.kind==="toc")html+='<div class="fmt-toc"><h2 style="text-align:center">Sumário</h2>'+doc.toc.map(function(t){
      return '<p class="fmt-toc-l'+t.level+'">'+inlineHtml((t.number?t.number+" ":"")+t.text)+"</p>"}).join("")+"</div>";
    else if(b.kind==="quote")html+="<blockquote>"+inlineHtml(b.text)+"</blockquote>";
    else if(b.kind==="list")html+="<ul>"+b.items.map(function(i){return"<li>"+inlineHtml(i)+"</li>"}).join("")+"</ul>";
    else if(b.kind==="eq")html+='<div class="fmt-eq"><span class="fmt-eq-body">'+mathHtml(b.tex,true)+'</span><span class="fmt-eq-num">('+b.num+")</span></div>";
    else if(b.kind==="table")html+=fmtTableHtml(b,doc.style);
    else if(b.kind==="fig")html+=fmtFigHtml(b,doc.style);
    else html+='<p style="text-align:'+align+(indent?";text-indent:1.27cm":"")+'">'+inlineHtml(b.text)+"</p>";
  });
  if(doc.notes.length)html+='<div class="fmt-notes"><h2 style="text-align:left">Notas</h2>'+
    doc.notes.map(function(n,i){return'<p class="fmt-note">['+(i+1)+'] '+inlineHtml(n)+"</p>"}).join("")+"</div>";
  if(doc.refs.length){
    var refLabel=doc.style==="abnt"?"REFERÊNCIAS":doc.style==="mla"?"Obras citadas":"Referências";
    html+='<h2 style="text-align:center">'+refLabel+"</h2>"+
      doc.refs.map(function(r){return'<p class="fmt-ref">'+inlineHtml(r)+"</p>"}).join("");
  }
  if(pageNum.indexOf("bottom")===0)
    html+='<div class="fmt-pagenum bottom" style="text-align:'+(pageNum==="bottom-right"?"right":"center")+'">1</div>';
  sheet.innerHTML=html;
  if(edApi)edApi.afterRender();
  var words=($("fmtBody").value+" "+$("fmtAbstract").value).trim().split(/\s+/).filter(Boolean).length;
  var unverified=fmtRefs.filter(function(r){return r.unverified}).length;
  $("fmtStats").textContent=words.toLocaleString("pt-BR")+" palavras no texto · "+
    doc.refs.length+" referência(s) · "+$("fmtManual").selectedOptions[0].textContent+
    (unverified?" · ⚠ "+unverified+" referência(s) não verificada(s)":"");
  fmtUpdateLatexOut();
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
    else if(b.kind==="eq")out.push(b.tex+"   ("+b.num+")");
    else if(b.kind==="table"){out.push("Tabela "+b.num+(b.caption?". "+b.caption:""));
      b.rows.forEach(function(r){out.push(r.join("\t"))});if(b.note)out.push("Nota. "+b.note)}
    else if(b.kind==="fig")out.push("Figura "+b.num+(b.caption?". "+b.caption:"")+" ["+b.id+"]");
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
    else if(b.kind==="eq")out.push("$$",b.tex,"$$");
    else if(b.kind==="table"){
      out.push("**Tabela "+b.num+"**"+(b.caption?" — *"+b.caption+"*":""),"");
      out.push("| "+b.rows[0].join(" | ")+" |","| "+b.rows[0].map(function(){return"---"}).join(" | ")+" |");
      b.rows.slice(1).forEach(function(r){out.push("| "+r.join(" | ")+" |")});
      if(b.note)out.push("","*Nota.* "+b.note);
    }
    else if(b.kind==="fig")out.push("![Figura "+b.num+(b.caption?". "+b.caption:"")+"](figuras/"+fmtFigFile(b)+")"+(b.source?"\n\nFonte: "+b.source:""));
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
function docxTableXml(b,font,size){
  var cols=b.rows[0].length,bd=function(side,sz){return"<w:"+side+" w:val=\"single\" w:sz=\""+sz+"\" w:space=\"0\" w:color=\"000000\"/>"};
  var x="<w:tbl><w:tblPr><w:jc w:val=\"center\"/><w:tblW w:w=\"0\" w:type=\"auto\"/><w:tblBorders>"+bd("top",8)+bd("bottom",8)+"</w:tblBorders>"+
    "<w:tblCellMar><w:left w:w=\"100\" w:type=\"dxa\"/><w:right w:w=\"100\" w:type=\"dxa\"/></w:tblCellMar></w:tblPr><w:tblGrid>";
  for(var i=0;i<cols;i++)x+="<w:gridCol w:w=\""+Math.floor(8500/cols)+"\"/>";
  x+="</w:tblGrid>";
  b.rows.forEach(function(r,ri){
    x+="<w:tr>";
    r.forEach(function(c,ci){
      x+="<w:tc><w:tcPr><w:tcW w:w=\""+Math.floor(8500/cols)+"\" w:type=\"dxa\"/>"+(ri===0?"<w:tcBorders>"+bd("bottom",6)+"</w:tcBorders>":"")+"</w:tcPr>"+
        docxPara(c,{font:font,size:Math.max(9,size-1),align:ci===0?"left":"center",spacing:1,after:40,before:40,bold:ri===0})+"</w:tc>";
    });
    x+="</w:tr>";
  });
  return x+"</w:tbl>";
}
function docxImageXml(rid,n,w,h){
  var maxW=5400000,cx=Math.min(maxW,w*9525),cy=Math.round(cx*h/w);
  return"<w:p><w:pPr><w:jc w:val=\"center\"/><w:spacing w:before=\"120\" w:after=\"60\"/></w:pPr><w:r><w:drawing>"+
    "<wp:inline distT=\"0\" distB=\"0\" distL=\"0\" distR=\"0\"><wp:extent cx=\""+cx+"\" cy=\""+cy+"\"/>"+
    "<wp:docPr id=\""+n+"\" name=\"Figura "+n+"\"/><a:graphic xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\">"+
    "<a:graphicData uri=\"http://schemas.openxmlformats.org/drawingml/2006/picture\"><pic:pic xmlns:pic=\"http://schemas.openxmlformats.org/drawingml/2006/picture\">"+
    "<pic:nvPicPr><pic:cNvPr id=\""+n+"\" name=\"fig"+n+"\"/><pic:cNvPicPr/></pic:nvPicPr>"+
    "<pic:blipFill><a:blip r:embed=\""+rid+"\"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>"+
    "<pic:spPr><a:xfrm><a:off x=\"0\" y=\"0\"/><a:ext cx=\""+cx+"\" cy=\""+cy+"\"/></a:xfrm><a:prstGeom prst=\"rect\"><a:avLst/></a:prstGeom></pic:spPr>"+
    "</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>";
}
function fmtExportDocx(){
  if(typeof JSZip==="undefined")throw new Error("A biblioteca de arquivos não carregou.");
  var doc=fmtDocument(),font=$("fmtFont").value,size=parseInt($("fmtSize").value,10);
  var spacing=parseFloat($("fmtSpacing").value);
  var align=$("fmtAlign").value==="justify"?"both":"left";
  var indent=$("fmtIndent").checked,margins=fmtMarginsCm();
  var paras=[],media=[];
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
    else if(b.kind==="eq")paras.push(docxPara(b.tex.replace(/\s*\n\s*/g," ")+"        ("+b.num+")",
      {font:"Cambria Math",size:size,align:"center",spacing:spacing,after:120}));
    else if(b.kind==="table"){
      paras.push(docxPara("**Tabela "+b.num+"**",{font:font,size:size,spacing:1,before:200,after:b.caption&&doc.style==="apa7"?0:80}));
      if(b.caption)paras.push(docxPara(doc.style==="apa7"?"*"+b.caption+"*":b.caption,{font:font,size:size,spacing:1,after:80}));
      paras.push(docxTableXml(b,font,size));
      paras.push(docxPara(b.note?"*Nota.* "+b.note:"",{font:font,size:Math.max(9,size-2),spacing:1,before:60,after:b.source?0:160}));
      if(b.source)paras.push(docxPara("Fonte: "+b.source,{font:font,size:Math.max(9,size-2),spacing:1,after:160}));
    }
    else if(b.kind==="fig"){
      var fg=fmtFigures[b.id];
      paras.push(docxPara("**Figura "+b.num+"**"+(doc.style==="apa7"||!b.caption?"":". "+b.caption),{font:font,size:size,spacing:1,before:200,after:doc.style==="apa7"&&b.caption?0:80}));
      if(b.caption&&doc.style==="apa7")paras.push(docxPara("*"+b.caption+"*",{font:font,size:size,spacing:1,after:80}));
      if(fg){
        var n=media.length+1;
        media.push({n:n,ext:fmtFigExt(fg),data:fg.dataUrl.split(",")[1]});
        paras.push(docxImageXml("rIdImg"+n,n,fg.w,fg.h));
      }else paras.push(docxPara("[figura \""+b.id+"\" não enviada]",{font:font,size:size,align:"center",spacing:1}));
      if(b.source)paras.push(docxPara("Fonte: "+b.source,{font:font,size:Math.max(9,size-2),spacing:1,after:160}));
    }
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
    "<w:document xmlns:w=\""+W_NS+"\" xmlns:r=\""+R_NS+"\" xmlns:wp=\"http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing\"><w:body>"+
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
    "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"+
    (media.length?"<Default Extension=\"png\" ContentType=\"image/png\"/><Default Extension=\"jpg\" ContentType=\"image/jpeg\"/>":"")+overrides+"</Types>");
  zip.file("_rels/.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+
    "<Relationships xmlns=\""+REL_NS+"\">"+
    "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/>"+
    "</Relationships>");
  zip.file("word/_rels/document.xml.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+
    "<Relationships xmlns=\""+REL_NS+"\">"+
    (pageNum!=="none"
      ?"<Relationship Id=\"rId10\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/"+(isTop?"header":"footer")+"\" Target=\""+(isTop?"header":"footer")+"1.xml\"/>"
      :"")+media.map(function(m){return"<Relationship Id=\"rIdImg"+m.n+"\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/image\" Target=\"media/image"+m.n+"."+m.ext+"\"/>"}).join("")+"</Relationships>");
  media.forEach(function(m){zip.file("word/media/image"+m.n+"."+m.ext,m.data,{base64:true})});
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
      var embeds={};
      return Promise.all(doc.blocks.filter(function(b){return b.kind==="fig"&&fmtFigures[b.id]}).map(function(b){
        var fg=fmtFigures[b.id],raw=Uint8Array.from(atob(fg.dataUrl.split(",")[1]),function(c){return c.charCodeAt(0)});
        return(fg.mime==="image/jpeg"?pdf.embedJpg(raw):pdf.embedPng(raw)).then(function(im){embeds[b.id]=im});
      })).then(function(){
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
        else if(b.kind==="eq")drawWrapped(b.tex.replace(/\s*\n\s*/g," ")+"     ("+b.num+")",{align:"center",after:6});
        else if(b.kind==="table"){
          y-=6;drawWrapped("Tabela "+b.num,{bold:true,spacing:1,after:2});
          if(b.caption)drawWrapped(b.caption,{spacing:1,after:4});
          var cols=b.rows[0].length,cw=(right-left)/cols,lh=size*1.25,sz=Math.max(9,size-1);
          function rowLines(r){
            return r.map(function(c){
              var words=pdfSafeText(inlinePlain(c)).split(/\s+/).filter(Boolean),lines=[],ln="";
              words.forEach(function(w){var t=ln?ln+" "+w:w;if(regular.widthOfTextAtSize(t,sz)>cw-8&&ln){lines.push(ln);ln=w}else ln=t});
              lines.push(ln);return lines;
            });
          }
          function hline(yy){page.drawLine({start:{x:left,y:yy},end:{x:right,y:yy},thickness:.8,color:PDFLib.rgb(0,0,0)})}
          if(y-lh*3<bottom)newPage();
          hline(y);
          b.rows.forEach(function(r,ri){
            var cells=rowLines(r),n=Math.max.apply(null,cells.map(function(c){return c.length}));
            if(y-n*lh-4<bottom){newPage();hline(y)}
            y-=3;
            cells.forEach(function(lines,ci){
              lines.forEach(function(l,li){
                var f=ri===0?bold:regular,tw=f.widthOfTextAtSize(l,sz);
                var tx=ci===0?left+4:left+ci*cw+(cw-tw)/2;
                page.drawText(l,{x:tx,y:y-sz-li*lh,size:sz,font:f,color:PDFLib.rgb(0.08,0.07,0.06)});
              });
            });
            y-=n*lh+1;
            if(ri===0){hline(y);}
          });
          hline(y);y-=4;
          if(b.note)drawWrapped("Nota. "+b.note,{size:Math.max(9,size-2),spacing:1,after:2});
          if(b.source)drawWrapped("Fonte: "+b.source,{size:Math.max(9,size-2),spacing:1,after:2});
          y-=8;
        }
        else if(b.kind==="fig"){
          y-=6;drawWrapped("Figura "+b.num,{bold:true,spacing:1,after:2});
          if(b.caption)drawWrapped(b.caption,{spacing:1,after:4});
          var im=embeds[b.id];
          if(im){
            var mw=(right-left)*.85,mh=300,k=Math.min(mw/im.width,mh/im.height,1),iw=im.width*k,ih=im.height*k;
            if(y-ih<bottom)newPage();
            page.drawImage(im,{x:left+((right-left)-iw)/2,y:y-ih,width:iw,height:ih});y-=ih+6;
          }else drawWrapped("[figura "+b.id+" não enviada]",{align:"center",after:4});
          if(b.source)drawWrapped("Fonte: "+b.source,{size:Math.max(9,size-2),spacing:1,after:2});
          y-=8;
        }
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
      org:$("refOrg").value.trim(),place:$("refPlace").value.trim(),institution:$("refInstitution").value.trim(),
      degree:$("refDegree").value.trim(),edition:$("refEdition").value.trim(),date:$("refDate").value.trim(),
      access:$("refAccess").value.trim(),
      sourceNote:"preenchida à mão — confira nos dados originais",unverified:false};
    if(!ref.title){fmtStatusMsg("Informe pelo menos o título da referência.",true);return}
    if(!ref.authors&&!ref.org&&ref.type!=="video"&&ref.type!=="law"&&ref.type!=="norm"){
      fmtStatusMsg("Informe o autor (Sobrenome, Iniciais) ou o autor institucional.",true);return}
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

/* ---------- inserir tabela, fórmula, figura e gráfico no texto ---------- */
function fmtInsertAtCursor(text){
  if(edApi){edApi.insertMd(text);return}
  var ta=$("fmtBody"),v=ta.value,a=ta.selectionStart==null?v.length:ta.selectionStart,b=ta.selectionEnd==null?a:ta.selectionEnd;
  var before=v.slice(0,a),after=v.slice(b);
  var pre=before&&!/\n\n$/.test(before)?(/\n$/.test(before)?"\n":"\n\n"):"";
  var post=after&&!/^\n\n/.test(after)?(/^\n/.test(after)?"\n":"\n\n"):"";
  ta.value=before+pre+text+post+after;
  var pos=(before+pre+text).length;
  ta.focus();ta.setSelectionRange(pos,pos);
  fmtRender();
}
function fmtNextFigId(){var n=1;while(fmtFigures["fig"+n])n++;return "fig"+n}
function fmtRenderFigList(){
  var ul=$("figList");if(!ul)return;
  ul.innerHTML="";
  Object.keys(fmtFigures).forEach(function(id){
    var f=fmtFigures[id],li=document.createElement("li");
    li.innerHTML='<img src="'+f.dataUrl+'" alt="" style="height:34px;width:auto;border-radius:4px;vertical-align:middle;margin-right:8px">'+
      '<span><strong>'+esc(id)+"</strong> · "+esc(f.name)+"</span>";
    var ins=document.createElement("button");ins.type="button";ins.className="btn";ins.textContent="Inserir de novo";
    ins.onclick=function(){fmtInsertAtCursor("![Legenda da figura]("+id+")")};
    var del=document.createElement("button");del.type="button";del.className="btn";del.textContent="Remover";
    del.onclick=function(){delete fmtFigures[id];fmtRenderFigList();fmtRender()};
    li.appendChild(ins);li.appendChild(del);ul.appendChild(li);
  });
}
function fmtAddFigureFromFile(file){
  return new Promise(function(resolve,reject){
    var rd=new FileReader();
    rd.onerror=function(){reject(new Error("Não consegui ler a imagem."))};
    rd.onload=function(){
      var img=new Image();
      img.onerror=function(){reject(new Error("Este arquivo não abriu como imagem."))};
      img.onload=function(){
        var maxW=1800,sc=Math.min(1,maxW/img.naturalWidth);
        var c=document.createElement("canvas");c.width=Math.round(img.naturalWidth*sc);c.height=Math.round(img.naturalHeight*sc);
        var ctx=c.getContext("2d");
        var jpeg=/jpe?g/i.test(file.type);
        if(jpeg){ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height)}
        ctx.drawImage(img,0,0,c.width,c.height);
        var id=fmtNextFigId();
        fmtFigures[id]={name:file.name,mime:jpeg?"image/jpeg":"image/png",
          dataUrl:c.toDataURL(jpeg?"image/jpeg":"image/png",0.92),w:c.width,h:c.height};
        resolve(id);
      };
      img.src=rd.result;
    };
    rd.readAsDataURL(file);
  });
}
function fmtDrawChart(type,rows,title){
  var W=1000,H=600,c=document.createElement("canvas");c.width=W;c.height=H;
  var g=c.getContext("2d");
  g.fillStyle="#fff";g.fillRect(0,0,W,H);
  var cats=rows.slice(1).map(function(r){return r[0]});
  var names=rows[0].slice(1);
  var data=names.map(function(_,j){return rows.slice(1).map(function(r){var v=parseFloat(String(r[j+1]).replace(",","."));return isFinite(v)?v:0})});
  var pal=["#1458a6","#d9622b","#2e7d46","#8b5cf6","#c2185b","#b8860b","#00838f"];
  g.fillStyle="#1c2733";g.font="bold 26px Arial,sans-serif";g.textAlign="center";
  if(title)g.fillText(title,W/2,40);
  if(type==="pie"&&data.length){
    var tot=data[0].reduce(function(a,b){return a+b},0)||1,ang=-Math.PI/2,cx=330,cy=330,rad=210;
    data[0].forEach(function(v,i){
      var a2=ang+v/tot*Math.PI*2;g.beginPath();g.moveTo(cx,cy);g.arc(cx,cy,rad,ang,a2);g.closePath();
      g.fillStyle=pal[i%pal.length];g.fill();g.strokeStyle="#fff";g.lineWidth=2;g.stroke();ang=a2;
      g.fillStyle="#1c2733";g.font="20px Arial,sans-serif";g.textAlign="left";
      g.fillRect(640,120+i*34,18,18);g.fillStyle=pal[i%pal.length];g.fillRect(640,120+i*34,18,18);
      g.fillStyle="#1c2733";g.fillText(cats[i]+" ("+Math.round(v/tot*100)+"%)",668,136+i*34);
    });
    return c;
  }
  var L=90,R=W-40,T=80,B=H-90,max=Math.max.apply(null,[0].concat.apply([],data));
  var step=Math.pow(10,Math.floor(Math.log10(max||1)));
  [1,2,2.5,5,10].some(function(m){if(max/(step*m)<=6||m===10){step=step*m;return true}});
  var top=Math.ceil(max/step)*step||1;
  g.font="18px Arial,sans-serif";g.textAlign="right";g.strokeStyle="#d5dce4";g.lineWidth=1;g.fillStyle="#54687c";
  for(var v=0;v<=top+1e-9;v+=step){
    var y=B-(v/top)*(B-T);g.beginPath();g.moveTo(L,y);g.lineTo(R,y);g.stroke();
    g.fillText(String(+v.toFixed(2)).replace(".",","),L-10,y+6);
  }
  g.strokeStyle="#1c2733";g.lineWidth=2;g.beginPath();g.moveTo(L,T);g.lineTo(L,B);g.lineTo(R,B);g.stroke();
  var n=cats.length||1,slot=(R-L)/n;
  g.textAlign="center";g.fillStyle="#1c2733";g.font="18px Arial,sans-serif";
  cats.forEach(function(ct,i){g.fillText(ct.length>16?ct.slice(0,15)+"…":ct,L+slot*(i+.5),B+28)});
  if(type==="line"){
    data.forEach(function(ser,j){
      g.strokeStyle=pal[j%pal.length];g.lineWidth=3.5;g.beginPath();
      ser.forEach(function(v,i){var x=L+slot*(i+.5),y=B-(v/top)*(B-T);i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();
      ser.forEach(function(v,i){var x=L+slot*(i+.5),y=B-(v/top)*(B-T);g.fillStyle=pal[j%pal.length];g.beginPath();g.arc(x,y,6,0,7);g.fill()});
    });
  }else{
    var k=data.length||1,bw=Math.min(70,slot*.7/k);
    data.forEach(function(ser,j){
      ser.forEach(function(v,i){
        var x=L+slot*(i+.5)-bw*k/2+bw*j,h=(v/top)*(B-T);
        g.fillStyle=pal[j%pal.length];g.fillRect(x,B-h,bw-4,h);
      });
    });
  }
  if(names.length>1){
    g.textAlign="left";g.font="18px Arial,sans-serif";
    names.forEach(function(nm,j){var x=L+j*180;g.fillStyle=pal[j%pal.length];g.fillRect(x,H-40,16,16);g.fillStyle="#1c2733";g.fillText(nm,x+24,H-26)});
  }
  return c;
}
function fmtDetectHeadings(){
  var ta=$("fmtBody"),lines=ta.value.split(/\r?\n/),n=0;
  var out=lines.map(function(line){
    var t=line.trim();
    if(!t||/^[#>|!$\-*]/.test(t)||t.length>90||/[.;,:]$/.test(t))return line;
    var m=t.match(/^(\d+(?:\.\d+){0,2})\.?\s+(\S.*)$/);
    if(m&&/^[A-ZÀ-Ú]/.test(m[2])&&m[2].split(/\s+/).length<=12){
      n++;var ttl=m[2]===m[2].toUpperCase()?m[2].charAt(0)+m[2].slice(1).toLowerCase():m[2];
      return "#".repeat(Math.min(3,m[1].split(".").length))+" "+ttl}
    var letters=t.replace(/[^A-Za-zÀ-ú]/g,"");
    if(letters.length>=4&&t===t.toUpperCase()&&t.split(/\s+/).length<=10){
      n++;return "# "+t.charAt(0)+t.slice(1).toLowerCase();
    }
    return line;
  });
  ta.value=out.join("\n");fmtRender();return n;
}
function wireFmtInsert(){
  if(!$("insTable"))return;
  $("insTable").addEventListener("click",function(){
    var st=fmtTableApi&&fmtTableApi.state(),md="";
    if(st&&st.rows&&st.rows.length>1){
      var rows=st.rows;
      if(st.title)md+="Tabela: "+st.title+"\n";
      md+="| "+rows[0].join(" | ")+" |\n| "+rows[0].map(function(){return"---"}).join(" | ")+" |\n"+
        rows.slice(1).map(function(r){return"| "+r.join(" | ")+" |"}).join("\n");
      var note=String(st.note||"").replace(/^\s*nota\.?\s*/i,"").trim();
      if(note)md+="\nNota: "+note;
      fmtStatusMsg("Tabela do gerador inserida no texto. Edite as células direto aqui, se precisar.");
    }else{
      md="Tabela: Título da tabela\n| Variável | Grupo A | Grupo B |\n| --- | --- | --- |\n| Média | 3,4 | 4,1 |\n| DP | 0,8 | 0,7 |\nNota: Fonte ou observação, se houver.";
      fmtStatusMsg("Modelo de tabela inserido. Troque os dados ou use o gerador de tabelas e clique de novo.");
    }
    fmtInsertAtCursor(md);
  });
  $("insEq").addEventListener("click",function(){
    if(edApi){edApi.eq();return}
    var tex=($("latexInput")&&$("latexInput").value||"").trim();
    fmtInsertAtCursor("$$\n"+(tex||"E = mc^2")+"\n$$");
    fmtStatusMsg(tex?"Fórmula do editor inserida (numerada na exportação).":"Fórmula de exemplo inserida. Para montar a sua, use o editor de fórmulas e clique de novo.");
  });
  $("insFig").addEventListener("click",function(){$("insFigFile").click()});
  $("insFigFile").addEventListener("change",function(){
    var files=Array.prototype.slice.call(this.files);this.value="";
    var chain=Promise.resolve();
    files.forEach(function(f){chain=chain.then(function(){return fmtAddFigureFromFile(f)}).then(function(id){
      fmtInsertAtCursor("![Legenda da figura]("+id+")");fmtRenderFigList();
      fmtStatusMsg("Figura inserida. Troque o texto entre colchetes pela legenda.");
    })});
    chain.catch(function(e){fmtStatusMsg(e.message,true)});
  });
  $("insChart").addEventListener("click",function(){
    var box=$("chartBox");box.hidden=!box.hidden;
    if(!box.hidden&&!$("chartData").value)$("chartData").value="Grupo;Controle;Experimental\nPré-teste;3,2;3,3\nPós-teste;3,4;4,1\nSeguimento;3,3;4,0";
  });
  $("chartMake").addEventListener("click",function(){
    var rows=parseDelimitedTable($("chartData").value);
    if(rows.length<2||rows[0].length<2){fmtStatusMsg("Cole ao menos uma linha de cabeçalho e uma de dados, com 2 colunas ou mais.",true);return}
    var cv=fmtDrawChart($("chartType").value,rows,$("chartTitle").value.trim());
    var id=fmtNextFigId();
    fmtFigures[id]={name:"gráfico",mime:"image/png",dataUrl:cv.toDataURL("image/png"),w:cv.width,h:cv.height};
    fmtInsertAtCursor("Figura: "+($("chartTitle").value.trim()||"Título do gráfico")+"\n![]("+id+")");
    fmtRenderFigList();$("chartBox").hidden=true;
    fmtStatusMsg("Gráfico criado a partir dos dados e inserido como figura (vai junto no DOCX, PDF e LaTeX).");
  });
  $("insHeads").addEventListener("click",function(){
    var n=fmtDetectHeadings();
    fmtStatusMsg(n?n+" título(s) reconhecido(s) por numeração ou caixa alta e marcados com #. Confira na prévia.":"Não achei títulos numerados (1 Introdução) nem em caixa alta. Marque à mão com #.");
  });
  $("fmtLatexBody").addEventListener("change",fmtUpdateLatexOut);
  function latexPack(){
    var r=fmtLatexDocument({bodyOnly:$("fmtLatexBody").checked});return r;
  }
  $("fmtTex").addEventListener("click",function(){
    var r=latexPack(),keys=Object.keys(r.figures);
    if(keys.length&&typeof JSZip!=="undefined"){
      var zip=new JSZip();zip.file(fmtBaseName()+".tex",r.tex);
      keys.forEach(function(k){zip.file("figuras/"+k,r.figures[k].dataUrl.split(",")[1],{base64:true})});
      zip.generateAsync({type:"blob",compression:"DEFLATE"}).then(function(b){
        downloadBlob(b,fmtBaseName()+"-latex.zip");
        fmtStatusMsg("Pacote LaTeX baixado: .tex e pasta figuras/. Descompacte e compile no Overleaf ou no seu TeX.");
      });
    }else{
      downloadBlob(new Blob([r.tex],{type:"application/x-tex;charset=utf-8"}),fmtBaseName()+".tex");
      fmtStatusMsg("Arquivo .tex baixado. Compile com pdfLaTeX (Overleaf, TeX Live, MiKTeX).");
    }
  });
  $("fmtTexCopy").addEventListener("click",function(){
    var tex=latexPack().tex;
    if(navigator.clipboard&&navigator.clipboard.writeText)
      navigator.clipboard.writeText(tex).then(function(){fmtStatusMsg("LaTeX copiado. Cole no Overleaf ou no seu editor.")},
        function(){fmtStatusMsg("Não consegui copiar sozinho — abra “Ver código LaTeX” e copie de lá.",true)});
    else fmtStatusMsg("Cópia automática indisponível — abra “Ver código LaTeX” e copie de lá.",true);
  });
}
wireFmtInsert();

/* ---------- editor de página (tipo Word, com cara de LaTeX) ---------- */
function wireEditor(){
  var root=$("edBody");
  (function(){var c=$("edCount");if(!c||!root)return;function up(){var n=(root.innerText||"").trim().split(/\s+/).filter(Boolean).length;c.textContent=n+(n===1?" palavra":" palavras")}root.addEventListener("input",up);up();setInterval(up,2000)})();
  if(!root)return;
  try{document.execCommand("defaultParagraphSeparator",false,"p")}catch(e){}
  var saved=null,timer=null;
  function inlineToHtml(t){
    t=String(t==null?"":t);
    function plain(x){
      return splitMath(x).map(function(p){
        return p.math!==undefined
          ?'<span class="ed-math" contenteditable="false" data-tex="'+escAttr(p.math)+'">'+mathHtml(p.math,false)+"</span>"
          :inlineHtmlText(p.text);
      }).join("");
    }
    var out="",re=/\^\[([^\]]*)\]|\{ref:([\w-]+)\}/g,last=0,m;
    while((m=re.exec(t))){
      out+=plain(t.slice(last,m.index));
      if(m[1]!==undefined)out+='<span class="ed-note" contenteditable="false" data-note="'+escAttr(m[1])+'" title="'+escAttr(m[1])+'"></span>';
      else out+='<span class="ed-ref" contenteditable="false" data-ref="'+m[2]+'">'+esc(fmtLabelText(m[2]))+"</span>";
      last=m.index+m[0].length;
    }
    return out+plain(t.slice(last));
  }
  function x(){return '<span class="ed-x" contenteditable="false" title="Remover">×</span>'}
  function blockHtml(b){
    var lab=b.label?' data-label="'+escAttr(b.label)+'"':"";
    if(b.kind==="h1")return "<h2>"+inlineToHtml(b.text)+"</h2>";
    if(b.kind==="h2")return "<h3>"+inlineToHtml(b.text)+"</h3>";
    if(b.kind==="h3")return "<h4>"+inlineToHtml(b.text)+"</h4>";
    if(b.kind==="quote")return "<blockquote>"+inlineToHtml(b.text)+"</blockquote>";
    if(b.kind==="list")return "<ul>"+b.items.map(function(i){return"<li>"+inlineToHtml(i)+"</li>"}).join("")+"</ul>";
    if(b.kind==="toc")return '<div class="ed-toc" contenteditable="false">'+x()+"Sumário (montado sozinho a partir dos títulos)</div>";
    if(b.kind==="eq")return '<div class="ed-eq" contenteditable="false" data-tex="'+escAttr(b.tex)+'"'+lab+">"+x()+
      '<span class="ed-eq-body">'+mathHtml(b.tex,true)+'</span><span class="ed-eq-n"></span></div>';
    if(b.kind==="table"){
      var h='<div class="ed-tbl"'+lab+">"+x()+'<div class="ed-cap" data-ph="Legenda da tabela (clique e escreva)">'+inlineToHtml(b.caption)+"</div><table><tbody>";
      b.rows.forEach(function(r,i){h+="<tr>"+r.map(function(c){return(i?"<td>":"<th>")+inlineToHtml(c)+(i?"</td>":"</th>")}).join("")+"</tr>"});
      return h+'</tbody></table><div class="ed-tnote" data-ph="Nota da tabela (opcional)">'+inlineToHtml(b.note||"")+"</div></div>";
    }
    if(b.kind==="fig"){
      var f=fmtFigures[b.id];
      return '<div class="ed-fig" contenteditable="false" data-id="'+escAttr(b.id)+'"'+lab+">"+x()+
        (f?'<img src="'+f.dataUrl+'" alt="">':'<p class="fmt-missing">[figura "'+esc(b.id)+'" não encontrada]</p>')+
        '<div class="ed-cap" contenteditable="true" data-ph="Legenda da figura (clique e escreva)">'+inlineToHtml(b.caption)+"</div>"+
        '<div class="ed-src" contenteditable="true" data-ph="Fonte (opcional)">'+inlineToHtml(b.source||"")+"</div></div>";
    }
    return "<p>"+inlineToHtml(b.text)+"</p>";
  }
  function ensureEnds(){
    if(!root.firstElementChild)root.innerHTML="<p><br></p>";
    var l=root.lastElementChild;
    if(!l||!/^(P|H2|H3|H4|BLOCKQUOTE|UL)$/.test(l.tagName))root.appendChild(document.createElement("p")).innerHTML="<br>";
    var f=root.firstElementChild;
    if(f&&!/^(P|H2|H3|H4|BLOCKQUOTE|UL)$/.test(f.tagName)){var p=document.createElement("p");p.innerHTML="<br>";root.insertBefore(p,f)}
  }
  function build(md){
    var blocks=parseBodyBlocks(md||"");
    root.innerHTML=blocks.map(blockHtml).join("");
    ensureEnds();
  }
  /* DOM -> sintaxe do texto */
  function inlineMd(node){
    var s="";
    Array.prototype.forEach.call(node.childNodes,function(n){
      if(n.nodeType===3){s+=n.nodeValue.replace(/\u00a0/g," ").replace(/\u200b/g,"");return}
      if(n.nodeType!==1)return;
      var c=n.classList,tg=n.tagName;
      if(c.contains("ed-x"))return;
      if(c.contains("ed-math"))s+="$"+n.getAttribute("data-tex")+"$";
      else if(c.contains("ed-note"))s+="^["+n.getAttribute("data-note")+"]";
      else if(c.contains("ed-ref"))s+="{ref:"+n.getAttribute("data-ref")+"}";
      else if(tg==="BR")s+=" ";
      else if(tg==="B"||tg==="STRONG"){var t=inlineMd(n);s+=t.trim()?"**"+t.trim()+"** ":t}
      else if(tg==="I"||tg==="EM"){var u=inlineMd(n);s+=u.trim()?"*"+u.trim()+"* ":u}
      else if(tg==="DIV"||tg==="P")s+=" "+inlineMd(n);
      else s+=inlineMd(n);
    });
    return s;
  }
  function txt(n){return inlineMd(n).replace(/\s+/g," ").trim()}
  function toMd(){
    var out=[];
    Array.prototype.forEach.call(root.children,function(el){
      var c=el.classList,tg=el.tagName,t,lab=el.getAttribute("data-label");
      var L=lab?" {#"+lab+"}":"";
      if(c.contains("ed-toc"))out.push("[[sumário]]");
      else if(c.contains("ed-eq"))out.push("$$\n"+el.getAttribute("data-tex")+"\n$$"+L);
      else if(c.contains("ed-tbl")){
        var rows=Array.prototype.map.call(el.querySelectorAll("tr"),function(tr){
          return Array.prototype.map.call(tr.children,function(td){return txt(td).replace(/\|/g,"\\|")});
        });
        if(!rows.length)return;
        var cap=txt(el.querySelector(".ed-cap")),nt=txt(el.querySelector(".ed-tnote"));
        var md="Tabela: "+cap+L+"\n| "+rows[0].join(" | ")+" |\n| "+rows[0].map(function(){return"---"}).join(" | ")+" |";
        rows.slice(1).forEach(function(r){md+="\n| "+r.join(" | ")+" |"});
        if(nt)md+="\nNota: "+nt;
        out.push(md);
      }
      else if(c.contains("ed-fig")){
        var fc=txt(el.querySelector(".ed-cap")),fs=txt(el.querySelector(".ed-src"));
        out.push("Figura: "+fc+L+"\n![]("+el.getAttribute("data-id")+")"+(fs?"\nFonte: "+fs:""));
      }
      else if(tg==="H2")out.push("# "+txt(el));
      else if(tg==="H3")out.push("## "+txt(el));
      else if(tg==="H4")out.push("### "+txt(el));
      else if(tg==="BLOCKQUOTE"){t=txt(el);if(t)out.push("> "+t)}
      else if(tg==="UL"||tg==="OL"){
        var it=Array.prototype.map.call(el.querySelectorAll("li"),function(li){return "- "+txt(li)}).filter(function(l){return l.length>2});
        if(it.length)out.push(it.join("\n"));
      }
      else{t=txt(el);if(t)out.push(t)}
    });
    return out.join("\n\n");
  }
  function sync(now){
    clearTimeout(timer);
    function go(){$("fmtBody").value=toMd();fmtRender()}
    if(now)go();else timer=setTimeout(go,220);
  }
  /* seleção */
  document.addEventListener("selectionchange",function(){
    var s=window.getSelection();
    if(s.rangeCount&&root.contains(s.anchorNode))saved=s.getRangeAt(0).cloneRange();
  });
  function restoreSel(){
    if(!saved||!root.contains(saved.startContainer))return false;
    var s=window.getSelection();s.removeAllRanges();s.addRange(saved);return true;
  }
  function topOf(n){while(n&&n.parentNode!==root)n=n.parentNode;return n}
  function insertBlocks(html){
    var tmp=document.createElement("div");tmp.innerHTML=html;
    var nodes=Array.prototype.slice.call(tmp.children);
    var ref=saved&&root.contains(saved.startContainer)?topOf(saved.startContainer):null;
    if(ref&&ref.tagName==="P"&&!ref.textContent.trim()&&!ref.querySelector(".ed-math,.ed-note,.ed-ref")){
      nodes.forEach(function(n){root.insertBefore(n,ref)});root.removeChild(ref);
    }else if(ref){
      var nx=ref.nextSibling;nodes.forEach(function(n){root.insertBefore(n,nx)});
    }else nodes.forEach(function(n){root.appendChild(n)});
    ensureEnds();sync(true);
  }
  function insertInline(node){
    root.focus();
    if(!restoreSel()){
      var lp=root.lastElementChild;
      var r=document.createRange();r.selectNodeContents(lp);r.collapse(false);
      var s=window.getSelection();s.removeAllRanges();s.addRange(r);saved=r.cloneRange();
    }
    var r2=window.getSelection().getRangeAt(0);
    r2.deleteContents();r2.insertNode(node);
    var sp=document.createTextNode("\u00a0");node.parentNode.insertBefore(sp,node.nextSibling);
    r2.setStartAfter(sp);r2.collapse(true);
    var s2=window.getSelection();s2.removeAllRanges();s2.addRange(r2);saved=r2.cloneRange();
    sync(true);
  }
  /* diálogo */
  var back=document.createElement("div");
  back.className="modal-back";back.id="edDlgBack";
  back.innerHTML='<div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="edDlgT"><h3 id="edDlgT"></h3><div id="edDlgB"></div>'+
    '<div class="row"><button type="button" class="btn" id="edDlgNo">Cancelar</button><button type="button" class="btn primary" id="edDlgOk">Inserir</button></div></div>';
  document.body.appendChild(back);
  var okFn=null;
  function closeDlg(){back.classList.remove("show");okFn=null}
  function openDlg(title,body,okLabel,fn){
    $("edDlgT").textContent=title;$("edDlgB").innerHTML=body;$("edDlgOk").textContent=okLabel||"Inserir";
    okFn=fn;back.classList.add("show");
    var f=$("edDlgB").querySelector("textarea,input,select");if(f)f.focus();
  }
  $("edDlgNo").addEventListener("click",closeDlg);
  back.addEventListener("mousedown",function(e){if(e.target===back)closeDlg()});
  $("edDlgOk").addEventListener("click",function(){if(okFn&&okFn()!==false)closeDlg()});
  document.addEventListener("keydown",function(e){if(e.key==="Escape"&&back.classList.contains("show")){closeDlg();e.stopPropagation()}},true);

  function eqTex(v){
    v=String(v||"").trim();
    if(!v)return "";
    if(/\\/.test(v))return v;
    var t=plainToLatex(v);
    t=t.replace(/\(([^()]+)\)\s*\/\s*\(([^()]+)\)/g,"\\frac{$1}{$2}")
       .replace(/(\b[\w.]+)\s*\/\s*([\w.]+\b)/g,"\\frac{$1}{$2}");
    return t;
  }
  var SYMS=[["fração","(a)/(b)"],["√","sqrt(x)"],["x²","x^2"],["xᵢ","x_i"],["Σ","\\sum_{i=1}^{n} "],["∫","\\int_{a}^{b} "],
    ["α","alpha"],["β","beta"],["μ","mu"],["σ","sigma"],["π","pi"],["≤","<="],["≥",">="],["≠","!="],["±","+-"],["∞","infinito"],["média","\\bar{x}"]];
  function eqDialog(opts){
    var body='<p>Escreva do jeito que fala: <b>x^2 + sqrt(y)/2</b>, <b>(a+b)/(c)</b>, <b>alpha</b>, <b>&lt;=</b>. A pré-visualização mostra como fica.</p>'+
      '<div class="ed-syms">'+SYMS.map(function(s,i){return'<button type="button" class="btn" data-i="'+i+'">'+s[0]+"</button>"}).join("")+"</div>"+
      '<textarea id="edEqIn" rows="3" spellcheck="false" placeholder="Ex.: t = (media1 - media2) / sqrt(s^2/n)">'+esc(opts.value||"")+"</textarea>"+
      '<div class="ed-eq-prev" id="edEqPrev"></div>';
    openDlg(opts.title,body,opts.ok,function(){
      var tex=eqTex($("edEqIn").value);
      if(!tex){$("edEqIn").focus();return false}
      opts.done(tex);
    });
    var inp=$("edEqIn");
    function prev(){var t=eqTex(inp.value);$("edEqPrev").innerHTML=t?mathHtml(t,true):'<span class="ed-ph">a fórmula aparece aqui</span>'}
    inp.addEventListener("input",prev);prev();
    $("edDlgB").querySelector(".ed-syms").addEventListener("click",function(e){
      var b=e.target.closest("button");if(!b)return;
      var s=SYMS[+b.getAttribute("data-i")][1];
      var a=inp.selectionStart,z=inp.selectionEnd;
      inp.value=inp.value.slice(0,a)+s+inp.value.slice(z);
      inp.focus();inp.setSelectionRange(a+s.length,a+s.length);prev();
    });
  }
  function mathSpan(tex){
    var sp=document.createElement("span");sp.className="ed-math";sp.contentEditable="false";
    sp.setAttribute("data-tex",tex);sp.innerHTML=mathHtml(tex,false);return sp;
  }
  function noteSpan(t){
    var sp=document.createElement("span");sp.className="ed-note";sp.contentEditable="false";
    sp.setAttribute("data-note",t);sp.title=t;return sp;
  }
  var api=edApi={
    fromText:function(){build($("fmtBody").value)},
    insertMd:function(md){insertBlocks(parseBodyBlocks(md).map(blockHtml).join(""))},
    afterRender:function(){
      root.classList.toggle("ed-num",!!$("fmtNumberHeadings").checked);
      Array.prototype.forEach.call(root.querySelectorAll(".ed-ref"),function(e){e.textContent=fmtLabelText(e.getAttribute("data-ref"))});
    },
    eq:function(){eqDialog({title:"Fórmula em bloco (numerada)",ok:"Inserir fórmula",done:function(tex){
      insertBlocks(blockHtml({kind:"eq",tex:tex,label:""}))}})},
    eqInline:function(){eqDialog({title:"Fórmula dentro da frase",ok:"Inserir",done:function(tex){insertInline(mathSpan(tex))}})},
    note:function(){
      openDlg("Nota de rodapé",'<p>O texto da nota. Ela é numerada sozinha e vai para o pé da página no LaTeX.</p><textarea id="edNoteIn" rows="3"></textarea>',"Inserir nota",function(){
        var v=$("edNoteIn").value.replace(/\s+/g," ").replace(/[\[\]]/g,"").trim();
        if(!v){$("edNoteIn").focus();return false}
        insertInline(noteSpan(v));
      });
    },
    ref:function(){
      var items=[],nt=0,nf=0,ne=0;
      Array.prototype.forEach.call(root.children,function(el){
        var c=el.classList,k,n,cap="";
        if(c.contains("ed-tbl")){k="Tabela";n=++nt;cap=txt(el.querySelector(".ed-cap"))}
        else if(c.contains("ed-fig")){k="Figura";n=++nf;cap=txt(el.querySelector(".ed-cap"))}
        else if(c.contains("ed-eq")){k="Equação";n=++ne;cap=""}
        else return;
        items.push({el:el,label:k+" "+n+(cap?" — "+cap.slice(0,50):"")});
      });
      if(!items.length){openDlg("Referência cruzada","<p>Ainda não há tabelas, figuras nem fórmulas numeradas no texto para citar.</p>","Ok",function(){});return}
      openDlg("Referência cruzada",'<p>Escolha o que citar. O número (Tabela 2, Figura 1…) se atualiza sozinho se você mudar a ordem.</p><select id="edRefSel">'+
        items.map(function(it,i){return'<option value="'+i+'">'+esc(it.label)+"</option>"}).join("")+"</select>","Inserir",function(){
        var it=items[+$("edRefSel").value],el=it.el;
        var id=el.getAttribute("data-label");
        if(!id){id=(el.classList.contains("ed-tbl")?"tab":el.classList.contains("ed-fig")?"fig":"eq")+Date.now().toString(36).slice(-4);el.setAttribute("data-label",id)}
        var sp=document.createElement("span");sp.className="ed-ref";sp.contentEditable="false";sp.setAttribute("data-ref",id);sp.textContent="…";
        insertInline(sp);
      });
    },
    toc:function(){
      if(root.querySelector(".ed-toc")){fmtStatusMsg("O sumário já está no texto.");return}
      var first=root.firstElementChild,tmp=document.createElement("div");
      tmp.innerHTML=blockHtml({kind:"toc"});root.insertBefore(tmp.firstChild,first);ensureEnds();sync(true);
    },
    cmd:function(c){root.focus();restoreSel();document.execCommand(c,false,null);sync()},
    block:function(tag){root.focus();restoreSel();document.execCommand("formatBlock",false,tag);sync(true)},
    table:function(op){
      var s=saved&&saved.startContainer,cell=s&&(s.nodeType===1?s:s.parentNode);
      cell=cell&&cell.closest&&cell.closest("td,th");
      if(!cell){fmtStatusMsg("Clique dentro de uma célula da tabela primeiro.",true);return}
      var tr=cell.parentNode,tb=tr.parentNode,ci=Array.prototype.indexOf.call(tr.children,cell);
      function mk(th){var e=document.createElement(th?"th":"td");e.innerHTML="<br>";return e}
      if(op==="rowAdd"){var nr=document.createElement("tr");Array.prototype.forEach.call(tr.children,function(){nr.appendChild(mk(false))});
        if(tr===tb.firstElementChild)tb.insertBefore(nr,tr.nextSibling);else tb.insertBefore(nr,tr.nextSibling)}
      else if(op==="rowDel"){if(tb.children.length>2&&tr!==tb.firstElementChild)tb.removeChild(tr);else{fmtStatusMsg("Mantenha o cabeçalho e ao menos uma linha.",true);return}}
      else if(op==="colAdd"){Array.prototype.forEach.call(tb.children,function(r,i){r.insertBefore(mk(i===0),r.children[ci+1]||null)})}
      else if(op==="colDel"){if(tr.children.length<=1){fmtStatusMsg("A tabela precisa de ao menos uma coluna.",true);return}
        Array.prototype.forEach.call(tb.children,function(r){r.removeChild(r.children[ci])})}
      sync(true);
    }
  };
  /* eventos do editor */
  root.addEventListener("input",function(){
    if(root.firstChild&&root.firstChild.nodeType===3)document.execCommand("formatBlock",false,"p");
    sync();
  });
  root.addEventListener("keydown",function(e){
    var t=e.target.closest?e.target.closest(".ed-cap,.ed-src,.ed-tnote,td,th"):null;
    if(!t)return;
    if(e.key==="Enter"&&!e.shiftKey)e.preventDefault();
    if(e.key==="Tab"&&/^T[DH]$/.test(t.tagName)){
      e.preventDefault();
      var cells=Array.prototype.slice.call(t.closest("table").querySelectorAll("th,td")),i=cells.indexOf(t)+(e.shiftKey?-1:1);
      if(i>=0&&i<cells.length){var r=document.createRange();r.selectNodeContents(cells[i]);r.collapse(false);var s=window.getSelection();s.removeAllRanges();s.addRange(r)}
    }
  });
  root.addEventListener("paste",function(e){
    e.preventDefault();
    var text=(e.clipboardData||window.clipboardData).getData("text/plain").replace(/\r/g,"");
    if(!text)return;
    if(!/\n/.test(text.trim())){document.execCommand("insertText",false,text.trim());return}
    var blocks=parseBodyBlocks(text);
    insertBlocks(blocks.map(blockHtml).join(""));
  });
  root.addEventListener("click",function(e){
    var xb=e.target.closest(".ed-x");
    if(xb){var blk=xb.parentNode;blk.parentNode.removeChild(blk);ensureEnds();sync(true)}
  });
  root.addEventListener("dblclick",function(e){
    var m=e.target.closest(".ed-math,.ed-eq,.ed-note");
    if(!m)return;
    if(m.classList.contains("ed-note")){
      openDlg("Editar nota de rodapé",'<textarea id="edNoteIn" rows="3">'+esc(m.getAttribute("data-note"))+"</textarea>","Salvar",function(){
        var v=$("edNoteIn").value.replace(/\s+/g," ").replace(/[\[\]]/g,"").trim();
        if(!v)return false;m.setAttribute("data-note",v);m.title=v;sync(true)});
      return;
    }
    var inline=m.classList.contains("ed-math");
    eqDialog({title:"Editar fórmula",ok:"Salvar",value:m.getAttribute("data-tex"),done:function(tex){
      m.setAttribute("data-tex",tex);
      if(inline)m.innerHTML=mathHtml(tex,false);
      else m.querySelector(".ed-eq-body").innerHTML=mathHtml(tex,true);
      sync(true);
    }});
  });
  /* barra */
  var bar=$("edBar");
  bar.addEventListener("mousedown",function(e){if(e.target.closest("button"))e.preventDefault()});
  bar.addEventListener("click",function(e){
    var b=e.target.closest("button[data-ed]");if(!b)return;
    var a=b.getAttribute("data-ed");
    if(a==="bold")api.cmd("bold");else if(a==="italic")api.cmd("italic");else if(a==="list")api.cmd("insertUnorderedList");
    else if(a==="eqInline")api.eqInline();else if(a==="note")api.note();else if(a==="ref")api.ref();else if(a==="toc")api.toc();
    else api.table(a);
  });
  $("edStyle").addEventListener("change",function(){
    var v=this.value;this.value="";
    if(v)api.block(v);
  });
  /* textos brutos / botões antigos */
  $("fmtBody").addEventListener("input",function(){api.fromText()});
  ["fmtSample","insHeads"].forEach(function(id){$(id).addEventListener("click",function(){api.fromText()})});
  $("fmtNumberHeadings").addEventListener("change",api.afterRender);
  build($("fmtBody").value);
  api.afterRender();
}
wireEditor();

/* ---------- ampliar painéis de leitura/prévia ---------- */
function makeExpandable(el,label){
  if(!el||el.getAttribute("data-expandable"))return;
  el.setAttribute("data-expandable","1");el.classList.add("expandable");
  var btn=document.createElement("button");
  btn.type="button";btn.className="expand-btn";btn.textContent="⤢ Ampliar";
  btn.setAttribute("aria-label","Ampliar "+label+" em tela cheia");
  el.parentNode.insertBefore(btn,el);
  var lab=btn.previousElementSibling;
  if(lab&&lab.classList.contains("mini-label")){
    var head=document.createElement("div");head.className="expand-head";
    lab.parentNode.insertBefore(head,lab);head.appendChild(lab);head.appendChild(btn);
  }
  function set(on){
    el.classList.toggle("expanded",on);btn.classList.toggle("on",on);
    btn.textContent=on?"✕ Fechar":"⤢ Ampliar";
    document.documentElement.classList.toggle("expand-open",on);
  }
  btn.addEventListener("click",function(){set(!el.classList.contains("expanded"))});
  document.addEventListener("keydown",function(e){if(e.key==="Escape"&&el.classList.contains("expanded"))set(false)});
}
function wireExpanders(){
  var panes=document.querySelectorAll("#converterCard .split .pane");
  if(panes[0])makeExpandable(panes[0],"o original");
  if(panes[1])makeExpandable(panes[1],"o resultado");
  makeExpandable($("fmtPreview"),"a prévia da página");
  makeExpandable($("tablePreview"),"a prévia da tabela");
  makeExpandable($("latexPreview"),"a prévia da fórmula");
}
wireExpanders();

/* ---------- editor visual de fórmulas (guiado, código secundário) ---------- */
/*LATEX-PURE-START*/
function plainToLatex(s){
  s=String(s==null?"":s).trim();
  if(!s)return "";
  var uni={"α":"\\alpha","β":"\\beta","γ":"\\gamma","δ":"\\delta","ε":"\\varepsilon",
    "θ":"\\theta","λ":"\\lambda","μ":"\\mu","π":"\\pi","ρ":"\\rho","σ":"\\sigma",
    "τ":"\\tau","φ":"\\varphi","ω":"\\omega","Δ":"\\Delta","Σ":"\\Sigma","Ω":"\\Omega",
    "±":"\\pm","×":"\\times","÷":"\\div","≤":"\\le","≥":"\\ge","≠":"\\ne",
    "≈":"\\approx","∞":"\\infty","→":"\\to","⇒":"\\Rightarrow","∈":"\\in",
    "∀":"\\forall","∃":"\\exists","∂":"\\partial","·":"\\cdot","−":"-"};
  s=s.replace(/[αβγδεθλμπρστφωΔΣΩ±×÷≤≥≠≈∞→⇒∈∀∃∂·−]/g,function(c){return uni[c]+" "});
  s=s.replace(/\bsqrt\s*\(([^()]*)\)/gi,"\\sqrt{$1}");
  s=s.replace(/√\s*\(([^()]*)\)/g,"\\sqrt{$1}");
  s=s.replace(/√\s*([A-Za-z0-9])/g,"\\sqrt{$1}");
  var words={alpha:"\\alpha",beta:"\\beta",gamma:"\\gamma",delta:"\\delta",
    epsilon:"\\varepsilon",theta:"\\theta",lambda:"\\lambda",mu:"\\mu",pi:"\\pi",
    rho:"\\rho",sigma:"\\sigma",tau:"\\tau",phi:"\\varphi",omega:"\\omega",
    infinito:"\\infty",infinity:"\\infty"};
  s=s.replace(/\b(alpha|beta|gamma|delta|epsilon|theta|lambda|mu|pi|rho|sigma|tau|phi|omega|infinito|infinity)\b/gi,
    function(w){return words[w.toLowerCase()]+" "});
  s=s.replace(/<=/g,"\\le ").replace(/>=/g,"\\ge ").replace(/!=/g,"\\ne ")
     .replace(/\+-/g,"\\pm ").replace(/->/g,"\\to ").replace(/\*/g,"\\cdot ");
  s=s.replace(/\^\(([^()]*)\)/g,"^{$1}").replace(/_\(([^()]*)\)/g,"_{$1}");
  s=s.replace(/\^([A-Za-z0-9]{2,})/g,"^{$1}").replace(/_([A-Za-z0-9]{2,})/g,"_{$1}");
  s=s.replace(/%/g,"\\%").replace(/#/g,"\\#");
  return s.replace(/\s+/g," ").trim();
}
var LATEX_MODELS=[
 {id:"fracao",label:"Fração",hint:"a sobre b",
  fields:[["num","Numerador (em cima)","a+b"],["den","Denominador (embaixo)","c"]],
  build:function(v){return "\\frac{"+v.num+"}{"+v.den+"}"}},
 {id:"raiz",label:"Raiz",hint:"√x ou ⁿ√x",
  fields:[["rad","Dentro da raiz","x"],["ind","Índice (vazio = raiz quadrada)",""]],
  build:function(v){return v.ind?"\\sqrt["+v.ind+"]{"+v.rad+"}":"\\sqrt{"+v.rad+"}"}},
 {id:"potencia",label:"Potência",hint:"base elevada",
  fields:[["base","Base","x"],["exp","Expoente","2"]],
  build:function(v){return v.base+"^{"+v.exp+"}"}},
 {id:"indice",label:"Índice",hint:"x com subscrito",
  fields:[["base","Base","x"],["ind","Índice","i"]],
  build:function(v){return v.base+"_{"+v.ind+"}"}},
 {id:"equacao",label:"Equação",hint:"lado = lado",
  fields:[["esq","Lado esquerdo","y"],["dir","Lado direito","a*x + b"]],
  build:function(v){return v.esq+" = "+v.dir}},
 {id:"soma",label:"Somatório",hint:"Σ de i até n",
  fields:[["var","Variável","i"],["de","Começa em","1"],["ate","Vai até","n"],["termo","Termo somado","x_i"]],
  build:function(v){return "\\sum_{"+v.var+"="+v.de+"}^{"+v.ate+"} "+v.termo}},
 {id:"integral",label:"Integral",hint:"∫ de a até b",
  fields:[["de","De","a"],["ate","Até","b"],["fun","Função","f(x)"],["var","Variável","x"]],
  build:function(v){return "\\int_{"+v.de+"}^{"+v.ate+"} "+v.fun+" \\, d"+v.var}},
 {id:"limite",label:"Limite",hint:"x tende a…",
  fields:[["var","Variável","x"],["tende","Tende a","infinito"],["fun","Função","f(x)"]],
  build:function(v){return "\\lim_{"+v.var+" \\to "+v.tende+"} "+v.fun}},
 {id:"derivada",label:"Derivada",hint:"d/dx",
  fields:[["fun","Função","f(x)"],["var","Em relação a","x"]],
  build:function(v){return "\\frac{d}{d"+v.var+"}\\left("+v.fun+"\\right)"}},
 {id:"log",label:"Logaritmo",hint:"log na base",
  fields:[["base","Base","10"],["arg","Argumento","x"]],
  build:function(v){return "\\log_{"+v.base+"}\\left("+v.arg+"\\right)"}},
 {id:"matriz2",label:"Matriz 2×2",hint:"quatro casas",
  fields:[["a","Linha 1, coluna 1","a"],["b","Linha 1, coluna 2","b"],
          ["c","Linha 2, coluna 1","c"],["d","Linha 2, coluna 2","d"]],
  build:function(v){return "\\begin{pmatrix}\n  "+v.a+" & "+v.b+" \\\\\n  "+v.c+" & "+v.d+"\n\\end{pmatrix}"}},
 {id:"matriz3",label:"Matriz 3×3",hint:"nove casas",
  fields:[["a","Linha 1, coluna 1","a"],["b","Linha 1, coluna 2","b"],["c","Linha 1, coluna 3","c"],
          ["d","Linha 2, coluna 1","d"],["e","Linha 2, coluna 2","e"],["f","Linha 2, coluna 3","f"],
          ["g","Linha 3, coluna 1","g"],["h","Linha 3, coluna 2","h"],["i","Linha 3, coluna 3","i"]],
  build:function(v){return "\\begin{pmatrix}\n  "+v.a+" & "+v.b+" & "+v.c+" \\\\\n  "+
    v.d+" & "+v.e+" & "+v.f+" \\\\\n  "+v.g+" & "+v.h+" & "+v.i+"\n\\end{pmatrix}"}},
 {id:"casos",label:"Casos",hint:"vale isto, se…",
  fields:[["e1","Expressão 1","x"],["c1","Condição 1","x >= 0"],
          ["e2","Expressão 2","-x"],["c2","Condição 2","x < 0"]],
  build:function(v){return "\\begin{cases}\n  "+v.e1+" & \\text{se } "+v.c1+" \\\\\n  "+
    v.e2+" & \\text{se } "+v.c2+"\n\\end{cases}"}},
 {id:"sistema",label:"Duas linhas",hint:"equações alinhadas",
  fields:[["l1","Primeira linha","y = a*x + b"],["l2","Segunda linha","z = c*x + d"]],
  build:function(v){return "\\begin{aligned}\n  "+v.l1+" \\\\\n  "+v.l2+"\n\\end{aligned}"}},
 {id:"bhaskara",label:"Bhaskara",hint:"raízes da quadrática",
  fields:[["a","Coeficiente a","a"],["b","Coeficiente b","b"],["c","Coeficiente c","c"]],
  build:function(v){return "x = \\frac{-"+v.b+" \\pm \\sqrt{"+v.b+"^2 - 4"+v.a+v.c+"}}{2"+v.a+"}"}},
 {id:"media",label:"Média",hint:"média aritmética",
  fields:[["var","Variável","x"],["n","Quantidade (n)","n"]],
  build:function(v){return "\\bar{"+v.var+"} = \\frac{1}{"+v.n+"}\\sum_{i=1}^{"+v.n+"} "+v.var+"_i"}},
 {id:"desvio",label:"Desvio-padrão",hint:"amostral (s)",
  fields:[["var","Variável","x"],["n","Quantidade (n)","n"]],
  build:function(v){return "s = \\sqrt{\\frac{1}{"+v.n+"-1}\\sum_{i=1}^{"+v.n+"}("+v.var+"_i-\\bar{"+v.var+"})^2}"}},
 {id:"bayes",label:"Bayes",hint:"probabilidade condicional",
  fields:[["a","Evento A","A"],["b","Evento B","B"]],
  build:function(v){return "P("+v.a+"\\mid "+v.b+") = \\frac{P("+v.b+"\\mid "+v.a+")\\,P("+v.a+")}{P("+v.b+")}"}}
];
function buildLatexFromModel(model,rawValues){
  var v={};
  model.fields.forEach(function(f){
    var raw=rawValues[f[0]];
    v[f[0]]=plainToLatex(raw==null||String(raw).trim()===""?f[2]:raw);
    if(f[0]==="ind"&&model.id==="raiz"&&String(raw||"").trim()==="")v[f[0]]="";
  });
  return model.build(v);
}
/*LATEX-PURE-END*/

function wireLatex(){
  var input=$("latexInput"),preview=$("latexPreview"),status=$("latexStatus"),
      toolbar=$("latexToolbar"),modelsBox=$("latexModels"),fieldsBox=$("latexFields");
  if(!input||!preview||!toolbar||!modelsBox||!fieldsBox)return;
  var MARK="•";
  var currentModel=LATEX_MODELS[0];
  var lastField=null;
  /* [rótulo, nome, trecho no campo guiado, trecho no código] */
  var GROUPS=[
    ["Operadores e sinais",[
      ["±","Mais ou menos","±","\\pm"],["×","Vezes","×","\\times"],
      ["÷","Dividido por","÷","\\div"],["·","Ponto de multiplicação","·","\\cdot"],
      ["≈","Aproximadamente","≈","\\approx"],["≠","Diferente de","≠","\\ne"],
      ["≤","Menor ou igual","≤","\\le"],["≥","Maior ou igual","≥","\\ge"],
      ["∞","Infinito","∞","\\infty"],["→","Seta","→","\\to"],
      ["⇒","Implica","⇒","\\Rightarrow"],["∈","Pertence a","∈","\\in"],
      ["∀","Para todo","∀","\\forall"],["∃","Existe","∃","\\exists"],
      ["∂","Derivada parcial","∂","\\partial"],
      ["√( )","Raiz de um trecho","√("+MARK+")","\\sqrt{"+MARK+"}"],
      ["^( )","Potência de um trecho","^("+MARK+")","^{"+MARK+"}"],
      ["_( )","Índice de um trecho","_("+MARK+")","_{"+MARK+"}"],
      ["( )","Parênteses","("+MARK+")","\\left("+MARK+"\\right)"]
    ]],
    ["Letras gregas",[
      ["α","Alfa"],["β","Beta"],["γ","Gama"],["δ","Delta minúsculo"],
      ["ε","Épsilon"],["θ","Teta"],["λ","Lambda"],["μ","Mi"],["π","Pi"],
      ["ρ","Rô"],["σ","Sigma minúsculo"],["τ","Tau"],["φ","Fi"],["ω","Ômega minúsculo"],
      ["Δ","Delta maiúsculo"],["Σ","Sigma maiúsculo"],["Ω","Ômega maiúsculo"]
    ].map(function(g){return [g[0],g[1],g[0],plainToLatex(g[0]).trim()]})]
  ];
  function setLatexStatus(msg,isErr){
    status.textContent=msg||"";
    status.classList.toggle("err",!!isErr);
  }
  function fallbackPreview(tex,msg){
    preview.innerHTML="";
    var pre=document.createElement("pre");
    pre.className="latex-fallback";
    pre.textContent=tex;
    preview.appendChild(pre);
    setLatexStatus(msg,true);
  }
  function renderLatex(){
    var tex=input.value.trim();
    preview.setAttribute("aria-label",tex?"Prévia da fórmula: "+tex:"Prévia da fórmula vazia");
    if(!tex){
      preview.innerHTML='<p class="latex-empty">Sua fórmula aparece aqui, grande.</p>';
      setLatexStatus("");
      return;
    }
    if(typeof window.katex==="undefined"||!window.katex.render){
      fallbackPreview(tex,"Prévia desenhada indisponível sem a biblioteca KaTeX (CDN). O código acima continua legível, e copiar/baixar funciona.");
      return;
    }
    try{
      window.katex.render(tex,preview,{
        displayMode:true,throwOnError:true,trust:false,strict:"warn"
      });
      setLatexStatus("Prévia atualizada.");
    }catch(err){
      fallbackPreview(tex,"Não consegui desenhar: confira os campos ou o código. A fórmula continua editável.");
    }
  }
  function rebuildFromFields(){
    var raw={};
    fieldsBox.querySelectorAll("input[data-field]").forEach(function(el){
      raw[el.getAttribute("data-field")]=el.value;
    });
    input.value=buildLatexFromModel(currentModel,raw);
    renderLatex();
  }
  function renderFields(focusFirst){
    fieldsBox.innerHTML="";
    lastField=null;
    currentModel.fields.forEach(function(f){
      var label=document.createElement("label");
      label.textContent=f[1];
      var el=document.createElement("input");
      el.type="text";
      el.value=f[2];
      el.setAttribute("data-field",f[0]);
      el.setAttribute("autocomplete","off");
      el.setAttribute("autocapitalize","off");
      el.spellcheck=false;
      el.addEventListener("focus",function(){lastField=el;el.select()});
      el.addEventListener("input",rebuildFromFields);
      label.appendChild(el);
      fieldsBox.appendChild(label);
    });
    rebuildFromFields();
    if(focusFirst){
      var first=fieldsBox.querySelector("input");
      if(first){first.focus();first.select()}
    }
  }
  function selectModel(model,focusFirst){
    currentModel=model;
    modelsBox.querySelectorAll(".latex-model").forEach(function(b){
      b.setAttribute("aria-pressed",b.getAttribute("data-model")===model.id?"true":"false");
    });
    renderFields(focusFirst);
  }
  LATEX_MODELS.forEach(function(model){
    var b=document.createElement("button");
    b.type="button";
    b.className="latex-model";
    b.setAttribute("data-model",model.id);
    b.setAttribute("aria-pressed",model===currentModel?"true":"false");
    b.innerHTML="";
    var strong=document.createElement("span");
    strong.textContent=model.label;
    var small=document.createElement("small");
    small.textContent=model.hint;
    b.appendChild(strong);b.appendChild(small);
    b.addEventListener("click",function(){selectModel(model,true)});
    modelsBox.appendChild(b);
  });
  function insertInto(el,snippet){
    var start=el.selectionStart==null?el.value.length:el.selectionStart;
    var end=el.selectionEnd==null?start:el.selectionEnd;
    var selected=el.value.slice(start,end);
    var markerAt=snippet.indexOf(MARK);
    var inserted,cursor;
    if(markerAt>=0){
      inserted=snippet.slice(0,markerAt)+selected+snippet.slice(markerAt+MARK.length);
      cursor=start+markerAt+selected.length;
    }else{
      inserted=snippet;
      cursor=start+inserted.length;
    }
    el.value=el.value.slice(0,start)+inserted+el.value.slice(end);
    el.focus();
    try{el.setSelectionRange(cursor,cursor)}catch(e){}
  }
  GROUPS.forEach(function(group){
    var wrap=document.createElement("div");
    wrap.className="latex-group";
    var h=document.createElement("h3");
    h.textContent=group[0];
    wrap.appendChild(h);
    var row=document.createElement("div");
    row.className="latex-buttons";
    row.setAttribute("role","group");
    row.setAttribute("aria-label",group[0]);
    group[1].forEach(function(item){
      var b=document.createElement("button");
      b.type="button";
      b.className="latex-btn";
      b.textContent=item[0];
      b.title=item[1];
      b.setAttribute("aria-label","Inserir "+item[1].toLowerCase());
      b.addEventListener("click",function(){
        if(document.activeElement===input){
          insertInto(input,item[3]);
          renderLatex();
        }else{
          var target=lastField||fieldsBox.querySelector("input");
          if(!target)return;
          insertInto(target,item[2]);
          lastField=target;
          rebuildFromFields();
        }
      });
      row.appendChild(b);
    });
    wrap.appendChild(row);
    toolbar.appendChild(wrap);
  });
  function copyText(text,okMsg){
    if(!text.trim()){setLatexStatus("Monte uma fórmula primeiro.",true);return}
    function done(){setLatexStatus(okMsg)}
    function fallback(){
      var ta=document.createElement("textarea");
      ta.value=text;
      ta.setAttribute("readonly","");
      ta.style.position="fixed";ta.style.opacity="0";
      document.body.appendChild(ta);
      ta.select();
      try{document.execCommand("copy");done()}
      catch(e){setLatexStatus("Não consegui copiar automaticamente — abra o código LaTeX e copie de lá.",true)}
      ta.remove();
    }
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done,fallback);
    }else fallback();
  }
  $("latexCopy").addEventListener("click",function(){
    copyText(input.value.trim(),"LaTeX copiado — é só colar onde você precisa.");
  });
  $("latexCopyDisplay").addEventListener("click",function(){
    var tex=input.value.trim();
    copyText(tex?"$$\n"+tex+"\n$$":"","Fórmula copiada com $$…$$.");
  });
  $("latexDownload").addEventListener("click",function(){
    var tex=input.value.trim();
    if(!tex){setLatexStatus("Monte uma fórmula primeiro.",true);return}
    var doc;
    if(/\\documentclass/.test(tex)){
      doc=tex+"\n";
    }else{
      doc="\\documentclass{article}\n"+
        "\\usepackage[utf8]{inputenc}\n"+
        "\\usepackage{amsmath,amssymb}\n"+
        "\\begin{document}\n\n\\[\n"+tex+"\n\\]\n\n\\end{document}\n";
    }
    downloadBlob(new Blob([doc],{type:"text/x-tex;charset=utf-8"}),"formula.tex");
    setLatexStatus("formula.tex baixado.");
  });
  $("latexClear").addEventListener("click",function(){
    fieldsBox.querySelectorAll("input[data-field]").forEach(function(el){el.value=""});
    input.value="";
    renderLatex();
    setLatexStatus("Limpo. Escolha um modelo ou preencha os campos para montar outra.");
    var first=fieldsBox.querySelector("input");
    if(first)first.focus();
  });
  input.addEventListener("input",renderLatex);
  selectModel(currentModel,false);
}
wireLatex();

/* ---------- gerador visual de tabelas APA/LaTeX ---------- */
/*TABLE-PURE-START*/
function escapeLatexText(s){
  return String(s==null?"":s)
    .replace(/\\/g,"\u0001")
    .replace(/&/g,"\\&").replace(/%/g,"\\%").replace(/\$/g,"\\$")
    .replace(/#/g,"\\#").replace(/_/g,"\\_")
    .replace(/\{/g,"\\{").replace(/\}/g,"\\}")
    .replace(/~/g,"\\textasciitilde{}").replace(/\^/g,"\\textasciicircum{}")
    .replace(/\u0001/g,"\\textbackslash{}");
}
function escapeMarkdownText(s){
  return String(s==null?"":s).replace(/\r?\n/g," ")
    .replace(/\\/g,"\\\\").replace(/\|/g,"\\|")
    .replace(/</g,"&lt;").replace(/>/g,"&gt;");
}
function parseDelimitedTable(text){
  var raw=String(text||"").replace(/\r\n?/g,"\n").trim();
  if(!raw)return[];
  var lines=raw.split("\n").filter(function(l){return l.trim()!==""});
  if(!lines.length)return[];
  var delim="\t";
  if(lines[0].indexOf("\t")<0){
    var semis=(lines[0].match(/;/g)||[]).length, commas=(lines[0].match(/,/g)||[]).length;
    delim=semis>commas?";":",";
  }
  function parseLine(line){
    if(delim==="\t")return line.split("\t").map(function(c){return c.trim()});
    var out=[],cur="",quoted=false;
    for(var i=0;i<line.length;i++){
      var ch=line[i];
      if(quoted){
        if(ch==='"'&&line[i+1]==='"'){cur+='"';i++}
        else if(ch==='"')quoted=false;
        else cur+=ch;
      }else if(ch==='"')quoted=true;
      else if(ch===delim){out.push(cur.trim());cur=""}
      else cur+=ch;
    }
    out.push(cur.trim());return out;
  }
  var rows=lines.map(parseLine);
  var width=Math.max.apply(null,rows.map(function(r){return r.length}));
  return rows.map(function(r){while(r.length<width)r.push("");return r});
}
function formatTableCell(value,decimals,comma,isHeader){
  var s=String(value==null?"":value).trim();
  if(isHeader||decimals===""||decimals==null)return s;
  var m=s.match(/^([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+))(\s*%)?$/);
  if(!m)return s;
  var num=parseFloat(m[1].replace(",","."));
  if(!isFinite(num))return s;
  var out=num.toFixed(Number(decimals));
  if(comma)out=out.replace(".",",");
  return out+(m[2]?"%":"");
}
function tableAlignments(mode,cols){
  var a=[];
  for(var i=0;i<cols;i++){
    if(mode==="left")a.push("l");
    else if(mode==="center")a.push("c");
    else if(mode==="right")a.push("r");
    else a.push(i===0?"l":"c");
  }
  return a;
}
function normalizeTableState(st){
  var rows=(st.rows&&st.rows.length?st.rows:[[""]]).map(function(r){return r.slice()});
  var cols=Math.max(1,Math.max.apply(null,rows.map(function(r){return r.length})));
  rows.forEach(function(r){while(r.length<cols)r.push("")});
  if(rows.length<2)rows.push(new Array(cols).fill(""));
  return {number:String(st.number||"").trim(),title:String(st.title||"").trim(),
    note:String(st.note||"").trim(),align:st.align||"apa",
    decimals:st.decimals==null?"":String(st.decimals),comma:!!st.comma,rows:rows,cols:cols};
}
function formattedRows(st){
  return st.rows.map(function(row,ri){
    return row.map(function(c){return formatTableCell(c,st.decimals,st.comma,ri===0)});
  });
}
function cleanTableNote(note){
  return String(note||"").replace(/^\s*(nota|note)\.?\s*/i,"").trim();
}
function buildTableLatex(rawState){
  var st=normalizeTableState(rawState),rows=formattedRows(st);
  var aligns=tableAlignments(st.align,st.cols).join("");
  var caption=(st.number?"Tabela "+st.number+(st.title?". ":""):"")+st.title;
  var out=["\\begin{table}[htbp]","\\centering"];
  if(caption)out.push("\\caption{"+escapeLatexText(caption)+"}");
  out.push("\\begin{tabular}{"+aligns+"}","\\toprule");
  out.push(rows[0].map(escapeLatexText).join(" & ")+" \\\\");
  out.push("\\midrule");
  rows.slice(1).forEach(function(r){out.push(r.map(escapeLatexText).join(" & ")+" \\\\")});
  out.push("\\bottomrule","\\end{tabular}");
  var note=cleanTableNote(st.note);
  if(note)out.push("\\par\\smallskip{\\small \\textit{Nota.} "+escapeLatexText(note)+"}");
  out.push("\\end{table}");
  return out.join("\n");
}
function buildTableMarkdown(rawState){
  var st=normalizeTableState(rawState),rows=formattedRows(st);
  var aligns=tableAlignments(st.align,st.cols).map(function(a){
    return a==="l"?":---":a==="r"?"---:":":---:";
  });
  var out=[];
  if(st.number)out.push("**Tabela "+escapeMarkdownText(st.number)+"**");
  if(st.title)out.push("*"+escapeMarkdownText(st.title)+"*");
  if(out.length)out.push("");
  out.push("| "+rows[0].map(escapeMarkdownText).join(" | ")+" |");
  out.push("| "+aligns.join(" | ")+" |");
  rows.slice(1).forEach(function(r){out.push("| "+r.map(escapeMarkdownText).join(" | ")+" |")});
  var note=cleanTableNote(st.note);
  if(note){out.push("");out.push("*Nota.* "+escapeMarkdownText(note))}
  return out.join("\n");
}
/*TABLE-PURE-END*/

function wireTable(){
  var preview=$("tablePreview"),gridBox=$("tableGrid"),status=$("tableStatus");
  if(!preview||!gridBox)return;
  var rows=[["Grupo","n","Média","DP"],["Controle","60","3.42","0.81"],["Experimental","60","4.07","0.76"]];
  function setStatus(msg,isErr){status.textContent=msg||"";status.classList.toggle("err",!!isErr)}
  function state(){
    return {number:$("tableNumber").value,title:$("tableTitle").value,note:$("tableNote").value,
      align:$("tableAlign").value,decimals:$("tableDecimals").value,comma:$("tableComma").checked,rows:rows};
  }
  fmtTableApi={state:state};
  function renderPreview(){
    var st=normalizeTableState(state()),fmt=formattedRows(st),aligns=tableAlignments(st.align,st.cols);
    preview.innerHTML="";
    if(st.number){var p=document.createElement("p");p.className="apa-num";p.textContent="Tabela "+st.number;preview.appendChild(p)}
    if(st.title){var t=document.createElement("p");t.className="apa-title";t.textContent=st.title;preview.appendChild(t)}
    var table=document.createElement("table");
    var thead=document.createElement("thead"),htr=document.createElement("tr");
    fmt[0].forEach(function(c,i){var th=document.createElement("th");th.scope="col";th.textContent=c;
      th.style.textAlign=aligns[i]==="l"?"left":aligns[i]==="r"?"right":"center";htr.appendChild(th)});
    thead.appendChild(htr);table.appendChild(thead);
    var tbody=document.createElement("tbody");
    fmt.slice(1).forEach(function(row){
      var tr=document.createElement("tr");
      row.forEach(function(c,i){var td=document.createElement("td");td.textContent=c;
        td.style.textAlign=aligns[i]==="l"?"left":aligns[i]==="r"?"right":"center";tr.appendChild(td)});
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);preview.appendChild(table);
    var note=cleanTableNote(st.note);
    if(note){var n=document.createElement("p");n.className="apa-note";
      var em=document.createElement("em");em.textContent="Nota. ";n.appendChild(em);
      n.appendChild(document.createTextNode(note));preview.appendChild(n)}
    $("tableLatexOut").value=buildTableLatex(state());
    $("tableMdOut").value=buildTableMarkdown(state());
  }
  function renderGrid(focusCell){
    gridBox.innerHTML="";
    var grid=document.createElement("div");grid.className="table-grid";
    grid.style.gridTemplateColumns="repeat("+rows[0].length+",minmax(120px,1fr))";
    rows.forEach(function(row,ri){
      row.forEach(function(cell,ci){
        var input=document.createElement("input");
        input.type="text";input.value=cell;input.autocomplete="off";
        if(ri===0)input.className="head";
        input.setAttribute("aria-label",(ri===0?"Cabeçalho":"Linha "+ri)+", coluna "+(ci+1));
        input.addEventListener("input",function(){rows[ri][ci]=input.value;renderPreview()});
        input.addEventListener("paste",function(ev){
          var text=(ev.clipboardData||window.clipboardData).getData("text");
          if(text&&(/[\t\n]/.test(text))){
            ev.preventDefault();usePasted(text);
          }
        });
        grid.appendChild(input);
      });
    });
    gridBox.appendChild(grid);renderPreview();
    if(focusCell){
      var inputs=grid.querySelectorAll("input");
      var target=inputs[Math.min(focusCell,inputs.length-1)];
      if(target){target.focus();target.select()}
    }
  }
  function usePasted(text){
    var parsed=parseDelimitedTable(text);
    if(!parsed.length){setStatus("Não achei dados para colar. Cole linhas de planilha ou CSV.",true);return}
    rows=parsed;
    if(rows.length<2)rows.push(new Array(rows[0].length).fill(""));
    renderGrid(0);
    setStatus("Dados colados: "+(rows.length-1)+" linha(s) de dados, "+rows[0].length+" coluna(s). Confira a prévia.");
  }
  ["tableNumber","tableTitle","tableNote","tableAlign","tableDecimals","tableComma"].forEach(function(id){
    $(id).addEventListener("input",renderPreview);
    $(id).addEventListener("change",renderPreview);
  });
  $("tableAddRow").addEventListener("click",function(){
    rows.push(new Array(rows[0].length).fill(""));renderGrid((rows.length-1)*rows[0].length);
    setStatus("Linha adicionada no fim.");
  });
  $("tableRemoveRow").addEventListener("click",function(){
    if(rows.length<=2){setStatus("A tabela precisa de pelo menos uma linha de dados.",true);return}
    rows.pop();renderGrid();setStatus("Última linha removida.");
  });
  $("tableAddCol").addEventListener("click",function(){
    rows.forEach(function(r){r.push("")});renderGrid(rows[0].length-1);setStatus("Coluna adicionada no fim.");
  });
  $("tableRemoveCol").addEventListener("click",function(){
    if(rows[0].length<=1){setStatus("A tabela precisa de pelo menos uma coluna.",true);return}
    rows.forEach(function(r){r.pop()});renderGrid();setStatus("Última coluna removida.");
  });
  $("tableUsePaste").addEventListener("click",function(){usePasted($("tablePaste").value)});
  function copyText(text,okMsg){
    function done(){setStatus(okMsg)}
    function fallback(){
      var ta=document.createElement("textarea");ta.value=text;ta.setAttribute("readonly","");
      ta.style.position="fixed";ta.style.opacity="0";document.body.appendChild(ta);ta.select();
      try{document.execCommand("copy");done()}
      catch(e){setStatus("Não consegui copiar automaticamente — abra o código gerado e copie de lá.",true)}
      ta.remove();
    }
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(done,fallback);
    else fallback();
  }
  $("tableCopyLatex").addEventListener("click",function(){copyText(buildTableLatex(state()),"LaTeX booktabs copiado — é só colar no documento.")});
  $("tableCopyMd").addEventListener("click",function(){copyText(buildTableMarkdown(state()),"Markdown copiado.")});
  $("tableDownloadTex").addEventListener("click",function(){
    var doc="\\documentclass{article}\n\\usepackage[utf8]{inputenc}\n\\usepackage{booktabs}\n\\begin{document}\n\n"+
      buildTableLatex(state())+"\n\n\\end{document}\n";
    downloadBlob(new Blob([doc],{type:"text/x-tex;charset=utf-8"}),"tabela.tex");
    setStatus("tabela.tex baixado, já com booktabs no preâmbulo.");
  });
  $("tableDownloadMd").addEventListener("click",function(){
    downloadBlob(new Blob([buildTableMarkdown(state())+"\n"],{type:"text/markdown;charset=utf-8"}),"tabela.md");
    setStatus("tabela.md baixado.");
  });
  $("tableClear").addEventListener("click",function(){
    rows=[["","",""],["","",""]];
    $("tableTitle").value="";$("tableNote").value="";$("tablePaste").value="";
    renderGrid(0);setStatus("Limpo. Digite o cabeçalho e os dados, ou cole da planilha.");
  });
  renderGrid();
}
wireTable();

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
/* abre uma ferramenta direto pelo endereço: index.html?abrir=reader */
(function(){
  var m=/[?&]abrir=([\w-]+)/.exec(location.search);
  if(!m)return;
  setTimeout(function(){
    var b=document.querySelector('[data-tool-id="'+m[1]+'"]');
    if(b)b.click();
  },400);
})();
})();

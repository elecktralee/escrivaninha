/* Escrivaninha — Áudio e vídeo. Tudo no navegador; nada é enviado a servidor.
   Recorte de áudio: Web Audio + WAV próprio. Vídeo (recortar/diminuir): ffmpeg.wasm.
   Transcrição: transformers.js com modelo local (baixado só ao clicar). */
(function(){
"use strict";
var $=function(id){return document.getElementById(id)};
var st={file:null,url:null,isVideo:false,dur:0,ffmpeg:null,ffLoading:null,asr:null,asrName:"",stop:false};

function say(el,msg,err){var n=$(el);if(!n)return;n.textContent=msg||"";n.classList.toggle("err",!!err)}
function fmtT(s){s=Math.max(0,s);var m=Math.floor(s/60),x=s-m*60;return m+":"+(x<10?"0":"")+x.toFixed(1)}
function srtT(s){var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=Math.floor(s%60),ms=Math.round((s-Math.floor(s))*1000);
  var p=function(n,l){return String(n).padStart(l||2,"0")};return p(h)+":"+p(m)+":"+p(x)+","+p(ms,3)}
function baseName(){return (st.file&&st.file.name||"arquivo").replace(/\.[^.]+$/,"").replace(/[^\p{L}\p{N} ._-]/gu,"")}
function download(blob,name){var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500)}
function fmtSize(b){return b>1048576?(b/1048576).toFixed(1)+" MB":Math.round(b/1024)+" KB"}

/* ---------- carregar arquivo ---------- */
function load(file){
  if(!file)return;
  if(!/^(audio|video)\//.test(file.type)&&!/\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|mp4|m4v|webm|mov|mkv)$/i.test(file.name)){
    say("avMsg","Esse arquivo não parece áudio nem vídeo.",true);return}
  if(st.url)URL.revokeObjectURL(st.url);
  st.file=file;st.url=URL.createObjectURL(file);
  var p=$("avPlayer");p.src=st.url;
  st.isVideo=/^video\//.test(file.type)||/\.(mp4|m4v|webm|mov|mkv)$/i.test(file.name);
  p.classList.toggle("is-audio",!st.isVideo);
  $("avWork").hidden=false;
  $("avTabShrink").hidden=!st.isVideo;
  $("cutExactWrap").hidden=!st.isVideo;
  if(!st.isVideo&&$("avTabShrink").getAttribute("aria-selected")==="true")tab("cut");
  say("avMsg","");
  p.onloadedmetadata=function(){
    st.dur=p.duration||0;
    $("cutA").value="0";$("cutA").max=st.dur;$("cutB").max=st.dur;$("cutB").value=st.dur.toFixed(1);
    say("avInfo",file.name+" · "+fmtSize(file.size)+" · "+fmtT(st.dur)+(st.isVideo&&p.videoWidth?" · "+p.videoWidth+"×"+p.videoHeight:""));
  };
  p.onerror=function(){say("avMsg","O navegador não conseguiu abrir esse arquivo. Tente MP4, WebM, MP3 ou WAV.",true)};
}
var drop=$("avDrop"),inp=$("avFile");
drop.onclick=function(){inp.click()};
drop.onkeydown=function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();inp.click()}};
inp.onchange=function(){load(inp.files[0]);inp.value=""};
["dragover","dragenter"].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.add("over")})});
["dragleave","drop"].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.remove("over")})});
drop.addEventListener("drop",function(e){load(e.dataTransfer.files[0])});

/* ---------- abas ---------- */
function tab(p){
  document.querySelectorAll("#avTabs button").forEach(function(b){b.setAttribute("aria-selected",b.dataset.p===p?"true":"false")});
  document.querySelectorAll(".img-panel").forEach(function(s){s.hidden=s.dataset.p!==p});
}
document.querySelectorAll("#avTabs button").forEach(function(b){b.onclick=function(){tab(b.dataset.p)}});

/* ---------- áudio: decodificar ---------- */
function decode(){
  return st.file.arrayBuffer().then(function(buf){
    var AC=window.AudioContext||window.webkitAudioContext;
    var ctx=new AC();
    return new Promise(function(ok,no){ctx.decodeAudioData(buf,ok,no)}).then(function(a){ctx.close();return a});
  });
}
function encodeWav(ab,t0,t1){
  var sr=ab.sampleRate,i0=Math.floor(t0*sr),i1=Math.min(ab.length,Math.ceil(t1*sr)),n=Math.max(0,i1-i0),ch=Math.min(2,ab.numberOfChannels);
  var data=new DataView(new ArrayBuffer(44+n*ch*2));
  var w=function(o,s){for(var i=0;i<s.length;i++)data.setUint8(o+i,s.charCodeAt(i))};
  w(0,"RIFF");data.setUint32(4,36+n*ch*2,true);w(8,"WAVE");w(12,"fmt ");data.setUint32(16,16,true);data.setUint16(20,1,true);
  data.setUint16(22,ch,true);data.setUint32(24,sr,true);data.setUint32(28,sr*ch*2,true);data.setUint16(32,ch*2,true);data.setUint16(34,16,true);
  w(36,"data");data.setUint32(40,n*ch*2,true);
  var chans=[];for(var c=0;c<ch;c++)chans.push(ab.getChannelData(c));
  var o=44;
  for(var i=0;i<n;i++)for(var c2=0;c2<ch;c2++){var v=Math.max(-1,Math.min(1,chans[c2][i0+i]));data.setInt16(o,v<0?v*0x8000:v*0x7fff,true);o+=2}
  return new Blob([data],{type:"audio/wav"});
}

/* ---------- ffmpeg.wasm (vídeo) ---------- */
function loadScript(src){return new Promise(function(ok,no){var s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=function(){no(new Error("Não consegui baixar "+src))};document.head.appendChild(s)})}
function blobURL(url,type){return fetch(url).then(function(r){if(!r.ok)throw new Error("Falha ao baixar "+url);return r.blob()}).then(function(b){return URL.createObjectURL(new Blob([b],{type:type}))})}
function getFF(statusId){
  if(st.ffmpeg)return Promise.resolve(st.ffmpeg);
  if(st.ffLoading)return st.ffLoading;
  say(statusId,"Baixando o motor de vídeo (cerca de 30 MB, só na primeira vez)…");
  var B="https://cdn.jsdelivr.net/npm/";
  st.ffLoading=loadScript(B+"@ffmpeg/ffmpeg@0.12.10/dist/umd/ffmpeg.js").then(function(){
    return Promise.all([
      blobURL(B+"@ffmpeg/ffmpeg@0.12.10/dist/umd/814.ffmpeg.js","text/javascript"),
      blobURL(B+"@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.js","text/javascript"),
      blobURL(B+"@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.wasm","application/wasm")]);
  }).then(function(u){
    var ff=new FFmpegWASM.FFmpeg();
    return ff.load({classWorkerURL:u[0],coreURL:u[1],wasmURL:u[2]}).then(function(){st.ffmpeg=ff;return ff});
  }).catch(function(e){st.ffLoading=null;throw e});
  return st.ffLoading;
}
function runFF(args,outName,statusId,progId){
  return getFF(statusId).then(function(ff){
    var ext=(st.file.name.match(/\.[^.]+$/)||[".mp4"])[0].toLowerCase();
    var inName="entrada"+ext,prog=function(e){var v=Math.round((e.progress||0)*100);if(progId){$(progId).value=Math.max(0,Math.min(100,v))}};
    ff.on("progress",prog);
    say(statusId,"Processando… pode demorar em vídeo longo. Mantenha esta aba aberta.");
    if(progId){$(progId).hidden=false;$(progId).value=0}
    return st.file.arrayBuffer().then(function(buf){return ff.writeFile(inName,new Uint8Array(buf))})
      .then(function(){return ff.exec(args(inName,outName))})
      .then(function(code){if(code!==0)throw new Error("O motor de vídeo não conseguiu processar este arquivo.");return ff.readFile(outName)})
      .then(function(d){ff.off("progress",prog);try{ff.deleteFile(inName);ff.deleteFile(outName)}catch(e){}return new Blob([d.buffer],{type:"video/mp4"})},
            function(e){ff.off("progress",prog);throw e});
  });
}

/* ---------- recortar ---------- */
function range(){
  var a=parseFloat($("cutA").value)||0,b=parseFloat($("cutB").value)||0;
  a=Math.max(0,Math.min(a,st.dur));b=Math.max(0,Math.min(b,st.dur));
  if(b<=a)return null;return [a,b];
}
$("cutSetA").onclick=function(){$("cutA").value=$("avPlayer").currentTime.toFixed(1)};
$("cutSetB").onclick=function(){$("cutB").value=$("avPlayer").currentTime.toFixed(1)};
$("cutPlay").onclick=function(){
  var r=range(),p=$("avPlayer");if(!r){say("cutStatus","O fim precisa ser depois do início.",true);return}
  p.currentTime=r[0];p.play();
  var chk=function(){if(p.currentTime>=r[1]||p.paused){p.pause();p.removeEventListener("timeupdate",chk)}};
  p.addEventListener("timeupdate",chk);
};
$("cutGo").onclick=function(){
  var r=range();if(!st.file){return}
  if(!r){say("cutStatus","O fim precisa ser depois do início.",true);return}
  var btn=$("cutGo");btn.disabled=true;
  var done=function(){btn.disabled=false};
  if(!st.isVideo){
    say("cutStatus","Lendo o áudio…");
    decode().then(function(ab){
      var blob=encodeWav(ab,r[0],r[1]);
      download(blob,baseName()+"-recorte.wav");
      say("cutStatus","Pronto: "+fmtT(r[1]-r[0])+" salvos em WAV ("+fmtSize(blob.size)+"). WAV não perde qualidade, mas é grande.");
    }).catch(function(e){say("cutStatus","Não consegui decodificar este áudio: "+(e&&e.message||e),true)}).then(done);
    return;
  }
  var exact=$("cutExact").checked;
  runFF(function(i,o){
    var a=["-ss",String(r[0]),"-to",String(r[1]),"-i",i];
    return exact?a.concat(["-c:v","libx264","-preset","veryfast","-crf","23","-c:a","aac",o]):a.concat(["-c","copy","-avoid_negative_ts","make_zero",o]);
  },"saida.mp4","cutStatus",null).then(function(blob){
    download(blob,baseName()+"-recorte.mp4");
    say("cutStatus","Pronto: "+fmtT(r[1]-r[0])+" salvos ("+fmtSize(blob.size)+")."+(exact?"":" Corte rápido: o início pode cair no quadro-chave mais próximo."));
  }).catch(function(e){say("cutStatus",e.message||String(e),true)}).then(done);
};

/* ---------- diminuir vídeo ---------- */
$("shCrf").oninput=function(){$("shCrfVal").textContent=this.value};
$("shGo").onclick=function(){
  if(!st.file||!st.isVideo)return;
  var btn=$("shGo");btn.disabled=true;
  var h=$("shH").value,crf=$("shCrf").value,mute=$("shMute").checked;
  runFF(function(i,o){
    var a=["-i",i,"-vf","scale=-2:'min("+h+",ih)'","-c:v","libx264","-preset","veryfast","-crf",crf,"-movflags","+faststart"];
    return mute?a.concat(["-an",o]):a.concat(["-c:a","aac","-b:a","96k",o]);
  },"saida.mp4","shStatus","shProg").then(function(blob){
    download(blob,baseName()+"-menor.mp4");
    say("shStatus","Pronto: de "+fmtSize(st.file.size)+" para "+fmtSize(blob.size)+"."+(blob.size>=st.file.size?" Ficou do mesmo tamanho ou maior: o vídeo já era pequeno. Aumente a compressão ou baixe a altura.":""));
  }).catch(function(e){say("shStatus",e.message||String(e),true)}).then(function(){btn.disabled=false;$("shProg").hidden=true});
};

/* ---------- transcrever ---------- */
function mono16k(ab){
  var len=Math.ceil(ab.duration*16000),off=new OfflineAudioContext(1,len,16000),src=off.createBufferSource();
  src.buffer=ab;src.connect(off.destination);src.start();
  return off.startRendering().then(function(r){return r.getChannelData(0)});
}
function getASR(model){
  if(st.asr&&st.asrName===model)return Promise.resolve(st.asr);
  say("trStatus","Baixando o modelo (só na primeira vez; depois fica guardado)…");
  $("trProg").hidden=false;$("trProg").value=0;
  return import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2").then(function(T){
    return T.pipeline("automatic-speech-recognition",model,{dtype:"q8",device:"wasm",
      progress_callback:function(p){if(p&&p.status==="progress"&&isFinite(p.progress))$("trProg").value=Math.round(p.progress)}});
  }).then(function(pipe){st.asr=pipe;st.asrName=model;return pipe});
}
var lastSegs=[];
$("trStop").onclick=function(){st.stop=true;say("trStatus","Cancelando ao fim do trecho atual…")};
$("trGo").onclick=function(){
  if(!st.file)return;
  var btn=$("trGo");btn.disabled=true;$("trStop").hidden=false;st.stop=false;$("trOut").value="";lastSegs=[];
  var lang=$("trLang").value,model=$("trModel").value;
  say("trStatus","Lendo o áudio do arquivo…");
  decode().then(function(ab){
    if(ab.duration>5400)say("trStatus","Arquivo longo ("+Math.round(ab.duration/60)+" min): pode demorar muito e usar bastante memória. Considere recortar antes.");
    return mono16k(ab).then(function(pcm){return getASR(model).then(function(pipe){return [pipe,pcm]})});
  }).then(function(x){
    var pipe=x[0],pcm=x[1],CH=30*16000,total=pcm.length,out=[],i=0;
    $("trProg").value=0;
    var step=function(){
      if(st.stop||i>=total)return Promise.resolve();
      var part=pcm.subarray(i,Math.min(total,i+CH)),t0=i/16000;
      say("trStatus","Transcrevendo… "+Math.round(i/total*100)+"%");
      $("trProg").value=Math.round(i/total*100);
      var opts={return_timestamps:true,chunk_length_s:30,task:"transcribe"};if(lang)opts.language=lang;
      return pipe(part,opts).then(function(r){
        (r.chunks||[{text:r.text,timestamp:[0,part.length/16000]}]).forEach(function(c){
          var a=(c.timestamp&&c.timestamp[0]!=null?c.timestamp[0]:0)+t0,b=(c.timestamp&&c.timestamp[1]!=null?c.timestamp[1]:part.length/16000)+t0;
          var tx=(c.text||"").trim();if(tx){lastSegs.push({a:a,b:b,t:tx});out.push(tx)}
        });
        $("trOut").value=out.join(" ");i+=CH;return step();
      });
    };
    return step();
  }).then(function(){
    $("trProg").hidden=true;
    say("trStatus",(st.stop?"Cancelado. Mostrando o que foi transcrito até aqui. ":"Pronto. ")+"Confira o texto: a transcrição automática erra nomes, siglas e termos técnicos.");
  }).catch(function(e){$("trProg").hidden=true;say("trStatus","Não deu para transcrever: "+(e&&e.message||e),true)})
    .then(function(){btn.disabled=false;$("trStop").hidden=true});
};
$("trCopy").onclick=function(){var t=$("trOut").value;if(navigator.clipboard)navigator.clipboard.writeText(t).then(function(){say("trStatus","Texto copiado.")})};
$("trTxt").onclick=function(){download(new Blob([$("trOut").value],{type:"text/plain;charset=utf-8"}),baseName()+".txt")};
$("trSrt").onclick=function(){
  if(!lastSegs.length){say("trStatus","Transcreva primeiro para gerar a legenda.",true);return}
  var s=lastSegs.map(function(g,k){return (k+1)+"\n"+srtT(g.a)+" --> "+srtT(g.b)+"\n"+g.t+"\n"}).join("\n");
  download(new Blob([s],{type:"text/plain;charset=utf-8"}),baseName()+".srt");
};
})();

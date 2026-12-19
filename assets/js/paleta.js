/* modo (claro/escuro) e paleta: escolha salva neste aparelho; aplica antes de pintar a página */
(function(){
  var SW={"aurora": ["#ff6f91", "#ff9a5c", "#5b7cff"], "clima": ["#6f7bff", "#a07cff", "#4cc3ff"], "neon": ["#1c8bff", "#19d3ff", "#6a5cff"], "violeta": ["#9a5cff", "#d46bff", "#5c7cff"], "solar": ["#ff7a45", "#ffc04d", "#ff5c8a"], "floresta": ["#1fc9a5", "#8be05a", "#3a8dff"]},NM={"aurora": "Aurora", "clima": "Clima", "neon": "Neon", "violeta": "Violeta", "solar": "Solar", "floresta": "Floresta"},KP="escrivaninha-paleta2",KM="escrivaninha-modo";
  function get(k){try{return localStorage.getItem(k)}catch(e){return null}}
  function set(k,v){try{localStorage.setItem(k,v)}catch(e){}}
  var de=document.documentElement;
  function applyPal(k){if(!SW[k])k="aurora";de.setAttribute("data-pal",k);return k}
  var mq=window.matchMedia&&matchMedia("(prefers-color-scheme: dark)");
  function applyMode(m){if(m!=="dark"&&m!=="light")m=(mq&&mq.matches)?"dark":"light";de.setAttribute("data-mode",m);return m}
  var pal=applyPal(get(KP)),mode=applyMode(get(KM));
  document.addEventListener("DOMContentLoaded",function(){
    var nav=document.querySelector(".topic-nav");if(!nav)return;
    var box=document.createElement("div");box.className="pal-pick";box.setAttribute("role","group");box.setAttribute("aria-label","Aparência");
    var mb=document.createElement("button");mb.type="button";mb.className="pm";
    function paintMode(){mb.textContent=mode==="dark"?"☀":"☾";mb.setAttribute("aria-label",mode==="dark"?"Mudar para o modo claro":"Mudar para o modo escuro");mb.title=mb.getAttribute("aria-label")}
    paintMode();
    mb.addEventListener("click",function(){mode=applyMode(mode==="dark"?"light":"dark");set(KM,mode);paintMode()});
    box.appendChild(mb);var sp=document.createElement("span");sp.className="pal-sep";box.appendChild(sp);
    Object.keys(SW).forEach(function(k){
      var b=document.createElement("button");b.type="button";b.setAttribute("data-pal",k);
      b.setAttribute("aria-label","Cores "+NM[k]);b.title=NM[k];
      b.style.setProperty("--sw1",SW[k][0]);b.style.setProperty("--sw2",SW[k][1]);b.style.setProperty("--sw3",SW[k][2]);
      b.setAttribute("aria-pressed",k===pal?"true":"false");
      b.addEventListener("click",function(){pal=applyPal(k);set(KP,k);box.querySelectorAll("button[data-pal]").forEach(function(x){x.setAttribute("aria-pressed",x===b?"true":"false")})});
      box.appendChild(b);
    });
    nav.appendChild(box);
  });
})();

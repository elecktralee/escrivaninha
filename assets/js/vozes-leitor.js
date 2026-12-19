// Vozes especiais do leitor, carregadas só quando escolhidas.
// Piper Faber: piper-tts-web (MIT), voz rhasspy/piper-voices, fonemizador eSpeak-NG (GPL-3.0, arquivo separado).
// Pocket Rafael: Kyutai Pocket TTS (pesos CC BY 4.0), MediaPipe (Apache-2.0).
let piperPromise=null,pocketPromise=null;
function wavBlob(samples,sampleRate){
  const n=samples.length,buf=new ArrayBuffer(44+n*2),v=new DataView(buf);
  const wstr=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  wstr(0,"RIFF");v.setUint32(4,36+n*2,true);wstr(8,"WAVEfmt ");
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,sampleRate,true);v.setUint32(28,sampleRate*2,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);wstr(36,"data");
  v.setUint32(40,n*2,true);
  for(let i=0;i<n;i++){const s=Math.max(-1,Math.min(1,samples[i]));v.setInt16(44+i*2,Math.round(s*32767),true)}
  return new Blob([buf],{type:"audio/wav"});
}
async function piperSession(progress){
  if(!piperPromise){
    piperPromise=(async()=>{
      const {TtsSession}=await import("./vendor/piper-tts-web.js");
      return TtsSession.create({voiceId:"pt_BR-faber-medium",progress,logger:()=>{}});
    })().catch(e=>{piperPromise=null;throw e});
  }
  return piperPromise;
}
async function pocketTts(progress){
  if(!pocketPromise){
    pocketPromise=(async()=>{
      if(progress)progress({label:"Baixando Pocket Rafael (cerca de 150 MB na primeira vez)…"});
      const {FilesetResolver,TextToSpeech}=await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@1.5.0/audio_bundle.mjs");
      const fileset=await FilesetResolver.forAudioTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@1.5.0/wasm");
      return TextToSpeech.createFromOptions(fileset,{
        baseOptions:{modelAssetPath:"https://huggingface.co/litert-community/pocket-tts/resolve/main/pocket_tts_pt_int8.litertlm",delegate:"CPU"},
        defaultVoiceId:"rafael",defaultLocale:"pt-BR",speakingRate:1.0});
    })().catch(e=>{pocketPromise=null;throw e});
  }
  return pocketPromise;
}
export async function synthesizeSpecialVoice(kind,text,progress){
  if(kind==="piper"){
    const session=await piperSession(progress);
    return session.predict(text);
  }
  if(kind==="pocket"){
    const tts=await pocketTts(progress);
    const result=await tts.synthesize(text,{voiceId:"rafael",locale:"pt-BR"});
    return wavBlob(result.samples,result.sampleRateHz);
  }
  throw new Error("Voz especial desconhecida: "+kind);
}

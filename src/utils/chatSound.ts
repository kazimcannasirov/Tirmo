let context:AudioContext|null=null;
export function unlockChatAudio(){
 try{
  const Audio=window.AudioContext??(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!Audio)return;
  if(!context||context.state==='closed')context=new Audio();
  if(context.state==='suspended')void context.resume().catch(()=>{});
 }catch{}
}
export function prepareChatAudio(){
 const unlock=(event:Event)=>{if(event.isTrusted)unlockChatAudio();};window.addEventListener('pointerdown',unlock,{passive:true});window.addEventListener('keydown',unlock);
 return()=>{window.removeEventListener('pointerdown',unlock);window.removeEventListener('keydown',unlock);};
}
export function playChatDing(kind:'greeting'|'reply'){
 try{
  if(!context||context.state!=='running')return;
  const now=context.currentTime;
  [880,1174.66].forEach((frequency,index)=>{
   const oscillator=context!.createOscillator(),gain=context!.createGain(),start=now+index*.12;
   oscillator.type='sine';oscillator.frequency.value=frequency;
   gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(kind==='greeting'?.12:.065,start+.025);gain.gain.exponentialRampToValueAtTime(.0001,start+.17);
   oscillator.connect(gain);gain.connect(context!.destination);oscillator.start(start);oscillator.stop(start+.18);oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
  });
 }catch{}
}

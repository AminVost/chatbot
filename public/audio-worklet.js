// Convert the device sample rate into 16 kHz mono PCM, without recording or playing back audio on disk.
class VostPCM extends AudioWorkletProcessor{
 constructor(){super();this.phase=0;this.sum=0;this.count=0;this.frame=new Int16Array(1600);this.at=0;this.energy=0}
 process(inputs){const input=inputs[0]?.[0];if(!input)return true;
  for(let i=0;i<input.length;i++){const value=input[i];this.sum+=value;this.count++;this.phase+=16000;
   if(this.phase>=sampleRate){this.phase-=sampleRate;const s=Math.max(-1,Math.min(1,this.sum/this.count));this.sum=0;this.count=0;this.energy+=s*s;this.frame[this.at++]=Math.round(s*(s<0?32768:32767));
    if(this.at===this.frame.length){const frame=this.frame;this.port.postMessage({pcm:frame,level:Math.sqrt(this.energy/frame.length)},[frame.buffer]);this.frame=new Int16Array(1600);this.at=0;this.energy=0}
   }
  }return true
 }
}
registerProcessor('vost-pcm',VostPCM);

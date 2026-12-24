// Time-compress the existing film audio without resampling its pitch.
// WSOLA: match the next waveform to the previous tail, then overlap-add.
// Both channels share the same phase alignment. Source positions are always
// anchored to the picture clock, never accumulated from previous matches.
(() => {
  'use strict';
  async function fit(source,length,rate,signal){
    if(![1.08,1.16,1.25].includes(rate)||length<1||!Number.isInteger(length))throw Error('提速参数无效。');
    const {sampleRate,numberOfChannels}=source;
    const output=new AudioBuffer({length,sampleRate,numberOfChannels});
    const input=Array.from({length:numberOfChannels},(_,i)=>source.getChannelData(i));
    const dest=input.map((_,i)=>output.getChannelData(i));
    const hop=Math.round(sampleRate*.016),radius=Math.round(sampleRate*.008);
    const end=Math.min(length,Math.ceil(source.length/rate));
    const check=()=>{if(signal?.aborted)throw signal.reason||new DOMException('已停止','AbortError');};
    check();
    for(let ch=0;ch<numberOfChannels;ch++)dest[ch].set(input[ch].subarray(0,Math.min(end,2*hop)));
    for(let pos=hop;pos+hop<end;pos+=hop){
      if(pos%(hop*80)===0){await new Promise(resolve=>setTimeout(resolve,0));check();}
      const size=Math.min(2*hop,end-pos),last=source.length-size;
      const center=Math.min(last,Math.round(pos*rate));
      let best=center,score=-Infinity;
      const lo=Math.max(0,center-radius),hi=Math.min(last,center+radius);
      // If the left channel is silent, take the match from the louder side.
      let pow=0,channel=0;
      for(let ch=0;ch<numberOfChannels;ch++){
        let energy=0;
        for(let i=0;i<hop;i+=4)energy+=dest[ch][pos+i]**2;
        if(energy>pow){pow=energy;channel=ch;}
      }
      const a=input[channel],b=dest[channel];
      function consider(at){
        let dot=0,sum=0;
        for(let j=0;j<hop;j+=4){
          const sample=a[at+j];
          dot+=b[pos+j]*sample;
          sum+=sample*sample;
        }
        const correlation=dot/Math.sqrt(pow*sum+1e-16)-.025*Math.abs(at-center)/radius;
        if(correlation>score){score=correlation;best=at;}
      }
      if(size<2*hop||pos+size===end)best=last;
      else if(pow>1e-8){
        for(let at=lo;at<=hi;at+=4)consider(at);
        const peak=best;
        for(let at=Math.max(lo,peak-3);at<=Math.min(hi,peak+3);at++)consider(at);
      }
      for(let ch=0;ch<numberOfChannels;ch++){
        const from=input[ch],to=dest[ch];
        for(let i=0;i<hop;i++)to[pos+i]+=(from[best+i]-to[pos+i])*(i/hop);
        to.set(from.subarray(best+hop,best+size),pos+hop);
      }
    }
    return output;
  }
  window.XiaoduRetime={fit};
})();

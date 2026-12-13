// Extend the reference itself. HappyWan reads the samples in the file, not
// the transcript, the duration field, or the duration of the eventual shot.
export const CloudVoicePadding=(()=>{
  const target=2.08;
  const tag=(bytes,offset,length=4)=>String.fromCharCode(...bytes.subarray(offset,offset+length));
  const result=(bytes,original_duration,duration)=>({bytes,original_duration,duration,padding_ms:Math.round((duration-original_duration)*1000)});

  function wave(bytes,view){
    const u32=p=>view.getUint32(p,true),u16=p=>view.getUint16(p,true);
    if(bytes.length<44||tag(bytes,0)!=='RIFF'||tag(bytes,8)!=='WAVE'||u32(4)!==bytes.length-8)return null;
    let align,rate,bits,pcm,fact,offset,size;
    for(let i=12;i<bytes.length;){
      if(i+8>bytes.length)return null;
      const id=tag(bytes,i),n=u32(i+4),start=i+8;
      i=start+n+(n%2);
      if(i>bytes.length)return null;
      if(id==='fmt '){
        if(align||n<16)return null;
        const format=u16(start),channels=u16(start+2);
        rate=u32(start+4);align=u16(start+12);bits=u16(start+14);pcm=format===1;
        if(!(pcm?[8,16,24,32].includes(bits):format===3&&bits===32)||
          channels<1||channels>2||rate<8000||rate>192000||
          align!==channels*bits/8||u32(start+8)!==align*rate)return null;
      }else if(id==='data'){
        if(offset||!n)return null;
        offset=start;size=n;
      }else if(id==='fact'){
        if(fact||n<4)return null;
        fact=start;
      }
    }
    if(!offset||!align||size%align||size>=2*rate*align)return null;
    const frames=Math.ceil(target*rate),total=frames*align;
    // RIFF chunks have even-byte alignment. Move any metadata following
    // the data chunk without treating its old alignment byte as a sample.
    const oldEnd=offset+size+size%2,newEnd=offset+total+total%2;
    const out=new Uint8Array(bytes.length+newEnd-oldEnd),header=new DataView(out.buffer);
    out.set(bytes.subarray(0,offset+size));
    if(bits===8)out.fill(128,offset+size,offset+total);
    out.set(bytes.subarray(oldEnd),newEnd);
    header.setUint32(4,out.length-8,true);
    header.setUint32(offset-4,total,true);
    if(fact)header.setUint32(fact>=oldEnd?fact+newEnd-oldEnd:fact,frames,true);
    return result(out,size/(align*rate),frames/rate);
  }

  const mpeg1=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
  const mpeg2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
  function mp3(bytes){
    let start=0,end=bytes.length;
    if(tag(bytes,0,3)==='ID3'){
      if(end<10||bytes[3]<2||bytes[3]>4||bytes.subarray(6,10).some(b=>b>127))return null;
      start=10+bytes.subarray(6,10).reduce((sum,b)=>sum*128+b,0);
      if(bytes[3]===4&&(bytes[5]&16))start+=10;
    }
    if(end>=128&&tag(bytes,end-128,3)==='TAG')end-=128;
    let rate,samples,mono,last,length,xing;
    const starts=[];
    for(let i=start;i<end;i+=length){
      if(i+4>end||bytes[i]!==255||(bytes[i+1]&0xe6)!==0xe2)return null;
      const version=(bytes[i+1]>>3)&3,v1=version===3;
      const hz=[44100,48000,32000][(bytes[i+2]>>2)&3]/(v1?1:version===2?2:4);
      const kbps=(v1?mpeg1:mpeg2)[bytes[i+2]>>4],single=(bytes[i+3]>>6)===3;
      if(version===1||!hz||!kbps||(rate&&(hz!==rate||mono!==single)))return null;
      rate=hz;mono=single;samples=v1?1152:576;
      length=Math.floor((v1?144000:72000)*kbps/hz)+((bytes[i+2]>>1)&1);
      if(i+length>end)return null;
      if(!starts.length){
        const info=i+4+(bytes[i+1]&1?0:2)+(v1?(mono?17:32):(mono?9:17));
        if(tag(bytes,i+36)==='VBRI')return null;
        if(['Info','Xing'].includes(tag(bytes,info)))xing=info;
      }
      last=i;
      starts.push(i);
      if(starts.length*samples>=2*rate)return null;
    }
    if(starts.length<3)return null;
    // Layer III silence: no bit reservoir references, no coded coefficients.
    // Keep the stream's final frame size, channels and sample rate, and
    // disable CRC for the new frames only. Never transcode the speaker.
    const count=starts.length;
    const frames=Math.ceil(target*rate/samples)+(xing?1:0);
    const stop=end+(frames-count)*length,out=new Uint8Array(stop+bytes.length-end);
    out.set(bytes.subarray(0,end));out.set(bytes.subarray(end),stop);
    const header=new Uint8Array(bytes.subarray(last,last+4));
    header[1]|=1;
    for(let p=end;p<stop;p+=length){out.set(header,p);starts.push(p);}
    if(xing){
      // Retain the first metadata frame but refresh the length fields and
      // seek table so decoders do not stop at the original end of speech.
      if(xing+8>starts[1])return null;
      const view=new DataView(out.buffer),flags=view.getUint32(xing+4);
      let p=xing+8;
      if(flags>15||p+(flags&1?4:0)+(flags&2?4:0)+(flags&4?100:0)+(flags&8?4:0)>starts[1])return null;
      if(flags&1){view.setUint32(p,frames-1);p+=4;}
      if(flags&2){view.setUint32(p,stop-start);p+=4;}
      if(flags&4)for(let k=0;k<100;k++)out[p+k]=Math.floor(256*(starts[Math.floor(k*frames/100)]-start)/(stop-start));
    }
    return result(out,count*samples/rate,frames*samples/rate);
  }

  function pad(bytes,mime='audio/mpeg'){
    if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>20*1024*1024)return null;
    if(/^audio\/(?:wav|x-wav|wave)$/i.test(mime))return wave(bytes,new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength));
    if(/^audio\/(?:mpeg|mp3)$/i.test(mime))return mp3(bytes);
    return null;
  }
  return {pad};
})();

/** Read bounded ISO BMFF metadata from downloaded bytes without decoding media.
 * The parser validates actual track headers; request parameters are not evidence
 * that the returned file contains audio or uses the requested frame dimensions.
 * No networking, copies of the full video, or browser-only APIs are required.
 */
export function inspectMP4(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const invalid = message => { throw Object.assign(new Error('MP4 文件结构无效：' + message), {status:502, provider_code:'invalid_mp4_metadata'}); };
  const requireBytes = (offset, size, end=bytes.length) => {
    if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(size)||offset<0||size<0||offset+size>end)invalid('轨道信息不完整。');
  };
  const u32 = (offset,end) => { requireBytes(offset,4,end); return view.getUint32(offset); };
  const u64 = (offset,end) => {
    requireBytes(offset,8,end); const value = view.getBigUint64(offset);
    if(value>BigInt(Number.MAX_SAFE_INTEGER))invalid('轨道数值超出支持范围。');
    return Number(value);
  };
  const type = (offset,end) => { requireBytes(offset,4,end); return String.fromCharCode(...bytes.subarray(offset,offset+4)); };
  let inspected = 0;
  function boxes(start,end) {
    const result=[];
    for(let offset=start;offset<end;) {
      if(++inspected>20000)invalid('媒体盒数量超过限制。');
      requireBytes(offset,8,end);
      let size=u32(offset,end),header=8;
      const name=type(offset+4,end);
      if(size===1){size=u64(offset+8,end);header=16;}
      else if(size===0)size=end-offset;
      if(size<header||!Number.isSafeInteger(offset+size)||offset+size>end)invalid('媒体盒长度不完整。');
      result.push({type:name,start:offset,data:offset+header,end:offset+size});
      offset+=size;
    }
    return result;
  }
  const children = box => box?boxes(box.data,box.end):[];
  const find = (list,name) => list.find(box=>box.type===name);
  function clock(box) {
    if(!box)return null;
    requireBytes(box.data,1,box.end);
    const version=bytes[box.data];
    if(version!==0&&version!==1)invalid('不支持的时间信息版本。');
    const scaleOffset=box.data+(version===1?20:12);
    const timescale=u32(scaleOffset,box.end);
    const duration=version===1?u64(scaleOffset+4,box.end):u32(scaleOffset+4,box.end);
    if(!timescale)invalid('轨道时间基准为零。');
    return {timescale,duration,seconds:duration/timescale};
  }
  const root=boxes(0,bytes.length);
  if(!find(root,'ftyp'))invalid('缺少文件类型标记。');
  const moov=find(root,'moov');if(!moov)invalid('缺少完整的媒体索引。');
  const movie=children(moov),movieClock=clock(find(movie,'mvhd'));
  const tracks=[];
  for(const trak of movie.filter(box=>box.type==='trak')) {
    const trackChildren=children(trak),tkhd=find(trackChildren,'tkhd'),mdia=children(find(trackChildren,'mdia'));
    const handler=find(mdia,'hdlr');if(!handler)continue;
    const kind=type(handler.data+8,handler.end),mediaClock=clock(find(mdia,'mdhd'));
    if(!['vide','soun'].includes(kind))continue;
    if(!tkhd||!mediaClock)invalid('缺少音视频轨道头。');
    requireBytes(tkhd.data,1,tkhd.end);
    const version=bytes[tkhd.data];if(version!==0&&version!==1)invalid('不支持的轨道头版本。');
    const durationOffset=tkhd.data+(version===1?28:20);
    const presentationUnits=version===1?u64(durationOffset,tkhd.end):u32(durationOffset,tkhd.end);
    const presentation=movieClock&&presentationUnits>0?presentationUnits/movieClock.timescale:mediaClock.seconds;
    const widthOffset=tkhd.data+(version===1?88:76);
    let width=u32(widthOffset,tkhd.end)/65536,height=u32(widthOffset+4,tkhd.end)/65536;
    // QuickTime rotation matrices may store landscape dimensions for portrait
    // playback. Honor quarter-turn rotations so preview aspect remains correct.
    const matrixOffset=tkhd.data+(version===1?52:40);
    requireBytes(matrixOffset,20,tkhd.end);
    const a=view.getInt32(matrixOffset)/65536,b=view.getInt32(matrixOffset+4)/65536;
    const c=view.getInt32(matrixOffset+12)/65536,d=view.getInt32(matrixOffset+16)/65536;
    if(Math.abs(a)<.001&&Math.abs(d)<.001&&Math.abs(b)>.9&&Math.abs(c)>.9)[width,height]=[height,width];
    const stbl=children(find(children(find(mdia,'minf')),'stbl'));
    const stsd=find(stbl,'stsd'),codec=stsd&&u32(stsd.data+4,stsd.end)>0?type(stsd.data+12,stsd.end):'';
    let samples=0,ticks=0;
    const stts=find(stbl,'stts');
    if(stts) {
      const entries=u32(stts.data+4,stts.end);
      if(entries>100000)invalid('采样时间表超过限制。');
      requireBytes(stts.data+8,entries*8,stts.end);
      for(let index=0;index<entries;index++) {
        const offset=stts.data+8+index*8,count=u32(offset,stts.end),delta=u32(offset+4,stts.end);
        samples+=count;ticks+=count*delta;
        if(!Number.isSafeInteger(samples)||!Number.isSafeInteger(ticks))invalid('采样时间表溢出。');
      }
    }
    tracks.push({kind,duration:presentation,width:Math.round(width),height:Math.round(height),codec,samples,ticks,timescale:mediaClock.timescale});
  }
  const video=tracks.find(track=>track.kind==='vide'&&track.width>0&&track.height>0),audio=tracks.find(track=>track.kind==='soun');
  if(!video||!Number.isFinite(video.duration)||video.duration<=0)invalid('未找到有时长的视频轨道。');
  return {
    duration:video.duration,width:video.width,height:video.height,
    has_audio:Boolean(audio&&audio.duration>0&&audio.samples>0&&audio.ticks>0),
    video_codec:video.codec,audio_codec:audio?.codec||null,
    ...(audio?{audio_duration:audio.duration,audio_samples:audio.samples}:{}),
    ...(video.samples&&video.ticks?{fps:video.samples*video.timescale/video.ticks,video_frames:video.samples}:{}),
    metadata_status:'mp4_container',
  };
}

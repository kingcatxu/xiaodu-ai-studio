// Decode only top-level, user-visible fields from a partial JSON object.
// Partial internal plans, arbitrary fields and provider reasoning stay private.
const limits=Object.freeze({assistant_note:160,title:160,body:10000});
function stringAt(source,start){
  let value='',index=start+1;
  for(;index<source.length;index++){
    const char=source[index];
    if(char==='"')return {value,end:index+1,complete:true};
    if(char!=='\\'){if(char.charCodeAt(0)<32)return {value,end:index,complete:false};value+=char;continue;}
    index++;if(index>=source.length)break;
    const escaped=source[index],simple={'"':'"','\\':'\\','/':'/','b':'\b','f':'\f','n':'\n','r':'\r','t':'\t'};
    if(Object.hasOwn(simple,escaped)){value+=simple[escaped];continue;}
    if(escaped!=='u')return {value,end:index,complete:false};
    const digits=source.slice(index+1,index+5);if(digits.length<4||!/^[0-9a-f]{4}$/i.test(digits))return {value,end:index,complete:false};
    const point=parseInt(digits,16);index+=4;
    if(point>=0xd800&&point<=0xdbff){
      const low=source.slice(index+1,index+7);if(!/^\\u[dD][c-fC-F][0-9a-fA-F]{2}$/.test(low))return {value,end:index,complete:false};
      value+=String.fromCharCode(point,parseInt(low.slice(2),16));index+=6;
    }else value+=String.fromCharCode(point);
  }
  return {value,end:index,complete:false};
}
export function extractScriptPreview(input){
  if(typeof input!=='string'||input.length>160000)return {};
  const result={};let index=input.indexOf('{');if(index<0)return result;index++;
  const space=()=>{while(/\s/.test(input[index]||'')&&index<input.length)index++;};
  while(index<input.length){
    space();if(input[index]!== '"')break;
    const key=stringAt(input,index);if(!key.complete)break;index=key.end;space();if(input[index]!==':')break;index++;space();
    if(input[index]==='"'){
      const value=stringAt(input,index);if(Object.hasOwn(limits,key.value))result[key.value]=value.value.replace(/\0/g,'').slice(0,limits[key.value]);
      if(!value.complete)break;index=value.end;
    }else if(key.value==='body'&&input[index]==='['){
      // A count-constrained screenplay streams one utterance per string.
      // Stop at a non-string element. Never project nested actor data.
      index++;space();
      const lines=[];
      while(input[index]==='"'&&lines.length<60){
        const value=stringAt(input,index);
        lines.push(value.value);
        result.body=lines.join('\n').replace(/\0/g,'').slice(0,limits.body);
        if(!value.complete)return result;
        index=value.end;space();
        if(input[index]!==',')break;
        index++;space();
      }
      if(input[index]!==']')break;
      index++;
    }else{
      // Skip a complete value with nesting and quoted braces accounted for.
      // An incomplete unknown object cannot expose a nested body/title field.
      let depth=0,done=false;
      for(;index<input.length;index++){
        const char=input[index];
        if(char==='"'){const value=stringAt(input,index);if(!value.complete)return result;index=value.end-1;continue;}
        if(char==='{'||char==='[')depth++;
        else if(char==='}'||char===']'){if(depth===0){done=true;break;}depth--;}
        else if(char===','&&depth===0){done=true;break;}
      }
      if(!done&&index>=input.length)return result;
    }
    space();if(input[index]!==',')break;index++;
  }
  return result;
}

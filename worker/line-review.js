import { CloudLineFeatures } from './line-features.js';
import { CloudLineWeights } from './line-weights.js';

// A learned triage order for the editor. A low margin alone never rewrites a line.
export const CloudLineReview=(()=>{
  function rank(lines){
    return lines.flatMap(({text,line,locked},i)=>{
      if(locked||!text||!Number.isInteger(line))return [];
      const x=CloudLineFeatures.vector(text,lines[i-1]?.text,lines[i+1]?.text);
      const margin=CloudLineWeights.w.reduce((sum,v,k)=>sum+v*x[k],0);
      return margin<0?[{line,margin}]:[];
    }).sort((a,b)=>a.margin-b.margin||a.line-b.line).slice(0,2).map(x=>x.line);
  }
  return {rank};
})();

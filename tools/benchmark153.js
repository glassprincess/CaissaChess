"use strict";
const fs=require("fs"),path=require("path"),Engine=require("../assets/web/engine");
const {createClient}=require("./stockfish-client"),{rows}=require("./benchmark-review");
const version=fs.readFileSync(path.resolve(__dirname,"../app/build.gradle.kts"),"utf8").match(/versionName\s*=\s*"([^"]+)"/)[1];
const previous=process.argv.indexOf("--previous"),old=previous>=0?require(path.resolve(process.argv[previous+1])):null;
async function measure(mode,pipeline,batch){
  const client=createClient(process.env.STOCKFISH || "stockfish");
  try{
    await client.init();const list=rows(),started=performance.now();let initial=null,queries=0;
    const search=async q=>{queries++;return Engine.normalize(await client.search(q));};
    const options={search,depth:mode==="deep"?18:14,deepMs:600,onBase:()=>{initial=performance.now()-started;}};
    if(batch)options.batchSearch=async (plan,progress)=>{const results=[];for(let i=0;i<plan.length;i++){const result=await search(plan[i]);results.push(result);progress({index:i,result});}return results;};
    const evals=await pipeline.run(list,options);
    const elapsed=performance.now()-started;
    list.forEach((row,i)=>require("../assets/web/move-classification").classifyRow(row,i,evals));
    return {mode,initialMs:initial===null?null:Math.round(initial),completeMs:Math.round(elapsed),queries,white:list.filter(row=>row.color==="w").reduce((out,row)=>{out[row.key]=(out[row.key] || 0)+1;return out;},{})};
  }finally{client.quit();}
}
(async()=>{const output=[];for(const mode of process.argv.includes("--fast-only")?["fast"]:["fast","deep"]){if(old){const result=await measure(mode,old,false);output.push(Object.assign({version:process.env.PREVIOUS_VERSION || "previous"},result));console.log(JSON.stringify(output[output.length-1]));}const result=await measure(mode,require("../assets/web/review-pipeline"),true);output.push(Object.assign({version},result));console.log(JSON.stringify(output[output.length-1]));}if(process.env.BENCH_OUTPUT)fs.writeFileSync(process.env.BENCH_OUTPUT,JSON.stringify(output,null,2)+"\n");})().catch(error=>{console.error(error);process.exitCode=1;});

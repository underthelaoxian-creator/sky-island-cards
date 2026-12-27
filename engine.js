import {dotnet} from './_framework/dotnet.js'
const ranges={"System.Runtime.wasm": [0, 33045], "Core.wasm": [33045, 491562], "System.Runtime.Loader.wasm": [491562, 496959], "System.Runtime.InteropServices.wasm": [496959, 544340], "System.Text.Encoding.Extensions.wasm": [544340, 549737], "System.Private.CoreLib.wasm": [549737, 4749442], "System.Runtime.Numerics.wasm": [4749442, 4866967], "System.Net.Primitives.wasm": [4866967, 4960940], "System.Numerics.Vectors.wasm": [4960940, 4966337], "System.Text.Encodings.Web.wasm": [4966337, 5026518], "System.Text.Json.wasm": [5026518, 5596139], "System.Security.Cryptography.wasm": [5596139, 6065408], "System.Reflection.Emit.Lightweight.wasm": [6065408, 6070805], "System.Runtime.Intrinsics.wasm": [6070805, 6077226], "System.Linq.wasm": [6077226, 6201407], "System.Collections.NonGeneric.wasm": [6201407, 6237524], "System.Reflection.Emit.ILGeneration.wasm": [6237524, 6242921], "System.Diagnostics.Tracing.wasm": [6242921, 6248830], "System.Threading.wasm": [6248830, 6282387], "System.Memory.wasm": [6282387, 6326696], "Microsoft.Win32.Primitives.wasm": [6326696, 6331581], "Probe.wasm": [6331581, 6406610], "System.Private.Uri.wasm": [6406610, 6498023], "System.Collections.Concurrent.wasm": [6498023, 6573052], "System.Runtime.InteropServices.JavaScript.wasm": [6573052, 6655761], "System.Formats.Asn1.wasm": [6655761, 6742054], "System.Collections.wasm": [6742054, 6833467], "System.Reflection.Primitives.wasm": [6833467, 6838864], "dotnet.native.wasm": [6838864, 9758323]}
const parts=[["part-0d8ddabc280bfeb4.bin", 384000], ["part-2e413af1abcdf378.bin", 384000], ["part-fba2379fc7e919f1.bin", 384000], ["part-86504667711b7b1d.bin", 384000], ["part-afe031f9d3456a47.bin", 384000], ["part-3f760eacbe01cc21.bin", 384000], ["part-cff78928e6efcae3.bin", 384000], ["part-e37aa8617d133b44.bin", 384000], ["part-17c8d903e8decc13.bin", 384000], ["part-3bd544608636ca2f.bin", 82746]]
function report(progress){
 if(typeof document==='undefined')globalThis.postMessage({progress})
 else globalThis.bootStatus?.(progress)
}
if(typeof DecompressionStream==='function' && typeof location!=='undefined' && /^https?:/.test(location.protocol)){
 let next=0,done=0
 const blocks=[]
 async function download(){
  while(next<parts.length){
   const i=next++,[name,size]=parts[i]
   for(let attempt=0;attempt<3;attempt++){
    const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),30000)
    try{
     const r=await fetch(new URL(name,import.meta.url),{cache:attempt?'reload':'force-cache',signal:ac.signal})
     if(!r.ok)throw Error('HTTP '+r.status)
     const buf=await r.arrayBuffer()
     if(buf.byteLength!==size)throw Error('分段不完整')
     blocks[i]=buf
     report('下载规则 '+(++done)+' / '+parts.length)
     break
    }catch(e){
     if(attempt===2)throw Error('第 '+(i+1)+' 段下载失败 '+e.message)
     report('重试第 '+(i+1)+' 段')
    }finally{clearTimeout(timer)}
   }
  }
 }
 report('下载规则 0 / '+parts.length)
 await Promise.all(Array.from({length:5},download))
 report('正在解压规则')
 const bytes=await new Response(new Blob(blocks).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 if(bytes.byteLength!==9758323)throw Error('规则包长度错误')
 dotnet.withResourceLoader((type,name,url,integrity)=>{
   const range=ranges[name]
   if(!range)return url
   return Promise.resolve(new Response(bytes.slice(...range),{headers:{'Content-Type':'application/wasm'}}))
 })
 report('正在启动规则引擎')
}
const runtime=await dotnet.create()
export const run=(await runtime.getAssemblyExports('Probe.dll')).Probe.Run

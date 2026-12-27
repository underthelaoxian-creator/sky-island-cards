import {run} from './engine.js?v=27'
const call=c=>JSON.parse(run(JSON.stringify(c)))
self.onmessage=({data})=>{
 try{
 let v
 for(const c of data){v=call(c);if(v.error)break}
 self.postMessage(v)
 }catch(e){self.postMessage({fatal:String(e)})}
}

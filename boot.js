// Install the listener before loading the asynchronous .NET module.
self.onmessage=async event=>{
 try{
  await import('./worker.js?v=27')
  self.onmessage(event)
 }catch(e){self.postMessage({fatal:String(e)})}
}

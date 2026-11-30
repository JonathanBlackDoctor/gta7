// Keep gameplay available over HTTP while ICE finds a route, and after a
// route failure. Never replay a command whose acknowledgement was lost.
export function liveClient() {
  let pc, channel, retryAt=0, nextId=0;
  const pending=new Map();
  function close() {
    const old=pc;
    pc=null;channel=null;retryAt=Date.now()+15000;
    for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('실시간 연결이 끊겼어요.'));}
    pending.clear();old?.close();
  }
  function connect(signal) {
    if(pc || Date.now()<retryAt || typeof RTCPeerConnection==='undefined')return;
    const peer=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
    pc=peer;
    const dc=peer.createDataChannel('winter-play');
    const deadline=setTimeout(()=>{if(pc===peer && dc.readyState!=='open')close();},18000);
    dc.onopen=()=>{if(pc===peer){clearTimeout(deadline);channel=dc;}};
    const lost=()=>{clearTimeout(deadline);if(pc===peer)close();};
    dc.onclose=lost;dc.onerror=lost;
    peer.onconnectionstatechange=()=>{if(peer.connectionState==='failed')lost();};
    dc.onmessage=e=>{
      if(pc!==peer)return;
      let reply;try{reply=JSON.parse(e.data);}catch{return lost();}
      const p=pending.get(reply.id);if(!p)return;
      pending.delete(reply.id);clearTimeout(p.timer);
      if(reply.status===200)p.resolve(reply.data);
      else p.reject(Object.assign(Error(reply.data?.error||'연결을 확인해 주세요.'),{status:reply.status}));
    };
    void (async()=>{
      await peer.setLocalDescription(await peer.createOffer());
      const until=Date.now()+2600;
      while(pc===peer && peer.iceGatheringState!=='complete' && Date.now()<until)await new Promise(r=>setTimeout(r,60));
      if(pc!==peer)return;
      let answer=await signal({type:'rtc-offer',sdp:peer.localDescription.sdp});
      while(pc===peer && !answer.sdp){
        await new Promise(r=>setTimeout(r,350));
        if(pc===peer)answer=await signal({type:'rtc-answer'});
      }
      if(pc===peer)await peer.setRemoteDescription({type:'answer',sdp:answer.sdp});
    })().catch(lost);
  }
  return {connect,close,get ready(){return channel?.readyState==='open';},
    send(message){
      return new Promise((resolve,reject)=>{
        const id=++nextId,timer=setTimeout(close,1800);
        pending.set(id,{resolve,reject,timer});
        try{channel.send(JSON.stringify({id,message}));}catch{close();}
      });
    }
  };
}

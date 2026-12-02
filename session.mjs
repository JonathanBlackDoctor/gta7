import {liveClient} from './live-client.mjs';
import {apiOrigin} from './connection.mjs';

const url = path => new URL(path, apiOrigin || location.origin);
export function token() {
  let id = sessionStorage.getItem('winter.player');
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), n=>n.toString(16).padStart(2,'0')).join('');
    sessionStorage.setItem('winter.player', id);
  }
  return id;
}
async function request(path, init) {
  const abort = new AbortController(), timer = setTimeout(()=>abort.abort(), 4500);
  try {
    const result = await fetch(url(path), {...init, cache:'no-store', signal:abort.signal});
    const data = await result.json();
    if (!result.ok) throw Object.assign(Error(data.error || '서버에 연결할 수 없습니다.'), {status:result.status});
    return data;
  } finally { clearTimeout(timer); }
}
export const status = () => request('/api/winter/status', {});
const post = (mode,message) => request('/api/winter/play', {method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({...message,mode,token:token()})});
const direct=liveClient();
let liveMode;
export const liveReady=()=>direct.ready;
export async function send(mode,message) {
  if(message.type!=='join' && liveMode===mode) {
    if(direct.ready)return direct.send(message);
    direct.connect(signal=>post(mode,signal));
  }
  if(mode==='social'&&message.type==='join'){
    const decorationKey=localStorage.getItem('winter.decorationKey')||token();
    localStorage.setItem('winter.decorationKey',decorationKey);
    message={...message,decorationKey};
  }
  const data=await post(mode,message);
  if(message.type==='join' && data.live) {
    if(liveMode && liveMode!==mode)direct.close();
    liveMode=mode;direct.connect(signal=>post(mode,signal));
  }
  return data;
}
export function resetTransport() {
  direct.close();liveMode=null;
}
export function leave(mode) {
  resetTransport();
  void fetch(url('/api/winter/play'),{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
    body:JSON.stringify({type:'leave',mode,token:token()})}).catch(()=>{});
}
export function enterSolo() { location.replace('./campus.html?solo=1'); }
export function gridMap(arena) {
  return {cols:arena.size,rows:arena.size,step:arena.step,minX:-(arena.size-1)*arena.step/2,
    minZ:-(arena.size-1)*arena.step/2,cells:arena.heights.map(h=>Number(h!=null))};
}


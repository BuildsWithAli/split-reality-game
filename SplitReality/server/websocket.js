'use strict';

/** Minimal RFC 6455 WebSocket server for small, local, JSON-only classroom sessions.
 *  Uses only Node's built-in modules; clients are ordinary browser WebSockets.
 *  A production/public server should use a maintained WebSocket package instead.
 */
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME = 16_384;

function frame(opcode, body=Buffer.alloc(0)) {
  const length = body.length;
  let head;
  if(length < 126) head=Buffer.from([0x80|opcode,length]);
  else if(length < 65536) {head=Buffer.alloc(4);head[0]=0x80|opcode;head[1]=126;head.writeUInt16BE(length,2);}
  else throw new Error('Outbound payload too large');
  return Buffer.concat([head,body]);
}
class Peer extends EventEmitter {
  constructor(socket,head=Buffer.alloc(0)) {
    super();this.socket=socket;this.buffer=Buffer.alloc(0);this.ended=false;
    socket.on('data',data=>this.consume(data));
    socket.on('error',()=>this.finish());
    socket.on('close',()=>this.finish());
    socket.on('end',()=>this.finish());
    if(head.length) this.consume(head);
  }
  send(event,data,id) {
    if(this.ended||this.socket.destroyed) return;
    const payload={event,data};
    if(id!==undefined) payload.id=id;
    const bytes=Buffer.from(JSON.stringify(payload),'utf8');
    if(bytes.length<=MAX_FRAME) this.socket.write(frame(1,bytes));
  }
  consume(chunk) {
    if(this.ended) return;
    this.buffer=Buffer.concat([this.buffer,chunk]);
    if(this.buffer.length>MAX_FRAME*2) return this.close();
    while(this.buffer.length>=2) {
      const a=this.buffer[0],b=this.buffer[1];
      const opcode=a&0x0f;
      const fin=!!(a&0x80), masked=!!(b&0x80);
      let length=b&0x7f,offset=2;
      if(length===126) {if(this.buffer.length<4)return;length=this.buffer.readUInt16BE(2);offset=4;}
      if(length===127) return this.close();
      if(!fin||!masked||length>MAX_FRAME) return this.close();
      if(this.buffer.length<offset+4+length) return;
      const mask=this.buffer.subarray(offset,offset+4);
      offset+=4;
      const payload=Buffer.from(this.buffer.subarray(offset,offset+length));
      this.buffer=this.buffer.subarray(offset+length);
      for(let i=0;i<payload.length;i++) payload[i]^=mask[i%4];
      if(opcode===8) {this.close();return;}
      if(opcode===9) {this.socket.write(frame(10,payload));continue;}
      if(opcode===10) continue;
      if(opcode!==1) return this.close();
      try {this.emit('message',JSON.parse(payload.toString('utf8')));} catch {this.send('error',{message:'Malformed JSON message.'});}
    }
  }
  close() {
    if(this.ended) return;
    try {this.socket.end(frame(8));}catch{}
    this.finish();
  }
  finish() {if(this.ended)return;this.ended=true;this.emit('disconnect');this.socket.destroy();}
}
function installWebSocket(server,onConnect) {
  server.on('upgrade',(req,socket,head)=>{
    let pathname;
    try {pathname=new URL(req.url,'http://localhost').pathname;} catch {socket.destroy();return;}
    // Same-origin browser WebSocket handshake; LAN IPs and localhost both work.
    // This is a safety baseline, not a substitute for public-hosting hardening.
    const origin=req.headers.origin;
    if(origin){
      try { if(new URL(origin).host!==req.headers.host){socket.destroy();return;} }
      catch {socket.destroy();return;}
    }
    const key=req.headers['sec-websocket-key'];
    if(pathname!=='/ws'||req.headers.upgrade?.toLowerCase()!=='websocket'||
       req.headers['sec-websocket-version']!=='13'||typeof key!=='string'||
       Buffer.from(key,'base64').length!==16) {socket.destroy();return;}
    const accept=crypto.createHash('sha1').update(key+MAGIC).digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
    const peer=new Peer(socket);
    onConnect(peer);
    if(head.length) peer.consume(head);
  });
}
module.exports={installWebSocket};

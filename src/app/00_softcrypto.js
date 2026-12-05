/* ================= Fallback encryption for pages the browser treats as "not secure" =================
   Browsers switch off crypto.subtle on insecure pages (http:// intranet addresses, some embedded preview
   windows), which used to leave the Sign in button stuck on "Checking…". This is a small, self-contained
   implementation of exactly what the dashboard uses — SHA-256, PBKDF2-HMAC-SHA-256 and AES-256-GCM (12-byte IV, AAD,
   16-byte tag) — with the same promise API, so accounts and saved files are byte-compatible either way.
   It is installed only when crypto.subtle is missing; random numbers still come from crypto.getRandomValues. */
(function(){
  "use strict";
  if(typeof window==="undefined"||!window.crypto||!window.crypto.getRandomValues)return;
  /* ---- SHA-256 ---- */
  var K=new Int32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  var W=new Int32Array(64);
  function compress(st,blk){ // st: Int32Array(8) updated in place; blk: Int32Array(16) big-endian words
    var i,a=st[0],b=st[1],c=st[2],d=st[3],e=st[4],f=st[5],g=st[6],h=st[7],t1,t2,x,y;
    for(i=0;i<16;i++)W[i]=blk[i];
    for(i=16;i<64;i++){x=W[i-15];y=W[i-2];W[i]=(((x>>>7)|(x<<25))^((x>>>18)|(x<<14))^(x>>>3))+W[i-16]+(((y>>>17)|(y<<15))^((y>>>19)|(y<<13))^(y>>>10))+W[i-7]|0;}
    for(i=0;i<64;i++){t1=h+(((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7)))+((e&f)^(~e&g))+K[i]+W[i]|0;
      t2=(((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10)))+((a&b)^(a&c)^(b&c))|0;h=g;g=f;f=e;e=d+t1|0;d=c;c=b;b=a;a=t1+t2|0;}
    st[0]=st[0]+a|0;st[1]=st[1]+b|0;st[2]=st[2]+c|0;st[3]=st[3]+d|0;st[4]=st[4]+e|0;st[5]=st[5]+f|0;st[6]=st[6]+g|0;st[7]=st[7]+h|0;}
  var IV0=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  function sha256(bytes,prefixState,prefixLen){ // optional prefix state (after prefixLen bytes already absorbed)
    var st=new Int32Array(prefixState||IV0),n=bytes.length,total=(prefixLen||0)+n,blk=new Int32Array(16),i,j,off=0;
    for(;off+64<=n;off+=64){for(j=0;j<16;j++){i=off+j*4;blk[j]=(bytes[i]<<24)|(bytes[i+1]<<16)|(bytes[i+2]<<8)|bytes[i+3];}compress(st,blk);}
    var rem=n-off,tail=new Uint8Array(rem+9>64?128:64);tail.set(bytes.subarray(off));tail[rem]=0x80;
    var bits=total*8,L=tail.length;tail[L-4]=(bits>>>24)&255;tail[L-3]=(bits>>>16)&255;tail[L-2]=(bits>>>8)&255;tail[L-1]=bits&255;tail[L-5]=Math.floor(total/0x20000000)&255;
    for(off=0;off<L;off+=64){for(j=0;j<16;j++){i=off+j*4;blk[j]=(tail[i]<<24)|(tail[i+1]<<16)|(tail[i+2]<<8)|tail[i+3];}compress(st,blk);}
    return st;}
  function wordsToBytes(st){var o=new Uint8Array(st.length*4);for(var i=0;i<st.length;i++){o[i*4]=st[i]>>>24;o[i*4+1]=(st[i]>>>16)&255;o[i*4+2]=(st[i]>>>8)&255;o[i*4+3]=st[i]&255;}return o;}
  function pbkdf2(pw,salt,iter,dkLen){
    if(pw.length>64)pw=wordsToBytes(sha256(pw));
    var ip=new Uint8Array(64),op=new Uint8Array(64),i,j;for(i=0;i<64;i++){ip[i]=(pw[i]||0)^0x36;op[i]=(pw[i]||0)^0x5c;}
    var ist=new Int32Array(IV0),ost=new Int32Array(IV0),blk=new Int32Array(16);
    for(j=0;j<16;j++)blk[j]=(ip[j*4]<<24)|(ip[j*4+1]<<16)|(ip[j*4+2]<<8)|ip[j*4+3];compress(ist,blk);
    for(j=0;j<16;j++)blk[j]=(op[j*4]<<24)|(op[j*4+1]<<16)|(op[j*4+2]<<8)|op[j*4+3];compress(ost,blk);
    var out=new Uint8Array(dkLen),nb=Math.ceil(dkLen/32);
    for(var bI=1;bI<=nb;bI++){
      var msg=new Uint8Array(salt.length+4);msg.set(salt);msg[salt.length]=bI>>>24;msg[salt.length+1]=(bI>>>16)&255;msg[salt.length+2]=(bI>>>8)&255;msg[salt.length+3]=bI&255;
      var u=sha256(wordsToBytes(sha256(msg,ist,64)),ost,64),T=new Int32Array(u),s=new Int32Array(8);
      var b2=new Int32Array(16);b2[8]=0x80000000;b2[15]=768; // 64-byte key block + 32-byte message = 96 bytes = 768 bits
      for(var it=1;it<iter;it++){
        for(j=0;j<8;j++){b2[j]=u[j];s[j]=ist[j];}compress(s,b2);
        for(j=0;j<8;j++){b2[j]=s[j];u[j]=ost[j];}compress(u,b2);
        for(j=0;j<8;j++)T[j]^=u[j];}
      var tb=wordsToBytes(T);for(j=0;j<32&&(bI-1)*32+j<dkLen;j++)out[(bI-1)*32+j]=tb[j];}
    return out;}
  /* ---- AES-256 (encryption only; GCM runs it in counter mode) ---- */
  var SB=new Uint8Array(256),T0=new Uint32Array(256),T1=new Uint32Array(256),T2=new Uint32Array(256),T3=new Uint32Array(256);
  (function(){var p=1,q=1,i;function mul2(x){return ((x<<1)^(x&0x80?0x1b:0))&255;}
    do{p=p^mul2(p);q^=q<<1;q^=q<<2;q^=q<<4;q&=255;if(q&0x80)q^=0x09;var x=q^((q<<1)|(q>>>7))^((q<<2)|(q>>>6))^((q<<3)|(q>>>5))^((q<<4)|(q>>>4));SB[p]=(x^0x63)&255;}while(p!==1);SB[0]=0x63;
    for(i=0;i<256;i++){var s=SB[i],s2=mul2(s),s3=s2^s;T0[i]=((s2<<24)|(s<<16)|(s<<8)|s3)>>>0;T1[i]=((s3<<24)|(s2<<16)|(s<<8)|s)>>>0;T2[i]=((s<<24)|(s3<<16)|(s2<<8)|s)>>>0;T3[i]=((s<<24)|(s<<16)|(s3<<8)|s2)>>>0;}})();
  function expand(key){var nk=8,nr=14,w=new Uint32Array(4*(nr+1)),i,t,rc=1;
    for(i=0;i<nk;i++)w[i]=((key[4*i]<<24)|(key[4*i+1]<<16)|(key[4*i+2]<<8)|key[4*i+3])>>>0;
    for(i=nk;i<w.length;i++){t=w[i-1];
      if(i%nk===0){t=((SB[(t>>>16)&255]<<24)|(SB[(t>>>8)&255]<<16)|(SB[t&255]<<8)|SB[t>>>24])^(rc<<24);rc=((rc<<1)^(rc&0x80?0x1b:0))&255;}
      else if(i%nk===4)t=(SB[t>>>24]<<24)|(SB[(t>>>16)&255]<<16)|(SB[(t>>>8)&255]<<8)|SB[t&255];
      w[i]=(w[i-nk]^t)>>>0;}
    return w;}
  function encBlock(w,a,b,c,d,out){ // in/out as four big-endian words
    var k=0,t0,t1,t2,t3,r;a^=w[0];b^=w[1];c^=w[2];d^=w[3];k=4;
    for(r=1;r<14;r++){t0=T0[a>>>24]^T1[(b>>>16)&255]^T2[(c>>>8)&255]^T3[d&255]^w[k];t1=T0[b>>>24]^T1[(c>>>16)&255]^T2[(d>>>8)&255]^T3[a&255]^w[k+1];
      t2=T0[c>>>24]^T1[(d>>>16)&255]^T2[(a>>>8)&255]^T3[b&255]^w[k+2];t3=T0[d>>>24]^T1[(a>>>16)&255]^T2[(b>>>8)&255]^T3[c&255]^w[k+3];a=t0;b=t1;c=t2;d=t3;k+=4;}
    out[0]=((SB[a>>>24]<<24)|(SB[(b>>>16)&255]<<16)|(SB[(c>>>8)&255]<<8)|SB[d&255])^w[k];out[1]=((SB[b>>>24]<<24)|(SB[(c>>>16)&255]<<16)|(SB[(d>>>8)&255]<<8)|SB[a&255])^w[k+1];
    out[2]=((SB[c>>>24]<<24)|(SB[(d>>>16)&255]<<16)|(SB[(a>>>8)&255]<<8)|SB[b&255])^w[k+2];out[3]=((SB[d>>>24]<<24)|(SB[(a>>>16)&255]<<16)|(SB[(b>>>8)&255]<<8)|SB[c&255])^w[k+3];}
  /* ---- GCM ---- */
  function gmul(x,h,out){ // GF(2^128) multiply, four 32-bit big-endian words each
    var z0=0,z1=0,z2=0,z3=0,v0=h[0],v1=h[1],v2=h[2],v3=h[3],i,wd,lsb;
    for(i=0;i<128;i++){wd=x[i>>>5];if((wd>>>(31-(i&31)))&1){z0^=v0;z1^=v1;z2^=v2;z3^=v3;}
      lsb=v3&1;v3=(v3>>>1)|(v2<<31);v2=(v2>>>1)|(v1<<31);v1=(v1>>>1)|(v0<<31);v0=v0>>>1;if(lsb)v0^=0xe1000000;}
    out[0]=z0>>>0;out[1]=z1>>>0;out[2]=z2>>>0;out[3]=z3>>>0;}
  function rd(b,o){return ((b[o]<<24)|(b[o+1]<<16)|(b[o+2]<<8)|b[o+3])>>>0;}
  function ghashUpdate(y,h,data,tmp){for(var o=0;o<data.length;o+=16){var blk=new Uint8Array(16);blk.set(data.subarray(o,o+16));
      y[0]^=rd(blk,0);y[1]^=rd(blk,4);y[2]^=rd(blk,8);y[3]^=rd(blk,12);gmul(y,h,tmp);y[0]=tmp[0];y[1]=tmp[1];y[2]=tmp[2];y[3]=tmp[3];}}
  function gcm(keyBytes,iv,aad,input,decrypt){
    if(iv.length!==12)throw new Error("Only 12-byte IVs are supported");
    var w=expand(keyBytes),h=new Uint32Array(4),tmp=new Uint32Array(4),ek=new Uint32Array(4);encBlock(w,0,0,0,0,h);
    var j0=[rd(iv,0),rd(iv,4),rd(iv,8),1],ctLen=decrypt?input.length-16:input.length;if(ctLen<0)throw opErr();
    var ct=decrypt?input.subarray(0,ctLen):null,out=new Uint8Array(ctLen),ctr=j0[3],o,i;
    for(o=0;o<ctLen;o+=16){ctr=(ctr+1)>>>0;encBlock(w,j0[0],j0[1],j0[2],ctr,ek);
      for(i=0;i<16&&o+i<ctLen;i++)out[o+i]=input[o+i]^((ek[i>>>2]>>>(24-8*(i&3)))&255);}
    var c=decrypt?ct:out,y=new Uint32Array(4);ghashUpdate(y,h,aad,tmp);ghashUpdate(y,h,c,tmp);
    var lb=new Uint8Array(16),al=aad.length*8,cl=ctLen*8;
    lb[3]=Math.floor(al/0x100000000)&255;lb[4]=(al>>>24)&255;lb[5]=(al>>>16)&255;lb[6]=(al>>>8)&255;lb[7]=al&255;
    lb[11]=Math.floor(cl/0x100000000)&255;lb[12]=(cl>>>24)&255;lb[13]=(cl>>>16)&255;lb[14]=(cl>>>8)&255;lb[15]=cl&255;ghashUpdate(y,h,lb,tmp);
    encBlock(w,j0[0],j0[1],j0[2],j0[3],ek);var tag=new Uint8Array(16);for(i=0;i<16;i++)tag[i]=(((y[i>>>2]^ek[i>>>2])>>>(24-8*(i&3)))&255);
    if(decrypt){var given=input.subarray(ctLen),diff=0;for(i=0;i<16;i++)diff|=given[i]^tag[i];if(diff)throw opErr();return out;}
    var res=new Uint8Array(ctLen+16);res.set(out);res.set(tag,ctLen);return res;}
  function opErr(){var e=new Error("The operation failed for an operation-specific reason");e.name="OperationError";return e;}
  function u8(x){if(x instanceof Uint8Array)return x;if(x instanceof ArrayBuffer)return new Uint8Array(x);if(ArrayBuffer.isView(x))return new Uint8Array(x.buffer,x.byteOffset,x.byteLength);throw new TypeError("Expected bytes");}
  function ab(b){return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);}
  function later(fn){return new Promise(function(res,rej){setTimeout(function(){try{res(fn());}catch(e){rej(e);}},0);});}
  var soft={
    importKey:function(fmt,data,alg){return later(function(){var name=typeof alg==="string"?alg:alg.name;return {soft:1,type:"secret",algorithm:{name:name},raw:new Uint8Array(u8(data))};});},
    deriveKey:function(p,base,alg){return later(function(){return {soft:1,type:"secret",algorithm:{name:alg.name,length:alg.length},raw:pbkdf2(base.raw,u8(p.salt),p.iterations,(alg.length||256)/8)};});},
    generateKey:function(alg){return later(function(){var r=new Uint8Array((alg.length||256)/8);window.crypto.getRandomValues(r);return {soft:1,type:"secret",algorithm:{name:alg.name,length:alg.length},raw:r};});},
    digest:function(alg,data){return later(function(){return ab(wordsToBytes(sha256(u8(data))));});},
    exportKey:function(fmt,key){return later(function(){return ab(new Uint8Array(key.raw));});},
    encrypt:function(p,key,data){return later(function(){return ab(gcm(key.raw,u8(p.iv),p.additionalData?u8(p.additionalData):new Uint8Array(0),u8(data),false));});},
    decrypt:function(p,key,data){return later(function(){return ab(gcm(key.raw,u8(p.iv),p.additionalData?u8(p.additionalData):new Uint8Array(0),u8(data),true));});}
  };
  window.TakweenSoftSubtle=soft;
  if(!window.crypto.subtle){try{Object.defineProperty(window.crypto,"subtle",{value:soft,configurable:true});}catch(e){}
    if(!window.crypto.subtle){try{Object.defineProperty(Object.getPrototypeOf(window.crypto),"subtle",{get:function(){return soft;},configurable:true});}catch(e){}}
    window.__takweenSoftCrypto=window.crypto.subtle===soft;}
})();

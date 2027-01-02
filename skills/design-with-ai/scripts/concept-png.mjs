// Shared bounded PNG decoder; checks actual pixels, not renderer authenticity.
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
const MAX_PIXELS=16*1024*1024;
const demand=(ok,message)=>{if(!ok)throw new Error(message);};
const crcTable = Uint32Array.from({length:256},(_,i)=>{
  let c=i;
  for(let n=0;n<8;n++) c=(c>>>1)^((c&1)?0xedb88320:0);
  return c>>>0;
});
function crc32(bytes) {
  let c=0xffffffff;
  for(const byte of bytes) c=(c>>>8)^crcTable[(c^byte)&255];
  return (c^0xffffffff)>>>0;
}

// Bounded, dependency-free PNG profile used by browser/native adapters.
// Unsupported PNG encoding is explicitly unverified, not silently accepted.
export function pngDimensions(bytes, visitRow = null) {
  demand(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])), 'invalid PNG signature');
  let offset=8, width=0, height=0, channels=0, ended=false, dataEnded=false;
  const data=[];
  while(offset+12<=bytes.length) {
    const length=bytes.readUInt32BE(offset), end=offset+12+length;
    demand(end<=bytes.length, 'truncated PNG chunk');
    const type=bytes.toString('ascii',offset+4,offset+8), body=bytes.subarray(offset+8,end-4);
    demand(/^[A-Za-z]{4}$/.test(type) && crc32(bytes.subarray(offset+4,end-4))===bytes.readUInt32BE(end-4), 'invalid PNG chunk or CRC');
    if(offset===8) demand(type==='IHDR', 'PNG header missing');
    if(type==='IHDR') {
      demand(offset===8 && length===13, 'invalid PNG header');
      width=body.readUInt32BE(0); height=body.readUInt32BE(4);
      channels=body[9]===2?3:body[9]===6?4:0;
      demand(width>0 && height>0 && width*height<=MAX_PIXELS && channels>0 && body[8]===8 && body[10]===0 && body[11]===0 && body[12]===0, 'unsupported PNG dimensions or encoding');
    } else if(type==='IDAT') {
      demand(!dataEnded, 'nonconsecutive PNG data');
      data.push(body);
    } else if(type==='IEND') {
      demand(length===0 && end===bytes.length && data.length>0, 'invalid PNG end');
      ended=true; break;
    } else {
      demand(type[0]===type[0].toLowerCase() || type==='PLTE', 'unsupported PNG critical chunk');
      if(data.length) dataEnded=true;
    }
    offset=end;
  }
  demand(ended, 'truncated PNG or missing end');
  const stride=width*channels+1;
  const decoded=inflateSync(Buffer.concat(data),{maxOutputLength:stride*height});
  demand(decoded.length===stride*height, 'incomplete PNG pixel data');
  // Hash decoded pixels as well as file bytes. Re-encoding a placeholder
  // with different compression or ancillary chunks is not a new screenshot.
  const pixelHash=createHash('sha256');
  pixelHash.update(width+':'+height+':'+channels+':');
  let prior=Buffer.alloc(stride-1), row=Buffer.alloc(stride-1);
  for(let y=0;y<height;y++) {
    const start=y*stride, filter=decoded[start];
    demand(filter<=4,'invalid PNG scanline filter');
    for(let x=0;x<row.length;x++) {
      const left=x>=channels?row[x-channels]:0, up=prior[x], upperLeft=x>=channels?prior[x-channels]:0;
      let predictor=0;
      if(filter===1) predictor=left;
      if(filter===2) predictor=up;
      if(filter===3) predictor=(left+up)>>>1;
      if(filter===4) {
        const p=left+up-upperLeft, a=Math.abs(p-left), b=Math.abs(p-up), c=Math.abs(p-upperLeft);
        predictor=a<=b && a<=c?left:b<=c?up:upperLeft;
      }
      row[x]=(decoded[start+1+x]+predictor)&255;
    }
    pixelHash.update(row);
    visitRow?.(row, y, channels);
    [prior,row]=[row,prior];
  }
  return {width,height,pixelSha256:pixelHash.digest('hex')};
}


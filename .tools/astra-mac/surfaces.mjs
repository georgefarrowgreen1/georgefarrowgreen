// Generate one seamless 2048 x 2048 RGBA8 tile for the WebGL2 materials.
import {noise} from "../../fitness/alpine-land.js";
import {writeFile} from "node:fs/promises";
const n=2048,out=new Uint8ClampedArray(n*n*4);
let seed=37;
for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const k=(y*n+x)*4;
  let value=0;
  for(let period=8,g=.49;period<=1024;period*=2,g*=.53)
    value+=g*noise(x*period/n,y*period/n,period);
  out[k]=value*255;
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  out[k+1]=seed>>>24;
}
for(let i=0;i<n*n;i++){
  const x=i%n,y=Math.floor(i/n),k=4*i;
  out[k+2]=128+(out[(i-x+(x+2)%n)*4]-out[(i-x+(x+n-2)%n)*4])*7;
  out[k+3]=128+(out[(((y+2)%n)*n+x)*4]-out[(((y+n-2)%n)*n+x)*4])*7;
}
await writeFile(process.argv[2],out);

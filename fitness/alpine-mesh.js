// Astra mesh builder. Vector helpers and the vertex buffer every model is assembled into.
import {TAU,PI} from "./alpine-course.js";

const {sin,cos,sqrt,abs,floor,hypot,min,max,exp}=Math;
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const mul=(a,f)=>[a[0]*f,a[1]*f,a[2]*f];
export const unit=a=>mul(a,1/(hypot(...a)||1));
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const UP=[0,1,0],WHITE=[1,1,1];
export class Mesh {
  data=[];
  constructor(indexed=false,low=false){
    this.low=low;
    if(indexed)this.index=[];
  }
  vertex(p,n,c,u=0,v=0,k=0){
    if(this.index && !this.gridCount)this.index.push(this.data.length/12);
    this.pack(p,n,c,u,v,k);
  }
  // Match the four vec3 attributes in the VAO. Write a fixed stride
  // without expanding three iterators per vertex. Indexed strips and
  // rings build their own triangles, so packing never adds an index.
  pack(p,n,c,u=0,v=0,k=0){
    this.data.push(p[0],p[1],p[2],n[0],n[1],n[2],c[0],c[1],c[2],u,v,k);
  }
  quad(a,b,c,d,col,n,kind=0) {
    n=n||unit(cross(sub(b,a),sub(c,a)));
    for(const p of [a,b,c,a,c,d])this.vertex(p,n,col,0,0,kind);
  }
  shadow(center,axis,side,alpha) {
    for (const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])
      this.vertex(add(center,add(mul(axis,x),mul(side,y))),UP,[alpha,0,0],x,y,7);
  }
  // A tapered tube between two joints with per-vertex normals.
  tube(a,b,r,s,color,sides=7) {
    if(this.low)sides=min(sides,4);
    const axis=unit(sub(b,a)), u=unit(cross(axis,this.pose||abs(axis[1])>.94?[1,0,0]:UP)),v=cross(axis,u);
    let A,B,N;
    for(let j=0;j<=sides;j++){
      const t=j*TAU/sides,n=add(mul(u,cos(t)),mul(v,sin(t))),p=add(a,mul(n,r)),q=add(b,mul(n,s));
      if(this.index && !this.gridCount){
        const k=this.data.length/12;
        this.pack(p,n,color);
        this.pack(q,n,color);
        if(j)this.index.push(k-2,k-1,k+1,k-2,k+1,k);
      }else if(j){
        this.vertex(A,N,color);this.vertex(B,N,color);this.vertex(q,n,color);
        this.vertex(A,N,color);this.vertex(q,n,color);this.vertex(p,n,color);
      }
      A=p;B=q;N=n;
    }
  }
  ball(center,radii,col,sides=9){
    if(this.low)sides=min(sides,5);
    const [x,y,z]=center,[rx,ry,rz]=radii;
    const layers=max(4,floor(sides*.65));
    let prev;
    for(let j=0;j<=layers;j++){
      const a=PI*(j/layers-.5),row=[];
      for(let i=0;i<=sides;i++){
        const b=TAU*i/sides, X=cos(a)*cos(b),Y=sin(a),Z=cos(a)*sin(b);
        const vertex=[[x+X*rx,y+Y*ry,z+Z*rz],unit([X/rx,Y/ry,Z/rz]),col];
        if(this.index && !this.gridCount){
          const k=this.data.length/12,l=k-sides-1;
          this.pack(vertex[0],vertex[1],col);
          if(j && i)this.index.push(l-1,l,k,l-1,k,k-1);
          continue;
        }
        row.push(vertex);
        if(j && i)for(const v of [prev[i-1],prev[i],vertex,prev[i-1],vertex,row[i-1]])this.vertex(...v);
      }
      prev=row;
    }
  }
}

// Road index for cutting the lanes into the surface. Computed once, queried
// only when a tile enters range. No distance-to-network scan in a frame.

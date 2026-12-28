import * as THREE from 'three';
import {rng} from '../core/math.js';
import {Shape} from './shapes.js';

const tau=2*Math.PI;
const basic=()=>new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
function balloon(index) {
  const fabric=new Shape(),tone=[0xe94b26,0x15978f,0x9e3664][index%3];
  for(let n=0;n<12;n++){
    const g=new THREE.SphereGeometry(1,4,13,n*tau/12,tau/12);
    const p=g.attributes.position;
    for(let j=0;j<p.count;j++){
      const y=p.getY(j), r=6.8*(1+.24*y);
      p.setXYZ(j,p.getX(j)*r,10+y*8.7,p.getZ(j)*r);
    }
    g.computeVertexNormals();fabric.add(g,n%2?tone:0xffe5a1,{shade:.36});
  }
  fabric.tube(1.7,1.14,1.6,tone,{at:[0,2,0]});
  fabric.box(1.9,1.25,1.6,0x77432a,{at:[0,-.95,0]});
  for(const x of [-1,1])for(const z of [-1,1])fabric.bar([x*.8,-.55,z*.66],[x*1.15,1.93,z],.055,0x473023);
  return new THREE.Mesh(fabric.done(),new THREE.MeshLambertMaterial({vertexColors:true}));
}
function kite(i){
  const fabric=new Shape();
  const colors=[0xf8462b,0x00b8bc,0xffbf26,0xdc4e91];
  for(const x of [-1,1])for(const y of [-1,1]){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,.22, x*1.4,0,0, 0,y>0?1.18:-2.15,0],3));
    fabric.add(g,x*y>0?colors[i%4]:0xffedb1);
  }
  const obj=new THREE.Group();
  obj.add(new THREE.Mesh(fabric.done(),basic()));
  const tail=new THREE.BufferGeometry();
  tail.setAttribute('position',new THREE.BufferAttribute(new Float32Array(18*3),3));
  const ribbon=new THREE.Line(tail,new THREE.LineBasicMaterial({color:colors[i%4]}));
  ribbon.frustumCulled=false;obj.add(ribbon);return obj;
}

// Windborne scenery uses fixed road coordinates, recycled only after it passes the camera.
export class Life {
  constructor(group,track,theme,lite){
    this.track=track;this.theme=theme;this.t=0;this.P={};
    const rand=rng(track.seed*7+58);
    this.night=theme.night&&!theme.rain;
    this.woods=['forest','mountain'].includes(track.theme);
    this.coast=theme.sea&&!theme.night;
    this.desert=['desert','canyon'].includes(track.theme);
    this.sky=[];
    if(this.coast||this.desert){
      for(let i=0;i<(this.coast?5:3);i++){
        const mesh=this.coast?kite(i):balloon(i);
        group.add(mesh);
        this.sky.push({mesh,s:this.coast?116+i*66:213+i*124,d:this.coast?13+rand()*11:(i===1?-1:1)*(24+rand()*35),height:this.coast?12+rand()*7:25+rand()*24});
      }
    }
    if(this.night){
      const n=lite?48:92;
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6*n),3));
      g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(6*n),3));
      this.sparks=new THREE.LineSegments(g,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
      this.sparks.frustumCulled=false;group.add(this.sparks);
      this.dirs=Array.from({length:n},()=>{
        const u=rand()*2-1,a=tau*rand(),r=Math.sqrt(1-u*u);
        return new THREE.Vector3(Math.cos(a)*r,u,Math.sin(a)*r).multiplyScalar(13+rand()*14);
      });
    }
    const count=lite?64:145;
    const g=new THREE.PlaneGeometry(1,1);
    const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
    this.flakes=new THREE.InstancedMesh(g,mat,count);this.flakes.frustumCulled=false;group.add(this.flakes);
    this.dummy=new THREE.Object3D();
    const palette=this.woods?[0xbcca4f,0xd38925,0x699343,0xe2b362]:theme.snow?[0xf4fcff]:theme.rain?[0xabc9e0]:[0xff4564,0xffcd42,0x2ac1b0,0xfffadb];
    this.list=Array.from({length:count},(_,i)=>{
      this.flakes.setColorAt(i,new THREE.Color(palette[i%palette.length]));
      return {s:rand()*105,d:rand()*22-11,phase:rand()*tau,rate:1+rand()*1.6,scale:.045+rand()*.064};
    });
  }
  update(dt,s,rider){
    const t=this.t+=dt,P=this.P,K=this.track;
    for(const [i,obj] of this.sky.entries()){
      const {mesh,d,height}=obj;
      while(obj.s<s-44)obj.s+=this.coast?330:450;
      K.place(obj.s,d+Math.sin(.28*t+i)*5,P);
      mesh.position.set(P.x,P.y+height+1.6*Math.sin(t*.58+i),P.z);
      mesh.rotation.set(.08*Math.cos(t+i),-P.h+.2*Math.sin(.7*t+i),.29*Math.sin(t*1.8+i)*(this.coast?1:.1));
      if(this.coast){
        const p=mesh.children[1].geometry.attributes.position;
        for(let j=0;j<p.count;j++)p.setXYZ(j,.049*j*Math.sin(t*5-j*.52),-2.1-j*.31,.09*j);
        p.needsUpdate=true;
      }
    }
    if(this.night){
      const seq=Math.floor(t/3.18),age=t%3.18;
      if(this.seq!==seq){
        this.seq=seq;
        K.place(s+184,(seq%2?1:-1)*(18+10*Math.sin(seq)),P);
        this.sparks.position.set(P.x,P.y+32+7*Math.cos(seq),P.z);
      }
      const {position,color}=this.sparks.geometry.attributes;
      const tint=new THREE.Color([0xff8671,0x5affeb,0xffcd49,0xc188ff][seq%4]).multiplyScalar(2.6);
      this.dirs.forEach((dir,i)=>{
        for(let j=0;j<2;j++){
          const a=Math.max(0,age-j*.105),f=(1-Math.exp(-a*1.25))*.82;
          position.setXYZ(2*i+j,dir.x*f,dir.y*f-3.15*a*a,dir.z*f);
          const light=Math.max(0,1-age*.43)*(j ? .12:1);
          color.setXYZ(2*i+j,tint.r*light,tint.g*light,tint.b*light);
        }
      });
      position.needsUpdate=color.needsUpdate=true;
    }
    const m=this.dummy,wet=this.theme.rain;
    let n=0;
    for(const f of this.list){
      while(f.s<s-8)f.s+=105;
      const phase=t*f.rate+f.phase;
      let d=f.d,y=8-(phase%8),size=f.scale;
      if(wet){
        if(rider.v<6||rider.air>0)continue;
        const a=phase%.76;
        d=rider.d+Math.sign(f.d)*(.1+a*.9);
        y=.03+Math.sin(a*4.13)*.26;
        K.place(s-.68-a*3,d,P);size*=.27;
      }else{
        const gate=K.start+175+640*Math.round((f.s-K.start-175)/640);
        const gap=Math.min(Math.abs(f.s-gate),Math.abs(f.s-K.finish),Math.abs(f.s-K.start));
        if(!this.woods&&!this.theme.snow&&gap>14)continue;
        if(!this.woods&&!this.theme.snow) d=Math.sign(d)*(3.4+Math.abs(d)*.5);
        d+=1.7*Math.sin(phase*.66);K.place(f.s,d,P);
        if(this.theme.snow)size*=.45;
      }
      m.position.set(P.x,P.y+y,P.z);
      m.rotation.set(phase*1.8,phase*2.71,phase*.95);m.scale.set(size,size*.47,1);
      m.updateMatrix();this.flakes.setMatrixAt(n++,m.matrix);
    }
    this.flakes.count=n;this.flakes.instanceMatrix.needsUpdate=true;
  }
}

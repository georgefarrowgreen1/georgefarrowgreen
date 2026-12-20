// Reference check of a keyless World patch, step for step the same as
// Sources/Astra/Sigstore.swift. The workflow runs it on the bundle cosign
// just made, before anything is published, so a patch the app would refuse
// never reaches the feed. It reads the same trust material the Swift file is
// generated from (sigstore/trusted_root.json, see trust.mjs).
import {createHash,createPublicKey,verify as verifySignature} from "node:crypto";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";

export const astraWorld={
  san:"https://github.com/georgefarrowgreen1/georgefarrowgreen/.github/workflows/astra-world.yml@refs/heads/main",
  issuer:"https://token.actions.githubusercontent.com",
  repository:"https://github.com/georgefarrowgreen1/georgefarrowgreen",
  ref:"refs/heads/main"
};
const OID={
  ecdsaSHA256:"1.2.840.10045.4.3.2",ecdsaSHA384:"1.2.840.10045.4.3.3",
  keyUsage:"2.5.29.15",san:"2.5.29.17",basic:"2.5.29.19",eku:"2.5.29.37",codeSigning:"1.3.6.1.5.5.7.3.3",
  issuerV1:"1.3.6.1.4.1.57264.1.1",issuerV2:"1.3.6.1.4.1.57264.1.8",
  repository:"1.3.6.1.4.1.57264.1.12",ref:"1.3.6.1.4.1.57264.1.14"
};
// Extensions a verifier understands. Any other critical extension is refused.
const known=new Set([OID.keyUsage,OID.san,OID.basic,OID.eku,"2.5.29.14","2.5.29.35"]);
export class Refusal extends Error{constructor(step){super(step);this.step=step;}}
const fail=step=>{throw new Refusal(step);};
const ensure=(ok,step)=>{if(!ok)fail(step);};

// Minimal DER: one element at a time, definite lengths only.
function element(buf,at,step="certificate"){
  ensure(at+2<=buf.length,step);
  const tag=buf[at];let len=buf[at+1],head=2;
  if(len&0x80){
    const n=len&0x7f;ensure(n>=1&&n<=3&&at+2+n<=buf.length,step);
    len=0;for(let i=0;i<n;i++)len=len*256+buf[at+2+i];head+=n;
  }
  const start=at+head,end=start+len;ensure(end<=buf.length,step);
  return {tag,at,start,end,raw:buf.subarray(at,end),body:buf.subarray(start,end)};
}
// Parse children inside a body buffer (offsets relative to that buffer).
function list(body,step="certificate"){const out=[];for(let at=0;at<body.length;){const c=element(body,at,step);out.push(c);at=c.end;}return out;}
function oid(body){
  const parts=[Math.floor(body[0]/40),body[0]%40];let v=0;
  for(const b of body.subarray(1)){v=v*128+(b&0x7f);if(!(b&0x80)){parts.push(v);v=0;}}
  return parts.join(".");
}
function time(node){
  const s=node.body.toString("latin1");
  const m=node.tag===0x17?s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/):s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/);
  ensure(m&&(node.tag===0x17||node.tag===0x18),"certificate");
  let year=Number(m[1]);if(node.tag===0x17)year+=year<50?2000:1900;
  return Date.UTC(year,m[2]-1,m[3],m[4],m[5],m[6])/1000;
}
export function certificate(der){
  const top=element(der,0);ensure(top.tag===0x30&&top.end===der.length,"certificate");
  const [tbs,alg,sig]=list(top.body);ensure(tbs?.tag===0x30&&alg?.tag===0x30&&sig?.tag===0x03&&sig.body[0]===0,"certificate");
  let fields=list(tbs.body);
  if(fields[0].tag===0xa0)fields=fields.slice(1);
  const [,inner,issuer,validity,subject,spki,...rest]=fields;
  ensure(inner?.raw.equals(alg.raw)&&spki?.tag===0x30,"certificate");
  const [from,until]=list(validity.body);
  const extensions=new Map();
  for(const field of rest)if(field.tag===0xa3){
    const [seq]=list(field.body);
    for(const ext of list(seq.body)){
      const parts=list(ext.body);
      const id=oid(parts[0].body);
      const critical=parts.length===3&&parts[1].tag===0x01&&parts[1].body[0]!==0;
      const value=parts[parts.length-1];ensure(value.tag===0x04&&!extensions.has(id),"certificate");
      extensions.set(id,{critical,value:value.body});
    }
  }
  return {der,tbs:tbs.raw,algorithm:oid(list(alg.body)[0].body),signature:sig.body.subarray(1),
    issuer:issuer.raw,subject:subject.raw,notBefore:time(from),notAfter:time(until),spki:spki.raw,extensions};
}
function signedBy(child,parent){
  const hash=child.algorithm===OID.ecdsaSHA256?"sha256":child.algorithm===OID.ecdsaSHA384?"sha384":fail("chain");
  ensure(child.issuer.equals(parent.subject),"chain");
  const key=createPublicKey({key:parent.spki,format:"der",type:"spki"});
  ensure(verifySignature(hash,child.tbs,{key,dsaEncoding:"der"},child.signature),"chain");
}
const within=(t,a,b)=>t>=a&&t<=b;
const seconds=s=>s?Date.parse(s)/1000:Infinity;
export function trustFrom(root){
  return {
    authorities:root.certificateAuthorities.filter(ca=>ca.certChain.certificates.length>=2).map(ca=>({
      chain:ca.certChain.certificates.map(c=>Buffer.from(c.rawBytes,"base64")),
      start:seconds(ca.validFor.start),end:seconds(ca.validFor.end)})),
    logs:root.tlogs.filter(t=>t.publicKey.keyDetails==="PKIX_ECDSA_P256_SHA_256").map(t=>({
      key:Buffer.from(t.publicKey.rawBytes,"base64"),id:Buffer.from(t.logId.keyId,"base64"),
      start:seconds(t.publicKey.validFor.start),end:seconds(t.publicKey.validFor.end)}))
  };
}
const p256=(spki,message,signature)=>verifySignature("sha256",message,{key:createPublicKey({key:spki,format:"der",type:"spki"}),dsaEncoding:"der"},signature);
const sha256=(...parts)=>{const h=createHash("sha256");for(const p of parts)h.update(p);return h.digest();};
const b64=s=>{ensure(typeof s==="string"&&/^[A-Za-z0-9+/]*={0,2}$/.test(s)&&s.length%4===0,"format");return Buffer.from(s,"base64");};
const int=v=>{const s=String(v);ensure(/^[0-9]{1,18}$/.test(s),"format");return Number(s);};

// RFC 9162 section 2.1.3.2.
export function inclusion(index,size,leaf,path,root){
  ensure(index<size,"proof");
  let fn=BigInt(index),sn=BigInt(size-1),r=leaf;
  for(const p of path){
    ensure(sn!==0n&&p.length===32,"proof");
    if((fn&1n)===1n||fn===sn){
      r=sha256(Buffer.from([1]),p,r);
      if((fn&1n)===0n)while((fn&1n)===0n&&fn!==0n){fn>>=1n;sn>>=1n;}
    }else r=sha256(Buffer.from([1]),r,p);
    fn>>=1n;sn>>=1n;
  }
  ensure(sn===0n&&r.equals(root),"proof");
}
function checkpoint(envelope,log,size,root){
  const split=envelope.indexOf("\n\n");ensure(split>0,"checkpoint");
  const note=envelope.slice(0,split+1),lines=note.slice(0,-1).split("\n");
  ensure(lines.length>=3&&lines[0].length>0&&lines[1]===String(size)&&lines[2]===root.toString("base64"),"checkpoint");
  const sigs=envelope.slice(split+2).split("\n").filter(Boolean);
  const good=sigs.some(line=>{
    const m=line.match(/^\u2014 (\S+) ([A-Za-z0-9+/]+={0,2})$/);if(!m)return false;
    const raw=Buffer.from(m[2],"base64");
    return raw.length>4&&raw.subarray(0,4).equals(log.id.subarray(0,4))&&p256(log.key,Buffer.from(note),raw.subarray(4));
  });
  ensure(good,"checkpoint");
}
const pemDer=pem=>{
  const m=pem.match(/^-----BEGIN CERTIFICATE-----\n([A-Za-z0-9+/=\n]+)-----END CERTIFICATE-----\n?$/);
  ensure(m,"entry");return Buffer.from(m[1].replace(/\n/g,""),"base64");
};

// Every check must pass, in this order. Returns nothing: it throws Refusal
// naming the first step that failed.
export function verify(message,bundle,{identity=astraWorld,trust,now=Date.now()/1000}){
  ensure(/^application\/vnd\.dev\.sigstore\.bundle(\+json;version=0\.3|\.v0\.3\+json)$/.test(bundle?.mediaType),"format");
  const material=bundle.verificationMaterial,signed=bundle.messageSignature;
  ensure(material?.certificate&&signed&&!bundle.dsseEnvelope,"format");
  const leaf=certificate(b64(material.certificate.rawBytes));
  const signature=b64(signed.signature),digest=sha256(message);
  // 1. The message: its digest and the leaf key's ECDSA P-256 signature.
  if(signed.messageDigest){
    ensure(signed.messageDigest.algorithm==="SHA2_256"&&b64(signed.messageDigest.digest).equals(digest),"digest");
  }
  ensure(leaf.spki.length===91&&leaf.spki.subarray(0,26).equals(Buffer.from("3059301306072a8648ce3d020106082a8648ce3d030107034200","hex")),"certificate");
  ensure(p256(leaf.spki,message,signature),"signature");
  // 2. The transparency log entry, its signed promise and inclusion proof.
  ensure(material.tlogEntries?.length===1,"log");
  const entry=material.tlogEntries[0];
  const log=trust.logs.find(l=>l.id.equals(b64(entry.logId?.keyId)));ensure(log,"log");
  ensure(entry.kindVersion?.kind==="hashedrekord"&&entry.kindVersion?.version==="0.0.1","entry");
  const body=b64(entry.canonicalizedBody),integrated=int(entry.integratedTime),index=int(entry.logIndex);
  ensure(entry.inclusionPromise,"promise");
  const promise=JSON.stringify({body:body.toString("base64"),integratedTime:integrated,logID:log.id.toString("hex"),logIndex:index});
  ensure(p256(log.key,Buffer.from(promise),b64(entry.inclusionPromise.signedEntryTimestamp)),"promise");
  const proof=entry.inclusionProof;ensure(proof?.checkpoint,"proof");
  const root=b64(proof.rootHash),size=int(proof.treeSize);
  inclusion(int(proof.logIndex),size,sha256(Buffer.from([0]),body),(proof.hashes||[]).map(b64),root);
  checkpoint(proof.checkpoint.envelope,log,size,root);
  let record;try{record=JSON.parse(body.toString("utf8"));}catch{fail("entry");}
  const spec=record?.spec;
  ensure(record?.apiVersion==="0.0.1"&&record.kind==="hashedrekord"&&spec?.data?.hash?.algorithm==="sha256"&&
    spec.data.hash.value===digest.toString("hex")&&b64(spec.signature?.content).equals(signature)&&
    pemDer(b64(spec.signature?.publicKey?.content).toString("utf8")).equals(leaf.der),"entry");
  // 3. Time: the log saw the signature while the short-lived cert was valid.
  ensure(integrated<=now+60&&within(integrated,log.start,log.end)&&within(integrated,leaf.notBefore,leaf.notAfter),"time");
  // 4. The certificate chains to an embedded Fulcio CA at that time.
  const ca=trust.authorities.find(a=>{
    if(!within(integrated,a.start,a.end))return false;
    const [intermediate,...above]=a.chain.map(certificate);
    try{signedBy(leaf,intermediate);}catch{return false;}
    let child=intermediate;
    for(const parent of above){
      if(!within(integrated,child.notBefore,child.notAfter))return false;
      try{signedBy(child,parent);}catch{return false;}
      child=parent;
    }
    return within(integrated,child.notBefore,child.notAfter);
  });
  ensure(ca,"chain");
  // 5. What the certificate allows and who it names.
  for(const [id,ext] of leaf.extensions)ensure(!ext.critical||known.has(id),"certificate");
  const usage=leaf.extensions.get(OID.keyUsage);
  ensure(usage,"certificate");
  const bits=element(usage.value,0);ensure(bits.tag===0x03&&bits.body.length>=2&&(bits.body[1]&0x80),"certificate");
  const basic=leaf.extensions.get(OID.basic);
  if(basic){const seq=list(element(basic.value,0).body);ensure(!seq.length||seq[0].tag!==0x01||seq[0].body[0]===0,"certificate");}
  const eku=leaf.extensions.get(OID.eku);
  ensure(eku&&list(element(eku.value,0).body).some(n=>n.tag===0x06&&oid(n.body)===OID.codeSigning),"certificate");
  const san=leaf.extensions.get(OID.san);ensure(san,"identity");
  const names=list(element(san.value,0).body,"identity");
  ensure(names.length===1&&names[0].tag===0x86&&names[0].body.toString("latin1")===identity.san,"identity");
  const v1=leaf.extensions.get(OID.issuerV1),v2=leaf.extensions.get(OID.issuerV2);
  const utf8=ext=>{const n=element(ext.value,0,"identity");ensure(n.tag===0x0c,"identity");return n.body.toString("utf8");};
  ensure((v1||v2)&&(!v1||v1.value.toString("utf8")===identity.issuer)&&(!v2||utf8(v2)===identity.issuer),"identity");
  for(const [key,id] of [["repository",OID.repository],["ref",OID.ref]])
    if(identity[key]!=null){const ext=leaf.extensions.get(id);ensure(ext&&utf8(ext)===identity[key],"identity");}
}

export async function production(){
  return trustFrom(JSON.parse(await readFile(new URL("sigstore/trusted_root.json",import.meta.url),"utf8")));
}
// world.json is {payload, bundle}: the manifest bytes and their Sigstore bundle.
export async function verifyWorld(raw,options={}){
  const envelope=JSON.parse(raw);
  const payload=b64(envelope.payload);
  verify(payload,envelope.bundle,{trust:await production(),...options});
  return JSON.parse(payload.toString("utf8"));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [file]=process.argv.slice(2);
  if(!file)throw Error("Usage: sigstore.mjs world.json");
  const manifest=await verifyWorld(await readFile(file,"utf8"));
  console.log("Verified World "+manifest.version+", build "+manifest.build+", signed by "+astraWorld.san);
}

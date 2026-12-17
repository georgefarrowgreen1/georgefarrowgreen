// A licence creates a separate Astra rider. Keep the session in this page,
// never in an InFlite cookie, address, saved ride or browser storage.
import {h} from "./ui.js";

async function request(data,signal){
  const ctrl=new AbortController(),abort=()=>ctrl.abort();
  if(signal?.aborted)abort();
  signal?.addEventListener("abort",abort,{once:true});
  const timer=setTimeout(abort,15000);
  try{
    const response=await fetch("/api/fitness/astra-licence",{
      method:"POST",headers:{"Content-Type":"application/json"},credentials:"omit",
      cache:"no-store",redirect:"error",signal:ctrl.signal,body:JSON.stringify(data)
    });
    const body=await response.json().catch(()=>null);
    if(!response.ok||!body)throw Object.assign(Error("Couldn’t verify your Astra account."),{status:response.status,body});
    return body;
  }finally{
    clearTimeout(timer);
    signal?.removeEventListener("abort",abort);
  }
}

function session({id,handle,token}){
  if(!/^astra-[0-9a-f]{32}$/.test(id)||!/^[a-z0-9_]{3,24}$/.test(handle)||!/^[0-9a-f]{64}$/.test(token))
    throw Error("Invalid Astra session.");
  return {
    id,handle,
    async verify(){
      const account=await request({action:"me",token});
      return account.id===id&&account.handle===handle;
    },
    setup:(value,signal)=>request({action:"setup",owner:id,token,value},signal),
    logout(){
      const sent=request({action:"logout",token});
      token=null;
      return sent;
    }
  };
}

function message(signup,status){
  if(status===429)return "Too many attempts. Wait a few minutes and try again.";
  if(signup&&status===409)return "This username or licence is unavailable. If you already created your account, sign in.";
  if([400,401,403].includes(status))return signup?"Check your details and single-use key. If you already created your account, sign in.":"Check your username and password, or ask your admin to check your licence.";
  return signup?"Couldn’t confirm your account. Try signing in before using another key.":"Couldn’t reach Astra. Check your connection and try again.";
}

export function astraLogin(signup){
  return new Promise(resolve=>{
    const title=h("h2",{id:"astra-licence-title"},signup?"Create Astra account":"Sign in to Astra");
    const text=h("p",{id:"astra-licence-info"},signup?
      "Use a key from your admin to ride on web and Mac. If you use InFlite, sign in with it instead.":
      "Use your Astra username and password. You only need a key when you create your account.");
    const status=h("p.ax-error",{role:"alert",hidden:true});
    const handle=h("input",{type:"text",autocomplete:"username",autocapitalize:"none",spellcheck:"false",
      autocorrect:"off",placeholder:"Astra username",maxlength:24,required:true});
    const password=h("input",{type:"password",autocomplete:signup?"new-password":"current-password",
      placeholder:signup?"12 characters or more":"Password",maxlength:128,required:true});
    const key=h("input",{type:"password",autocomplete:"off",spellcheck:"false",autocorrect:"off",
      placeholder:"ASTRA-…",maxlength:96,required:true});
    const primary=h("button.ax-activate",{type:"submit"},signup?"Create account":"Sign in");
    const back=h("button",{type:"button",onclick:()=>close()},"Cancel");
    const form=h("form",{method:"post"},
      h("label",{},"Astra username",handle),signup&&h("small",{},"3–24 letters, numbers or underscores"),
      h("label",{},"Password",password),signup&&h("label",{},"Licence key",key),
      status,h("div.ax-actions",{},back,primary));
    const dialog=h("dialog.ax-licence",{"aria-labelledby":title.id,"aria-describedby":text.id},
      h("img",{src:"/astra.svg",alt:"",width:56,height:56}),title,text,form);
    const scope=new AbortController();
    function close(rider){
      scope.abort();
      handle.value=password.value=key.value="";
      dialog.close();dialog.remove();
      resolve(rider);
    }
    function fail(text,input){
      status.textContent=text;status.hidden=false;
      input.focus();
    }
    dialog.oncancel=e=>{e.preventDefault();close();};
    window.addEventListener("pagehide",()=>close(),{signal:scope.signal});
    form.onsubmit=async e=>{
      e.preventDefault();
      if(primary.disabled)return;
      const name=handle.value.trim().toLowerCase();
      if(!/^[a-z0-9_]{3,24}$/.test(name))return fail("Use 3–24 letters, numbers or underscores.",handle);
      if(password.value.length<12)return fail("Use at least 12 characters for your password.",password);
      if(signup&&!key.value.trim())return fail("Enter the licence key from your admin.",key);
      status.hidden=true;
      primary.disabled=handle.readOnly=password.readOnly=key.readOnly=true;
      primary.textContent=signup?"Creating…":"Signing in…";
      try{
        const result=await request({action:signup?"signup":"signin",handle:name,password:password.value,
          ...(signup&&{key:key.value.trim()})},scope.signal);
        if(!scope.signal.aborted)close(session(result));
      }catch(error){
        if(scope.signal.aborted)return;
        primary.disabled=handle.readOnly=password.readOnly=key.readOnly=false;
        primary.textContent=signup?"Create account":"Sign in";
        fail(message(signup,error.status),signup?(error.status===409?handle:key):password);
      }
    };
    document.body.append(dialog);dialog.showModal();handle.focus();
  });
}

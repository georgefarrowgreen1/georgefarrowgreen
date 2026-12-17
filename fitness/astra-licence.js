// A licence creates a separate Astra rider. Keep the session in this page,
// never in an InFlite cookie, address, saved ride or browser storage.
import {h,icon,svg} from "./ui.js";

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

const eye=visible=>svg(`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M2 12C7 2 17 2 22 12c-5 10-15 10-20 0Z"/><circle cx="12" cy="12" r="3"/>
  ${visible?'<path d="M3 3l18 18"/>':""}</svg>`);

export function astraLogin(signup){
  return new Promise(resolve=>{
    const scope=new AbortController();
    const closeButton=h("button.ax-dismiss",{type:"button","aria-label":"Cancel",onclick:()=>close()},icon("x",20));
    const title=h("h2"),text=h("p",{id:"astra-licence-info"});
    const status=h("p.ax-error",{id:"ax-error",role:"alert",hidden:true});
    const handle=h("input",{id:"ax-handle",type:"text",autocomplete:"username",autocapitalize:"none",spellcheck:"false",
      autocorrect:"off",maxlength:24,required:true,enterkeyhint:"next"});
    const password=h("input",{id:"ax-password",type:"password",maxlength:128,required:true});
    const key=h("input",{id:"ax-key",type:"password",autocomplete:"off",spellcheck:"false",autocorrect:"off",
      placeholder:"ASTRA-…",maxlength:96,required:true,enterkeyhint:"done"});
    const reveal=h("button.ax-reveal",{type:"button","aria-controls":password.id,onclick:()=>visible(password.type==="password")});
    const helper=h("small",{id:"ax-format"},"3–24 letters, numbers or underscores");
    const field=(label,input,...after)=>h("div.ax-field",{},h("label",{for:input.id},label),h("div.ax-control",{},input,after));
    const keyField=field("Licence key",key);
    const primary=h("button.ax-submit",{type:"submit"});
    const alternate=h("button.ax-switch",{type:"button",onclick:()=>display(!signup)});
    const form=h("form",{method:"post",novalidate:true},field("Astra username",handle),helper,field("Password",password,reveal),
      keyField,status,primary,alternate);
    const dialog=h("dialog.ax-licence",{"aria-describedby":text.id},
      h("div.ax-heading",{},h("img",{src:"/astra.svg",alt:"",width:46,height:46}),"Astra",closeButton),title,text,form);
    function visible(show){
      password.type=show?"text":"password";
      reveal.setAttribute("aria-label",show?"Hide password":"Show password");
      reveal.replaceChildren(eye(show));
    }
    function close(rider){
      scope.abort();
      handle.value=password.value=key.value="";
      dialog.close();dialog.remove();
      resolve(rider);
    }
    function clear(){
      status.hidden=true;status.textContent="";
      for(const input of [handle,password,key])input.removeAttribute("aria-invalid");
    }
    function display(create){
      signup=create;
      clear();visible(false);
      password.value=key.value="";
      password.autocomplete=signup?"new-password":"current-password";
      password.placeholder=signup?"At least 12 characters":"Enter your password";
      password.enterKeyHint=signup?"next":"go";
      handle.placeholder=signup?"Choose a username":"Enter your username";
      key.disabled=keyField.hidden=helper.hidden=!signup;
      if(signup)handle.setAttribute("aria-describedby",helper.id);
      else handle.removeAttribute("aria-describedby");
      dialog.setAttribute("aria-label",signup?"Create Astra account":"Sign in to Astra");
      title.textContent=signup?"Create account":"Welcome back";
      text.textContent=signup?"Use your licence key once. Then sign in with the same details on web and Mac.":"Sign in with your Astra account. You won’t need your licence key.";
      primary.textContent=signup?"Create account":"Sign in";
      alternate.textContent=signup?"Sign in to Astra":"Create Astra account";
      if(dialog.open){dialog.scrollTop=0;handle.focus();}
    }
    function fail(text,input){
      status.textContent=text;status.hidden=false;
      input.setAttribute("aria-invalid","true");
      input.focus();
      status.scrollIntoView({block:"nearest"});
    }
    dialog.oncancel=e=>{e.preventDefault();close();};
    window.addEventListener("pagehide",()=>close(),{signal:scope.signal});
    form.oninput=clear;
    form.onsubmit=async e=>{
      e.preventDefault();
      if(primary.disabled)return;
      clear();
      const name=handle.value.trim().toLowerCase();
      if(!/^[a-z0-9_]{3,24}$/.test(name))return fail("Use 3–24 letters, numbers or underscores.",handle);
      if(password.value.length<12)return fail("Use at least 12 characters for your password.",password);
      if(signup&&!key.value.trim())return fail("Enter the licence key from your admin.",key);
      visible(false);
      primary.disabled=alternate.disabled=reveal.disabled=handle.readOnly=password.readOnly=key.readOnly=true;
      primary.textContent=signup?"Creating…":"Signing in…";
      try{
        const result=await request({action:signup?"signup":"signin",handle:name,password:password.value,
          ...(signup&&{key:key.value.trim()})},scope.signal);
        if(!scope.signal.aborted)close(session(result));
      }catch(error){
        if(scope.signal.aborted)return;
        primary.disabled=alternate.disabled=reveal.disabled=handle.readOnly=password.readOnly=key.readOnly=false;
        primary.textContent=signup?"Create account":"Sign in";
        fail(message(signup,error.status),signup?(error.status===409?handle:key):password);
      }
    };
    display(signup);
    document.body.append(dialog);dialog.showModal();handle.focus();
  });
}

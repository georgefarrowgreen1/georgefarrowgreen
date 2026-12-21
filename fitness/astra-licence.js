// A licence creates a separate Astra rider. Keep the session in this page,
// never in an InFlite cookie, address, saved ride or browser storage.
import {passkeysSupported,signInPasskey,addPasskey,listPasskeys,removePasskey} from "./astra-passkeys.js";
import {h,icon,svg} from "./ui.js";

// Let a closed sheet finish its exit animation before it leaves the page (at once with reduced motion).
export function retire(dialog){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return dialog.remove();
  dialog.inert=true;dialog.setAttribute("aria-hidden","true");
  setTimeout(()=>{if(!dialog.open)dialog.remove();},320);
}

export async function request(data,signal,route="astra-licence",withCookie=false){
  const ctrl=new AbortController(),abort=()=>ctrl.abort();
  if(signal?.aborted)abort();
  signal?.addEventListener("abort",abort,{once:true});
  const timer=setTimeout(abort,route==="astra-road"?60000:15000);
  try{
    const response=await fetch("/api/fitness/"+route,{
      method:"POST",headers:{"Content-Type":"application/json",...(data.action==="passkey-add"&&{"X-Astra-Passkey":"register"})},
      credentials:(["trust","refresh","forget"].includes(data.action)||withCookie)?"same-origin":"omit",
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

// Only an opt-in marker lives in web storage. A rotating, host-only
// HttpOnly cookie is required to actually obtain an access token.
const trusted="astra:trusted";
function trustMarker(){
  try{return localStorage.getItem(trusted);}catch{return null;}
}
export const hasTrust=()=>!!trustMarker();
function clearTrust(marker){
  if(marker&&trustMarker()===marker)try{localStorage.removeItem(trusted);}catch{}
}
const locked=fn=>navigator.locks?.request?navigator.locks.request("astra-refresh",fn):fn();
async function refreshToken(marker){
  return locked(async()=>{
    if(!marker||trustMarker()!==marker)return null;
    try{
      const result=await request({action:"refresh",client:"web"});
      return trustMarker()===marker?{...result,marker}:null;
    }catch(e){
      if(e.status!==401)throw e;
      if(navigator.locks?.request)clearTrust(marker);
      return null;
    }
  });
}
export async function restoreRider(){
  const saved=await refreshToken(trustMarker());
  return saved&&session(saved);
}
export function session({id,handle,token,marker}){
  if(!/^astra-[0-9a-f]{32}$/.test(id)||!/^[a-z0-9_]{3,24}$/.test(handle)||!/^[0-9a-f]{64}$/.test(token))
    throw Error("Invalid Astra session.");
  let issued=Date.now(),renewing;
  // Renew before dispatching the first request after a long ride. Retrying
  // writes after a failure could duplicate a device or a route change.
  async function authenticated(fields,signal,route){
    await user.refresh();
    return request({...fields,token},signal,route);
  }
  const user={
    id,handle,
    async remember(){
      try{
        await locked(async()=>{
          // Keep older tabs from using or clearing a newer rider’s sign-in.
          const next=crypto.randomUUID();
          localStorage.setItem(trusted,next);
          try{await request({action:"trust",client:"web",token});marker=next;}
          catch(e){clearTrust(next);throw e;}
        });
      }catch{user.warning="Signed in for this session. This device couldn’t be remembered.";}
    },
    async refresh(){
      if(!token||!marker||Date.now()-issued<23*3600e3)return;
      renewing??=refreshToken(marker).then(value=>{
        // A different tab might have chosen another account.
        if(!token||value?.id!==id||value.handle!==handle||!/^[0-9a-f]{64}$/.test(value.token)){
          marker=null;return;
        }
        issued=Date.now();token=value.token;
      }).finally(()=>{renewing=null;});
      await renewing;
    },
    async verify(){
      const account=await authenticated({action:"me"});
      return account.id===id&&account.handle===handle;
    },
    qr:fields=>authenticated(fields),
    link:(action,value,signal)=>authenticated({action,owner:id,value},signal),
    road:(value,signal)=>authenticated({owner:id,value},signal,"astra-road"),
    setup:(value,signal)=>authenticated({action:"setup",owner:id,value},signal),
    renew:(password,signal)=>authenticated({action:"renew",password},signal),
    async add(password,signal){await user.refresh();return addPasskey(request,token,password,signal);},
    async remove(password,key,signal){await user.refresh();return removePasskey(request,token,password,key,signal);},
    async keys(signal){await user.refresh();return listPasskeys(request,token,signal);},
    devices:signal=>authenticated({action:"devices"},signal),
    revoke:(id,signal)=>authenticated({action:"revoke-device",id},signal),
    async password(password,newPassword,signal){
      await user.refresh();
      await locked(async()=>{
        await request({action:"password",token,password,newPassword},signal,"astra-licence",!!marker&&trustMarker()===marker);
        clearTrust(marker);
        marker=null;
      });
    },
    logout(){
      const data={action:"logout",token},owns=!!marker&&trustMarker()===marker;
      clearTrust(marker);
      token=marker=null;
      return locked(()=>request(data,undefined,"astra-licence",owns&&!hasTrust()));
    }
  };
  return user;
}

const eye=visible=>svg(`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M2 12C7 2 17 2 22 12c-5 10-15 10-20 0Z"/><circle cx="12" cy="12" r="3"/>
  ${visible?'<path d="M3 3l18 18"/>':""}</svg>`);

const flows={
  check:["Create Astra account","Check your licence","Enter the single-use key from your admin. Checking it won’t use it.","Continue","Checking key…"],
  signup:["Create Astra account","Create account","Choose the login you’ll use on the web and Mac.","Create account","Creating account…"],
  signin:["Sign in to Astra","Welcome back","Sign in with your Astra username and password.","Sign in","Signing in…"],
  recover:["Reset password","Reset password","Use the code saved at signup or in Account settings. This signs out other devices and removes your passkeys.","Reset password","Resetting password…"],
  renew:["Account settings","Recovery code","Generate a code to reset your Astra password if you forget it. Any previous code will stop working.","Generate recovery code","Generating code…"]
};

function message(action,status){
  if(status===429)return "Too many attempts. Wait a few minutes and try again.";
  if(action==="renew"&&status===401)return "Your session ended. Sign out and sign in again.";
  if([400,401,403,409].includes(status))return {
    check:"Check the licence key or ask your admin for a new one. If you’ve used it already, sign in.",
    signup:"Try a different username. If you’ve already used this key, sign in instead.",
    signin:"Check your username and password or use your recovery code.",
    recover:"Check your username and recovery code. Only the latest code works.",
    renew:"Check your current Astra password and try again."
  }[action];
  if(action==="signup"||action==="recover")return "Couldn’t confirm the change. Try signing in with your new details before retrying.";
  return "Couldn’t reach Astra. Check your connection and try again.";
}

const copyIcon=()=>svg(`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9"/></svg>`);
const codePattern=/^ASTRA-R(?:-[A-F0-9]{4}){8}$/;
const button=(name,onclick,style="ax-switch")=>h("button."+style,{type:"button",onclick},name);
function recoveryPanel(code,done){
  const title=h("h2",{},"Save your recovery code");
  const copy=h("button.ax-copy",{type:"button"},copyIcon(),"Copy code");
  const feedback=h("span.ax-feedback",{role:"status"});
  const field=h("textarea",{"aria-label":"Recovery code",rows:2,readonly:true,autocomplete:"off",spellcheck:"false",value:code});
  const confirm=button("Done",done,"ax-submit");
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(field.value);
      feedback.textContent="Copied";
      copy.replaceChildren(icon("check",18),"Copy code");
    }catch{
      if(!field.isConnected)return;
      field.focus();field.select();feedback.textContent="Select and copy the code above.";
    }
  };
  return [
    h("div.ax-verified",{},icon("check",16),"Code ready"),title,
    h("p",{},"Save this in your password manager. It’s shown only once and can reset your password on web or Mac."),
    h("div.ax-safe",{},field,h("div",{},copy,feedback)),
    h("small",{},"Keep it private. Only the latest code works."),confirm
  ];
}

// The account paths share a single modal and focus boundary. Only a checked
// licence can cross to signup. Changing paths clears every other secret.
export function astraLogin(first,{account,withInFlite}={}){
  return new Promise(resolve=>{
    const scope=new AbortController(),{signal}=scope;
    const dialog=h("dialog.ax-licence",{"aria-describedby":"ax-info"});
    const cancel=()=>close();
    const dismiss=button(icon("x",20),cancel,"ax-dismiss");
    dismiss.setAttribute("aria-label","Cancel");
    const back=button(icon("back",19),()=>display(step==="recover"?"signin":"check"),"ax-back");
    back.setAttribute("aria-label","Back");
    const top=h("div.ax-heading",{},back,h("img",{src:"/astra.svg",alt:"",width:46,height:46}),"Astra",dismiss);
    const title=h("h2"),text=h("p",{id:"ax-info"});
    const form=h("form",{method:"post",novalidate:true});
    const status=h("p.ax-error",{id:"ax-error",role:"alert",hidden:true});
    const next=h("button.ax-submit",{type:"submit"});
    const handle=h("input",{id:"ax-handle",name:"username",type:"text",autocomplete:"username",autocapitalize:"none",
      spellcheck:"false",autocorrect:"off",maxlength:24,required:true,enterkeyhint:"next"});
    const password=h("input",{id:"ax-password",name:"password",type:"password",maxlength:128,required:true,enterkeyhint:"go"});
    const key=h("input",{id:"ax-key",type:"password",autocomplete:"off",spellcheck:"false",autocorrect:"off",
      autocapitalize:"characters",maxlength:96,required:true,enterkeyhint:"go"});
    const remember=h("input",{type:"checkbox","aria-label":"Remember this device"});
    const rememberRow=h("label.ax-trust",{},remember,h("span",{},"Remember this device",h("small",{},"30 days · Private devices only")));
    const passkey=button("Use a passkey",async()=>{
      if(busy)return;
      clear();scrub();pending(true);
      try{
        const rider=session(await signInPasskey(request,signal));
        if(signal.aborted)return;
        if(remember.checked)await rider.remember();
        close(rider);
      }catch(error){
        if(signal.aborted)return;
        pending(false);
        status.hidden=false;
        status.textContent=error.name==="NotAllowedError"?"No passkey selected. Try again or enter your password.":"Couldn’t use that passkey. Sign in with your password.";
        passkey.focus();
      }
    },"ax-key-login");
    const helper=h("small",{id:"ax-format"},"3–24 letters, numbers or underscores");
    const meter=h("span.ax-step");
    const verified=h("div.ax-verified",{},icon("check",17),"Licence verified");
    const reveal=button("",()=>visible(password.type==="password"),"ax-reveal");
    reveal.setAttribute("aria-controls",password.id);
    const field=(label,input,after)=>h("div.ax-field",{},h("label",{for:input.id},label),h("div.ax-control",{},input,after));
    const toSignIn=button("Sign in to Astra",()=>display("signin"));
    const toCreate=button("Create Astra account",()=>display("check"));
    const recover=button("Forgot password?",()=>display("recover"),"ax-forgot");
    const inflite=button("Sign in with InFlite",()=>{close();withInFlite();},"ax-inflite");
    let step,licence="",busy=false,issued=null;
    function visible(show){
      password.type=show?"text":"password";
      reveal.setAttribute("aria-label",show?"Hide password":"Show password");
      reveal.replaceChildren(eye(show));
    }
    function scrub(){
      password.value=key.value="";
      visible(false);
    }
    function close(result){
      if(signal.aborted)return;
      scope.abort();
      scrub();
      for(const field of dialog.querySelectorAll("textarea"))field.value="";
      handle.value=licence="";
      dialog.close();retire(dialog);
      resolve(result);
    }
    function clear(){
      status.hidden=true;status.textContent="";
      for(const input of [handle,password,key])input.removeAttribute("aria-invalid");
    }
    function pending(value){
      // Never discard the only copy of a code once its request could have committed.
      dismiss.disabled=value&&(["signup","recover","renew"].includes(step)||remember.checked);
      busy=value;
      form.setAttribute("aria-busy",String(value));
      for(const input of [handle,password,key])input.readOnly=value;
      for(const el of [next,back,reveal,remember,passkey,toSignIn,toCreate,recover,inflite])el.disabled=value;
      next.textContent=flows[step][value?4:3];
    }
    function display(action){
      step=action;
      const signup=step==="signup",check=step==="check",login=step==="signin",reset=step==="recover";
      const [name,heading,hint]=flows[step];
      if(!signup)licence="";
      clear();scrub();pending(false);
      if(!signup)remember.checked=false;
      dialog.dataset.step=step;
      dialog.setAttribute("aria-label",name);
      back.hidden=!(signup||reset);
      title.textContent=heading;
      text.textContent=hint;
      handle.placeholder=signup?"Choose a username":"Your Astra username";
      if(signup)handle.setAttribute("aria-describedby",helper.id);
      else handle.removeAttribute("aria-describedby");
      password.autocomplete=signup||reset?"new-password":"current-password";
      password.placeholder=signup||reset?"At least 12 characters":"Enter your password";
      key.placeholder=reset?"ASTRA-R-…":"ASTRA-…";
      key.enterKeyHint=reset?"next":"go";
      const parts=[];
      if(!check&&step!=="renew")parts.push(field("Astra username",handle));
      if(signup)parts.push(helper);
      if(reset||check)parts.push(field(reset?"Recovery code":"Licence key",key));
      if(!check)parts.push(field(reset?"New password":"Password",password,reveal));
      if(login||signup)parts.push(h("div.ax-options",{},rememberRow,login&&recover));
      form.replaceChildren(...parts,status,next);
      if(login&&passkeysSupported())form.append(passkey);
      if(login)form.append(toCreate);
      if(check||signup)form.append(toSignIn);
      if(withInFlite&&(check||login))form.append(h("div.ax-included",{},h("small",{},"Already use InFlite? No key needed."),inflite));
      if(reset)form.append(toSignIn);
      dialog.replaceChildren(top);
      if(check||signup){
        meter.replaceChildren(signup?verified:"Licence key",h("span",{},"Step "+(check?1:2)+" of 2"));
        dialog.append(meter);
      }
      if(step==="renew")dialog.append(h("div.ax-verified",{},icon("person",17),"@"+account.handle));
      dialog.append(title,text,form);
      if(!dialog.open){document.body.append(dialog);dialog.showModal();}
      dialog.scrollTop=0;
      const focus=check?key:step==="renew"?password:reset&&handle.value?key:handle;
      focus.focus({preventScroll:true});
    }
    function fail(text,input){
      status.textContent=text;status.hidden=false;
      input.setAttribute("aria-invalid","true");
      input.focus();
      status.scrollIntoView({block:"nearest"});
    }
    function showCode(code,rider){
      scrub();licence="";
      issued=rider;
      step="code";
      dialog.dataset.step=step;
      dialog.setAttribute("aria-label","Save your recovery code");
      dialog.removeAttribute("aria-describedby");
      back.hidden=dismiss.hidden=true;
      dialog.replaceChildren(top,...recoveryPanel(code,()=>close(issued)));
      dialog.scrollTop=0;
      dialog.querySelector(".ax-copy").focus({preventScroll:true});
    }
    dialog.oncancel=e=>{e.preventDefault();if(!issued&&!dismiss.disabled)cancel();};
    window.addEventListener("pagehide",cancel,{signal});
    key.addEventListener("paste",event=>{
      if(step!=="check")return;
      const code=event.clipboardData?.getData("text/plain").match(/\bASTRA(?:-[A-F0-9]{4}){8}\b/gi);
      if(code?.length!==1)return;
      event.preventDefault();key.value=code[0];clear();
    });
    form.oninput=clear;
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy||signal.aborted)return;
      clear();
      const check=step==="check",reset=step==="recover",renew=step==="renew";
      const name=handle.value.trim().toLowerCase();
      if(!check&&!renew&&!/^[a-z0-9_]{3,24}$/.test(name))return fail("Use 3–24 letters, numbers or underscores.",handle);
      if((check||reset)&&!key.value.trim())return fail(check?"Enter the key from your admin.":"Enter your recovery code.",key);
      if(!check&&password.value.length<12)return fail("Use at least 12 characters for your password.",password);
      visible(false);pending(true);
      try{
        if(check){
          const result=await request({action:"check",key:key.value.trim()},signal);
          if(signal.aborted)return;
          if(result.available!==true)throw Object.assign(Error(),{status:400});
          licence=key.value.trim();
          display("signup");
          return;
        }
        const result=renew?await account.renew(password.value,signal):
          await request({action:step,handle:name,password:password.value,
            ...(step==="signup"&&{key:licence}),...(reset&&{recoveryCode:key.value.trim()})},signal);
        if(signal.aborted)return;
        const rider=renew?account:session(result);
        if(!renew&&!reset&&remember.checked)await rider.remember();
        if(signal.aborted)return;
        if(codePattern.test(result.recoveryCode))showCode(result.recoveryCode,rider);
        else if(renew)throw Error();
        else close(rider);
      }catch(error){
        if(signal.aborted)return;
        pending(false);
        fail(message(step,error.status),check||reset?key:step==="signup"?handle:password);
      }
    };
    display(first);
  });
}

// Only the opaque link goes in the fragment. A phone never sees the desktop
// proof, and only the desktop receives the new, independent session.
import { h, icon, svg } from "./ui.js";
import { astraLogin, request, retire, session } from "./astra-licence.js";

const hex32 = /^[a-f0-9]{32}$/;
export const phoneLink = hash => /^#astra-phone=([a-f0-9]{32})$/.exec(hash)?.[1] || null;
const key = text => h("strong.aq-key",{},text);
const button = (label,click,kind="primary") => h("button.aq-"+kind,{type:"button",onclick:click},label);
const again = Symbol("new QR");
function feedback(error) {
  if(error.status===410)return "This request ended. Show a new code on your computer.";
  if(error.status===429)return "Too many attempts. Wait a few minutes and try again.";
  if(error.status===401)return "Your session ended. Scan a new code and sign in again.";
  return "Couldn’t reach Astra. Check your connection and try again.";
}

function panel(onCancel) {
  let finish, locked=false;
  const scope=new AbortController(), {signal}=scope;
  const result=new Promise(resolve=>{finish=resolve;});
  const title=h("h2",{id:"aq-title"});
  const info=h("p",{id:"aq-info"});
  const content=h("div.aq-content");
  const notice=h("p.aq-note",{role:"status"});
  const actions=h("div.aq-actions");
  const cancel=button("Cancel",()=>close(),"cancel");
  const dialog=h("dialog.aq-dialog",{"aria-labelledby":"aq-title","aria-describedby":"aq-info"},
    h("div.aq-brand",{},h("img",{src:"/astra.svg",alt:"",width:31,height:31}),"Astra",cancel),
    title,info,content,notice,actions);
  function close(value=null) {
    if(signal.aborted)return;
    scope.abort();
    if(!value||value===again)onCancel?.();
    dialog.close();retire(dialog);
    finish(value);
  }
  function show(heading,text,children=[],controls=[]) {
    if(signal.aborted)return;
    title.textContent=heading;info.textContent=text;notice.textContent="";
    content.replaceChildren(...children);
    actions.replaceChildren(...controls);
    dialog.scrollTop=0;
  }
  function lock(value) {
    locked=value;cancel.disabled=value;
    for(const node of dialog.querySelectorAll("input,.aq-actions button"))node.disabled=value;
  }
  dialog.oncancel=e=>{e.preventDefault();if(!locked)close();};
  window.addEventListener("pagehide",()=>close(),{signal});
  document.body.append(dialog);dialog.showModal();
  return {signal,result,close,show,lock,notice,cancel};
}

export async function signInWithPhone() {
  let outcome;
  do { outcome=await displayCode(); } while(outcome===again);
  return outcome;
}

function displayCode() {
  let credentials,deadline,timer,clock;
  const {signal,result,close,show,lock,notice,cancel}=panel(()=>{
    if(credentials)request({action:"qr-cancel",...credentials}).catch(()=>{});
  });
  const stop=()=>{clearTimeout(timer);clearInterval(clock);};
  signal.addEventListener("abort",stop,{once:true});
  const fail=error=>{
    if(signal.aborted)return;
    stop();lock(false);
    show("Sign-in stopped",feedback(error),[],[button("Show new code",()=>close(again))]);
    cancel.focus();
  };
  async function open() {
    show("Sign in with your phone","Preparing a private code…");
    const {qrSvg}=await import("/qr.js");
    if(signal.aborted)return;
    const {link,proof,code,expiresIn}=await request({action:"qr-start",device:"browser"},signal);
    if(signal.aborted)return;
    if(!hex32.test(link)||!/^[a-f0-9]{64}$/.test(proof)||!/^\d{6}$/.test(code)||!Number.isInteger(expiresIn)||expiresIn<=0||expiresIn>180)
      throw Error("Invalid QR request");
    credentials={link,proof};
    deadline=Date.now()+expiresIn*1000;
    const url="https://astra.inflite.ai/#astra-phone="+link;
    const qr=svg(qrSvg(url,{title:"Scan with your phone camera to sign in to Astra"}));
    const countdown=h("span.aq-clock",{"aria-live":"off"});
    const drawn=h("div.aq-digits",{},code.slice(0,3)+" "+code.slice(3));
    show("Sign in with your phone","Scan with your phone camera. Sign in to Astra, then type the six digits below on your phone.",
      [h("div.aq-display",{},qr,drawn,countdown)]);
    const tick=()=>{
      const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
      if(!remaining)return fail({status:410});
      countdown.textContent="Expires in "+Math.floor(remaining/60)+":"+String(remaining%60).padStart(2,"0");
    };
    clock=setInterval(tick,1000);tick();
    timer=setTimeout(poll,2200);
  }
  async function poll() {
    if(signal.aborted||Date.now()>=deadline)return;
    try{
      const answer=await request({action:"qr-poll",...credentials},signal);
      if(signal.aborted||Date.now()>=deadline)return;
      if(answer.pending===true){timer=setTimeout(poll,2500);return;}
      if(answer.pending!==false||!/^[a-z0-9_]{3,24}$/.test(answer.handle))throw Error();
      const accept=button("Sign in as @"+answer.handle,async()=>{
        if(signal.aborted)return;
        stop();lock(true);
        notice.textContent="Signing in…";
        try{
          const data=await request({action:"qr-finish",...credentials,handle:answer.handle},signal);
          if(!signal.aborted&&data.handle!==answer.handle)throw Error();
          if(!signal.aborted)close(session(data));
        }catch(error){fail(error);}
      });
      show("Is this your account?","Continue only if you approved this sign-in on your phone.",[key("@"+answer.handle)],[accept]);
      cancel.focus();
    }catch(error){
      if(signal.aborted||Date.now()>=deadline)return;
      if(!error.status||error.status>=500){
        notice.textContent="Reconnecting…";
        timer=setTimeout(()=>{notice.textContent="";poll();},4000);
      }else fail(error);
    }
  }
  open().catch(fail);
  return result;
}

export async function approvePhone(link,account) {
  if(!hex32.test(link))return null;
  if(!account){
    const ask=panel();
    ask.show("Did you request a sign-in?","Continue only if you opened Astra on your own computer. Never scan a code sent to you by someone else.",
      [],[button("Sign in to Astra",()=>ask.close(true))]);
    if(!await ask.result)return null;
    account=await astraLogin("signin");
    if(!account)return null;
  }
  let reviewed=false;
  const {show,signal,lock,notice,cancel,close,result}=panel(()=>{
    if(reviewed)account.qr({action:"qr-decline",link}).catch(()=>{});
  });
  function fail(error) {
    if(signal.aborted)return;
    lock(false);
    show("Sign-in stopped",feedback(error));
    cancel.textContent="Done";
  }
  async function review() {
    show("Check this request","Checking your computer’s sign-in…");
    const details=await account.qr({action:"qr-review",link});
    if(signal.aborted)return;
    reviewed=true;
    const mac=details.device==="mac";
    if(!mac&&details.device!=="browser")throw Error();
    const input=h("input",{type:"text",inputmode:"numeric",maxlength:6,autocomplete:"off",placeholder:"000000",pattern:"[0-9]{6}"});
    const accept=button("Approve sign-in",async()=>{
      if(!/^\d{6}$/.test(input.value)){
        notice.textContent="Enter the six digits on your computer.";input.focus();return;
      }
      lock(true);
      try{
        await account.qr({action:"qr-approve",link,code:input.value,confirmed:true});
        if(signal.aborted)return;
        input.value="";reviewed=false;lock(false);
        show("Sign-in approved","Confirm @"+account.handle+" on your computer to finish signing in.");
        cancel.textContent="Done";cancel.focus();
      }catch(error){
        if(signal.aborted)return;
        if(error.status!==400)return fail(error);
        lock(false);input.select();
        notice.textContent="Check the digits or scan a new code if it expired.";
      }
    });
    show("Approve this computer?",mac?"Check that you’re using the Astra Mac app. Only enter digits from your own Mac.":"Check that the address on your computer is astra.inflite.ai. Only enter digits from your own screen.",
      [key("@"+account.handle),h("label",{},"Six-digit code",input)],[accept]);
    input.focus({preventScroll:true});
  }
  review().catch(fail);
  await result;
  return account;
}

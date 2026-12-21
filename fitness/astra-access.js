// Security settings stay separate from the ride engine and the InFlite account.
import {h,icon} from "./ui.js";
import {passkeysSupported} from "./astra-passkeys.js";
import {retire} from "./astra-licence.js";
const btn=(label,click,cls="ax-switch")=>h("button."+cls,{type:"button",onclick:click},label);
const date=ms=>new Date(ms).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});
const descriptions={
  devices:"Review where you’re signed in. Removing another device ends its access and cancels automatic sign-in.",
  keys:"Sign in using your device’s screen lock. Your fingerprint or face stays on your device.",
  add:"Use your fingerprint, face or device PIN next time you sign in. Confirm your password first.",
  remove:"Removing this passkey signs out your other devices. Your Astra password will still work.",
  change:"This signs out other devices, clears remembered sign-ins and removes existing passkeys. Your saved recovery code still works."
};
const titles={menu:"Account settings",devices:"Devices",keys:"Passkeys",add:"Add passkey",remove:"Remove passkey",change:"Change password",revoke:"Sign out device?"};
function reason(error){
  if(error.name==="NotAllowedError"||error.name==="AbortError")return "Passkey setup cancelled.";
  if(error.name==="InvalidStateError")return "This passkey is already registered.";
  if(error.status===429)return "Too many attempts. Try again in a few minutes.";
  if(error.status===401)return "Your session has ended. Sign out and sign in again.";
  if(error.status===400)return "Check your current password and try again.";
  if(error.status===409)return "Your account has changed. Reopen settings and try again.";
  return "Couldn’t confirm that change. Check your connection and try again.";
}

export function accountPanel(account){
  return new Promise(resolve=>{
    const life=new AbortController();
    const dialog=h("dialog.ax-licence",{"data-step":"account"});
    const back=h("button.ax-back",{type:"button","aria-label":"Back",onclick:()=>show(parent)},icon("back"));
    const cancel=h("button.ax-dismiss",{type:"button","aria-label":"Cancel",onclick:()=>close()},icon("x"));
    const heading=h("div.ax-heading",{},back,h("img",{src:"/astra.svg",alt:"",width:42,height:42}),"Astra",cancel);
    const title=h("h2",{tabindex:"-1"}),desc=h("p"),list=h("div.ax-list");
    const message=h("p.ax-feedback",{role:"status",hidden:true});
    dialog.append(heading,title,desc,message,list);
    let page,parent,op,blocked=false;
    function clear(){
      op?.abort();
      for(const input of list.querySelectorAll("input"))input.value="";
      list.replaceChildren();
    }
    function close(result){
      life.abort();clear();dialog.close();retire(dialog);resolve(result);
    }
    dialog.oncancel=e=>{e.preventDefault();if(!blocked)close();};
    window.addEventListener("pagehide",()=>close(),{signal:life.signal});
    const item=(label,caption,symbol,onclick)=>h("button.ax-item",{type:"button","aria-label":label,onclick},
      icon(symbol,21),h("span",{},label,caption&&h("small",{},caption)),icon("chev",17));
    const note=(text,bad=false)=>{
      message.textContent=text;
      message.hidden=!text;
      message.className=bad?"ax-error":"ax-feedback";
      if(text)message.scrollIntoView({block:"nearest"});
    };
    function lock(value){
      blocked=value;
      for(const el of dialog.querySelectorAll("input,button"))el.disabled=value;
      dialog.setAttribute("aria-busy",String(value));
    }
    async function execute(button,fn,target,success){
      if(blocked)return;
      const was=button.textContent,signal=op.signal;
      const work=page;
      lock(true);note("");button.textContent="Working…";
      try{
        await fn(signal);
        if(signal.aborted)return;
        lock(false);show(target,null,success);
      }catch(error){
        if(signal.aborted)return;
        lock(false);button.textContent=was;
        // A lost network reply may have changed the password.
        note(work==="change"&&!error.status?"Couldn’t confirm the change. Try the new password before retrying.":reason(error),true);
      }
    }
    async function show(step,data,success=""){
      if(blocked||life.signal.aborted)return;
      clear();op=new AbortController();
      const {signal}=op;
      page=step;
      parent=step==="add"||step==="remove"?"keys":step==="revoke"?"devices":"menu";
      back.hidden=step==="menu";
      const name=titles[step];
      dialog.setAttribute("aria-label",name);
      title.textContent=name;
      desc.textContent=descriptions[step]||"@"+account.handle;
      note(success);
      if(!dialog.open){document.body.append(dialog);dialog.showModal();}
      title.focus({preventScroll:true});dialog.scrollTop=0;
      if(step==="menu"){
        list.append(item("Passkeys","Use your device to sign in","person",()=>show("keys")),
          item("Devices","Review and sign out sessions","device",()=>show("devices")),
          item("Change password",null,"edit",()=>show("change")),
          item("Recovery code","Generate a one-time code","bookmark",()=>close("renew")));
        return;
      }
      if(step==="devices"||step==="keys"){
        const devices=step==="devices";
        list.append(h("p",{},"Loading…"));
        try{
          const result=await (devices?account.devices(signal):account.keys(signal));
          if(signal.aborted)return;
          list.replaceChildren();
          if(devices){
            for(const d of result.devices){
              const time=(d.trusted?"Remembered until ":"Session ends ")+date(d.expiresAt);
              list.append(h("div.ax-device",{},h("div",{},h("strong",{},d.current?"This device":d.label),
                h("small",{},d.current?d.label:"Last active "+date(d.lastUsed)),h("small",{},time)),
                !d.current&&btn("Sign out",()=>show("revoke",d))));
            }
            if(result.devices.some(d=>!d.current))list.append(btn("Sign out other devices",()=>show("revoke",{id:"others"})));
          }else{
            if(!result.passkeys.length)list.append(h("p",{},"No passkeys added yet."));
            for(const key of result.passkeys)list.append(h("div.ax-device",{},h("div",{},h("strong",{},"Astra passkey"),
              h("small",{},"Added "+date(key.createdAt))),btn("Remove",()=>show("remove",key))));
            if(passkeysSupported())list.append(btn("Add passkey",()=>show("add"),"ax-submit"));
            else list.append(h("small",{},"Open astra.inflite.ai in a browser with passkeys to add one."));
          }
        }catch{
          if(!signal.aborted)list.replaceChildren(h("p",{},"Couldn’t load this list. Check your connection or sign in again."),btn("Try again",()=>show(step)));
        }
        return;
      }
      if(step==="revoke"){
        desc.textContent=data.id==="others"?"This signs you out on every other device.":"Sign out of "+data.label+" and remove its access?";
        const confirm=btn("Sign out",()=>execute(confirm,s=>account.revoke(data.id,s),"devices","Signed out."),"ax-submit");
        list.append(confirm);return;
      }
      const form=h("form",{method:"post"}),change=step==="change";
      const field=(label,autocomplete)=>{
        const input=h("input",{type:"password",autocomplete,required:true,minlength:12,maxlength:128});
        form.append(h("label.ax-field",{},label,h("div.ax-control",{},input)));
        return input;
      };
      form.append(h("input",{type:"hidden",autocomplete:"username",value:account.handle}));
      const current=field("Current password","current-password");
      const next=change&&field("New password","new-password");
      if(next)form.append(h("small",{},"Use 12–128 characters and a different password."));
      const submit=h("button.ax-submit",{type:"submit"},name);
      form.append(submit);
      form.onsubmit=e=>{
        e.preventDefault();
        if(change&&current.value===next.value){note("Choose a different password.",true);return;}
        if(change)execute(submit,s=>account.password(current.value,next.value,s),"menu","Password changed.");
        if(step==="add")execute(submit,s=>account.add(current.value,s),"keys","Passkey added.");
        if(step==="remove")execute(submit,s=>account.remove(current.value,data.id,s),"keys","Passkey removed.");
      };
      list.append(form);current.focus();
    }
    show("menu");
  });
}

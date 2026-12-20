import {securityOrigin,securityOwner,PRIVATE_HEADERS} from './_security-core.js';
import {pace} from './_pigeon.js';
import {json,cookieGuards} from './_accountapi.js';
import {routes} from './_routes.js';
import {createAction,updateAction,listActions,getAction,focusState,dismissFocus,listRemembered,forgetDevice,rememberDevice,draftBackups,readDraftBackup,saveDraftBackup} from './_system350.js';
const SAFE=PRIVATE_HEADERS;
// (signed in with the site's cookie, from InFlite's page, as the account it has (securityOwner), paced; a body, where one's
// taken (limit), read after that: the handler's body())
const declared=routes({...cookieGuards(),origin:securityOrigin});
function route(write,fn,limit){return declared({access:'session',origin:true,guard:({request,user})=>{securityOwner(request,user,'system');},...(limit?{body:{limit,lazy:true}}:{})},async({request,env,user,readBody})=>{
 await pace(env,'system350:'+user.id,240,60e3);const value=await fn(request,env,user.id,readBody),r=json(value);for(const[k,v]of Object.entries(SAFE))r.headers.set(k,v);return r;
})}
const query=r=>new URL(r.url).searchParams;
export const SYSTEM_ROUTES={
 'GET today/system/actions':route(false,(r,e,o)=>listActions(e,o,Object.fromEntries(query(r)))),
 'GET today/system/action':route(false,(r,e,o)=>getAction(e,o,query(r).get('id'))),
 'POST today/system/actions':route(true,async(r,e,o,body)=>createAction(e,o,await body()),8192),
 'PATCH today/system/action':route(true,async(r,e,o,body)=>updateAction(e,o,await body()),8192),
 'DELETE today/system/action':route(true,(r,e,o)=>updateAction(e,o,{id:query(r).get('id'),version:Number(query(r).get('version')),operationId:query(r).get('operation'),status:'deleted'})),
 'POST today/system/search':route(true,async(r,e,o,body)=>{const b=await body();return listActions(e,o,{status:'all',q:b.q})},1024),
 'GET today/system/focus':route(false,(r,e,o)=>focusState(e,o)),
 'POST today/system/focus-dismiss':route(true,async(r,e,o,body)=>dismissFocus(e,o,await body()),1024),
 'GET today/system/devices':route(false,(r,e,o)=>listRemembered(e,o)),
 'DELETE today/system/device':route(true,(r,e,o)=>forgetDevice(e,o,{id:query(r).get('id'),version:Number(query(r).get('version'))})),
 'POST today/system/device-remember':route(true,async(r,e,o,body)=>rememberDevice(e,o,await body()),2048),
 'GET today/system/drafts':route(false,(r,e,o)=>draftBackups(e,o)),
 'GET today/system/draft':route(false,(r,e,o)=>readDraftBackup(e,o,query(r).get('device'))),
 'PUT today/system/draft':route(true,async(r,e,o,body)=>saveDraftBackup(e,o,await body()),384*1024),
};

import {securityOrigin,securityOwner,PRIVATE_HEADERS} from './_security-core.js';
// The private cloud drive is a Today account capability. Root validates its own
// browser origin before forwarding here with Today's canonical identity.
import { HttpError, pace } from "./_pigeon.js";
import { json, cookieGuards } from "./_accountapi.js";
import { routes } from "./_routes.js";
import { FILE_LIMITS, listFiles, getFile, createFolder, reserveUpload, uploadFile, renameFile, moveFile, deleteFile, fileContent, trashFile, restoreFile, favouriteFile, copyFile } from "./_files.js";

import {cancelReplacement,fileHistory,reserveReplacement,uploadReplacement,historicalContent,restoreVersion} from './_fileversions.js';
import {todayPrefs,savePrefs} from './_today.js';
import {readContinuity,writeContinuity,listOpenTabs,updateOpenTab} from './_continuity.js';
import {uploadParts} from "./_fileparts.js";
const SAFE=PRIVATE_HEADERS;
const answer = (value, status = 200) => { const response = json(value, status); for (const [key, val] of Object.entries(SAFE)) response.headers.set(key, val); return response; };
const query = request => new URL(request.url).searchParams;
// Each route: signed in with the site's cookie, from InFlite's page (securityOrigin), as the account the page has
// (securityOwner), then paced; a body, where it takes one (write(limit)), read after that, by the handler (body())
const declared = routes({ ...cookieGuards(), origin: securityOrigin });
const write = limit => ({ changing: true, limit });
function route(changing, handler) {
  const limit = typeof changing === "object" ? changing.limit : 0, writes = !!changing;
  return declared({ access: "session", origin: true, guard: ({ request, user }) => { securityOwner(request,user,'files'); }, ...(limit ? { body: { limit, lazy: true } } : {}) }, async ({ request, env, user, readBody }) => {
    await pace(env, `files:${writes ? "write" : "read"}:${user.id}`, 320, 60e3);
    return handler(request, env, user.id, readBody);
  });
}
const listing = q => ({ parentId: q.get("parentId"), view: q.get("view") || "folder", sort: q.get("sort") || undefined, kind: q.get("kind") || undefined, cursor: q.get("cursor") });
export const FILES_ROUTES = {
  ...Object.fromEntries(['GET','PUT','POST'].map(method => [method+' today/files/upload-parts',
    route(method!=='GET', async(r,e,o) => answer(await uploadParts(e,o,r)))])),
  "GET today/files/preferences":route(false,async(r,e,o)=>answer({prefs:(await todayPrefs(e,o)).cards})),
  "PUT today/files/preferences":route(write(4096), async (r,e,o, body)=>{const b=await body();if(!b.expected||typeof b.expected!=='object')throw new HttpError(400,'Check the saved layout first.');return answer({prefs:(await savePrefs(e,o,b)).cards})}),
  "GET today/files/open-tabs":route(false,async(r,e,o)=>answer(await listOpenTabs(e,o,query(r).get('id')))),
  "PUT today/files/open-tabs":route(write(4096), async (r,e,o, body)=>answer(await updateOpenTab(e,o,await body()))),
  "GET today/files/continuity":route(false,async(r,e,o)=>answer(await readContinuity(e,o))),
  "PUT today/files/continuity":route(write(4096), async (r,e,o, body)=>answer(await writeContinuity(e,o,await body()))),
  "GET today/files/history":route(false,async(r,e,o)=>answer(await fileHistory(e,o,query(r).get('id')))),
  "DELETE today/files/replacements":route(true,async(r,e,o)=>answer(await cancelReplacement(e,o,query(r).get("uploadId")))),
  "POST today/files/replacements":route(write(4096), async (r,e,o, body)=>answer(await reserveReplacement(e,o,await body()))),
  "PUT today/files/replacement-content":route(true,async(r,e,o)=>answer(await uploadReplacement(e,o,query(r).get('uploadId'),r))),
  "POST today/files/restore-version":route(write(4096), async (r,e,o, body)=>answer(await restoreVersion(e,o,await body(),r))),
  "GET today/files/list": route(false, async (request, env, owner) => answer(await listFiles(env, owner, listing(query(request))))),
  "POST today/files/search": route(write(4096), async (request, env, owner, body) => { const input = await body(); return answer(await listFiles(env, owner, input)); }),
  "GET today/files/item": route(false, async (request, env, owner) => answer(await getFile(env, owner, query(request).get("id")))),
  "POST today/files/folders": route(write(4096), async (request, env, owner, body) => answer(await createFolder(env, owner, await body()), 201)),
  "POST today/files/uploads": route(write(4096), async (request, env, owner, body) => answer(await reserveUpload(env, owner, await body()), 201)),
  "PUT today/files/content": route(true, async (request, env, owner) => answer(await uploadFile(env, owner, query(request).get("id"), request))),
  "PATCH today/files/item": route(write(4096), async (request, env, owner, body) => answer(await renameFile(env, owner, await body()))),
  "POST today/files/trash": route(write(4096), async (request,env,owner, body)=>answer(await trashFile(env,owner,await body()))),
  "POST today/files/restore": route(write(4096), async (request,env,owner, body)=>answer(await restoreFile(env,owner,await body()))),
  "POST today/files/favourite": route(write(4096), async (request,env,owner, body)=>answer(await favouriteFile(env,owner,await body()))),
  "POST today/files/copy": route(write(4096), async (request,env,owner, body)=>answer(await copyFile(env,owner,await body(),request))),
  "POST today/files/move": route(write(4096), async (request, env, owner, body) => answer(await moveFile(env, owner, await body()))),
  "DELETE today/files/item": route(true, async (request, env, owner) => { const q = query(request); return answer(await deleteFile(env, owner, { id: q.get("id"), version: Number(q.get("version")) })); }),
  "GET today/files/content": route(false, async (request, env, owner) => {
    const q=query(request);
    const { row, object, range } = q.has('versionId') ? await historicalContent(env,owner,q.get('id'),q.get('versionId')) : await fileContent(env, owner, q.get("id"), { range: request.headers.get("Range") });
    // Content never executes in the OS origin. The explorer previews a fetched
    // raster/audio Blob or text node; unsupported and active formats download.
    const ascii = row.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "file";
    const headers = new Headers({ ...SAFE, "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(row.name).replace(/[!'()*]/g, ch => "%" + ch.charCodeAt(0).toString(16).toUpperCase())}`, "Content-Length": String(range?.length ?? row.size), "Accept-Ranges": "bytes" });
    if (range) headers.set("Content-Range", `bytes ${range.offset}-${range.offset + range.length - 1}/${row.size}`);
    return new Response(object.body, { status: range ? 206 : 200, headers });
  }),
  "GET today/files/limits": route(false, async () => answer({ limits: FILE_LIMITS })),
};

// The Pages router builds ordinary HTTP responses. Forward only this exact
// WebSocket path before the router can clone or discard the upgrade.
import site from "./dist/index.js";
import {upgrade} from "./astra-relay.js";
export {AstraRelay} from "./astra-relay.js";

export default {
  fetch(request,env,ctx){
    if(new URL(request.url).pathname==="/api/fitness/ride-stream")return upgrade(request,env);
    return site.fetch(request,env,ctx);
  }
};

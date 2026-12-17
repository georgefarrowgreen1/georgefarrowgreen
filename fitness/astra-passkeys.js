// Standalone Astra owns its credentials. Keep the bearer and password inside
// the caller's current operation. The browser handles all biometric prompts.
const rpId = "astra.inflite.ai";
const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const decode = text => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));

export function passkeysSupported() {
  return !!(globalThis.isSecureContext && location.origin === "https://" + rpId && window.top === window
    && globalThis.PublicKeyCredential && navigator.credentials?.create && navigator.credentials?.get);
}
function requirePasskeys(signal) {
  if (!passkeysSupported()) throw new DOMException("Use a browser with passkeys.", "NotSupportedError");
  if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
}

export async function signInPasskey(request, signal) {
  requirePasskeys(signal);
  const { challenge } = await request({ action: "passkey-options" }, signal);
  requirePasskeys(signal);
  const key = await navigator.credentials.get({
    signal, publicKey: { rpId, challenge: decode(challenge), userVerification: "required", timeout: 60000 },
  });
  requirePasskeys(signal);
  if (!key?.response.userHandle) throw new DOMException("Choose an Astra passkey.", "NotAllowedError");
  const { clientDataJSON, authenticatorData, userHandle, signature } = key.response;
  return request({ action: "passkey-signin", challenge, id: encode(key.rawId), clientDataJSON: encode(clientDataJSON),
    authenticatorData: encode(authenticatorData), userHandle: encode(userHandle), signature: encode(signature) }, signal);
}

export async function addPasskey(request, token, password, signal) {
  requirePasskeys(signal);
  const { challenge, userId, handle, exclude } = await request({ action: "passkey-add-options", token, password }, signal);
  requirePasskeys(signal);
  const key = await navigator.credentials.create({
    signal, publicKey: {
      rp: { id: rpId, name: "Astra" }, user: { id: decode(userId), name: handle, displayName: "@" + handle },
      challenge: decode(challenge), timeout: 60000, attestation: "none",
      pubKeyCredParams: [-7, -257].map(alg => ({ type: "public-key", alg })),
      authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
      excludeCredentials: exclude.map(id => ({ type: "public-key", id: decode(id) })),
    },
  });
  requirePasskeys(signal);
  if (!key) throw new DOMException("Cancelled", "NotAllowedError");
  const r = key.response, spki = r.getPublicKey?.(), alg = r.getPublicKeyAlgorithm?.();
  if (!spki || !r.getAuthenticatorData || ![-7, -257].includes(alg))
    throw new DOMException("Update your browser to add a passkey.", "NotSupportedError");
  return request({ action: "passkey-add", token, challenge, id: encode(key.rawId),
    clientDataJSON: encode(r.clientDataJSON), authenticatorData: encode(r.getAuthenticatorData()),
    alg, publicKey: encode(spki) }, signal);
}

export const listPasskeys = (request, token, signal) => request({ action: "passkey-list", token }, signal);
export const removePasskey = (request, token, password, id, signal) =>
  request({ action: "passkey-remove", token, password, id }, signal);

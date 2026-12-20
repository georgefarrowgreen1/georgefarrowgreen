// @ts-check
// Only the authenticated InFlite Worker may present a native identity service
// under the public /auth or /account prefix. This never rewrites clientDataJSON.
/**
 * The identity service's prefix a request comes under ("/auth" or "/account"), or "" for none.
 * @param {Request} request
 * @returns {string}
 */
export function identityPrefix(request) {
  if (request.headers.get('X-Hub-Ok') !== '1') return '';
  const role = request.headers.get('X-Inflite-Identity');
  return /** @type {(string | null)[]} */ (['auth', 'account']).includes(role) && new URL(request.url).origin === `https://${role}.inflite.ai` ? '/' + role : '';
}
/**
 * Whether a request is inflite.ai's own, passed on by the hub to the account's routes (so counts as from the page).
 * @param {Request} request
 * @returns {boolean}
 */
export function identityOrigin(request) {
  return !!identityPrefix(request) && new URL(request.url).pathname.startsWith('/api/account/') && request.headers.get('Origin') === 'https://inflite.ai';
}

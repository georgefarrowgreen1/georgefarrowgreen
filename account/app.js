// Your InFlite account, on its own page: the one account every app on the site signs in with
// (functions/_account.js), in one place. Signed out: signing in, with a passkey or your email and password. Signed in:
// your profile (photo, name, handle), your apps, and sign-in and security (your password, passkeys and signed-in
// devices), signing out, and deleting the account. Each opens in a sheet that comes up from below; what could hurt if
// someone had only your sign-in asks you to show it's you first (functions/api/account/[[path]].js). The page never
// holds the sign-in itself: the browser keeps it, out of any page's reach, and the page asks with it.
//
// The password is stretched here as everywhere on the site (crypto.js, Chat's own, served here too): it never leaves
// this device, only a proof of it. A new one locks your key anew with it, here, so nothing that's locked changes hands.
//
// Also: a security check-up (email confirmed, a passkey, the password against data breaches, devices long unused), your
// email (confirming it, changing it), recent activity, passkeys' names and where they're saved, preferences for every app
// (appearance; Weather's units), your data as a PDF (datapdf.js) or a JSON file, and deleting the account in 7 days unless it's kept. The page keeps
// up with changes made elsewhere when you come back to it. Links in the account's emails open here (#confirm=, #email=,
// #keep=, #secure=, #undo=).
//
// And: your photo changed by tapping it; your code (a QR code of the link that adds you in Chat); each app's card, a
// way into it and what you have there (what it keeps of yours in its own sheet, behind ⓘ); the check-up kept in Sign-in
// and security, opened as a sheet; rows that say how things are (and, where there's something to do, a button); your
// name and photo kept at the top once the profile's scrolled away; what each app emails you; recent activity with a
// filter, the app on each, the place said once a day; "Not you?" on a password sign-in from somewhere else; a word about
// a passkey after signing in with a password; device and passkey rows that slide to sign out or remove (on a touch
// screen); and two even columns on a wide one.

import { E2E, b64url, fromB64url } from "./crypto.js";
import { authScreen, updateAuthScreen } from "./auth-frame.js";

function standaloneMenu() {
// ==== InFlite's menu, shared: from .tools/inflite/menu.js by node .tools/iflmenu.mjs (change it there) ====
// Shared profile menu, updates, navigation and private diagnostics; plain script for modules and Mail.
const IFL = (() => {
  const APPS = [["chat", "Chat"], ["weather", "Weather"], ["fitness", "Fitness"], ["markets", "Markets"], ["mail", "Mail"], ["account", "Account"]];
  const NAME = Object.fromEntries(APPS);
  const ICONS = {"chat":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1024 1024\"><defs><linearGradient id=\"g\" x1=\"0\" y1=\"0\" x2=\".6\" y2=\"1\"><stop offset=\"0\" stop-color=\"#4aa3ff\"/><stop offset=\"1\" stop-color=\"#0055d4\"/></linearGradient><radialGradient id=\"glow\" cx=\"220\" cy=\"120\" r=\"760\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0\" stop-color=\"#fff\" stop-opacity=\".3\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0\"/></radialGradient><linearGradient id=\"low\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\".6\" stop-color=\"#002a80\" stop-opacity=\"0\"/><stop offset=\"1\" stop-color=\"#002a80\" stop-opacity=\".25\"/></linearGradient><linearGradient id=\"rim\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff\" stop-opacity=\".7\"/><stop offset=\".4\" stop-color=\"#fff\" stop-opacity=\".1\"/><stop offset=\".8\" stop-color=\"#fff\" stop-opacity=\"0\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\".25\"/></linearGradient><linearGradient id=\"face\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff\"/><stop offset=\"1\" stop-color=\"#e6efff\"/></linearGradient><linearGradient id=\"side\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#b9d4fb\"/><stop offset=\"1\" stop-color=\"#7fa9ec\"/></linearGradient><filter id=\"cast\" x=\"-80%\" y=\"-80%\" width=\"260%\" height=\"260%\"><feGaussianBlur stdDeviation=\"22\"/></filter><filter id=\"bevel\" x=\"-5%\" y=\"-5%\" width=\"110%\" height=\"110%\"><feGaussianBlur in=\"SourceAlpha\" stdDeviation=\"5\"/><feOffset dy=\"-9\" result=\"up\"/><feComposite in=\"SourceAlpha\" in2=\"up\" operator=\"out\" result=\"lo\"/><feFlood flood-color=\"#9fbff0\" flood-opacity=\".75\"/><feComposite in2=\"lo\" operator=\"in\" result=\"loS\"/><feGaussianBlur in=\"SourceAlpha\" stdDeviation=\"3\"/><feOffset dy=\"6\" result=\"dn\"/><feComposite in=\"SourceAlpha\" in2=\"dn\" operator=\"out\" result=\"hi\"/><feFlood flood-color=\"#fff\"/><feComposite in2=\"hi\" operator=\"in\" result=\"hiL\"/><feMerge><feMergeNode in=\"SourceGraphic\"/><feMergeNode in=\"loS\"/><feMergeNode in=\"hiL\"/></feMerge></filter><clipPath id=\"sq\"><rect width=\"1024\" height=\"1024\" rx=\"224\"/></clipPath></defs><g clip-path=\"url(#sq)\"><rect width=\"1024\" height=\"1024\" fill=\"url(#g)\"/><rect width=\"1024\" height=\"1024\" fill=\"url(#glow)\"/><rect width=\"1024\" height=\"1024\" fill=\"url(#low)\"/><g filter=\"url(#cast)\" opacity=\".58\"><path transform=\"translate(10 50) translate(128 140) scale(32)\" d=\"M3.2 11.6 5 10.6C6.2 9.4 8 9.2 9.4 9.9L12.6 3.6C14.4 3 15.6 4 15.4 5.8L14.2 10.6C16.2 10.6 18.4 10 20.6 8.8L21 9.6C20.2 11.2 19.4 12.2 18.6 12.8L21.4 14.4 17.4 14.6C15.4 16.6 12 17.4 9.4 16.2 7.4 15.3 6.1 13.6 5.4 12.3Z\" fill=\"#001c5c\"/></g><g fill=\"url(#side)\"><path transform=\"translate(0 16) translate(128 140) scale(32)\" d=\"M3.2 11.6 5 10.6C6.2 9.4 8 9.2 9.4 9.9L12.6 3.6C14.4 3 15.6 4 15.4 5.8L14.2 10.6C16.2 10.6 18.4 10 20.6 8.8L21 9.6C20.2 11.2 19.4 12.2 18.6 12.8L21.4 14.4 17.4 14.6C15.4 16.6 12 17.4 9.4 16.2 7.4 15.3 6.1 13.6 5.4 12.3Z\"/><path transform=\"translate(0 14) translate(128 140) scale(32)\" d=\"M3.2 11.6 5 10.6C6.2 9.4 8 9.2 9.4 9.9L12.6 3.6C14.4 3 15.6 4 15.4 5.8L14.2 10.6C16.2 10.6 18.4 10 20.6 8.8L21 9.6C20.2 11.2 19.4 12.2 18.6 12.8L21.4 14.4 17.4 14.6C15.4 16.6 12 17.4 9.4 16.2 7.4 15.3 6.1 13.6 5.4 12.3Z\"/><path transform=\"translate(0 12) translate(128 140) scale(32)\" d=\"M3.2 11.6 5 10.6C6.2 9.4 8 9.2 9.4 9.9L12.6 3.6C14.4 3 15.6 4 15.4 5.8L14.2 10.6C16.2 10.6 18.4 10 20.6 8.8L21 9.6C20.2 11.2 19.4 12.2 18.6 12.8L21.4 14.4 17.4 14.6C15.4 16.6 12 17.4 9.4 16.2 7.4 15.3 6.1 13.6 5.4 12.3Z\"/><path transform=\"translate(0 10) translate(128 140) scale(32)\" d=\"M3.2 11.6 5 10.6C6.2 9.4 8 9.2 9.4 9.9L12.6 3.6C14.4 3 15.6 4 15.4 5.8L14.2 10.6C16.2 10.6 18.4 10 20.6 8.8L21 9.6C20.2 11.2 19.4 12.2 18.6 12.8L21.4 14.4 17.4 14.6C15.4 16.6 12 17.4 9.4 16.2 7.4 15.3 6.1 13.6 5.4 12.3Z\"/><path transform=\"translate(0 8) translate(128 140) scale(32)\" d=\"M3.2 11.6 5 10.6C6.2 9.4 8 9.2 9.4 9.9L12.6 3.6C14.4 3 15.6 4 15.4 5.8L14.2 10.6C16.2 10.6 18.4 10 20.6 8.8L21 9.6C20.2 11.2 19.4 12.2 18.6 12.8L21.4 14.4 17.4 14.6C15.4 16.6 12 17.4 9.4 16.2 7.4 15.3 6.1 13.6 5.4 12.3Z\"/><path transform=\"translate(0 6) translate(128 140) scale(32)\" d=\"M3.2 11.6 5 10.6C6.2 9.4 8 9.2 9.4 9.9L12.6 3.6C14.4 3 15.6 4 15.4 5.8L14.2 10.6C16.2 10.6 18.4 10 20.6 8.8L21 9.6C20.2 11.2 19.4 12.2 18.6 12.8L21.4 14.4 17.4 14.6C15.4 16.6 12 17.4 9.4 16.2 7.4 15.3 6.1 13.6 5.4 12.3Z\"/><path transform=\"translate(0 4) translate(128 140) scale(32)\" d=\"M3.2 11.6 5 10.6C6.2 9.4 8 9.2 9.4 9.9L12.6 3.6C14.4 3 15.6 4 15.4 5.8L14.2 10.6C16.2 10.6 18.4 10 20.6 8.8L21 9.6C20.2 11.2 19.4 12.2 18.6 12.8L21.4 14.4 17.4 14.6C15.4 16.6 12 17.4 9.4 16.2 7.4 15.3 6.1 13.6 5.4 12.3Z\"/><path transform=\"translate(0 2) translate(128 140) scale(32)\" d=\"M3.2 11.6 5 10.6C6.2 9.4 8 9.2 9.4 9.9L12.6 3.6C14.4 3 15.6 4 15.4 5.8L14.2 10.6C16.2 10.6 18.4 10 20.6 8.8L21 9.6C20.2 11.2 19.4 12.2 18.6 12.8L21.4 14.4 17.4 14.6C15.4 16.6 12 17.4 9.4 16.2 7.4 15.3 6.1 13.6 5.4 12.3Z\"/></g><g filter=\"url(#bevel)\"><path transform=\"translate(128 140) scale(32)\" d=\"M3.2 11.6 5 10.6C6.2 9.4 8 9.2 9.4 9.9L12.6 3.6C14.4 3 15.6 4 15.4 5.8L14.2 10.6C16.2 10.6 18.4 10 20.6 8.8L21 9.6C20.2 11.2 19.4 12.2 18.6 12.8L21.4 14.4 17.4 14.6C15.4 16.6 12 17.4 9.4 16.2 7.4 15.3 6.1 13.6 5.4 12.3Z\" fill=\"url(#face)\"/></g></g><rect x=\"4\" y=\"4\" width=\"1016\" height=\"1016\" rx=\"220\" fill=\"none\" stroke=\"url(#rim)\" stroke-width=\"8\"/></svg>","weather":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1024 1024\"><defs><linearGradient id=\"sky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#4f97f8\"/><stop offset=\"1\" stop-color=\"#2b69de\"/></linearGradient><linearGradient id=\"sun\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffd44f\"/><stop offset=\"1\" stop-color=\"#f9b929\"/></linearGradient><linearGradient id=\"glass\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\" stop-opacity=\"0.84\"/><stop offset=\"1\" stop-color=\"#f2f7ff\" stop-opacity=\"0.72\"/></linearGradient><linearGradient id=\"rimFade\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff\"/><stop offset=\"0.7\" stop-color=\"#fff\" stop-opacity=\"0.3\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0.15\"/></linearGradient><mask id=\"rimMask\"><rect width=\"1024\" height=\"1024\" fill=\"url(#rimFade)\"/></mask><clipPath id=\"cloudClip\"><path d=\"M 747.0 782 H 376.0 A 150 150 0 0 1 343.4 485.6 A 46 46 0 0 0 376.8 455.8 A 196 196 0 0 1 752.5 473.7 A 46 46 0 0 0 784.8 507.2 A 140 140 0 0 1 747.0 782 Z\"/></clipPath><filter id=\"frost\" x=\"-10%\" y=\"-10%\" width=\"120%\" height=\"120%\"><feGaussianBlur stdDeviation=\"9\"/></filter><filter id=\"shade\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\"><feGaussianBlur stdDeviation=\"18\"/></filter></defs><rect width=\"1024\" height=\"1024\" fill=\"url(#sky)\"/><circle cx=\"320\" cy=\"392\" r=\"192\" fill=\"url(#sun)\"/><path d=\"M 747.0 782 H 376.0 A 150 150 0 0 1 343.4 485.6 A 46 46 0 0 0 376.8 455.8 A 196 196 0 0 1 752.5 473.7 A 46 46 0 0 0 784.8 507.2 A 140 140 0 0 1 747.0 782 Z\" fill=\"#0b3a9e\" fill-opacity=\"0.16\" filter=\"url(#shade)\" transform=\"translate(0 16)\"/><g clip-path=\"url(#cloudClip)\"><g filter=\"url(#frost)\"><rect width=\"1024\" height=\"1024\" fill=\"url(#sky)\"/><circle cx=\"320\" cy=\"392\" r=\"192\" fill=\"url(#sun)\"/></g><path d=\"M 747.0 782 H 376.0 A 150 150 0 0 1 343.4 485.6 A 46 46 0 0 0 376.8 455.8 A 196 196 0 0 1 752.5 473.7 A 46 46 0 0 0 784.8 507.2 A 140 140 0 0 1 747.0 782 Z\" fill=\"url(#glass)\"/></g><path d=\"M 747.0 782 H 376.0 A 150 150 0 0 1 343.4 485.6 A 46 46 0 0 0 376.8 455.8 A 196 196 0 0 1 752.5 473.7 A 46 46 0 0 0 784.8 507.2 A 140 140 0 0 1 747.0 782 Z\" fill=\"none\" stroke=\"#ffffff\" stroke-opacity=\"0.85\" stroke-width=\"5\" mask=\"url(#rimMask)\"/></svg>","fitness":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1024 1024\"><defs><linearGradient id=\"sky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ff8457\"/><stop offset=\"1\" stop-color=\"#ee4b2f\"/></linearGradient><linearGradient id=\"sun\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffd85a\"/><stop offset=\"1\" stop-color=\"#ffb52e\"/></linearGradient><linearGradient id=\"glass\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\" stop-opacity=\"0.84\"/><stop offset=\"1\" stop-color=\"#fff4f0\" stop-opacity=\"0.72\"/></linearGradient><linearGradient id=\"rimFade\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff\"/><stop offset=\"0.7\" stop-color=\"#fff\" stop-opacity=\"0.3\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0.15\"/></linearGradient><mask id=\"rimMask\"><rect width=\"1024\" height=\"1024\" fill=\"url(#rimFade)\"/></mask><clipPath id=\"wheelClip\"><path clip-rule=\"evenodd\" d=\"M 512 270 A 290 290 0 1 1 511.9 270 Z M 512 380 A 180 180 0 1 0 512.1 380 Z\"/></clipPath><filter id=\"frost\" x=\"-10%\" y=\"-10%\" width=\"120%\" height=\"120%\"><feGaussianBlur stdDeviation=\"9\"/></filter><filter id=\"shade\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\"><feGaussianBlur stdDeviation=\"18\"/></filter></defs><rect width=\"1024\" height=\"1024\" fill=\"url(#sky)\"/><circle cx=\"700\" cy=\"330\" r=\"150\" fill=\"url(#sun)\"/><path fill-rule=\"evenodd\" d=\"M 512 270 A 290 290 0 1 1 511.9 270 Z M 512 380 A 180 180 0 1 0 512.1 380 Z\" fill=\"#8f1d0b\" fill-opacity=\"0.18\" filter=\"url(#shade)\" transform=\"translate(0 16)\"/><g clip-path=\"url(#wheelClip)\"><g filter=\"url(#frost)\"><rect width=\"1024\" height=\"1024\" fill=\"url(#sky)\"/><circle cx=\"700\" cy=\"330\" r=\"150\" fill=\"url(#sun)\"/></g><rect width=\"1024\" height=\"1024\" fill=\"url(#glass)\"/></g><path fill-rule=\"evenodd\" d=\"M 512 270 A 290 290 0 1 1 511.9 270 Z M 512 380 A 180 180 0 1 0 512.1 380 Z\" fill=\"none\" stroke=\"#ffffff\" stroke-opacity=\"0.85\" stroke-width=\"5\" mask=\"url(#rimMask)\"/></svg>","markets":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1024 1024\"><defs><linearGradient id=\"sky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#4fd98d\"/><stop offset=\"1\" stop-color=\"#169a5b\"/></linearGradient><linearGradient id=\"sun\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffd85a\"/><stop offset=\"1\" stop-color=\"#ffb52e\"/></linearGradient><linearGradient id=\"glass\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\" stop-opacity=\"0.86\"/><stop offset=\"1\" stop-color=\"#effff5\" stop-opacity=\"0.72\"/></linearGradient><linearGradient id=\"rimFade\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff\"/><stop offset=\"0.7\" stop-color=\"#fff\" stop-opacity=\"0.3\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0.15\"/></linearGradient><mask id=\"rimMask\"><rect width=\"1024\" height=\"1024\" fill=\"url(#rimFade)\"/></mask><clipPath id=\"barsClip\"><path d=\"M 294 560 H 346 A 44 44 0 0 1 390 604 V 748 A 44 44 0 0 1 346 792 H 294 A 44 44 0 0 1 250 748 V 604 A 44 44 0 0 1 294 560 Z M 486 442 H 538 A 44 44 0 0 1 582 486 V 748 A 44 44 0 0 1 538 792 H 486 A 44 44 0 0 1 442 748 V 486 A 44 44 0 0 1 486 442 Z M 678 318 H 730 A 44 44 0 0 1 774 362 V 748 A 44 44 0 0 1 730 792 H 678 A 44 44 0 0 1 634 748 V 362 A 44 44 0 0 1 678 318 Z\"/></clipPath><filter id=\"frost\" x=\"-10%\" y=\"-10%\" width=\"120%\" height=\"120%\"><feGaussianBlur stdDeviation=\"9\"/></filter><filter id=\"shade\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\"><feGaussianBlur stdDeviation=\"18\"/></filter></defs><rect width=\"1024\" height=\"1024\" fill=\"url(#sky)\"/><circle cx=\"720\" cy=\"300\" r=\"150\" fill=\"url(#sun)\"/><path d=\"M 294 560 H 346 A 44 44 0 0 1 390 604 V 748 A 44 44 0 0 1 346 792 H 294 A 44 44 0 0 1 250 748 V 604 A 44 44 0 0 1 294 560 Z M 486 442 H 538 A 44 44 0 0 1 582 486 V 748 A 44 44 0 0 1 538 792 H 486 A 44 44 0 0 1 442 748 V 486 A 44 44 0 0 1 486 442 Z M 678 318 H 730 A 44 44 0 0 1 774 362 V 748 A 44 44 0 0 1 730 792 H 678 A 44 44 0 0 1 634 748 V 362 A 44 44 0 0 1 678 318 Z\" fill=\"#05502b\" fill-opacity=\"0.2\" filter=\"url(#shade)\" transform=\"translate(0 16)\"/><g clip-path=\"url(#barsClip)\"><g filter=\"url(#frost)\"><rect width=\"1024\" height=\"1024\" fill=\"url(#sky)\"/><circle cx=\"720\" cy=\"300\" r=\"150\" fill=\"url(#sun)\"/></g><rect width=\"1024\" height=\"1024\" fill=\"url(#glass)\"/></g><path d=\"M 294 560 H 346 A 44 44 0 0 1 390 604 V 748 A 44 44 0 0 1 346 792 H 294 A 44 44 0 0 1 250 748 V 604 A 44 44 0 0 1 294 560 Z M 486 442 H 538 A 44 44 0 0 1 582 486 V 748 A 44 44 0 0 1 538 792 H 486 A 44 44 0 0 1 442 748 V 486 A 44 44 0 0 1 486 442 Z M 678 318 H 730 A 44 44 0 0 1 774 362 V 748 A 44 44 0 0 1 730 792 H 678 A 44 44 0 0 1 634 748 V 362 A 44 44 0 0 1 678 318 Z\" fill=\"none\" stroke=\"#ffffff\" stroke-opacity=\"0.85\" stroke-width=\"5\" mask=\"url(#rimMask)\"/></svg>","mail":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1024 1024\"><defs><linearGradient id=\"sky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#3fd0c6\"/><stop offset=\"1\" stop-color=\"#119a95\"/></linearGradient><linearGradient id=\"sun\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffd85a\"/><stop offset=\"1\" stop-color=\"#ffb52e\"/></linearGradient><linearGradient id=\"glass\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\" stop-opacity=\"0.84\"/><stop offset=\"1\" stop-color=\"#effffd\" stop-opacity=\"0.72\"/></linearGradient><linearGradient id=\"rimFade\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff\"/><stop offset=\"0.7\" stop-color=\"#fff\" stop-opacity=\"0.3\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0.15\"/></linearGradient><mask id=\"rimMask\"><rect width=\"1024\" height=\"1024\" fill=\"url(#rimFade)\"/></mask><clipPath id=\"envClip\"><path d=\"M 286 372 H 738 A 78 78 0 0 1 816 450 V 728 A 78 78 0 0 1 738 806 H 286 A 78 78 0 0 1 208 728 V 450 A 78 78 0 0 1 286 372 Z\"/></clipPath><filter id=\"frost\" x=\"-10%\" y=\"-10%\" width=\"120%\" height=\"120%\"><feGaussianBlur stdDeviation=\"9\"/></filter><filter id=\"shade\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\"><feGaussianBlur stdDeviation=\"18\"/></filter></defs><rect width=\"1024\" height=\"1024\" fill=\"url(#sky)\"/><circle cx=\"712\" cy=\"330\" r=\"168\" fill=\"url(#sun)\"/><path d=\"M 286 372 H 738 A 78 78 0 0 1 816 450 V 728 A 78 78 0 0 1 738 806 H 286 A 78 78 0 0 1 208 728 V 450 A 78 78 0 0 1 286 372 Z\" fill=\"#05534f\" fill-opacity=\"0.2\" filter=\"url(#shade)\" transform=\"translate(0 16)\"/><g clip-path=\"url(#envClip)\"><g filter=\"url(#frost)\"><rect width=\"1024\" height=\"1024\" fill=\"url(#sky)\"/><circle cx=\"712\" cy=\"330\" r=\"168\" fill=\"url(#sun)\"/></g><rect width=\"1024\" height=\"1024\" fill=\"url(#glass)\"/><path d=\"M 240 404 L 512 610 L 784 404\" fill=\"none\" stroke=\"#05534f\" stroke-opacity=\"0.16\" stroke-width=\"22\" stroke-linecap=\"round\" stroke-linejoin=\"round\" filter=\"url(#frost)\" transform=\"translate(0 6)\"/><path d=\"M 240 404 L 512 610 L 784 404\" fill=\"none\" stroke=\"#ffffff\" stroke-opacity=\"0.95\" stroke-width=\"14\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></g><path d=\"M 286 372 H 738 A 78 78 0 0 1 816 450 V 728 A 78 78 0 0 1 738 806 H 286 A 78 78 0 0 1 208 728 V 450 A 78 78 0 0 1 286 372 Z\" fill=\"none\" stroke=\"#ffffff\" stroke-opacity=\"0.85\" stroke-width=\"5\" mask=\"url(#rimMask)\"/></svg>","account":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1024 1024\"><defs><linearGradient id=\"sky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#7186ff\"/><stop offset=\"1\" stop-color=\"#4a45dc\"/></linearGradient><linearGradient id=\"head\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffc38f\"/><stop offset=\"1\" stop-color=\"#ff8d5c\"/></linearGradient><linearGradient id=\"glass\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\" stop-opacity=\"0.84\"/><stop offset=\"1\" stop-color=\"#f3f4ff\" stop-opacity=\"0.72\"/></linearGradient><linearGradient id=\"rimFade\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff\"/><stop offset=\"0.7\" stop-color=\"#fff\" stop-opacity=\"0.3\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0.15\"/></linearGradient><mask id=\"rimMask\"><rect width=\"1024\" height=\"1024\" fill=\"url(#rimFade)\"/></mask><clipPath id=\"bodyClip\"><path d=\"M 328 827 A 104 104 0 0 1 224 723 V 703 C 224 627 342 507 512 507 C 682 507 800 627 800 703 V 723 A 104 104 0 0 1 696 827 Z\"/></clipPath><filter id=\"frost\" x=\"-10%\" y=\"-10%\" width=\"120%\" height=\"120%\"><feGaussianBlur stdDeviation=\"9\"/></filter><filter id=\"shade\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\"><feGaussianBlur stdDeviation=\"18\"/></filter></defs><rect width=\"1024\" height=\"1024\" fill=\"url(#sky)\"/><circle cx=\"512\" cy=\"367\" r=\"170\" fill=\"url(#head)\"/><path d=\"M 328 827 A 104 104 0 0 1 224 723 V 703 C 224 627 342 507 512 507 C 682 507 800 627 800 703 V 723 A 104 104 0 0 1 696 827 Z\" fill=\"#1c1a8f\" fill-opacity=\"0.18\" filter=\"url(#shade)\" transform=\"translate(0 16)\"/><g clip-path=\"url(#bodyClip)\"><g filter=\"url(#frost)\"><rect width=\"1024\" height=\"1024\" fill=\"url(#sky)\"/><circle cx=\"512\" cy=\"367\" r=\"170\" fill=\"url(#head)\"/></g><path d=\"M 328 827 A 104 104 0 0 1 224 723 V 703 C 224 627 342 507 512 507 C 682 507 800 627 800 703 V 723 A 104 104 0 0 1 696 827 Z\" fill=\"url(#glass)\"/></g><path d=\"M 328 827 A 104 104 0 0 1 224 723 V 703 C 224 627 342 507 512 507 C 682 507 800 627 800 703 V 723 A 104 104 0 0 1 696 827 Z\" fill=\"none\" stroke=\"#ffffff\" stroke-opacity=\"0.85\" stroke-width=\"5\" mask=\"url(#rimMask)\"/></svg>"};
  const GLYPHS = {
    bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    haptics: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M3 9v6M21 9v6"/>',
    faceid: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 9v1.5M15 9v1.5M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
    at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    rain: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 7.9"/><path d="M9 20l-1 2M13 20l-1 2M17 20l-1 2"/>',
    watch: '<rect x="7" y="6" width="10" height="12" rx="3"/><path d="M9 6l1-3h4l1 3M9 18l1 3h4l1-3"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z"/><path d="m9 12 2 2 4-4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
    data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    back: '<path d="m15 5-7 7 7 7"/>',
    signout: '<path d="M9.5 19.5h-3a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2h3M15.5 16.5 20 12l-4.5-4.5M20 12H9.5"/>',
    install: '<path d="M12 4v12m-5-5 5 5 5-5M5 20h14"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    compose: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    addp: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/>',
    bubble: '<path d="M21 11.5a8.4 8.4 0 0 1-12.2 7.5L3 21l2-5.4A8.4 8.4 0 1 1 21 11.5Z"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
    // (and the ones the hub's sections ask for by name: InFlite Today's framework, ui.icon, today/public/roof/ui.js)
    up: '<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>',
    mic: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    minus: '<path d="M5 12h14"/>',
    more: '<circle cx="5.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18.5" cy="12" r="1.2" fill="currentColor"/>',
    reply: '<path d="M10 8 4 13l6 5"/><path d="M4 13h10a6 6 0 0 1 6 6v1"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4.5 2 4.5H5"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9Z"/>',
    warn: '<path d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9.5v4.5M12 17.3v.1"/>',
    map: '<path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5Z"/><path d="M9 4v13.5M15 6.5V20"/>',
    bird: '<path d="M16 7h.01"/><path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.3-2.3L2 20"/><path d="m20 7 2 .5-2 .5"/><path d="M10 18v3M14 17.8V21"/>',
    gif: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10H8.5a1.5 1.5 0 0 0 0 3H10v-1.5M12.5 9.5v5M15.5 14.5v-5H18M15.5 12H17"/>',
    attachment: '<path d="m21 11-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4L15.5 7"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    heart: '<path d="M19.5 13.6 12 21l-7.5-7.4A5 5 0 1 1 12 7a5 5 0 1 1 7.5 6.6Z"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    inbox: '<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.5 5h13L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    swap: '<path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7"/>',
    trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
    sparkle: '<path d="M12 3c.6 4.4 2.6 6.4 7 7-4.4.6-6.4 2.6-7 7-.6-4.4-2.6-6.4-7-7 4.4-.6 6.4-2.6 7-7Z"/><path d="M19 15.5c.2 1.5.9 2.2 2.5 2.5-1.6.3-2.3 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.3 2.2-1 2.5-2.5Z"/>',
    open: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    device: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    wave: '<path d="M3 12h3l2.5-6 4 13 3-9 2 2H21"/>',
    ride: '<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="m5.5 16.5 4-8h6l3 8M9.5 8.5 12.5 16.5M14 5.5h3"/>',
    medal: '<circle cx="12" cy="15" r="6"/><path d="M8.5 10 6 3h4l2 4 2-4h4l-2.5 7"/><path d="m12 12.5.9 1.7 1.9.3-1.4 1.3.3 1.9-1.7-.9-1.7.9.3-1.9-1.4-1.3 1.9-.3Z"/>',
    strength: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  };
  // (the same glyph, by the other names the apps' sections use for it)
  const ALSO = { photo: "image", edit: "pen", done: "check", later: "clock", chat: "bubble", clip: "attachment", today: "calendar", news: "file", weather: "sun", markets: "trend", fitness: "heart" };
  const svg = (name, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[name] || GLYPHS[ALSO[name]] || ""}</svg>`;
  const urls = {};
  // (an app's icon, by its name or the hub's for it (its sections: chats, finance); one it hasn't, no picture at all, never
  // a broken one)
  const APP_AS = { chats: "chat", finance: "markets", email: "mail" };
  const iconUrl = (a) => { a = APP_AS[a] || a; if (["calendar","notes","people"].includes(a)) return "/apps/"+a+".svg"; return !ICONS[a] ? "" : urls[a] || (urls[a] = URL.createObjectURL(new Blob([ICONS[a]], { type: "image/svg+xml" }))); };
  const el = (tag, cls, ...kids) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    for (const k of kids) if (k != null && k !== false) n.append(k);
    return n;
  };

  // the same short note in every app
  // (read out from a place that's always there, unseen, as the home page's toast is: a note only just put in the page
  // with its words already in it often isn't read out at all)
  const sayEl = el("p", "ifm-say"); sayEl.setAttribute("role", "status"); sayEl.setAttribute("aria-live", "polite");
  document.body?.append(sayEl);
  let noteEl = null, noteT = 0;
  function note(app, title, sub) {
    noteEl?.remove();
    clearTimeout(noteT);
    const img = el("img", "ifm-note-ic"); img.src = iconUrl(app); img.alt = "";
    noteEl = el("div", "ifm-note", img, el("span", "ifm-note-tx", el("b", "", title), sub ? el("small", "", sub) : null));
    document.body.append(noteEl);
    if (!sayEl.isConnected) document.body.append(sayEl);
    sayEl.textContent = "";
    const n = noteEl;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (noteEl !== n) return; n.classList.add("on"); sayEl.textContent = sub ? `${title}. ${sub}` : title; }));
    // (what it said emptied as it goes, so the same words next time are a change, and read out again)
    noteT = setTimeout(() => { n.classList.remove("on"); sayEl.textContent = ""; setTimeout(() => n.remove(), 400); }, 3600);
  }
  // Notifications on this device, asked for in one tap (a phone asks each app for itself, and only from a tap): when
  // the app's opened from the account's Notifications page to turn them on (#notify), or from the menu's row where
  // they're off. What they tell you is the account's. turnOn(): asks the browser first thing, → true once they're on
  // Retire only this surface's own transition; closing chrome is immediately
  // inert and absent from the accessibility tree, even during rapid reopening.
  function retire(layer, surface, now) {
    layer.inert = true; layer.setAttribute("aria-hidden", "true");
    if (now || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return layer.remove();
    const done = () => { clearTimeout(timer); surface.removeEventListener("transitionend", ended); layer.remove(); };
    const ended = (e) => { if (e.target === surface && e.propertyName === "transform") done(); };
    const timer = setTimeout(done, 550);
    surface.addEventListener("transitionend", ended);
  }
  let allowEl = null, allowClose = null;
  function allow(app, line, turnOn) {
    allowClose?.(true);
    const img = el("img", "ifa-ic"); img.src = iconUrl(app); img.alt = "";
    const go = el("button", "ifa-go", "Allow Notifications"), later = el("button", "ifa-later", "Not Now");
    go.type = later.type = "button";
    const sheet = el("div", "ifa-sheet", img, el("h2", "ifa-t", "Notifications on this device"), el("p", "ifa-p", line), go, later);
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", "Notifications on this device");
    const layer = allowEl = el("div", "ifa-layer", sheet), was = document.activeElement;
    const key = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); shut(); }
      else if (e.key === "Tab") {
        e.preventDefault(); const f = [go, later].filter((b) => !b.disabled), i = f.indexOf(document.activeElement);
        f[i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      }
    };
    const shut = (now) => {
      if (allowEl !== layer) return;
      allowEl = allowClose = null; document.removeEventListener("keydown", key, true);
      layer.classList.remove("on"); retire(layer, sheet, now === true);
      if (was?.isConnected) was.focus?.({ preventScroll: true });
    };
    allowClose = shut;
    later.onclick = () => shut();
    layer.addEventListener("pointerdown", (e) => { if (e.target === layer) shut(); });
    go.onclick = async () => {
      go.disabled = true; go.textContent = "Turning On…";
      const on = await Promise.resolve().then(turnOn).catch(() => false);
      if (on) { shut(); note(app, "Notifications on", "On this device"); } else { go.disabled = false; go.textContent = "Allow Notifications"; }
    };
    document.addEventListener("keydown", key, true);
    document.body.append(layer);
    requestAnimationFrame(() => requestAnimationFrame(() => { if (allowEl === layer) layer.classList.add("on"); }));
    go.focus({ preventScroll: true });
  }
  // (opened to turn them on: #notify, taken out of the address, and whether it was there)
  function wantsAllow() {
    if (!/(^#|&)notify(&|$)/.test(location.hash)) return false;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
    return true;
  }
  // this app's version, as it opens: said once if it's new since last time, with what's new in it (news: a line, set
  // beside the app's version with each one that goes out)
  function built(app, build, news) {
    let was = null;
    try { was = localStorage.getItem(`ifl-build:${app}`); localStorage.setItem(`ifl-build:${app}`, build); } catch (_) {}
    if (was && was !== build) setTimeout(() => note(app, `${NAME[app]} updated`, news ? `V${build} · ${news}` : `Now V${build}`), 600);
  }

  // ---- updates, the same in every app ----
  // A new version's looked for as the app opens, every time you come back to it, and every five minutes while it's on
  // the screen (an app on a phone's Home Screen is brought back, not opened again, so looking only as it opened left it
  // days behind): at the app's own address (/version: functions/_version.js), against the version it's running. Once
  // there's one, it's put in at the first moment it's not in your way: straight away if you've only just opened the app
  // or come back to it and not touched it yet (before you'd notice); else once you've left it be for a minute, never
  // while you're typing, in a sheet or a menu, or the app says it's busy (sending, recording, uploading). One that must
  // go in (min: a fix that can't wait) goes in at the first moment you're not busy. Meanwhile the menu's foot has Update
  // instead of its green dot. The new version's files are fetched afresh first, past any copy the app or the browser
  // keeps, so it's never a mix of the old and the new (and if you start on something meanwhile, it waits again); then
  // where you are is kept (the app's save()) and it opens there again (here()); once for each new version, so a copy
  // that's still the old one mid-release isn't loaded over and over.
  // o: { app, build, url (default "version"), field (in its answer, default "build"), busy() → true while it's not to
  //      be interrupted, save() → where you are (to JSON), files: what to fetch afresh where there's no service worker }
  const U = { app: "", build: "", url: "version", field: "build", busy: null, save: null, files: null, ready: null, fresh: "", at: 0, back: Date.now(), touch: 0, going: false, told: "" };
  const typing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || (a.tagName === "INPUT" && !a.readOnly && !/^(button|checkbox|radio|range|submit|reset|file|color)$/.test(a.type))); };
  const busyNow = () => typing() || !!open || !!U.busy?.() ||
    [...document.querySelectorAll("dialog[open], .ifa-layer, [aria-busy='true']")].some(node =>
      node.getClientRects().length && getComputedStyle(node).visibility !== "hidden");
  // Three-part releases follow the legacy two-part series within each major.
  const older = (a, b) => {
    const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
    return (x[0] - y[0] || x.length - y.length || x[1] - y[1] || (x[2] || 0) - (y[2] || 0)) < 0;
  };
  function updates(o) {
    Object.assign(U, o);
    const touched = () => { U.touch = Date.now(); };
    for (const ev of ["pointerdown", "keydown", "wheel"]) addEventListener(ev, touched, { capture: true, passive: true });
    const back = () => { U.back = Date.now(); U.touch = 0; check(true); };
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") back(); });
    addEventListener("pageshow", (e) => { if (e.persisted) back(); });
    addEventListener("online", () => check(true));
    // (a service worker that's noticed the app's files change, as it opened: looked at now)
    navigator.serviceWorker?.addEventListener("message", (e) => { if (/:new$/.test(e.data?.type || "")) check(true); });
    setInterval(() => { if (document.visibilityState === "visible") check(); }, 5 * 60e3);
    navigator.serviceWorker?.addEventListener("controllerchange", () => {
      if (U.ready) { U.ready.retryAt = 0; soon(); }
    });
    setInterval(soon, 4000);
    setTimeout(() => check(true), 2000);     // (as it opens, a moment after: out of the way of its opening)
  }
  async function check(now) {
    const t = Date.now();
    if (!U.app || U.going || t - U.at < (now ? 3e3 : 4 * 60e3)) return;     // (now: back, online, a worker's word, as one)
    U.at = t;
    try {
      const r = await fetch(U.url, { cache: "no-store", credentials: "same-origin" });
      if (r.ok) { const j = await r.json(); offer(j[U.field], j.min); }
    } catch (_) {}
  }
  // the version deployed: from /version, or handed over by an app that asks its server anyway (Mail, as it syncs)
  function offer(build, min) {
    if (!build) return;
    build = String(build);
    if (build === U.build) { U.ready = null; return; }
    if (U.ready?.build !== build) U.ready = { build, at: Date.now(), must: !!min && older(U.build, min) };
    soon();
  }
  function soon() {
    const r = U.ready, t = Date.now();
    if (!r || U.going || t < (r.retryAt || 0) || document.visibilityState !== "visible") return;
    if (busyNow()) return tell();
    const fresh = t - U.back < 8e3 && !U.touch, still = t - (U.touch || U.back) > (window.__iflQuiet || 60e3);     // (__iflQuiet: tests' shorter minute)
    if (fresh || still || r.must) return apply();
    tell();
  }
  // (said once, if it's been waiting a while: it'll go in by itself, or now from the menu)
  function tell() {
    const r = U.ready;
    if (!r || U.told === r.build || Date.now() - r.at < 90e3) return;
    U.told = r.build;
    note(U.app, `A new ${NAME[U.app]} is ready`, r.must ? "It updates as soon as you’re done" : "It updates itself, or tap Update in the menu");
  }
  async function apply(asked) {
    const r = U.ready;
    if (!r || U.going) return;
    // (its files already fetched afresh, the last time it was about to go in: U.fresh, below)
    const key = `ifl-upd:${U.app}`, got = U.fresh === r.build;
    try {
      const k = JSON.parse(sessionStorage.getItem(key) || "null");
      if (!asked && !got && k?.build === r.build && Date.now() - k.at < 10 * 60e3) return;
    } catch (_) {}
    close(true);
    if (busyNow()) {
      if (asked) note(U.app, "Update waiting", "Finish your current task or close the open panel to continue.");
      return;
    }
    U.going = true;
    if (!got) {
      const t = U.touch;
      const result = await afresh();
      if (result !== true || U.ready?.build !== r.build) {
        U.going = false;
        r.retryAt = Date.now() + 30000;
        if (asked) note(U.app, "Update waiting", result === "other-windows"
          ? "Close your other InFlite windows. This one will try again."
          : "The update isn’t ready yet. InFlite will try again.");
        return;
      }
      U.fresh = r.build;
      if (busyNow() || document.hidden || (!asked && !r.must && U.touch !== t)) { U.going = false; return; }
    }
    // Only a real reload needs a loop guard. A blocked install must remain retryable.
    try { sessionStorage.setItem(key, JSON.stringify({build:r.build, at:Date.now()})); } catch (_) {}
    // (where you are kept as it goes, not before the wait: you may have scrolled meanwhile)
    try { const at = U.save?.(); if (at != null) sessionStorage.setItem(`ifl-here:${U.app}`, JSON.stringify({ at, t: Date.now() })); } catch (_) {}
    location.reload();
  }
  // the new version's files, fetched afresh before it loads: a service worker of the app's own for each version (as
  // Weather's) installed with all of them; one that keeps one version's files (Markets', Fitness') asked to fetch them
  // again; and without one, the page and its files asked of the network past the browser's own copy. → false if a new
  // worker was being installed and hasn't taken over (its files not all fetched, or not yet)
  async function afresh() {
    if (U.prepare) return U.prepare(U.ready.build, busyNow);
    const sw = navigator.serviceWorker, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    try {
      const reg = await sw?.getRegistration();
      if (reg) {
        const was = reg.active;
        await Promise.race([reg.update().catch(() => {}), wait(6000)]);
        if (reg.installing || reg.waiting) {
          await Promise.race([new Promise((ok) => sw.addEventListener("controllerchange", ok, { once: true })), wait(10000)]);
          if (reg.active === was) return false;
        }
        const c = sw.controller;
        if (c) await Promise.race([new Promise((ok) => { const ch = new MessageChannel(); ch.port1.onmessage = ok; c.postMessage({ ifl: "renew" }, [ch.port2]); }), wait(8000)]);
      }
      if (U.files) await Promise.race([Promise.all(U.files.map((u) => fetch(u, { cache: "reload", credentials: "same-origin" }).catch(() => null))), wait(4000)]);
    } catch (_) {}
    return true;
  }
  // where you were as it updated (save()), as the new version opens: once, and only if moments ago; else null
  function here(app) {
    try {
      const k = JSON.parse(sessionStorage.getItem(`ifl-here:${app}`) || "null");
      sessionStorage.removeItem(`ifl-here:${app}`);
      return k && Date.now() - k.t < 2 * 60e3 ? k.at : null;
    } catch (_) { return null; }
  }

  // the menu, from your photo: o = { app, build, me: { name, line, photo: an element }, rows: [{ icon, color, label,
  // on, toggle(next) → on, value, warn (the value in amber: it needs you), open }], account(), signOut(), update: a function when a newer version's ready }
  let open = null;
  function close(now) {
    const m = open;
    if (!m) return;
    open = null;
    m.behind?.forEach((c) => { c.inert = false; });
    document.removeEventListener("keydown", m.key, true);
    window.removeEventListener("resize", m.fit);
    window.visualViewport?.removeEventListener("resize", m.fit);
    window.visualViewport?.removeEventListener("scroll", m.fit);
    m.cancelFit();
    // (focus back on your photo, if it was in the menu: else it's left on nothing, and a screen reader starts again at the top)
    if (m.layer.contains(document.activeElement) || document.activeElement === document.body) m.anchor.focus?.({ preventScroll: true });
    m.layer.classList.remove("open");
    m.pop.classList.remove("open");
    m.anchor.setAttribute("aria-expanded", "false");
    m.pop.classList.add("closing"); retire(m.layer, m.pop, now);
    m.onClose?.();
  }
  function menu(anchor, o) {
    if (open) { const same = open.anchor === anchor; close(); if (same) return; }
    const act = (fn) => () => { close(); fn?.(); };
    const photo = el("span", "ifm-photo", o.me.photo || null);
    const card = el("button", "ifm-card", photo, el("span", "ifm-who", el("b", "", o.me.name || "Your account"), o.me.line ? el("small", "", o.me.line) : null));
    card.insertAdjacentHTML("beforeend", svg("chev", "ifm-chev"));
    card.type = "button";
    card.setAttribute("aria-label", `${o.me.name || "You"}: your InFlite account`);
    card.onclick = act(o.account);
    // (the app's rows: "-" between two starts another group; each row's key, data-k, is its handle)
    const drawRows = (list) => {
      const groups = [el("div", "ifm-grp")];
      for (const r of (list || []).filter(Boolean)) {
        if (r === "-") { groups.push(el("div", "ifm-grp")); continue; }
        const rows = groups[groups.length - 1];
        const ic = el("span", `ifm-ic ${r.color || "grey"}`); ic.innerHTML = svg(r.icon);
        if (r.on !== undefined) {
          const sw = el("button", "ifm-switch"); sw.type = "button"; sw.setAttribute("role", "switch");
          sw.setAttribute("aria-checked", String(!!r.on)); sw.setAttribute("aria-label", r.label);
          if (r.key) sw.dataset.k = r.key;
          sw.disabled = !!r.disabled;
          sw.onclick = async () => {
            if (sw.getAttribute("aria-busy") === "true") return;
            const next = sw.getAttribute("aria-checked") !== "true"; sw.setAttribute("aria-checked", String(next));
            sw.setAttribute("aria-busy", "true"); sw.setAttribute("aria-disabled", "true");
            let v; try { v = await r.toggle?.(next); } catch (_) { v = !next; }
            if (typeof v === "boolean") sw.setAttribute("aria-checked", String(v));
            sw.removeAttribute("aria-busy"); sw.removeAttribute("aria-disabled");
          };
          rows.append(el("div", "ifm-row" + (r.disabled ? " off" : ""), ic, el("span", "ifm-l", r.label), sw));
        } else {
          // (a value or none, its chevron in the same column: lined up with every other row's)
          const b = el("button", "ifm-row go", ic, el("span", "ifm-l", r.label), el("span", "ifm-val" + (r.warn ? " ifm-warn" : ""), r.value || ""));
          b.insertAdjacentHTML("beforeend", svg("chev", "ifm-chev"));
          b.type = "button"; b.onclick = r.stay ? () => r.open?.(b) : act(r.open);
          if (r.key) b.dataset.k = r.key;
          rows.append(b);
        }
      }
      return groups.filter((g) => g.childNodes.length);
    };
    // (and last, in every app: Report a Problem, the bug window for anything that isn't right)
    const rowsBox = el("div", "ifm-rows", ...drawRows([...(o.rows || []), "-", { icon: "warn", color: "grey", label: "Report a Problem", key: "bug", open: () => BUG.report() }]));
    const mark = el("img", "ifm-foot-ic"); mark.src = iconUrl(o.app); mark.alt = "";
    // (its foot: the app and its version, quietly, a green dot while it's up to date; a new version waiting, an Update
    // button in the dot's place; and Sign Out, the one round button at the end, named for screen readers)
    const said = (t) => el("span", "ifm-sr", t);
    let status;
    const update = o.update || (U.ready ? () => apply(true) : null);
    if (update) { status = el("button", "ifm-upd"); status.innerHTML = svg("install"); status.append("Update"); status.type = "button"; status.onclick = act(update); }
    else { status = el("span", "ifm-dot", said(" · Up to date")); }
    const out = el("button", "ifm-out", said("Sign Out")); out.insertAdjacentHTML("afterbegin", svg("signout")); out.type = "button"; out.onclick = act(o.signOut);
    const foot = el("div", "ifm-foot", el("span", "ifm-ver", mark, `${NAME[o.app]} ${o.build}`, update ? null : status), update ? status : null, o.signOut ? out : null);
    const pop = el("div", `ifm-pop ifm-in-${o.app}`, card, rowsBox, foot);
    pop.setAttribute("role", "dialog"); pop.setAttribute("aria-modal", "true"); pop.setAttribute("aria-label", "You and your apps");
    const layer = el("div", "ifm-layer", pop);
    layer.addEventListener("pointerdown", (e) => { if (e.target === layer) { e.preventDefault(); close(); } });
    const key = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); anchor.focus?.({ preventScroll: true }); }
      else if (e.key === "Tab") {
        const f = [...pop.querySelectorAll("button:not(:disabled), a[href]")];
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", key, true);
    // (the page behind out of reach while it's open: a screen reader stays in the menu. Not the notes' place, so one
    // said meanwhile (a new version's ready) is still read out)
    const behind = [...document.body.children].filter((c) => !c.inert && c.tagName !== "SCRIPT" && c !== sayEl);
    behind.forEach((c) => { c.inert = true; });
    document.body.append(layer);
    // (under your photo, from where it grows; over it, if your photo's low on the screen. Under it, no taller than the
    // screen leaves it, so on a short one (a phone on its side) it scrolls, and its foot's never out of reach below;
    // fitted again as what's in sight changes while it's open: the keyboard going as the menu takes the focus from a
    // field, which left it short, or the phone turned)
    const fitNow = () => {
      const vv = window.visualViewport, y = vv?.offsetTop || 0, x = vv?.offsetLeft || 0;
      const H = Math.min(window.innerHeight, vv?.height || Infinity), W = Math.min(window.innerWidth, vv?.width || Infinity);
      const r = anchor.getBoundingClientRect();
      pop.style.maxHeight = `${Math.max(0, H - 24)}px`;
      const roomBelow = y + H - r.bottom - 22, roomAbove = r.top - y - 22;
      const below = pop.offsetHeight <= roomBelow || roomBelow >= roomAbove;
      pop.style.maxHeight = `${Math.max(0, Math.min(H - 24, below ? roomBelow : roomAbove))}px`;
      const left = Math.max(x + 12, Math.min(r.left - 2, x + W - pop.offsetWidth - 12));
      const top = Math.max(y + 12, Math.min(below ? r.bottom + 10 : r.top - 10 - pop.offsetHeight, y + H - pop.offsetHeight - 12));
      pop.style.top = `${top}px`;
      pop.style.left = `${left}px`;
      pop.style.transformOrigin = `${r.left + r.width / 2 - left}px ${below ? "-10px" : "calc(100% + 10px)"}`;
    };
    let fitFrame = 0;
    const fit = () => { if (!fitFrame) fitFrame = requestAnimationFrame(() => { fitFrame = 0; if (open?.layer === layer) fitNow(); }); };
    const cancelFit = () => { cancelAnimationFrame(fitFrame); fitFrame = 0; };
    fitNow();
    window.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    anchor.setAttribute("aria-expanded", "true");
    open = { anchor, layer, pop, key, fit, cancelFit, behind, onClose: o.onClose, redraw: (list) => {
      // (the focus kept on the row it was on, by its key)
      const k = document.activeElement?.dataset?.k;
      rowsBox.replaceChildren(...drawRows(list));
      fitNow();
      if (k) rowsBox.querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true });
    } };
    requestAnimationFrame(() => requestAnimationFrame(() => { if (open?.layer === layer) { layer.classList.add("open"); pop.classList.add("open"); } }));
    card.focus({ preventScroll: true });
  }
  // InFlite's header, the same in every app: your photo (InFlite's menu; signed out, an outline that signs in) · the
  // screen's name, large, with its one line under it (a ▾ after the name when tapping it switches) · the app's actions in
  // one capsule. Scrolled, the same row, compact, on a soft glass band: --p, from 0 to 1 over the first 64px, set on each
  // .ifh in what's scrolled (watch), and again whenever the page is drawn anew (settle)
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // o: { me: your photo's html (none: signed out), meAttrs, title, pickAttrs (set: the name's a button, with ▾), line: html,
  //      acts: [{ icon: a glyph's name or svg html, label, attrs }] } (attrs: the app's own, as html: data-act="…", id="…")
  function headerHtml(o) {
    const me = `<button type="button" class="ifh-me${o.me ? "" : " out"}" aria-label="${o.me ? "You and your apps" : "Sign in"}" aria-haspopup="${o.me ? "dialog" : "false"}" ${o.meAttrs || ""}>${o.me || svg("person")}</button>`;
    const name = o.pickAttrs != null ? `<button type="button" class="ifh-pick" ${o.pickAttrs}><span>${esc(o.title)}</span>${svg("down", "ifh-down")}</button>` : esc(o.title);
    const acts = (o.acts || []).filter(Boolean).map((a) => `<button type="button" class="ifh-act" aria-label="${esc(a.label)}" title="${esc(a.label)}" ${a.attrs || ""}>${GLYPHS[a.icon] ? svg(a.icon) : a.icon}</button>`).join("");
    return `<header class="ifh${o.cls ? " " + o.cls : ""}">${me}<div class="ifh-t"><h1 class="ifh-name">${name}</h1><span class="ifh-line">${o.line || ""}</span></div><div class="ifh-acts">${acts}</div></header>`;
  }
  // as an element, with what's tapped wired: o.onMe(button), o.onPick(button), each act's onclick(button)
  function header(o) {
    const t = document.createElement("template");
    t.innerHTML = headerHtml({ ...o, pickAttrs: o.onPick ? o.pickAttrs || "" : o.pickAttrs });
    const hd = t.content.firstElementChild;
    if (o.me instanceof Node) { const b = hd.querySelector(".ifh-me"); b.replaceChildren(o.me); b.classList.remove("out"); b.setAttribute("aria-label", "You and your apps"); }
    if (o.onMe) hd.querySelector(".ifh-me").onclick = (e) => o.onMe(e.currentTarget);
    if (o.onPick) hd.querySelector(".ifh-pick").onclick = (e) => o.onPick(e.currentTarget);
    if (o.lineNode) hd.querySelector(".ifh-line").replaceChildren(o.lineNode);
    hd.querySelectorAll(".ifh-act").forEach((b, i) => { const a = (o.acts || []).filter(Boolean)[i]; if (a?.onclick) b.onclick = (e) => a.onclick(e.currentTarget); });
    return hd;
  }
  const watched = new Set();
  // (--p is 0 or 1, never a fraction tracking the finger: the header goes compact past 28px and back above 8px, and CSS
  // animates the change in one smooth movement (menu.css registers --p), instead of a resize on every scroll frame)
  // Keep selection behaviour local to the app; leave browser zoom gestures alone.
  if (!globalThis.__iflSelectionGuard && typeof document !== "undefined") {
    globalThis.__iflSelectionGuard = true;
    const typing = (t) => t && t.closest?.("input, textarea, select, [contenteditable]");
    document.addEventListener("copy", (e) => { if (!typing(e.target)) e.preventDefault(); });
    document.addEventListener("selectstart", (e) => { if (!typing(e.target)) e.preventDefault(); });
  }
  const upNow = new WeakMap();
  function settle(t = window) {
    const y = t === window ? scrollY : t.scrollTop, was = upNow.get(t) || false, up = was ? y > 8 : y > 28;
    upNow.set(t, up);
    for (const hd of (t === window ? document : t).querySelectorAll(".ifh")) { if (hd.style.getPropertyValue("--p") !== (up ? "1" : "0")) hd.style.setProperty("--p", up ? "1" : "0"); hd.classList.toggle("ifh-up", up); }
  }
  function watch(t = window) {
    if (!watched.has(t)) { watched.add(t); let q = 0; t.addEventListener("scroll", () => { if (!q) q = requestAnimationFrame(() => { q = 0; settle(t); }); }, { passive: true }); }
    settle(t);
  }
  const glyph = (name) => svg(name);

  // (the open menu's rows drawn again, as what they say changes: one that's come or gone)
  const redraw = (rows) => open?.redraw(rows);

  // ---- the hub: every app a page of inflite.ai, in one window ----
  // At inflite.ai, Today, Apps and You are one page (/, /#apps, /#you), and Chats, Weather, Fitness and Markets are pages
  // beside it (/chats/, /weather/, /fitness/, /markets/), each fetched from the app's own address by the site's Worker,
  // which marks each one it serves with a meta tag named ifl-hub, its content the app's path ("/weather/"; Today's own page has "/"). That
  // marker, and never the address, is what says an app is at the hub: at chat.inflite.ai, chat.localhost or a test's
  // address there's none, and every app is exactly what it was. (Mail stays at its own address, framed at /mail/.)
  //   on, base           the marker's there; what it says ("" where it isn't)
  //   go(url)            an app's own address as the hub's: https://chat.<site>/#x → /chats/#x, weather. → /weather/,
  //                      fitness. → /fitness/, finance. → /markets/, email. → /mail/, <site>/ → /; account., auth. and
  //                      any other site as they are (a test's site, ifl.test, the same way); off the hub, url as it is
  //   href(app, section) an app at a section: ("weather", "radar") → "/weather/#radar", ("markets", "s=TSCO") →
  //                      "/markets/#s=TSCO", ("chat", "open=<id>") → "/chats/#open=<id>"; off the hub, null (the hub's
  //                      paths aren't pages at an app's own address: the app links its own way, as it always has)
  //   tabs(el, current)  Today · Chats · Apps · You, the hub's tab bar, into el; current (its key: today, chats, apps or
  //                      you) marked; off the hub, el left as it is
  //   back()             back where you came from in the window (the breadcrumb, below), else to Apps; never history's
  //                      own back (Mail keeps history of its own, and an app opened from a notification has none). → true;
  //                      off the hub, nothing done: false
  //   chat()             Chat's engine: Chat's own page (/chats/?engine=1) in a frame over this one, unseen until it shows
  //                      its send sheet, which sends a card without leaving. A promise of it (its IFLChat, ready), or of
  //                      null: not ready (signed out of Chats, its key not here yet, locked), or no answer in 15 seconds.
  //                      Made on first use, kept while the page is open, dropped after 10 minutes out of sight
  //   send(words, packed, { to })   a card to a friend: the engine's sheet over this page, else Chats' own, which comes
  //                      back here after (#share=…&card=…&back=<this page>). → a promise of what the engine's sheet says,
  //                      or true once it's gone to Chats'; off the hub, of false, nothing done (the app sends its own
  //                      way, chat.<site>/#share=…, as it always has)
  //   sent(say), closed()           the engine's word that it's sent (the frame put away, and "Sent to Pat. You’re still
  //                      here" said) or that its sheet's shut (put away)
  //   signIn()           a signed-out app at the hub signs in by Today's own trip (never waiting on Chat's key, which
  //                      only Chats needs), and comes back here. → true; off the hub,
  //                      nothing done: false
  //   moved(app, { off })           an old Home Screen icon (off the hub, opened from the Home Screen, filling it: never
  //                      iOS's small browser, which a link from another Home Screen app opens): once, the card saying
  //                      InFlite is one app now, with How to Add and Turn Off Notifications Here (off). → true if shown
  //   degrade(links)     this page of the hub runs as the apps did before it (its Worker can't serve them yet: Today's
  //                      /api/hub says not ready): go, href and the tabs give the apps' own addresses (links: { chat,
  //                      weather, fitness, finance, email }, each an origin; else <app>.<site>), send goes to
  //                      chat.<site>/#share=…, and there's no engine. degraded: whether it does
  // The breadcrumb: where a page of the hub was left from, for its Back (Chat's pages send no Referer). Written, as the
  // page you're on (its path, ≤ 200 characters), by go and href to another page, the tabs and links to one, and a
  // notification opened on another page; read once as a page opens (what it was left from); taken as Back goes, so Back
  // never bounces between two pages.
  // A notification tapped while a page of the hub is open: the root worker (/sw.js) posts { ifl: "open", url } to the
  // window, and the page goes there (a path of this site's only), in the same window; within an app, its hashchange.
  // Sent from Chats' own sheet (send's way through Chats): sessionStorage["ifl-sent"], said once here as the page opens.
  const CRUMB = "ifl-crumb", SENT = "ifl-sent";
  const SUBS = { chat: "/chats/", weather: "/weather/", fitness: "/fitness/", finance: "/markets/", email: "/mail/" };
  const HUB_APPS = { today: "/", chat: "/chats/", chats: "/chats/", weather: "/weather/", fitness: "/fitness/", markets: "/markets/", mail: "/mail/" };
  // (each hub path's app, by its own address's first part: degraded, the way back to it)
  const OWN = { chats: "chat", weather: "weather", fitness: "fitness", markets: "finance", mail: "email" };
  // (keys, not words: no app's copy but Today's names Today as an app, iflmenu.test.mjs)
  const TABS = { today: ["Today", "/", "sun"], chats: ["Chats", "/chats/", "bubble"], apps: ["Apps", "/#apps", "grid"], you: ["Settings", "/#settings", "sliders"] };
  const marker = typeof document !== "undefined" ? document.querySelector?.('meta[name="ifl-hub"]') : null;
  // (a path of this site's: starts /, not //, no \ and nothing unseen (a tab or a new line, which an address drops, so
  // "/\n/x" would be "//x"), no more than 200 characters)
  const ownPath = (p) => typeof p === "string" && p.length <= 200 && /^\/(?!\/)/.test(p) && !/[\\\u0000-\u001f\u007f]/.test(p);
  const pageOf = (p) => { try { return new URL(p, location.origin).pathname; } catch (_) { return null; } };
  const store = () => { try { return sessionStorage; } catch (_) { return null; } };
  const crumb = () => { const p = location.pathname + location.hash; try { if (ownPath(p)) store()?.setItem(CRUMB, p); } catch (_) {} };
  // (what this page was left from, read as it opens: its own later writes are for the page it goes to next)
  const cameFrom = (() => { try { const c = store()?.getItem(CRUMB); return ownPath(c) ? c : null; } catch (_) { return null; } })();
  const leaving = (p) => ownPath(p) && pageOf(p) !== location.pathname;
  const standalone = () => { try { return navigator.standalone === true || !!matchMedia?.("(display-mode: standalone)").matches; } catch (_) { return false; } };
  // (the app's own Home Screen icon, filling the screen: not iOS's small browser, which a link from another Home Screen
  // app opens it in, "standalone" too but under its own bars and short of the screen, where moved()'s card would cover
  // the page. On an iPhone or iPad (navigator.standalone): filling the screen from top to bottom (upright, its height; on
  // its side, its short side: the small browser's bars leave it short either way), or running up behind the status bar
  // (a top inset: every app's page is viewport-fit=cover); elsewhere, standalone is enough)
  const ownIcon = () => {
    if (navigator.standalone !== true) return true;
    try {
      const w = window.screen?.width || 0, h = window.screen?.height || 0;
      const tall = matchMedia("(orientation: portrait)").matches ? h : (w && h ? Math.min(w, h) : w || h);
      if (tall && innerHeight >= tall - 2) return true;
      const p = document.createElement("div");
      p.style.cssText = "position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none";
      document.body.append(p);
      const inset = p.offsetHeight;
      p.remove();
      return inset > 0;
    } catch (_) { return true; }
  };
  // The screen's foot, on an iPhone's or iPad's Home Screen: iOS can lay the page out shorter than the screen (by about
  // the status bar's height, after a while away, or from the start), and what's fixed to its foot (a background, the tab
  // bar, a sheet) then stops that much above the screen's bottom, with the page's own colour showing under it. The gap,
  // measured against the screen itself, is --fix-gap on html, for each app's styles to take back (markets/app.js did it
  // first). Only filling the screen, behind the status bar (not iOS's small browser, short of it by its own bars); never
  // the keyboard (that shortens the visual viewport, not innerHeight).
  const fitScreen = () => {
    if (navigator.standalone !== true || !window.screen?.width || !window.screen?.height) return;
    const doc = document.documentElement;
    const behind = () => {
      if (!matchMedia("(orientation: portrait)").matches) return true;
      const p = document.createElement("div");
      p.style.cssText = "position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none";
      document.body.append(p);
      const t = p.offsetHeight;
      p.remove();
      return t > 0;
    };
    const fit = () => {
      try {
        const portrait = matchMedia("(orientation: portrait)").matches, a = screen.width, b = screen.height;
        const w = portrait ? Math.min(a, b) : Math.max(a, b), h = portrait ? Math.max(a, b) : Math.min(a, b);
        const gap = Math.abs(innerWidth - w) < 2 && behind() ? Math.round(h - innerHeight) : 0;
        doc.style.setProperty("--fix-gap", `${gap > 0 && gap < 120 ? gap : 0}px`);
      } catch (_) {}
    };
    fit();
    for (const ev of ["resize", "pageshow", "focus"]) addEventListener(ev, fit);
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && fit());
    addEventListener("orientationchange", () => setTimeout(fit, 300));
  };
  if (document.body) fitScreen(); else document.addEventListener("DOMContentLoaded", fitScreen, { once: true });
  // degraded: the apps' own addresses (degrade's links, else <app>.<site>), and a hub path back to its app's
  let links = {};
  const hubSite = () => location.hostname === "os.inflite.ai" ? "inflite.ai" : location.host.replace(/^next\./, "");
  const origin = (sub) => /(^|\.)inflite\.ai$/.test(location.hostname)
    ? `https://inflite.ai${SUBS[sub]?.slice(0, -1) || "/" + sub}`
    : links[sub] || `${location.protocol}//${sub}.${hubSite()}`;
  const ownAt = (p) => { const m = /^\/(chats|weather|fitness|markets|mail)(?=$|[/?#])\/?([\s\S]*)$/.exec(p); return m ? `${origin(OWN[m[1]])}/${m[2]}` : null; };
  const stillHere = (say) => (/still here/i.test(say) ? say : `${say.replace(/[.\s]+$/, "")}. You’re still here`);
  const hub = {
    on: !!marker,
    base: marker ? marker.getAttribute("content") || "/" : "",
    degraded: false,
    go(url) {
      if (!hub.on) return url;
      let u;
      try { u = new URL(String(url), location.href); } catch (_) { return url; }
      if (!/^https?:$/.test(u.protocol) || u.username || u.password) return url;
      // (the site: this page's, the staging hub's next. taken off, so its links to the apps' own addresses come here too)
      const site = hubSite(), rest = u.pathname + u.search + u.hash, sub = /^([a-z]+)\.(.+)$/.exec(u.host);
      let p = null;
      if (u.host === location.host || u.host === site) p = rest;
      else if (sub && sub[2] === site && SUBS[sub[1]]) p = SUBS[sub[1]].slice(0, -1) + rest;
      if (p == null) return url;
      if (hub.degraded) return ownAt(p) || (ownPath(p) ? p : url);
      if (leaving(p)) crumb();
      return p;
    },
    settings(section = "") {
      const path = "/#settings" + (section ? "=" + encodeURIComponent(section) : "");
      if (hub.on) return path;
      return /(^|\.)inflite\.ai$/.test(location.hostname) ? "https://inflite.ai" + path : null;
    },
    href(app, section = "") {
      if (!hub.on) return null;
      const s = String(section || ""), p = (HUB_APPS[app] || "/") + (!s ? "" : /^[#?]/.test(s) ? s : "#" + s);
      if (hub.degraded) return ownAt(p) || p;
      if (leaving(p)) crumb();
      return p;
    },
    tabs(nav, current) {
      if (!nav || !hub.on) return nav;
      if (nav.tagName !== "NAV") nav.setAttribute("role", "navigation");
      nav.setAttribute("aria-label", "InFlite");
      nav.classList.add("ifl-tabs");
      nav.replaceChildren(...Object.entries(TABS).map(([k, [label, to, icon]]) => {
        const a = document.createElement("a"), href = hub.degraded ? ownAt(to) || to : to;
        a.className = "ifl-tab"; a.href = href; a.dataset.tab = k;
        a.insertAdjacentHTML("afterbegin", svg(icon, "ifl-tab-ic"));
        a.append(el("span", "ifl-tab-l", label));
        if (k === current) a.setAttribute("aria-current", "page");
        a.addEventListener("click", () => { if (!hub.degraded && leaving(to)) crumb(); });
        return a;
      }));
      return nav;
    },
    back() {
      if (!hub.on) return false;
      const to = cameFrom && pageOf(cameFrom) !== location.pathname ? cameFrom : "/#apps";
      try { store()?.removeItem(CRUMB); } catch (_) {}
      location.assign(to);
      return true;
    },
    chat,
    send(words, packed, { to } = {}) {
      if (!hub.on) return Promise.resolve(false);
      const card = typeof packed === "string" && /^[A-Za-z0-9_-]+$/.test(packed) ? "&card=" + packed : "";
      if (hub.degraded) {
        location.assign(`${origin("chat")}/#share=${encodeURIComponent(String(words ?? ""))}${card}`);
        return Promise.resolve(true);
      }
      return hub.chat().then((c) => {
        if (c && c.state === "ready") return c.share(words, packed, { to });
        location.assign("/chats/#share=" + encodeURIComponent(String(words ?? "")) + card + "&back=" + encodeURIComponent(location.pathname + location.hash));
        return true;
      });
    },
    sent(say) { hide(); if (say) toast(stillHere(String(say).slice(0, 200))); },
    closed() { hide(); },
    signIn() {
      if (!hub.on || hub.degraded) return false;
      // (Today's own trip, on every device, and back here: no app but Chats needs Chat's key, and Chats asks to unlock
      // itself the first time it's opened)
      location.assign("/#signin-today&then=" + encodeURIComponent(location.pathname + location.hash));
      return true;
    },
    moved(app, { off } = {}) {
      if (hub.on || !standalone() || !document.body || !NAME[app] || !ownIcon()) return false;
      const k = `ifl-moved:${app}`;
      try { if (localStorage.getItem(k)) return false; localStorage.setItem(k, String(Date.now())); } catch (_) { return false; }
      movedCard(app, typeof off === "function" ? off : null);
      return true;
    },
    degrade(own = {}) {
      if (!hub.on) return false;
      links = {};
      for (const k of Object.values(OWN)) if (typeof own?.[k] === "string" && /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(own[k])) links[k] = own[k];
      hub.degraded = true;
      dropEngine();
      return true;
    },
  };

  // Chat's engine: /chats/?engine=1 in a frame over the page, its IFLChat once it says it's ready (ifl-chat-ready, on
  // this window), and the frame seen only while it shows its sheet (put away by sent or closed, or when its answer says
  // no sheet is showing). The frame is in a dialog of its own: shown, the dialog's modal, so it's in the top layer, over
  // every sheet of the page's own (a modal one too, which would otherwise make it inert) and the only thing a tap
  // reaches; put away, the dialog's shut but still laid out (unseen, never in the way of a tap: menu.css), so the engine
  // runs on and its sheet opens at once. The frame is never moved (that would load it again)
  const ENGINE_WAIT = 15e3, ENGINE_DROP = 10 * 60e3;
  let engine = null, resting = false;
  function dropEngine() { engine?.box.remove(); engine = null; }
  function hide() {
    const b = engine?.box;
    if (!b) return;
    b.classList.remove("on");
    try { if (b.open) b.close(); } catch (_) {}
  }
  function show() {
    const b = engine?.box;
    if (!b) return;
    b.classList.add("on");
    try { if (!b.open) b.showModal(); } catch (_) {}
  }
  // (the engine as the page uses it: its own calls, the frame shown for its sheet, and put away where nothing's showing:
  // a card refused (false, { ok: false }, { why }); sendTo's one tap sent ({ ok: true, say }: said here too). A sheet
  // that's shown is put away by its own word, sent or closed)
  const none = (r) => r === false || (!!r && typeof r === "object" && (r.ok === false || !!r.why));
  const wrap = (c) => ({
    get state() { return c.state; },
    share(...a) { show(); return Promise.resolve().then(() => c.share(...a)).then((r) => { if (none(r)) hide(); return r; }, (e) => { hide(); throw e; }); },
    sendTo(...a) {
      show();
      return Promise.resolve().then(() => c.sendTo(...a)).then((r) => { if (r?.ok === true) hub.sent(r.say || "Sent"); else if (none(r)) hide(); return r; }, (e) => { hide(); throw e; });
    },
    waiting: (...a) => c.waiting(...a),
    since: (...a) => c.since(...a),
    refresh: (...a) => c.refresh(...a),
    signOut: (...a) => c.signOut(...a),
  });
  const ready = () => { const c = engine?.api; return c && c.state === "ready" ? wrap(c) : null; };
  function chat() {
    if (!hub.on || hub.degraded || resting || !document.body) return Promise.resolve(null);
    if (engine) return engine.api ? Promise.resolve(ready()) : engine.wait;
    const box = document.createElement("dialog"), f = document.createElement("iframe");
    box.className = "ifl-engine-box";
    box.setAttribute("aria-label", "Chats");
    // (shut some other way (Escape, while the page has the focus): put away, as closed() would. Not when it's been shown
    // again since: this word comes a moment after it's shut)
    box.addEventListener("close", () => { if (!box.open) box.classList.remove("on"); });
    f.name = "ifl-chat"; f.className = "ifl-engine"; f.src = "/chats/?engine=1";
    f.setAttribute("title", "Chats");
    box.append(f);
    const e = engine = { box, frame: f, api: null, wait: null };
    e.wait = new Promise((ok) => {
      let t = 0;
      const done = () => {
        clearTimeout(t);
        removeEventListener("ifl-chat-ready", done);
        if (engine !== e) return ok(null);
        let c = null;
        try { c = f.contentWindow?.IFLChat || null; } catch (_) {}
        // (no engine in time: the frame dropped, and for two minutes none asked for again (a Send goes through Chats'
        // own sheet at once meanwhile); after that, the next use asks again)
        if (!c) { dropEngine(); resting = true; setTimeout(() => { resting = false; }, 2 * 60e3); return ok(null); }
        e.api = c;
        ok(ready());
      };
      addEventListener("ifl-chat-ready", done);
      t = setTimeout(done, ENGINE_WAIT);
    });
    document.body.append(box);
    return e.wait;
  }
  // (out of sight for ten minutes, the engine's let go: made again when it's next wanted)
  let hiddenAt = 0, dropT = 0;
  if (hub.on) document.addEventListener("visibilitychange", () => {
    clearTimeout(dropT);
    if (document.visibilityState === "hidden") { hiddenAt = Date.now(); dropT = setTimeout(() => { if (document.visibilityState === "hidden") dropEngine(); }, ENGINE_DROP); return; }
    if (hiddenAt && Date.now() - hiddenAt >= ENGINE_DROP) dropEngine();
    hiddenAt = 0;
  });

  // (a link to another of the hub's pages, followed: the breadcrumb, as the page is left, with where it was scrolled to)
  if (hub.on) document.addEventListener("click", (e) => {
    const a = e.target?.closest?.("a[href]");
    if (hub.degraded || !a || a.target === "_blank" || a.hasAttribute("download")) return;
    let u;
    try { u = new URL(a.href, location.href); } catch (_) { return; }
    if (u.origin === location.origin && leaving(u.pathname + u.hash)) crumb();
  }, true);
  // (a notification tapped while this page is open: the root worker's word, to a path of this site's only. Heard, it's
  // said so on the port the worker gave, else the worker opens it some other way: a page that has no ear for it)
  if (hub.on) navigator.serviceWorker?.addEventListener?.("message", (e) => {
    const d = e.data;
    if (!d || d.ifl !== "open" || !ownPath(d.url)) return;
    try { e.ports?.[0]?.postMessage({ ifl: "opened" }); } catch (_) {}
    if (hub.degraded) return location.assign(hub.go(d.url));
    if (leaving(d.url)) crumb();
    location.assign(d.url);
  });
  // (the hub's look: html.ifl-hub, and pages that cross-fade into each other, the tab bar staying put. menu.css asks for
  // it of every page (@view-transition, which can't be kept to html.ifl-hub there, and must be in a stylesheet to be
  // there as the next page's first shown): off the hub, every page lets it go as it's left, so nothing changes there; at
  // the hub, one that can't be done is let go quietly, before it can fail out loud: below)
  if (hub.on) document.documentElement?.classList.add("ifl-hub");
  // (the Home Screen icon's badge, as many notifications as are still showing: counted again by the root worker as a
  // page of the hub opens and each time it's back in sight, so those tapped or cleared meanwhile are gone from it)
  const recount = () => { try { navigator.serviceWorker?.getRegistration?.("/")?.then?.((r) => r?.active?.postMessage({ ifl: "badge" }), () => {}); } catch (_) {} };
  if (hub.on) {
    recount();
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") recount(); });
  }
  // A cross-fade that ends on a page that doesn't ask for it (one of this site's that isn't the hub's: an /api/ answer,
  // a 404) is called off in that page, which then says so as an error no script of its own can catch ("Transition was
  // aborted because of invalid state. ViewTransition opt-in disabled"). So a page of the hub lets go of one that's
  // bound anywhere but the hub's own pages (Today, Chats, the apps and Mail's, whose stylesheets all ask for it), as
  // it's left. And the one this page opened with is caught as it starts (document.activeViewTransition): called off
  // before it's shown, it would say so out loud too. This runs from the page's module, which a slow load can bring in
  // after that's happened: Today's page catches it first, as its head is read (the inflite repo's today/public/fade.js),
  // and any page of the hub that loads that script before its module does the same.
  const FADES = /^\/(?:index\.html)?$|^\/(?:chats|weather|fitness|markets|mail)\/(?:index\.html)?$/;
  const fades = (to) => { try { const u = new URL(to, location.href); return u.origin === location.origin && FADES.test(u.pathname); } catch (_) { return false; } };
  const hush = (t) => { if (t) for (const k of ["ready", "finished", "updateCallbackDone"]) t[k]?.catch?.(() => {}); return t; };
  const vt = (e) => {
    const t = hush(e.viewTransition), to = e.type === "pageswap" ? e.activation?.entry?.url : null;
    if (t && (!hub.on || (to && !fades(to)))) t.skipTransition?.();
  };
  try { hush(document.activeViewTransition); } catch (_) {}
  addEventListener("pageswap", vt);
  addEventListener("pagereveal", vt);

  // the card for an old Home Screen icon: InFlite is one app now (as allow's sheet looks)
  function movedCard(app, off) {
    const img = el("img", "ifa-ic"); img.src = iconUrl(app); img.alt = "";
    const how = el("button", "ifa-go", "How to Add"), stop = off ? el("button", "ifa-later ifa-off", "Turn Off Notifications Here") : null, later = el("button", "ifa-later", "Not Now");
    for (const b of [how, stop, later]) if (b) b.type = "button";
    const steps = el("p", "ifa-p ifa-steps", "In Safari, open inflite.ai, tap Share, then Add to Home Screen. Sign in there once, and every app is in it.");
    steps.hidden = true;
    const sheet = el("div", "ifa-sheet", img, el("h2", "ifa-t", "InFlite is one app now"), el("p", "ifa-p", "Today, Chats and every app in one place. Add inflite.ai to your Home Screen."), steps, how, stop, later);
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", "InFlite is one app now");
    const layer = el("div", "ifa-layer ifl-moved", sheet), was = document.activeElement;
    let closed = false;
    const shut = () => { if (closed) return; closed = true; document.removeEventListener("keydown", key, true); layer.classList.remove("on"); retire(layer, sheet); if (was?.isConnected) was.focus?.({ preventScroll: true }); };
    // (Escape shuts it; Tab and Shift-Tab go round its buttons, never behind it)
    const key = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return shut(); }
      if (e.key !== "Tab") return;
      const f = [how, stop, later].filter((b) => b && !b.hidden && !b.disabled);
      if (!f.length) return;
      e.preventDefault();
      const i = f.indexOf(document.activeElement);
      f[i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus({ preventScroll: true });
    };
    how.onclick = () => { steps.hidden = false; how.hidden = true; later.textContent = "Done"; later.focus({ preventScroll: true }); };
    if (stop) stop.onclick = async () => {
      stop.disabled = true; stop.textContent = "Turning Off…";
      const done = await Promise.resolve().then(off).then(() => true, () => false);
      if (done) { shut(); note(app, "Notifications off here", "They come to InFlite instead, once it’s on your Home Screen"); }
      else { stop.disabled = false; stop.textContent = "Turn Off Notifications Here"; }
    };
    later.onclick = shut;
    layer.addEventListener("pointerdown", (e) => { if (e.target === layer) shut(); });
    document.addEventListener("keydown", key, true);
    document.body.append(layer);
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!closed) layer.classList.add("on"); }));
    how.focus?.({ preventScroll: true });
  }
  // a plain toast: the words alone, said out, gone in a few seconds
  let toastEl = null, toastT = 0;
  function toast(text) {
    toastEl?.remove();
    clearTimeout(toastT);
    const t = toastEl = el("div", "ifm-note ifl-toast", el("span", "ifm-note-tx", el("b", "", text)));
    document.body.append(t);
    if (!sayEl.isConnected) document.body.append(sayEl);
    sayEl.textContent = "";
    requestAnimationFrame(() => requestAnimationFrame(() => { if (toastEl !== t) return; t.classList.add("on"); sayEl.textContent = text; }));
    toastT = setTimeout(() => { t.classList.remove("on"); sayEl.textContent = ""; setTimeout(() => t.remove(), 400); }, 3600);
  }
  // (sent from Chats' own sheet, and back: said once, here)
  if (hub.on) {
    let said = null;
    try { said = store()?.getItem(SENT); store()?.removeItem(SENT); } catch (_) {}
    if (said) toast(stillHere(String(said).slice(0, 200)));
  }

  // ---- Something went wrong: the window every app shows when it breaks, each issue its own code ----
  // What broke in this app's own code (an error nothing caught, a promise that failed with a real bug in it), or an API of
  // the site's that failed and said under what code (the site files those itself: functions/_bugs.js), shown once a page
  // in a window that can be screenshotted as it is: the code (IF-, the app's letter, five more: the same for the same bug
  // every time, as functions/_bugs.js works it out), what happened in a line, the app and its version, the page, when,
  // the device, and Send to InFlite, which files it (POST /api/bugs) for a GitHub Action to make an issue of, where it's
  // fixed. Report a Problem (the menu's last row) opens it for anything else. Never anything of what's on the screen or
  // anyone's words: the page's path alone, an error's words with addresses, numbers and anything like a key taken out.
  //   bug({ words, where, kind }) → the window for one an app caught itself; bug.report() → Report a Problem
  const BUG = (() => {
    const ALPHA = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    const LETTER = { chat: "C", chats: "C", weather: "W", fitness: "F", markets: "M", finance: "M", account: "A", auth: "A", hub: "T", mail: "E", email: "E", home: "H", fitting: "P" };
    const HOSTS = { chat: "chat", weather: "weather", fitness: "fitness", finance: "markets", account: "account", auth: "auth", email: "mail", fitting: "fitting" };
    const HUB = { chats: "chats", weather: "weather", fitness: "fitness", markets: "markets", mail: "mail" };
    const NAMES = { chats: "Chats", auth: "Sign in", home: "georgefarrowgreen.com", fitting: "Fit Studio", hub: "InFlite" };
    const same = (s) => String(s || "").toLowerCase().replace(/https?:\/\/\S+/g, "<url>").replace(/[0-9a-f]{8,}/g, "#").replace(/\d+/g, "#")
      .replace(/(["'`]).*?\1/g, "''").replace(/\s+/g, " ").trim().slice(0, 200);
    const fnv = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
    const codeOf = (app, kind, words, where = "") => {
      let h = fnv(`${kind}|${same(words)}|${String(where).replace(/:\d+(:\d+)?$/, "")}`), out = "";
      for (let i = 0; i < 5; i++) { out += ALPHA[h % 32]; h = Math.floor(h / 32); }
      return `IF-${letterOf(app)}-${out}`;
    };
    const scrub = (s, n = 400) => String(s ?? "").split("\n").map((line) => {
  // JSON parsers include a fragment of the rejected body in their error. Never report that fragment.
  if (!/^\s*(?:at\s|[\w.$]+@)/.test(line) && /(?:JSON (?:Parse|parse)|not valid JSON|in JSON at position|after JSON|(?:Unexpected token|Expected property name).*(?:JSON|position))/i.test(line)) {
    const at = /(?:position|line|column)\s+\d+(?:\s+(?:column|line)\s+\d+)?/i.exec(line);
    return "JSON parse failed" + (at ? " (" + at[0] + ")" : "");
  }
  return line;
}).join("\n").replace(/(["']?)(password|passwd|secret|token|authorization|cookie|access_token|refresh_token|api[_-]?key)\1\s*[:=]\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|Bearer\s+[^\s,;}]+|[^\s,;}]+)/gi, "$2=<redacted>")
  .replace(/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, "<email>")
  .replace(/[A-Za-z0-9_\-+/=]{32,}/g, "<long>").replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, "$1").slice(0, n);
    // (the app it's in: at the hub, the section's (its own page's own app aside); else the app's address, or what it said)
    const appNow = () => {
      const host = HOSTS[location.hostname.split(".")[0]], seg = HUB[location.pathname.split("/")[1]];
      if (seg && !host) return seg;
      return U.app || host || (/georgefarrowgreen|gfg/.test(location.hostname) ? "home" : "hub");
    };
    const letterOf = (a) => LETTER[a] || String(a || "X")[0].toUpperCase();
    const nameOf = (a) => NAMES[a] || NAME[a] || a;
    const device = () => {
      const ua = navigator.userAgent || "";
      const kind = /iPhone/.test(ua) ? "iPhone" : /iPad|Macintosh.*Mobile/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Computer";
      const b = /Edg\/(\d+)/.exec(ua) ? `Edge ${RegExp.$1}` : /Firefox\/(\d+)/.exec(ua) ? `Firefox ${RegExp.$1}` : /CriOS\/(\d+)|Chrome\/(\d+)/.exec(ua) ? `Chrome ${RegExp.$1 || RegExp.$2}` : /Version\/(\d+)[^ ]* .*Safari/.exec(ua) ? `Safari ${RegExp.$1}` : "a browser";
      const home = navigator.standalone === true || (() => { try { return matchMedia("(display-mode: standalone)").matches; } catch (_) { return false; } })();
      return `${kind} · ${b}${home ? " · Home Screen" : ""}`;
    };
    // (where in this site's own code: the file and line, from an error's stack, its other frames for the report)
    const FRAME = /(?:https?:\/\/[^/\s]+)?(\/[^\s():]*\.m?js)(?:\?[^\s():]*)?:(\d+)(?::\d+)?/;
    const frames = (stack) => String(stack || "").split("\n").map((l) => FRAME.exec(l)).filter(Boolean).map((m) => `${m[1]}:${m[2]}`);
    const ours = (stack) => String(stack || "").includes(location.origin);
    const shownNow = new Set();
    let showing = null, count = 0;
    const when = () => { try { return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()); } catch (_) { return new Date().toISOString(); } };
    const reportId = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => ALPHA[b % 32]).join("").replace(/^(.{4})/, "$1-");

    function show(r) {
      if (showing || !document.body) return;
      if (r.kind !== "manual" && (shownNow.has(r.code) || ++count > 3)) return;
      shownNow.add(r.code);
      const manual = r.kind === "manual", app = r.app, ver = r.version;
      const facts = [["App", `${nameOf(app)}${ver ? " " + ver : ""}`], ["Page", r.path || "/"], ["When", r.when], ["Device", r.device]];
      if (!manual && r.words) facts.push(["What", r.words + (r.where ? `\n${r.where}` : "")]);
      facts.push(["Report", r.id]);
      const dl = el("dl", "ifb-facts", ...facts.flatMap(([k, v]) => [el("dt", "", k), el("dd", k === "What" ? "ifb-tech" : "", v)]));
      const head = el("div", "ifb-head"); head.innerHTML = svg("warn", "ifb-ic");
      const title = el("b", "", manual ? "Report a Problem" : "Something went wrong"); title.id = "ifb-t"; head.append(title);
      const note = el("textarea", "ifb-note"); note.rows = 2; note.maxLength = 1000;
      note.placeholder = manual ? "What’s wrong? What were you doing?" : "What were you doing? (if you like)"; note.setAttribute("aria-label", note.placeholder);
      const send = el("button", "ifb-btn ifb-go", "Send to InFlite"), copy = el("button", "ifb-btn", "Copy"), shut = el("button", "ifb-btn", "Close");
      for (const b of [send, copy, shut]) b.type = "button";
      const said = el("p", "ifb-said"); said.setAttribute("role", "status");
      const box = el("div", "ifb",
        head, el("p", "ifb-code", r.code),
        el("p", "ifb-say", manual ? "Say what’s wrong, and send it with this code. A screenshot of the screen it’s on helps too."
          : "InFlite hit a problem it didn’t expect. Send it on and it’ll be looked into: the code says which."),
        dl, note, el("p", "ifb-who", "What you write here is read by InFlite’s owner alone."), el("div", "ifb-acts", send, copy, shut), said);
      box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "ifb-t");
      const was = document.activeElement, layer = el("dialog", "ifb-layer", box);
      layer.setAttribute("aria-labelledby", "ifb-t");
      const text = () => [`${manual ? "Problem report" : "Bug report"} ${r.code}`, ...facts.map(([k, v]) => `${k}: ${String(v).replace(/\n/g, " · ")}`), note.value.trim() ? `Note: ${note.value.trim()}` : ""].filter(Boolean).join("\n");
      const done = () => { layer.close?.(); layer.remove(); document.removeEventListener("keydown", key, true); showing = null; if (was?.isConnected) was.focus?.({ preventScroll: true }); };
      const key = (e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(); }
        else if (e.key === "Tab") {
          const f = [...layer.querySelectorAll("textarea, button:not([disabled]), a[href]")].filter((n) => n.getClientRects().length);
          if (f.length && (!layer.contains(document.activeElement) || (e.shiftKey && document.activeElement === f[0]) || (!e.shiftKey && document.activeElement === f.at(-1)))) {
            e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0]).focus();
          }
        }
      };
      shut.onclick = done;
      layer.addEventListener("pointerdown", (e) => { if (e.target === layer) done(); });
      copy.onclick = async () => { try { await navigator.clipboard.writeText(text()); said.textContent = "Copied."; } catch (_) { said.textContent = "Couldn’t copy: a screenshot works as well."; } };
      send.onclick = async () => {
        if (manual && !note.value.trim()) { said.textContent = "Say what’s wrong first."; note.focus(); return; }
        send.disabled = true; said.textContent = "Sending…";
        try {
          const res = await (fetch.__iflReal || fetch)("/api/bugs", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "text/plain" },
            body: JSON.stringify({ code: r.code, app, kind: r.kind, version: ver, words: r.words, where: r.where, stack: r.stack, path: r.path, device: r.device, note: note.value.trim() }) });
          if (!res.ok) throw new Error(String(res.status));
          send.textContent = "Sent"; said.textContent = "Sent. Thank you: it’ll be looked into. ";
          // (where it stands, on the status page: the link the server gave, its own address only)
          const j = await res.json().catch(() => null);
          if (typeof j?.status === "string" && /^https:\/\/status\.[^/]+\/#IF-[A-Z]-[0-9A-Z]{4,6}$/.test(j.status)) {
            const a = el("a", "ifb-link", "See where this stands"); a.href = j.status; a.target = "_blank"; a.rel = "noopener"; said.append(a);
          }
        } catch (_) { send.disabled = false; said.textContent = "That didn’t send. Try again, or screenshot this and send it on."; }
      };
      document.body.append(layer);
      layer.showModal?.();
      document.addEventListener("keydown", key, true);
      showing = layer;
      (manual ? note : shut).focus({ preventScroll: true });
    }
    // one this app caught, or found: { words, where, stack, kind, code }
    function bug(o = {}) {
      try {
        const app = appNow(), kind = o.kind || "crash", words = scrub(o.words, 300), where = scrub(o.where, 160);
        show({ code: o.code || codeOf(app, kind, words, where), app, kind, version: U.build || "", words, where, stack: scrub(o.stack, 1500),
          path: location.pathname, when: when(), device: device(), id: reportId() });
      } catch (_) {}
    }
    bug.report = () => { try { const app = appNow(); show({ code: `IF-${letterOf(app)}-R${reportId().replace("-", "").slice(0, 4)}`, app, kind: "manual", version: U.build || "", path: location.pathname, when: when(), device: device(), id: reportId() }); } catch (_) {} };
    bug.code = codeOf;
    // (once a page, whichever copy of the menu runs first)
    if (typeof window !== "undefined" && typeof addEventListener === "function" && !window.__iflBugs) {
      window.__iflBugs = true;
      addEventListener("error", (e) => {
        if (!(e instanceof ErrorEvent) || !e.filename || !e.filename.startsWith(location.origin)) return;
        const m = String(e.message || "");
        if (/^(Uncaught )?Script error\.?$/i.test(m) || /ResizeObserver loop/i.test(m)) return;
        const st = e.error?.stack || "", where = frames(st)[0] || `${new URL(e.filename).pathname}:${e.lineno || 0}`;
        bug({ words: e.error ? `${e.error.name || "Error"}: ${e.error.message || m}` : m, where, stack: frames(st).slice(0, 8).join("\n") });
      });
      addEventListener("unhandledrejection", (e) => {
        const r = e.reason;
        // (a real bug only: a mistake in the code, never a request that failed, was called off or met no signal)
        if (!(r instanceof Error) || !/^(TypeError|ReferenceError|RangeError|SyntaxError)$/.test(r.name) || !navigator.onLine) return;
        if (/fetch|load failed|network|abort/i.test(r.message) || !ours(r.stack)) return;
        bug({ words: `${r.name}: ${r.message}`, where: frames(r.stack)[0] || "", stack: frames(r.stack).slice(0, 8).join("\n") });
      });
      // (an API of the site's that failed, and said under what code it's filed: its window, for the person to send theirs)
      const real = window.fetch;
      if (typeof real === "function" && !real.__iflReal) {
        const watched = function (input) {
          const p = real.apply(globalThis, arguments);
          p.then((res) => {
            try {
              if (res.status < 500) return;
              const u = new URL(res.url || input?.url || String(input), location.href);
              if (u.origin !== location.origin || !u.pathname.startsWith("/api/") || u.pathname === "/api/bugs") return;
              res.clone().json().then((j) => { if (typeof j?.code === "string" && /^IF-S-[0-9A-Z]{5}$/.test(j.code)) bug({ kind: "server", code: j.code, words: j.error || `The server said ${res.status}`, where: u.pathname }); }).catch(() => {});
            } catch (_) {}
          }, () => {});
          return p;
        };
        watched.__iflReal = real;
        window.fetch = watched;
      }
    }
    bug.app = appNow;
    return bug;
  })();

  // ---- Something's wrong with this app: a slim banner under its header while status.inflite.ai has an incident going on
  // that touches it, or maintenance (the site's functions/_status.js bannerFor, asked at this app's own address, as
  // /api/status-banner), linking there. Asked a moment after the page opens and every five minutes it's on screen; one
  // closed stays closed for the visit; gone by itself when the incident is ----
  const BANNER = (() => {
    if (typeof window === "undefined" || typeof document === "undefined" || typeof addEventListener !== "function" || typeof fetch !== "function") return null;
    let now = null, el = null, off = false, gone = new Set();
    try { gone = new Set(JSON.parse(sessionStorage.getItem("ifl-sb") || "[]")); } catch (_) {}
    const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const place = () => {
      if (!now || gone.has(now.id)) { el?.remove(); return; }
      const hd = [...document.querySelectorAll(".ifh")].find((x) => x.offsetParent !== null || x.getClientRects().length);
      if (!el) {
        el = document.createElement("div"); el.className = "ifl-sb"; el.setAttribute("role", "status");
        el.addEventListener("click", (e) => {
          if (e.target.closest(".ifl-sb-x")) { gone.add(now.id); try { sessionStorage.setItem("ifl-sb", JSON.stringify([...gone])); } catch (_) {} el.remove(); return; }
          if (now?.url) window.open(now.url, "_blank", "noopener");
        });
      }
      const maint = now.kind === "maint";
      el.dataset.k = now.kind;
      el.innerHTML = `<span class="ifl-sb-dot" aria-hidden="true"></span><span class="ifl-sb-t"><b>${esc(maint ? `Maintenance: ${now.title}` : now.title)}</b><small>${esc(maint ? `Until ${hhmm(now.until)}${now.text ? ` · ${now.text}` : ""}` : now.text || "Being looked into.")}</small></span>`
        + `<span class="ifl-sb-go">Status${svg("chev")}</span><button type="button" class="ifl-sb-x" aria-label="Hide this">${svg("x")}</button>`;
      if (hd) { if (el.previousElementSibling !== hd) hd.after(el); el.classList.remove("float"); }
      else { if (el.parentNode !== document.body) document.body.prepend(el); el.classList.add("float"); }
    };
    const ask = async () => {
      if (off || document.visibilityState === "hidden") return;
      try {
        const r = await (fetch.__iflReal || fetch)(`/api/status-banner?app=${encodeURIComponent(BUG.app ? BUG.app() : "hub")}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
        if (r.status === 404) { off = true; return; }
        if (!r.ok) return;
        now = (await r.json())?.banner || null;
        place();
      } catch (_) {}
    };
    // (timers that never keep anything running that would otherwise end: a test's stand-in window, under Node)
    const loose = (t) => (t && typeof t.unref === "function" ? t.unref() : t);
    loose(setTimeout(ask, 2500));
    loose(setInterval(ask, 5 * 60e3));
    // (an app that draws its header anew: put back under it)
    loose(setInterval(() => { if (now) place(); }, 3000));
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") ask(); });
    return { ask, place };
  })();

  // ---- Sign in, warmed: the connection to the sign-in page (auth.<site>) opened while Sign in's on the screen ----
  // An app calls warm() as it draws its Sign in (and any Sign in, .ifl-go, touched or pointed at does it too), so the tap
  // doesn't wait on finding the address and making a secure connection: the browser has one ready (a preconnect, and a
  // DNS look-up for one that hasn't). Once a page; never on the sign-in page itself, nor where there's no site (localhost).
  const WARM = (() => {
    let done = false;
    const origin = () => {
      if (typeof location === "undefined") return null;
      const { protocol, hostname, port } = location;
      if (!hostname.includes(".") || /(^|\.)localhost$/.test(hostname)) return null;
      if (/(^|\.)inflite\.ai$/.test(hostname)) return "https://inflite.ai";
      const site = hostname.replace(/^(chat|weather|fitness|finance|email|account|auth|next|www)\./, "");
      return `${protocol}//auth.${site}${port ? ":" + port : ""}`;
    };
    function warm() {
      const o = origin();
      if (done || !o || o === location.origin || typeof document === "undefined" || !document.head) return;
      done = true;
      for (const rel of ["preconnect", "dns-prefetch"]) { const l = document.createElement("link"); l.rel = rel; l.href = o; document.head.append(l); }
    }
    if (typeof document !== "undefined" && document.addEventListener)
      for (const ev of ["pointerover", "pointerdown", "focusin"]) document.addEventListener(ev, (e) => { if (!done && e.target?.closest?.(".ifl-go")) warm(); }, { capture: true, passive: true });
    return warm;
  })();

  // ---- How fast this page was, on this device: numbers only, sent once as it's left (POST /api/vitals, functions/_vitals.js)
  // The time to its first answer (ttfb), to anything on the screen (fcp), to its largest part drawn (lcp: not Safari's
  // to give, before 26), its slowest tap's answer (inp: the longest event that tap ran, from the press to the next frame)
  // and how much it jumped about (cls: the worst burst of shifts no tap caused). With the app (at the hub, the part of it
  // that's open) and whether it's a phone or tablet (a finger's the pointer) or a computer, nothing else: no account, page,
  // address or time of day. Never from a frame (the page around it counts), nor a page first opened out of sight (its
  // drawing waited on nothing of its own). VITALS.sent() → what went, for a test; VITALS.now() → what's been seen so far.
  const VITALS = (() => {
    const out = {};
    let sent = null, shown = true;
    if (typeof window === "undefined" || typeof PerformanceObserver === "undefined" || typeof performance === "undefined") return { now: () => out, sent: () => sent };
    try { if (window.top !== window) return { now: () => out, sent: () => sent }; } catch (_) { return { now: () => out, sent: () => sent }; }
    shown = document.visibilityState !== "hidden";
    const watch = (type, fn, more = {}) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...more }); } catch (_) {} };
    watch("paint", (e) => { if (e.name === "first-contentful-paint" && shown) out.fcp = Math.round(e.startTime); });
    let tapped = false;
    watch("largest-contentful-paint", (e) => { if (shown && !tapped) out.lcp = Math.round(e.startTime); });
    for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => { tapped = true; }, { capture: true, once: true, passive: true });
    watch("event", (e) => { if (e.interactionId) out.inp = Math.max(out.inp || 0, Math.round(e.duration)); }, { durationThreshold: 40 });
    let burst = 0, first = 0, last = 0;
    watch("layout-shift", (e) => {
      if (e.hadRecentInput) return;
      if (burst && e.startTime - last < 1000 && e.startTime - first < 5000) burst += e.value;
      else { burst = e.value; first = e.startTime; }
      last = e.startTime;
      out.cls = Math.max(out.cls || 0, Math.round(burst * 1000) / 1000);
    });
    addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(); }, { capture: true });
    addEventListener("pagehide", () => send(), { capture: true });
    function send() {
      try { const n = performance.getEntriesByType("navigation")[0]; if (n && n.responseStart > 0) out.ttfb = Math.round(n.responseStart); } catch (_) {}
      if (sent || !Object.keys(out).length || typeof navigator === "undefined" || typeof navigator.sendBeacon !== "function") return;
      const coarse = (() => { try { return matchMedia("(pointer: coarse)").matches; } catch (_) { return false; } })();
      sent = { app: BUG.app(), dev: coarse ? "phone" : "computer", m: { ...out } };
      try { navigator.sendBeacon("/api/vitals", new Blob([JSON.stringify(sent)], { type: "text/plain" })); } catch (_) {}
    }
    return { now: () => out, sent: () => sent };
  })();

  const api = { bug: BUG, banner: BANNER, header, headerHtml, watch, settle, glyph, APPS, NAME, menu, close, redraw, isOpen: () => !!open, built, note, iconUrl, allow, wantsAllow,
    updates, offer, here, update: () => apply(true), updateReady: () => !!U.ready, hub, warm: WARM, vitals: VITALS };
  // (at the hub, the page's IFL on its window too: so Chat's engine, a frame of this page's, can say it's sent or shut its
  // sheet (parent.IFL.hub.sent(say), parent.IFL.hub.closed(), §8.2), and Today's day and cards find the page's own hub.
  // A const at the top of a module or a script is never the window's own. It can be taken back (configurable), so a
  // page's own global IFL never clashes with it, and one put there first (a test's stand-in) is left as it is)
  if (hub.on && typeof window !== "undefined") try { Object.defineProperty(window, "IFL", { value: api, configurable: true, writable: true }); } catch (_) {}
  return api;
})();
// ==== end of InFlite's menu ====
return IFL;
}

import { identityBase, siteUrlFor, returnFor } from "./identity-location.js";

// The sign-in page's own copy of this script (auth.<site>: min/account/signin.js, made by node .tools/minify.mjs) is
// this file made with SIGNIN_PAGE true: what only the account's page draws (the account itself, its sheets, InFlite's
// menu) is left out of it, so the sign-in page has about half as much to fetch and read (functions/_acctapp.js sends
// it there, and this file itself should that copy be out of date). Here, as written, it's false.
globalThis.SIGNIN_PAGE ??= false;
if (document.querySelector("script[data-account-page]")) startAccount();

// One controller per visit. Settings supplies its own DOM, signed-in owner and modal manager.
export function startAccount(host) {
const IFL = SIGNIN_PAGE || host ? null : standaloneMenu();
// The dedicated sign-in page shares the hub stylesheet but runs without
// the hub's navigation hooks. Its handoffs may leave the origin or land
// on a page which has opted out of cross-document transitions.
if (SIGNIN_PAGE) {
  const endHandoff = transition => {
    if (!transition) return;
    transition.ready.catch(() => {});
    transition.skipTransition();
  };
  addEventListener("pageswap", event => endHandoff(event.viewTransition));
  addEventListener("pagereveal", event => endHandoff(event.viewTransition));
  endHandoff(document.activeViewTransition);
}
const scope = host?.root || document;
const alive = () => !host || (!host.signal.aborted && host.element.isConnected);
const listen = (target, type, callback, options = {}) =>
  target.addEventListener(type, callback, host ? {...options, signal: host.signal} : options);

const IDENTITY_BASE = host ? "/account" : identityBase(location);
const inSettings = !!host || (!SIGNIN_PAGE && location.pathname.startsWith("/settings/account/"));
const embeddedAccount = !!host || (inSettings && location.search === "?embed=1" && !!window.frameElement);
const settingsWindow = embeddedAccount && !host ? window.parent : window;
if (embeddedAccount && !host) document.documentElement.classList.add("account-embedded");
const identityAsset = path => IDENTITY_BASE + path;
const API = IDENTITY_BASE + "/api/account";
const $ = (s, r = scope) => r.querySelector(s);
const main = $("#main"), sheetEl = $("#sheet"), toastEl = $("#toast");
const still = matchMedia("(prefers-reduced-motion: reduce)"), dark = matchMedia("(prefers-color-scheme: dark)");
// the motion the stylesheet sets out (its :root: the curves and times every app on the site shares), read for what's
// animated from here: tok("--ease-glide"), ms("--dur-base") (with none, a plain curve and a third of a second)
const tok = (name) => getComputedStyle(host?.element || document.documentElement).getPropertyValue(name).trim() || undefined;
const ms = (name) => (parseFloat(tok(name)) || 0.3) * 1000;
const S = { me: null, settled: false, pulled: 0 };
// Account's major, feature and patch version, and the release note shown on opening the update.
const BUILD = "2.41.2";
const NEWS = "The sign-in page only asks your password manager to forget a passkey that was removed from an InFlite account, and leaves any other alone.";
try { S.invite = sessionStorage.getItem("acct:invite") || null; } catch (_) {}
// Opened from an app (Chat's profile, Weather's account card): a sign-in handed over by a code in the address's #
// (good once, for a minute: taken out of the address at once, so it's never in the history or a bookmark), what to open,
// and the way back. (Kept for the visit, so a reload still knows the way back.)
// (Mail's icon, asked for by its version, so a copy kept from before its new look isn't shown)
const MAIL_ICON = identityAsset("/apps/mail.png?v=2");
const appIcon = (id) => (id === "mail" ? MAIL_ICON : identityAsset(`/apps/${id}.png`));
const APPS = { inflight: { name: "Chat", sub: "chat" }, weather: { name: "Weather", sub: "weather" }, fitness: { name: "Fitness", sub: "fitness" }, markets: { name: "Markets", sub: "finance" }, mail: { name: "Mail", sub: "email" }, today: { name: "Today", sub: "@" }, home: { name: "Home", sub: "" } };
const ARRIVED = host ? "" : location.hash;            // (what the address said, before what's below takes it out)
// The sign-in page (auth.<site>: functions/_acctapp.js) and the account's page (account.<site>) are these same files,
// each knowing which it is by its address. Every way in (signing in, making an account, a new password, a computer
// signed in by phone, Continue as for an app) and out (signing out) is the sign-in page's; the account, once you're in,
// is the account page's. Locally (account.localhost), with no sign-in page of its own, the account's page is both.
// (here: this is the sign-in page; auth, account: their addresses)
const AUTH = (() => {
  const { hostname: hn, origin } = location;
  if (IDENTITY_BASE) return { here: IDENTITY_BASE === "/auth", auth: origin + "/auth", account: origin + "/account" };
  if (/^(auth|account)\.inflite\.ai$/.test(hn)) return { here: hn.startsWith("auth."), auth: "https://inflite.ai/auth", account: "https://inflite.ai/account" };
  if (hn.startsWith("auth.")) return { here: true, auth: origin, account: origin.replace("//auth.", "//account.") };
  if (hn.startsWith("account.") && !/(^|\.)localhost$/.test(hn)) return { here: false, auth: origin.replace("//account.", "//auth."), account: origin };
  return null;
})();
const WAY_IN = /^#(signin|join)(=|$)|^#(forgot|invite=|reset=|qr=)/;
// (a way in, arriving at the account's page: an app's Sign in from before this, a link in an email: on to the sign-in
// page, as it came, before anything here takes it out of the address)
// Settings returns carry only an allowlisted section name. Identity credentials
// and fragment-based recovery codes stay in their original flows.
const accountSections = new Set(["profile","security","data","confirm","units","appearance","notify-inflight"]);
function settingsAccountPath(part) {
  return "/#settings=account" + (accountSections.has(part) ? "-" + part : "");
}
function settingsSignIn() {
  const part = host?.part || new URLSearchParams(location.hash.slice(1)).get("open");
  return AUTH.auth + "/?return=settings-account" + (accountSections.has(part) ? "&part=" + part : "");
}
function accountAfterSignIn(welcome) {
  const query = new URLSearchParams(location.search);
  if (IDENTITY_BASE === "/auth" && query.get("return") === "settings-account") {
    const part = query.get("part");
    return settingsAccountPath(part);
  }
  return AUTH.account + "/" + (welcome ? "#welcome=" + welcome : "");
}
const AWAY = !!AUTH && !AUTH.here && WAY_IN.test(ARRIVED);
if (AWAY) location.replace(`${AUTH.auth}/${ARRIVED}`);
// (back at the account's page from signing in: the word to greet you with, by name, never words of the address's own,
// as any page could link here)
const WELCOMES = { back: (m) => `Welcome back, ${firstName(m)}.`, new: (m) => `Welcome, ${firstName(m)}. Your account is ready.`, passkey: () => "Passkey saved. Next time, just a glance.",
  kept: () => "Password changed. Your messages are safe.", fresh: () => "Password changed. You’re starting fresh with a new key.", phone: () => "Signed in with your phone." };
const firstName = (m) => String(m.name).trim().split(/\s+/)[0];
const WELCOME_IN = (() => {
  const m = AUTH && !AUTH.here && /^#welcome=(\w+)$/.exec(ARRIVED);
  if (!m) return null;
  history.replaceState(null, "", location.pathname + location.search);
  return WELCOMES[m[1]] ? m[1] : null;
})();
const HANDOFF = host ? null : (() => {
  const p = new URLSearchParams(location.hash.slice(1)), code = p.get("handoff");
  // (opened from an app in a browser, which needs no hand-over, as the browser's signed in here too: #from=<app>, for the
  // way back, and open=, the part to open; a code only from an app with a sign-in of its own, as on an iPhone's Home
  // Screen. asks=1: the app asks to turn its notifications on itself once it's back in sight, so its folder's Turn On goes
  // back to it, ntHead)
  if (!code) {
    const from = p.get("from");
    if (!APPS[from] || from === "home") return null;
    history.replaceState(null, "", location.pathname + location.search);
    try { sessionStorage.setItem("acct-from", from); } catch (_) {}
    return { code: null, open: p.get("open"), asks: p.get("asks") === "1" };
  }
  history.replaceState(null, "", location.pathname + location.search);
  if (APPS[p.get("from")]) try { sessionStorage.setItem("acct-from", p.get("from")); } catch (_) {}
  return { code, open: p.get("open"), asks: p.get("asks") === "1" };
})();
// (opened from the site's home page, which needs no hand-over, as the browser's signed in to both or neither: #from=home,
// for the way back)
if (/^#from=home$/.test(location.hash)) {
  history.replaceState(null, "", location.pathname + location.search);
  try { sessionStorage.setItem("acct-from", "home"); } catch (_) {}
}
// Sent here by an app to sign in: Chat's welcome, Weather's Settings, the home page's Sign in (#signin=<app>, or
// #join=<app> to make an account first). With it, the app's word for this sign-in (ask: the hash of what that tab
// keeps: functions/_handback.js), Chat's key for what unlocks its own key there (seal), and where the app is (back).
// Signed in, or carrying on as yourself, you're sent straight back, the sign-in handed back with a code good once, for
// two minutes, in that tab alone. Taken out of the address at once, and kept for the visit (half an hour), so a reload,
// or making an account on the way, doesn't lose it; arriving any other way (an app's other links, the home page's)
// drops one kept from before.
const SIGN_FOR = host ? null : (() => {
  const m = /^#(signin|join)=(inflight|weather|fitness|markets|mail|today|home)(&|$)/.exec(ARRIVED);
  if (!m) {
    try {
      const k = JSON.parse(sessionStorage.getItem("acct-for") || "null");
      if (k && !ARRIVED && Date.now() - k.at < 30 * 60e3) return k;
      // (and the way back it gave, unless the address gave one of its own just now)
      if (k) { sessionStorage.removeItem("acct-for"); if (!ARRIVED) sessionStorage.removeItem("acct-from"); }
    } catch (_) {}
    return null;
  }
  history.replaceState(null, "", location.pathname + location.search);
  const p = new URLSearchParams(ARRIVED.slice(1)), word = (k, n) => (new RegExp(`^[A-Za-z0-9_-]{${n}}$`).test(p.get(k) || "") ? p.get(k) : null);
  const a = { app: m[2], join: m[1] === "join", ask: word("ask", 43), seal: word("seal", 87), back: backFor(m[2], p.get("back")), at: Date.now(),
    // (Today, signing in on a phone where Chats runs beside it: Chats' own word too, with the key pair's public half in
    // seal, so the key that opens Chats goes back in the same trip, sealed to Today's tab: chatBack)
    chat: m[2] === "today" ? word("chat", 43) : null,
    // (an app in a browser's tab, which shares this page's sign-in: straight back, nothing to swap. Weather, Fitness and
    // Markets only; Chat needs its key handed over, and Mail and Today make their own trips)
    shared: p.get("jar") === "shared" && ["weather", "fitness", "markets"].includes(m[2]) };
  // (an app asks with its word, and Chat with its key as well: without them, it didn't come from the app; and one
  // kept from before is dropped, as arriving any other way drops it)
  if ((a.app !== "home" && !a.ask) || (a.app === "inflight" && !a.seal)) {
    try { sessionStorage.removeItem("acct-for"); } catch (_) {}
    return null;
  }
  try { sessionStorage.setItem("acct-for", JSON.stringify(a)); sessionStorage.setItem("acct-from", a.app); } catch (_) {}
  return a;
})();
S.signFor = SIGN_FOR;
// Signing out, on the sign-in page: from an app, once it's signed out there (#signout=<app>, and back: where to), or the
// account's page (#signout=account), once it's signed out there too. Then where to next; or, should the site's sign-in
// still be on, asked first (outPage), so a link from anywhere can't sign you out of every app.
const OUT = (() => {
  const m = AUTH?.here && /^#signout=(account|inflight|weather|fitness|markets|mail|today|home)(&|$)/.exec(ARRIVED);
  if (!m) return null;
  history.replaceState(null, "", location.pathname + location.search);
  return { app: m[1], back: m[1] === "account" ? `${AUTH.account}/` : backFor(m[1], new URLSearchParams(ARRIVED.slice(1)).get("back")) };
})();
// A computer's QR code, scanned with this phone's camera (#qr=<code>: functions/_qrsign.js): taken out of the address at
// once, and kept two minutes, so signing in here first doesn't lose it. Signed in, a sheet asks whether to sign the
// computer in (qrView)
// (and in a tab where the page is open already: below, hashchange) → whether the address had one
const QR_IN = { code: null, scanned: false };
function takeQr(hash) {
  const m = /^#qr=([A-Za-z0-9_-]{32})$/.exec(hash);
  try {
    if (m) { history.replaceState(null, "", location.pathname + location.search); sessionStorage.setItem("acct-qr", JSON.stringify({ code: m[1], at: Date.now() })); QR_IN.code = m[1]; QR_IN.scanned = false; }
    else { const k = JSON.parse(sessionStorage.getItem("acct-qr") || "null"); if (k && Date.now() - k.at < 2 * 60e3) QR_IN.code = k.code; else sessionStorage.removeItem("acct-qr"); }
  } catch (_) { if (m) QR_IN.code = m[1]; }
  return !!m;
}
if (!host) takeQr(ARRIVED);
const qrNext = () => { if (!QR_IN.code || !S.me?.signedIn) return null; try { sessionStorage.removeItem("acct-qr"); } catch (_) {} return qrView; };
// (the way back warmed while you sign in: its connection open before it's wanted)
if (SIGN_FOR?.back) try { document.head.append(Object.assign(document.createElement("link"), { rel: "preconnect", href: new URL(SIGN_FOR.back).origin })); } catch (_) {}
// (from the home page, to show it's you before changing it: #confirm=edit; once that's done, back there, editing)
if (/^#confirm=edit$/.test(location.hash)) {
  history.replaceState(null, "", location.pathname + location.search);
  try { sessionStorage.setItem("acct-from", "home"); sessionStorage.setItem("acct-confirm", "edit"); } catch (_) {}
}
// (whether it will: a sheet asking it's you, unless it's been shown already)
function homeEdit() { try { return sessionStorage.getItem("acct-confirm") === "edit" && !S.me.fresh; } catch (_) { return false; } }
function confirmForHome() {
  let want = null; try { want = sessionStorage.getItem("acct-confirm"); sessionStorage.removeItem("acct-confirm"); } catch (_) {}
  if (want !== "edit" || !S.me?.signedIn) return;
  const edit = () => location.replace(homeVia(siteUrl("") + "#edit", true));
  if (S.me.fresh) return edit();
  openSheet(() => ({ title: "Change the home page", body: [
    h("p.hint", { text: "Show it’s you first, then you’re back on the home page to change it." }),
    confirmCard(edit, () => { closeSheet(); backToApp(); })] }));
}
// a page the browser kept and brought back (back and forward): opened afresh instead, so it's never last version's
if (!host) addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
// (which app sent you here: Chat's profile, or Weather's account card)
function fromApp() { try { const f = sessionStorage.getItem("acct-from"); return APPS[f] ? f : null; } catch (_) { return null; } }
// (sent here only to edit your profile: Done and Cancel go straight back)
const justEditing = () => HANDOFF?.open === "profile" && fromApp();
// (what an app's link opens straight away: Edit profile, or Chat's settings, from its own Settings)
const OPENS = { profile: () => profileView, inflight: () => inflightView, fitness: () => fitnessSetView, weather: () => weatherSetView,
  // (an app's Notifications row: its folder, or the whole page)
  notify: () => notifyView, "notify-inflight": () => chatNotifyView, "notify-weather": () => weatherNotifyView, "notify-fitness": () => fitnessNotifyView, "notify-markets": () => marketsNotifyView, "notify-mail": () => mailNotifyView,
  "notify-today": () => todayNotifyView, emails: () => emailsView };
const opens = () => (SIGNIN_PAGE ? null : OPENS[HANDOFF?.open]?.() || null);
// back to the app: this window closed where Chat opened it, else the app opened here (the home page in this
// page's place, so Back from it doesn't come here again; hash: what it's to open at, where it's opened here)
function backToApp(hash) {
  if (S.signFor) return leaveFor(S.signFor.app === "home" ? homeVia(S.signFor.back) : S.signFor.back);
  const from = fromApp(), app = APPS[from] || APPS.inflight;
  try { sessionStorage.removeItem("acct-from"); } catch (_) {}
  if (from === "home") return location.replace(homeVia(siteUrl(app.sub)));
  try { window.close(); } catch (_) {}
  setTimeout(() => { location.href = siteUrl(app.sub) + (typeof hash === "string" ? hash : ""); }, 250);
}
// Astra uses Fitness's handoff. Present the already validated destination,
// keeping the app ID for authentication and the existing return control.
const forAstra = a => IDENTITY_BASE === "/auth" && location.origin === "https://inflite.ai" &&
  a?.app === "fitness" && a.back === "https://astra.inflite.ai/";
const signInName = a => forAstra(a) ? "Astra" : APPS[a.app].name;
function backButton() {
  const astra = forAstra(S.signFor), from = fromApp();
  return (astra || from) && h("button.pill.quiet.backapp", { type: "button", onclick: backToApp,
    "aria-label": astra ? "Back to Astra" : null }, icon("back", 17, 2.4), astra ? "Astra" : APPS[from].name);
}
// (in the header's capsule: Done, as a page opened over an app says it, never a back arrow on the right; it goes back the
// same way, to the app it was opened from)
const doneBtn = () => h("button.ifh-done", { type: "button", onclick: backToApp, "aria-label": `Done, back to ${APPS[fromApp()]?.name || "the app"}` }, "Done");

// ---- building the page ----
// h("button.row.action", { type: "button", onclick }, ...children): an element, its classes, attributes and children
function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split(".");
  const el = document.createElement(tag || "div");
  if (cls.length) el.className = cls.join(" ");
  // (a form says what's missing in its own words, not the browser's bubbles)
  if (tag === "form") el.noValidate = true;
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "text") el.textContent = v;
    else if (k === "value" || k === "disabled" || k === "hidden") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  if (embeddedAccount && tag === "a" && el.origin === location.origin &&
      /^\/(?:$|(?:chats|markets|weather|mail|fitness)\/)/.test(el.pathname) && !el.target && !el.hasAttribute("download")) el.target = "_parent";
  el.append(...kids.flat().filter((x) => x != null && x !== false && x !== ""));
  return el;
}
const ICONS = {
  chev: '<path d="M9.5 6l6 6-6 6"/>',
  back: '<path d="M14.5 6l-6 6 6 6"/>',
  key: '<circle cx="7.5" cy="15.5" r="4"/><path d="M10.4 12.6 20 3m-3.5 3.5 3 3m-5.5-.5 2 2"/>',
  passkey: '<circle cx="9" cy="8" r="3.8"/><path d="M2.5 20.5c.4-3.6 3.2-6 6.5-6 1.3 0 2.5.3 3.5 1"/><circle cx="18" cy="13.5" r="2.6"/><path d="M18 16.1v5.4m0-2h2.2"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.6"/><path d="M11 18.5h2"/>',
  computer: '<rect x="3" y="4" width="18" height="12.5" rx="2.2"/><path d="M8.5 20.5h7M12 16.5v4"/>',
  devices: '<rect x="2.5" y="4.5" width="13.5" height="10" rx="1.8"/><path d="M5.5 18.5h7"/><rect x="16" y="8.5" width="5.5" height="11" rx="1.4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.6"/><path d="m3.8 7 8.2 6 8.2-6"/>',
  camera: '<path d="M4 8h3l1.8-2.6h6.4L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.2" r="3.4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/><path class="slash" d="M4.5 4.5l15 15"/>',
  caps: '<path d="M12 4 5 11h4v4h6v-4h4z"/><path d="M9 19h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M7 7l10 10M17 7 7 17"/>',
  open: '<path d="M8 16 16 8M9.5 8H16v6.5"/>',
  face: '<path d="M4 8.5V6.5A2.5 2.5 0 0 1 6.5 4h2M15.5 4h2A2.5 2.5 0 0 1 20 6.5v2M20 15.5v2a2.5 2.5 0 0 1-2.5 2.5h-2M8.5 20h-2A2.5 2.5 0 0 1 4 17.5v-2M9 9.2v1.2M15 9.2v1.2M12.2 9.2v3.8h-1M9.2 15.6c1.6 1.3 4 1.3 5.6 0"/>',
  person: '<circle cx="12" cy="8.6" r="3.9"/><path d="M4.6 20c1.2-3.6 4-5.6 7.4-5.6s6.2 2 7.4 5.6"/>',
  shield: '<path d="M12 3.2 19.5 6v5.6c0 4.7-3.2 7.9-7.5 9.2-4.3-1.3-7.5-4.5-7.5-9.2V6z"/><path d="m8.8 12 2.3 2.3 4.2-4.6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  download: '<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/>',
  people: '<circle cx="9" cy="8.5" r="3.4"/><path d="M3 19.5c.6-3.2 3-5.2 6-5.2s5.4 2 6 5.2"/><circle cx="17" cy="9.5" r="2.6"/><path d="M16.5 14.4c2.4.2 4 1.9 4.5 4.6"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  db: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v13c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-13M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  gift: '<rect x="3.5" y="9" width="17" height="4" rx="1"/><path d="M5 13v6.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V13M12 9v11.5M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9zm0 0c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z"/>',
  doc: '<path d="M7 3.5h7l4.5 4.5V20a.5.5 0 0 1-.5.5H7a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5z"/><path d="M14 3.5V8h4.5M9.5 12.5h5M9.5 16h5"/>',
  contrast: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>',
  ruler: '<path d="M3.5 15.5 15.5 3.5l5 5-12 12z"/><path d="m7.5 11.5 2 2m1-5 2 2m1-5 2 2"/>',
  trash: '<path d="M4.5 7h15M10 11v6m4-6v6M6.5 7l.9 11.3a2 2 0 0 0 2 1.7h5.2a2 2 0 0 0 2-1.7L17.5 7M9.5 7V4.5h5V7"/>',
  alert: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.2M12 17h.01"/>',
  signin: '<path d="M14.5 4.5h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-3M10.5 16.5 15 12l-4.5-4.5M15 12H4.5"/>',
  signout: '<path d="M9.5 19.5h-3a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2h3M15.5 16.5 20 12l-4.5-4.5M20 12H9.5"/>',
  pencil: '<path d="M4.5 19.5 5.3 15.6 15.8 5.1a2 2 0 0 1 2.8 0l.3.3a2 2 0 0 1 0 2.8L8.4 18.7z"/>',
  undo: '<path d="M9 14 4.5 9.5 9 5"/><path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3"/>',
  laptop: '<rect x="4.5" y="5" width="15" height="10.5" rx="1.8"/><path d="M2.5 18.5h19"/>',
  qr: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M13.5 13.5h3v3h-3zM17.5 17.5h3v3h-3zM13.5 20.5v-1M20.5 13.5v1"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.4"/><path d="M12 7.7v.1" stroke-width="2.8"/>',
  share: '<path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M6.5 11H5.5a1.5 1.5 0 0 0-1.5 1.5v6.5A1.5 1.5 0 0 0 5.5 20.5h13a1.5 1.5 0 0 0 1.5-1.5v-6.5a1.5 1.5 0 0 0-1.5-1.5h-1"/>',
  watch: '<rect x="7" y="3.5" width="10" height="17" rx="3"/><path d="M10 7.5h4M10 16.5h4"/>',
  heart: '<path d="M12 20s-7.5-4.7-7.5-10.4A4.1 4.1 0 0 1 12 7.2a4.1 4.1 0 0 1 7.5 2.4C19.5 15.3 12 20 12 20z"/>',
  wave: '<path d="M3 12h3l2.5-6 4 12 2.5-6H21"/>',
  map: '<path d="M9 4.5 3.5 6.5v13l5.5-2 6 2 5.5-2v-13l-5.5 2-6-2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  sliders: '<path d="M4 7.5h9M18.5 7.5H20M4 16.5h1.5M11 16.5h9"/><circle cx="15.8" cy="7.5" r="2.4"/><circle cx="8.2" cy="16.5" r="2.4"/>',
  home: '<path d="M4 11.2 12 4.8l8 6.4"/><path d="M6.2 9.8v9.7h11.6V9.8"/><path d="M10 19.5v-5h4v5"/>',
  bubble: '<path d="M5.5 4.5h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-4.5 3.5V16.5h-1a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
  data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  block: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  car: '<path d="M5 16v-5l2-4.5h10l2 4.5v5"/><path d="M3.5 16h17v2.5h-17z"/><path d="M5 11h14"/>',
};
function icon(name, size = 20, width = 2) {
  const t = document.createElement("template");
  t.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return t.content.firstChild;
}

// ---- asking the account ----
// (on the Home Screen, not in the browser: said with each ask, so Signed-in devices calls this sign-in "Account")
const homeScreen = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
// (shown with a browser's bars on a phone: in its browser, or opened from an app, which an iPhone shows in that app's
// own window with a browser's bars added (and where the page counts as on the Home Screen). There, a sheet set at the
// page's foot sat under the bottom bar, its last rows out of reach: so a sheet there is the whole screen instead, from
// under the top bar, its rows scrolling clear of the bottom one. styles.css html.inbrowser)
// (and opened from an app any other way, as by a link in an email read in Mail: iOS's own small browser, still
// "standalone", but under its bar, so with no status bar inset, upright. As Chat, Mail and Markets tell it: behindBar)
const underBar = () => { if (navigator.standalone !== true || !matchMedia("(orientation: portrait)").matches) return false; const p = document.createElement("div"); p.style.cssText = "position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none"; document.body.appendChild(p); const t = p.offsetHeight; p.remove(); return t === 0; };
if (!host && matchMedia("(hover: none)").matches && (!homeScreen || HANDOFF || fromApp() || underBar())) document.documentElement.classList.add("inbrowser");
// (iOS 15 has no AbortSignal.timeout, which every request here gives up with: the same, by hand, as Weather has)
if (typeof AbortSignal !== "undefined" && !AbortSignal.timeout) AbortSignal.timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
function matchesSettingsOwner(me) {
  if (!alive()) return false;
  if (me?.signedIn && String(me.id) === (host?.owner ?? window.frameElement?.dataset.owner)) return true;
  // Recheck the shell session before rendering any other account into this pane.
  if (host || window.frameElement?.isConnected) {
    if (me?.signedIn) settingsWindow.location.reload();
    else settingsWindow.location.replace(settingsSignIn());
  }
  return false;
}
async function call(path, { method = "GET", body, type, keepalive = false, owner } = {}) {
  if (!alive()) throw new DOMException("Account closed", "AbortError");
  if (embeddedAccount) owner ??= host?.owner ?? window.frameElement?.dataset.owner;
  else if (S.me?.signedIn && method !== "GET") owner ??= S.me.id;
  let r;
  const headers = { ...(owner ? {"X-Inflite-Owner":owner} : {}), ...(type ? { "Content-Type": type } : body !== undefined ? { "Content-Type": "application/json" } : {}), ...(homeScreen ? { "X-Home-Screen": "1" } : {}) };
  const timeout = AbortSignal.timeout(30000);
  const signal = host && AbortSignal.any ? AbortSignal.any([timeout, host.signal]) : timeout;
  try { r = await fetch(`${API}/${path}`, { method, headers, body: type ? body : body !== undefined ? JSON.stringify(body) : undefined, credentials: "same-origin", cache: "no-store", signal, ...(keepalive ? { keepalive: true } : {}) }); }
  catch (_) { throw Object.assign(new Error("You’re offline. Try again when you’re back online."), { offline: true }); }
  const j = await r.json().catch(() => null);
  if (!alive()) throw new DOMException("Account closed", "AbortError");
  if (!r.ok) throw Object.assign(new Error(j?.error || `Something went wrong (${r.status}).`), { status: r.status, field: j?.field });
  if (j === null) throw new Error("Account couldn’t read the response. Try again.");
  return j;
}
const post = async(path,body={}) => {const owner=S.me?.id;if(owner&&["export","delete","devices/end"].includes(path)){const {protectedPost}=await import("./security-module.js");return protectedPost({path,body,owner,current:()=>S.me?.id===owner,call})}return call(path,{method:"POST",body})};
async function endSession() {
  if ((await post("signout")).ok !== true) throw new Error("Couldn’t confirm sign-out. Try again.");
}
// (what went wrong signing in, as one of a few words, for the site's counts of how signing in is going: nothing else
// goes with it, and it's never waited on: functions/_signincount.js)
function told(kind) { try { fetch(`${API}/signin/said`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind }), keepalive: true, credentials: "same-origin" }).catch(() => {}); } catch (_) {} }
// (the passkeys made before inflite.ai had its own are its home site's, used here through Related Origin Requests: a
// browser without them can use only inflite.ai's own here (askRp is told so: ror). Where the browser says, its word;
// where it doesn't, Firefox (its own engine, not Firefox on an iPhone, which is Safari's) is the one that hasn't them)
const ELSEWHERE = /(^|\.)inflite\.ai$/.test(location.hostname);
let related = !ELSEWHERE || !/\bFirefox\//.test(navigator.userAgent);
try { PublicKeyCredential.getClientCapabilities?.().then((c) => { if (ELSEWHERE && c && "relatedOrigins" in c) related = !!c.relatedOrigins; }, () => {}); } catch (_) {}
const passkeysWork = () => !!(window.PublicKeyCredential && navigator.credentials?.get);
// (inflite.ai's own passkeys' site, here: the address's own site)
const APPS_RP = ELSEWHERE ? location.hostname.split(".").slice(-2).join(".") : null;
// Which site's passkey to ask for: a passkey made on inflite.ai is its own from now on, every one before is
// georgefarrowgreen.com's, and a browser asks one site at a time. So the server's told what this browser knows (the
// passkey it used here last, the site of the one it used or made here last, and whether it can use a related site's at
// all) and says which (functions/_pigeon.js askRp); and only the passkeys of that site are named in what's asked
const RP_KEY = "acct:rp";
const rpAsk = (id) => { let rpId = null; try { rpId = localStorage.getItem(RP_KEY); } catch (_) {} return { ...(id ? { id } : {}), ...(rpId ? { rpId } : {}), ror: related }; };
const usedRp = (rpId) => { try { if (rpId) localStorage.setItem(RP_KEY, rpId); } catch (_) {} };
const ofRp = (list, rpId) => (list || []).filter((p) => !p.rp || p.rp === rpId).map((p) => ({ type: "public-key", id: fromB64url(p.id) }));
// The passkeys a password manager keeps for this account, told which the account still has, and the name and email to
// show on them (the WebAuthn Signal API, where the browser has it): so one taken off the account here stops being
// offered there, and a new name or email shows on the rest. (RP: the site's passkeys are for, once it's been said.)
let RP = null;
async function signalPasskeys(m) {
  if (!m?.signedIn || !m.id || !Array.isArray(m.passkeys) || !window.PublicKeyCredential?.signalAllAcceptedCredentials) return;
  try {
    const userId = b64url(new TextEncoder().encode(m.id)), home = RP ||= (await post("signin/options", rpAsk())).rpId;
    // (each site's own: a password manager keeps each site's passkeys apart)
    for (const rpId of new Set([home, ...m.passkeys.map((p) => p.rp).filter(Boolean)])) {
      await PublicKeyCredential.signalAllAcceptedCredentials({ rpId, userId, allAcceptedCredentialIds: m.passkeys.filter((p) => (p.rp || home) === rpId).map((p) => p.id) });
      await PublicKeyCredential.signalCurrentUserDetails?.({ rpId, userId, name: m.email, displayName: m.name });
    }
  } catch (_) {}
}
// (whose passkey it is, as it says itself: its account's id. "" where it doesn't)
const passkeyWhose = (a) => { try { return new TextDecoder().decode(a.response.userHandle || new Uint8Array()); } catch (_) { return ""; } };
// (a passkey the account doesn't have any more, used to sign in: its password manager told, so it stops offering it. Only
// ever one made here (passkeyWhose: ids here are UUIDs): being told deletes it, and others make passkeys for this site too)
function signalGone(id) { try { if (RP && id) PublicKeyCredential.signalUnknownCredential?.({ rpId: RP, credentialId: id }).catch(() => {}); } catch (_) {} }
// (one passkey asked for at a time: one offered in the keyboard put away first)
// (whether a passkey asked for here is asked for its secret too: for Chat, or for Today taking Chats along: chatBack)
const wantsPrf = () => S.signFor?.app === "inflight" || (S.signFor?.app === "today" && !!S.signFor.chat && !!S.signFor.seal);
const passkeyAsk = async (o) => { stopAutofill(); await new Promise((r) => setTimeout(r)); return navigator.credentials.get(o); };
const passkeyMake = async (o) => { stopAutofill(); await new Promise((r) => setTimeout(r)); return navigator.credentials.create(o); };
// A passkey offered in the keyboard (passkey autofill): asked for, quietly, as soon as a sign-in card with an email field
// is there; one picked from the field's suggestions signs in as the passkey button does (picked). Asked for again if
// that didn't sign in, while the field's still there.
let autofill = null;
function stopAutofill() { autofill?.abort(); autofill = null; }
async function startAutofill(field, picked) {
  stopAutofill();
  if (!passkeysWork()) return;
  try { if (!(await PublicKeyCredential.isConditionalMediationAvailable?.())) return; } catch (_) { return; }
  const ac = new AbortController(); autofill = ac;
  try {
    const o = await post("signin/options", rpAsk()); RP = o.rpId;
    if (ac.signal.aborted || !field.isConnected) return;
    // (its challenge lasts 5 minutes, and a keyboard's ask has no end: asked for anew before then, while the page is in
    // sight, else on coming back to it)
    const renew = () => {
      if (autofill !== ac || !field.isConnected) return;
      if (document.hidden) return document.addEventListener("visibilitychange", renew, { once: true });
      startAutofill(field, picked);
    };
    setTimeout(renew, 4 * 60e3);
    const a = await navigator.credentials.get({ mediation: "conditional", signal: ac.signal, publicKey: { challenge: fromB64url(o.challenge), rpId: o.rpId, userVerification: "required",
      extensions: wantsPrf() ? { prf: { eval: { first: await E2E.prfSalt() } } } : undefined } });
    if (!a || ac.signal.aborted) return;
    autofill = null;
    await picked(o, a);
    if (field.isConnected && !S.me?.signedIn) startAutofill(field, picked);
  } catch (_) { if (autofill === ac) autofill = null; }
}

// the apps, from here (account.inflite.ai → chat.inflite.ai, weather.inflite.ai), InFlite Today at the apps' site
// itself ("@": inflite.ai; the tests' ifl.test), and the home page, on a site of its own (georgefarrowgreen.com; the
// tests' ifl.test → gfg.test; localhost's own)
function siteUrl(sub) { return siteUrlFor(location, sub); }
// (to the home page, signed in there too: its sign-in carried over, functions/_hop.js. fresh: one just made here, so
// carried over even if the home page was signed in to before, perhaps as someone else)
// (what's after the # of where it's going (#signedin, with the picture this page ends on and a small copy of your photo)
// kept out of the hop's own addresses: put on the first one's #, which the browser carries through each step to the
// home page itself, and no server ever sees; so the addresses stay short, and the photo stays in this browser)
const homeVia = (to, fresh = false) => {
  const u = new URL(to), hash = u.hash; u.hash = "";
  return `${new URL(siteUrl("")).origin}/api/hop/start?to=${encodeURIComponent(u.href)}${fresh ? "&fresh=1" : ""}${hash}`;
};

// Where an app that sent you here to sign in is (back, as it said), so long as it's that app's own address on this site:
// chat.<site>/, weather.<site>/, fitness.<site>/, finance.<site>/ (Markets), email.<site>/ (Mail), <site>/ itself (InFlite
// Today), or the home page (beside this page's account.<site>, on the same port); else the app's usual address. (Nowhere else, so a link can't make this page send a sign-in elsewhere.)
// (InFlite's main, next. and os. windows: Chat at /chats/, Mail at /mail/, Today at /.)
function backFor(app, back) { return returnFor(location, APPS[app].sub, back); }

// ---- words for times ----
const rtf = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" }), rtfShort = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto", style: "short" });
// (short: "24 min ago", for a row with a button beside it)
function ago(t, short = false) {
  const s = (Date.now() - t) / 1000;
  if (s < 90) return "just now";
  for (const [n, unit] of [[3600, "minute"], [86400, "hour"], [86400 * 7, "day"]]) if (s < n) return (short ? rtfShort : rtf).format(-Math.round(s / { minute: 60, hour: 3600, day: 86400 }[unit]), unit);
  return "on " + day(t);
}
const day = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
// (a day as briefly as it'll go, for a row's value: today, yesterday, 3 Oct, or Oct 2025)
function when(t) {
  const d = new Date(t), now = new Date();
  if (d.toDateString() === now.toDateString()) return "today";
  if (d.toDateString() === new Date(Date.now() - 86400e3).toDateString()) return "yesterday";
  return d.toLocaleDateString("en-GB", d.getFullYear() === now.getFullYear() ? { day: "numeric", month: "short" } : { month: "short", year: "numeric" });
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---- appearance: the account's (Automatic, Light or Dark, as Chat has it), remembered here for next time ----
// (fade: changed while you're looking, the page and any sheet on it cross-fade from one to the other, where the
// browser can and motion's welcome; else, and as the page opens, at once). (What's put is the last asked for, so a fade
// still on its way doesn't undo one asked for since: a choice put back, as it couldn't be kept.)
let themed;
function theme(pref, fade) {
  if (globalThis.InFliteAppearance) {
    InFliteAppearance.accept({ appearance: ["light", "dark"].includes(pref) ? pref : "auto", palette: S.me?.prefs?.palette || InFliteAppearance.snapshot().palette, ...glassSettings(S.me?.prefs || InFliteAppearance.snapshot()), id: S.me?.id }, { animate: !!fade });
    return;
  }
  themed = pref;
  const go = () => {
    const root = document.documentElement, pref = themed;
    if (pref === "light" || pref === "dark") root.dataset.theme = pref; else delete root.dataset.theme;
    try { localStorage.setItem("acct:appearance", pref || "auto"); } catch (_) {}
    // (the browser's bar: Light or Dark, both its tags that one's colour; Automatic, each its own scheme's, so the bar
    // still follows the device as it changes)
    const top = (d) => (d ? "#101210" : "#f8f9f6");   // (the top of the sky: styles.css --sky-top)
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", top(root.dataset.theme ? isDark() : (m.getAttribute("media") || "").includes("dark")));
  };
  const looks = pref === "light" || pref === "dark" ? pref === "dark" : dark.matches;
  if (fade && looks !== isDark() && document.startViewTransition && !still.matches && !document.hidden) viewTransition(go);
  else go();
}
const isDark = () => (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : dark.matches);
// (what's remembered is put on the page before it's first drawn: theme.js)

// ---- the page ----
// (the account as boot.js asked for it while this was on its way, taken once; refused, asked for here, to say why;
// not reached at all, said as call() says it, not waited for a second time)
const firstMe = async () => {
  const p = self.acctMe; self.acctMe = null;
  const r = p && (await p);
  if (r === "offline") throw Object.assign(new Error("You’re offline. Try again when you’re back online."), { offline: true });
  return r || call("me");
};
async function load() {
  if (AWAY) return;
  fromGate();
  if (S.signFor?.join && !S.gate) S.gate = "join";
  await fromLink();
  // (the account asked for once, whatever a hand-off below does: one that fails falls back on it, and an account that
  // can't be reached is said once, by the page, not by the hand-off too)
  const mine = firstMe();
  // (a sign-in handed over by an app: who it's for asked first, alongside who's signed in here, and only taken once
  // that's said yes to, as a page elsewhere could send this browser here with a code of its own; never over a different
  // account's sign-in here)
  if (HANDOFF?.code) {
    try {
      const [now, who] = await Promise.all([mine, post("handoff/who", { code: HANDOFF.code })]);
      if (now.signedIn && now.id === who.id) S.me = await post("handoff", { code: HANDOFF.code });
      // (signed in here as another: said, and the way to that one kept, signing out here first: refusedBanner)
      else if (now.signedIn) { S.me = now; S.refused = { who, open: HANDOFF.open }; HANDOFF.open = null; S.said = { text: `You’re signed in here as @${now.handle}. Sign out first to use @${who.handle} here.`, bad: true }; }
      else { S.me = now; S.handoff = who; }
    } catch (e) {
      // (whose code it was not known: what it was to open isn't opened for whoever's signed in here; said here, before
      // any sign-in)
      HANDOFF.open = null; S.stay = true; mine.then(() => setTimeout(() => toast(e.message, true), 400), () => {});
    }
  }
  try { if (!S.me) S.me = await mine; S.pulled = Date.now(); }
  catch (e) {
    main.classList.add("signin-main");
    main.removeAttribute("aria-busy");
    return main.replaceChildren(...authPage(x => x, { state: "connection-error", title: "Can’t reach your account", mark: icon("shield", 26, 1.8),
      description: e.offline ? "You’re offline. Your account will be here when you’re back online." : e.message,
      content: h("button.btn", { type: "button", onclick: () => location.reload() }, "Try again") }));
  }
  if (embeddedAccount && !matchesSettingsOwner(S.me)) return;
  if (inSettings && !embeddedAccount && S.me.signedIn && (!ARRIVED || /^#open=[\w-]+$/.test(ARRIVED))) {
    const part = new URLSearchParams(ARRIVED.slice(1)).get("open");
    if (!part || accountSections.has(part)) return location.replace(settingsAccountPath(part));
  }
  if (S.me.prefs) theme(S.me.prefs.appearance);
  // (the way out: where next said, or, the site's sign-in still on, whether to end it asked first)
  // (from the account's page: straight to signing in again, as it was there; from an app, where next)
  if (OUT) {
    if (S.me.signedIn) S.out = { ...OUT, ask: true };
    // (signed out there just now: dusk falls here, where it's seen, as the page there's gone as it began)
    else if (OUT.app === "account") { S.said = { text: "Signed out." }; S.left = true; duskFall(); } else S.out = OUT;
  }
  // (each page its own: signed in, the sign-in page has nothing more to ask, unless a computer's code or an app's waiting,
  // and it's on to your account; signed out, the account's page is on to the sign-in page)
  if (AUTH?.here && S.me.signedIn && !S.signFor && !QR_IN.code && !S.reset && !S.keep && !S.out && S.gate !== "join") return location.replace(accountAfterSignIn());
  if (AUTH && !AUTH.here && !S.me.signedIn && !S.handoff && !S.keep && !S.said && !S.stay) return location.replace(inSettings ? settingsSignIn() : `${AUTH.auth}/`);
  // (an invite, or a link to make an account, opened signed in: said, as making another means signing out first)
  if (S.me?.signedIn && S.gate === "join") S.said = { text: `You’re signed in as @${S.me.handle}. To make another account, sign out first.` };
  if (S.me?.signedIn) S.gate = null;
  // (a sheet coming straight up over it, from an app, Admin's link or the home page: the page behind it there already,
  // not rising under it as it comes)
  if (S.me?.signedIn && (opens() || (S.me.admin && ADMIN_HASH.test(location.hash)) || homeEdit())) S.settled = true;
  await anew(render);
  if (opens() && S.me?.signedIn) openSheet(opens());
  else if (S.me?.signedIn && OPEN_HASH.test(location.hash)) { const k = OPEN_HASH.exec(location.hash)[1]; partAddress(null); openPart(k); }
  else if (qrNext()) openSheet(qrView);
  confirmForHome();
  // (back from signing in: greeted, the browser's passkeys put in step, and a passkey offered if there's none)
  if (WELCOME_IN && S.me?.signedIn && !S.me.deleting) { dawnBreak(true); toast(WELCOMES[WELCOME_IN](S.me), false, 3200); signalPasskeys(S.me); if (WELCOME_IN === "back") maybeNudge(S.me); }
}
// The page drawn anew, signed in or out, or being deleted (or as it opens, from its skeleton): the old one fading as
// the new one settles in, where the browser can and motion's welcome. Any sheet closes first, so it isn't caught in the
// picture of the old one.
async function anew(fn) {
  if (sheetEl.open) await closeSheet();
  if (embeddedAccount || !document.startViewTransition || still.matches || document.hidden) return fn();
  await viewTransition(fn).updateCallbackDone;
}
// A view transition, started; one the browser gives up on (the window resized as it runs, say) is no error, its change
// made all the same, so what it'd have said is let go
function viewTransition(fn) {
  const t = document.startViewTransition(fn);
  t.ready.catch(() => {}); t.finished.catch(() => {}); t.updateCallbackDone.catch(() => {});
  return t;
}
// once the page has settled in, less a moment (a sheet coming up as it rises made too much move at once)
const afterRise = (fn, at = 0) => setTimeout(fn, Math.max(at, (S.riseUntil || 0) - 500 - Date.now()));
// A way in from elsewhere: #join and #forgot (the apps link here for both), #invite= (an invite, kept for the visit) and
// #reset= (a reset link from the email). Taken out of the address at once.
function fromGate() {
  const m = /^#(join|forgot|signin)$|^#(invite|reset)=([A-Za-z0-9_-]{40,50})$/.exec(location.hash);
  if (!m) return false;
  history.replaceState(null, "", location.pathname + location.search);
  if (m[1]) S.gate = m[1];
  else if (m[2] === "invite") { S.invite = m[3]; S.join = null; S.gate = "join"; try { sessionStorage.setItem("acct:invite", m[3]); } catch (_) {} }
  else { S.reset = { token: m[3] }; resetCheck(); }
  return true;
}
// A link from one of the account's emails: confirming the email, a new email, keeping the account, "This wasn't me"
// (secure), or undoing a new email (undo). The link's own token is what counts, so it works signed in or not, in
// whichever browser the email opens it in. (The last three wait for a tap: keepPage, so a mail scanner that opens the
// link to see where it goes doesn't act on it.)
async function fromLink() {
  const m = /^#(confirm|email|keep|secure|undo)=([A-Za-z0-9_-]{40,50})$/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, "", location.pathname + location.search);
  const [, kind, token] = m;
  if (kind === "keep" || kind === "secure" || kind === "undo") { S.keep = { token, kind }; return; }
  try {
    const r = await post({ confirm: "email/confirm", email: "email/change-confirm" }[kind], { token });
    S.said = { kind, text: kind === "confirm" ? "Your email is confirmed." : `Your account’s email is now ${r.email}.` };
  } catch (e) { S.said = { kind, bad: true, text: e.message }; }
}
// (and one opened in a tab where the page is already open)
if (!host) addEventListener("hashchange", async () => {
  if (AUTH && !AUTH.here && WAY_IN.test(location.hash)) return location.replace(`${AUTH.auth}/${location.hash}`);
  Sheet.hist = 0;          // (a link arrived over an open sheet: its steps are behind this one now, and stay there)
  if (takeQr(location.hash)) { if (qrNext()) return openSheet(qrView); return anew(() => { S.settled = false; render(); }); }
  if (fromGate()) return anew(() => { S.settled = false; render(); });
  if (!/^#(confirm|email|keep|secure|undo)=/.test(location.hash)) return;
  await fromLink();
  let m = S.me;
  try { m = await call("me"); S.pulled = Date.now(); } catch (_) {}
  anew(() => { S.me = m; S.settled = false; render(); });
});
let presentedProfile;
function render() {
  if (!alive()) return;
  if (host && !matchesSettingsOwner(S.me)) return;
  if (embeddedAccount && S.me?.signedIn) {
    const profile = JSON.stringify([S.me.name, S.me.handle, S.me.photoAt]);
    if (presentedProfile && presentedProfile !== profile) (host?.element ?? window.frameElement)?.dispatchEvent(new Event("inflite-profile-updated"));
    presentedProfile = profile;
  }
  // (settling into place the first time each way round: signed in, out, or being deleted; after that, drawn again in
  // place, from where everything was)
  const rise = !S.settled; S.settled = true;
  const was = rise ? null : where(), risers = [];
  const r = (el) => { if (rise && el) risers.push(el); return el; };
  main.replaceChildren(...(S.reset ? resetPage(r) : S.keep ? keepPage(r) : S.out?.ask ? outPage(r) : S.me?.deleting ? deleting(r) : S.me?.signedIn ? (S.signFor ? continuePage(r) : SIGNIN_PAGE || AUTH?.here ? authHome(r) : signedIn(r))
    : S.gone ? gonePage(r) : S.out ? outPage(r) : AUTH && !AUTH.here && !S.handoff ? awayPage(r) : signedOut(r)).filter(Boolean));
  if (rise) settle(risers); else moved(was);
  main.classList.toggle("signin-main", !!main.querySelector(".signin-shell"));
  main.removeAttribute("aria-busy");
  if (!host) document.title = inSettings ? "Account · InFlite Settings" : AUTH?.here ? "Sign in · InFlite" : S.me?.signedIn ? `${S.me.name} · Account` : "Account · InFlite";
  if (!host && !SIGNIN_PAGE) IFL.watch(window);
  if (!host) scrolled();
  if (S.said) { const { text, bad } = S.said; S.said = null; toast(text, bad, 5000); }
}
// the page drawn again with what's new, once it's settled into place (what changed behind the scenes)
function patch() { clearTimeout(S.patchT); S.patchT = setTimeout(render, Math.max(0, (S.riseUntil || 0) - Date.now())); }
// each part of the page rising into place in the order it's read: down the page, and across where two sit side by side
function settle(els) {
  const at = els.map((el) => { const b = el.getBoundingClientRect(); return { el, y: Math.round(b.top / 8), x: b.left }; }).sort((a, b) => a.y - b.y || a.x - b.x);
  at.forEach(({ el }, i) => { el.style.setProperty("--i", i); el.classList.add("rise"); });
  S.riseUntil = Date.now() + at.length * 70 + 950;
}
// Where each part of the page is (by its data-sec), what each row says (by its data-k), and what has the focus: taken
// before it's drawn again, for moved()
function where() {
  const secs = new Map(), vals = new Map();
  for (const el of main.querySelectorAll("[data-sec]")) {
    const b = el.getBoundingClientRect(), near = (d) => { for (let x = el[d]; x; x = x[d]) if (x.dataset?.sec) return x.dataset.sec; return null; };
    secs.set(el.dataset.sec, { el, x: b.left, y: b.top, next: near("nextElementSibling"), prev: near("previousElementSibling") });
  }
  for (const el of main.querySelectorAll("[data-k]")) vals.set(el.dataset.k, says(el));
  for (const el of main.querySelectorAll(".rise")) el.classList.remove("rise");      // (risen once: not again as it's put back)
  return { secs, vals, focus: main.contains(scope.activeElement) ? keyOf(scope.activeElement) : null };
}
const says = (row) => [row.querySelector(".val"), row.querySelector(".tx small")].map((x) => x?.textContent ?? null);
// The page drawn again, from where everything was: a part that's moved slides from there to where it is now, a new one
// fades in where it goes, one that's gone fades and folds away where it was; what a row says that's changed fades in;
// and what had the focus has it again
function moved(was) {
  for (const [k, w] of was.secs) {
    if (main.querySelector(`[data-sec="${k}"]`)) continue;
    const next = w.next && main.querySelector(`[data-sec="${w.next}"]`), prev = !next && w.prev && main.querySelector(`[data-sec="${w.prev}"]`);
    if (next) next.before(w.el); else if (prev) prev.after(w.el); else continue;
    w.el.inert = true; fold(w.el, false).then(() => w.el.remove());
  }
  // (where the page is stepped back behind a sheet, how far it moved on the screen, in the page's own size)
  const page = $("#page"), k = page.getBoundingClientRect().width / (page.offsetWidth || 1) || 1;
  for (const el of main.querySelectorAll("[data-sec]")) {
    const w = was.secs.get(el.dataset.sec);
    if (el.inert) continue;
    if (!w) { el.animate(still.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(-8px) scale(0.98)" }, { opacity: 1, transform: "none" }], { duration: ms(still.matches ? "--dur-fast" : "--dur-base"), easing: tok("--ease-glide") }); continue; }
    const b = el.getBoundingClientRect(), dx = (w.x - b.left) / k, dy = (w.y - b.top) / k;
    if (!still.matches && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: ms("--dur-base"), easing: tok("--ease-glide") });
  }
  for (const el of main.querySelectorAll("[data-k]")) {
    const w = was.vals.get(el.dataset.k), now = says(el), parts = [el.querySelector(".val"), el.querySelector(".tx small")];
    if (w) now.forEach((t, i) => { if (t != null && t !== w[i]) parts[i].animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms("--dur-fast"), easing: tok("--ease-out") }); });
  }
  if (was.focus && (!scope.activeElement || scope.activeElement === document.body)) refocus(main, was.focus);
}
// Something going, folded away: it fades (a row sliding off as it does), then the room it took closes up, the list, or
// the sheet, closing round it. With Reduce Motion it just fades.
async function fold(el, slide = true) {
  if (!el?.isConnected) return;
  const done = (a) => a.finished.catch(() => {});
  if (still.matches) return done(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms("--dur-fast"), fill: "forwards" }));
  const gone = slide ? "translateX(-24px)" : "scale(0.98)";
  await done(el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: gone }], { duration: ms("--dur-fast"), easing: tok("--ease-in"), fill: "forwards" }));
  if (!el.isConnected) return;
  const cs = getComputedStyle(el);
  el.style.overflow = "hidden";
  await done(el.animate([{ height: `${el.offsetHeight}px`, minHeight: least(cs), paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, marginTop: cs.marginTop, marginBottom: cs.marginBottom },
    { height: "0px", minHeight: "0px", paddingTop: "0px", paddingBottom: "0px", marginTop: "0px", marginBottom: "0px" }], { duration: ms("--dur-base"), easing: tok("--ease-glide"), fill: "forwards" }));
}
// (as short as it's let be, as a length a height can be animated from or to)
const least = (cs) => (cs.minHeight === "auto" ? "0px" : cs.minHeight);
// What has the focus, in a word, to find it again once it's drawn anew: the sheet's title; a row by what it's for; a
// field by its name; else what it's called or says
function keyOf(el) {
  if (!el || el === document.body || !el.closest) return null;
  if (el.id === "sheet-title") return "#title";
  return el.closest("[data-k]")?.dataset.k || el.getAttribute("aria-label") || (el.tagName === "INPUT" && (el.name || el.closest("label")?.textContent)) || el.textContent.trim().slice(0, 80) || null;
}
function refocus(root, key, sel) {
  const el = key === "#title" ? $("#sheet-title", sheetEl) : [...root.querySelectorAll("button, a[href], input, select, [tabindex]")].find((x) => !x.closest(".going, [inert]") && keyOf(x) === key);
  el?.focus({ preventScroll: true });
  if (el && sel) try { el.setSelectionRange(...sel); } catch (_) {}
}
// A picture (a photo, an app's mark): faded in the first time it's shown, once it's ready to be (not as it's put in the
// page, with nothing yet to show), and from then on, each time the page is drawn, just there. With Reduce Motion, a
// quick fade and no more.
const SHOWN = new Set();
function photo(src, props = {}, spec = "img") {
  const known = SHOWN.has(src), img = h(spec, { src, alt: "", decoding: known ? "sync" : "async", ...props });
  if (known) return img;
  img.style.opacity = "0";
  const show = () => {
    SHOWN.add(src); img.style.opacity = "";
    img.animate(still.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, scale: "1.06" }, { opacity: 1, scale: "1" }],
      { duration: still.matches ? ms("--dur-fast") : 600, easing: tok("--ease-out") });
  };
  img.decode().then(show, () => { img.style.opacity = ""; });
  return img;
}
function avatar(m, small) {
  const el = h(small ? "div.avatar.small" : "div.avatar", { "aria-hidden": "true" }, [...String(m.name || m.handle || "?").trim()][0]?.toUpperCase() || "?");
  if (m.photoAt) el.append(photo(`${API}/me/photo?v=${m.photoAt}`));
  return el;
}
function section(title, group, foot) {
  return h("section.section", {}, title && h("h3", { text: title }), group, foot && h("p.foot", { text: foot }));
}
// (value: how things are, amber where it needs you (warn); or, where there's one thing to do, that (a node: a button's look))
function row({ icon: ic, tint, title, sub, subWarn, value, warn, onclick, label, cls = "" }) {
  return h("button.row" + cls, { type: "button", onclick, "aria-label": label, "data-k": title },
    h(`span.ic.${tint}`, {}, icon(ic, 19)),
    h("span.tx", {}, h("b", { text: title }), sub && h("small" + (subWarn ? ".warn" : ""), { text: sub })),
    value != null && (value instanceof Node ? h("span.val", {}, value) : h("span.val" + (warn ? ".warn" : ""), { text: String(value) })),
    h("span.chev", {}, icon("chev", 16, 2.4)));
}
const unitsSaid = (u) => [u.temp === "f" ? "°F" : "°C", { mph: "mph", kmh: "km/h", ms: "m/s", kn: "knots" }[u.wind], u.precip].join(" · ");

// (this device, as Signed-in devices names it, in a word: "This iPhone")
const thisOne = (d) => { const k = String(d.label || "").split(" · ")[0]; return /^(iPhone|iPad|Mac)$/.test(k) ? `This ${k}` : "This device"; };
function signedIn(r) {
  const m = S.me, ap = m.apps || {}, pw = m.password || {};
  // each app: a way into it, and what you have there (what it keeps of yours, behind ⓘ)
  // (an app's settings that are the account's, a tap from its card: inflightView, weatherSetView, fitnessSetView; and
  // InFlite Today's morning notification, todayNotifyView)
  const SETS = { inflight: inflightView, weather: weatherSetView, fitness: fitnessSetView, today: todayNotifyView, markets: marketsNotifyView };
  // (and those kept in the app itself: Mail's addresses are its own, so its settings button opens Mail at them)
  const SET_LINKS = { mail: "#settings" };
  const open = (id, name) => h("a.open-app", { href: siteUrl(APPS[id].sub), "aria-label": `Open ${name}` }, "Open", icon("open", 15, 2.6));
  const app = (id, name, img, use, sub) => h("div.app.glass", {},
    h("div.app-top", {}, h("img", { src: img, alt: "", width: 54, height: 54 }),
      h("button.about", { type: "button", "aria-label": `About ${name}`, "data-k": `about-${id}`, onclick: () => openSheet(() => appView(id)) }, icon("info", 17, 1.9))),
    h("b", { text: name }), h("span.use", { text: use }), h("span.sub", { text: sub }),
    SETS[id] ? h("div.app-acts", {}, h("button.app-set", { type: "button", "aria-label": `${name} settings`, "data-k": `${id}-settings`, onclick: () => openSheet(SETS[id]) },
      icon("sliders", 18, 2.1)), open(id, name))
      : SET_LINKS[id] ? h("div.app-acts", {}, h("a.app-set", { href: siteUrl(APPS[id].sub) + SET_LINKS[id], "aria-label": `${name} settings`, "data-k": `${id}-settings` },
        icon("sliders", 18, 2.1)), open(id, name))
      : open(id, name));
  const f = ap.inflight || {}, w = ap.weather || {}, fx = ap.fitness || {}, mk = ap.markets || {}, td = ap.today || {}, alerts = !!(w.notify?.places || w.notify?.brief), plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  // (each part named, so it's found again when the page is drawn anew: render, moved)
  const sec = (k, el) => { if (el) el.dataset.sec = k; return el; };
  const apps = !inSettings && r(sec("apps", section("Your apps", h("div.apps", {},
    // (InFlite Today, at inflite.ai itself: every app's day on one page, and a morning notification from them all)
    app("today", "Today", identityAsset("/apps/today.png"), td.morning?.on ? `Morning at ${hhmm(td.morning.at ?? 420)}` : "Your day, from all your apps", "One page, every app"),
    // (with pigeons off, just friends: the letters sent and the passport are pigeons')
    f.pigeons === false ? app("inflight", "Chat", identityAsset("/apps/inflight.png"), f.friends ? plural(f.friends, "friend", "friends") : "No friends yet", "Messages, and letters by pigeon")
      : app("inflight", "Chat", identityAsset("/apps/inflight.png"), f.friends ? `${plural(f.friends, "friend", "friends")} · ${f.sent || 0} sent` : "No friends yet",
        f.places ? `${plural(f.places, "place", "places")} in your passport` : "Messages, and letters by pigeon"),
    app("weather", "Weather", identityAsset("/apps/weather.png"), w.places ? plural(w.places, "place", "places") : "No places yet",
      w.places ? (alerts ? "Alerts on" : "Alerts off") : "Forecasts, radar and alerts"),
    app("fitness", "Fitness", identityAsset("/apps/fitness.png"), fx.activities ? plural(fx.activities, "activity", "activities") : "No rides yet",
      fx.plan ? "On a plan" : "Training, using AI"),
    app("markets", "Markets", identityAsset("/apps/markets.png"), mk.holdings ? plural(mk.holdings, "holding", "holdings") : "Nothing added yet",
      mk.owned ? `${mk.owned} you own` : "Your money, said simply"),
    // (Mail, the site's inbox, is the admin's alone: functions/_mailapp.js)
    m.admin && app("mail", "Mail", MAIL_ICON, "The site’s inbox", "Yours alone, as admin")))));
  const top = [
    r(sec("card", posterCard(m))),
    S.refused && r(sec("refused", refusedBanner(m))),
    (!m.emailOk || m.emailNew) && r(sec("banner", banner(m))),
    pw.leaked && r(sec("leak", leakBanner())),
  ];
  // (#admin opens Admin; #admin=desk, the Incident Desk; #admin=incident:<id>, that incident, as an incident's
  // notification links to it)
  const adm = m.admin && ADMIN_HASH.exec(location.hash);
  if (adm) {
    history.replaceState(null, "", location.pathname + location.search);
    afterRise(() => (m.admin.ready ? openAdmin(adm[1] ? decodeURIComponent(adm[1]) : null) : openSheet(passkeysView)));
  }
  // the account: sign-in and security (how it stands, by the check-up), and your data (deleting the account at its
  // foot), a row each; the rest in their sheets
  const todo = checks(m).filter((x) => !x.ok).length;
  const account = r(sec("account", section("Account", h("div.group.glass", {},
    row({ icon: "shield", tint: todo ? "amber" : "green", title: "Sign-in and Security", value: todo ? `${todo} to do` : "Secure", warn: !!todo, onclick: () => openSheet(securityView) }),
    row({ icon: "data", tint: "grey", title: "Your Data", onclick: () => openSheet(exportView) })))));
  const settingsUrl = host ? "/#settings" : IFL.hub.settings();
  const prefs = settingsUrl ? r(sec("prefs", section("Preferences", h("div.group.glass", {},
    row({icon:"sliders", tint:"grey", title:"InFlite Settings", sub:"Appearance, notifications and app preferences", onclick:()=>location.assign(settingsUrl)}))))) : r(sec("prefs", section("Preferences", h("div.group.glass", {},
    row({ icon: "moon", tint: "grey", title: "Appearance", value: `${{ auto: "System", light: "Light", dark: "Dark" }[m.prefs.appearance] || "System"} · ${globalThis.InFliteAppearance?.palettes[m.prefs.palette || "inflite"]?.name || "InFlite"}`, onclick: () => openSheet(appearanceView) }),
    row({ icon: "ruler", tint: "blue", title: "Units", value: unitsSaid({ ...unitsHere(), ...(m.prefs.units || {}) }), onclick: () => openSheet(unitsView) }),
    row({ icon: "bell", tint: "red", title: "Notifications", value: ntSaid(m.prefs), onclick: () => openSheet(notifyView) })))));
  // (signing out is in InFlite's menu, at its foot, as in every app)
  const ending = [
    // (the site's admin, for the linked account only, at the foot: the top's about you and your apps;
    // #admin, from the old dashboard or its email, opens it, once the page has settled)
    m.admin && r(sec("admin", ADM ? ADM.adminRow(m) : adminRowSoon())),
  ];
  if (inSettings) {
    const back = h("a.account-back", { href: "/#settings" }, icon("back", 18), "Settings");
    const heading = h("header.account-heading", {}, back, h("h1", { text: "Account" }));
    const categories = [
      ["account", "Account & security", "shield"], ["personalise", "Appearance & Today", "moon"],
      ["notifications", "Notifications", "bell"], ["apps", "Apps & connections", "sliders"],
      ["devices", "Devices", "devices"], ["about", "About InFlite", "info"]
    ];
    const navigation = h("nav.group.glass.account-categories", { "aria-label": "Settings categories" },
      categories.map(([key,label,symbol]) => h("a.row", {
        href: key === "account" ? "/settings/account/" : "/#settings=" + key,
        "aria-current": key === "account" ? "page" : null
      }, icon(symbol, 19), h("span", {text: label}))));
    const security = h("div.group.glass", {},
      row({icon:"shield",tint:todo ? "amber" : "green",title:"Security",sub:"Sign-in, sessions and app access",value:todo ? `${todo} to do` : "Secure",onclick:()=>{
        if (host) return host.onSecurity ? host.onSecurity() : openSheet(securityView);
        settingsWindow.location.assign("/#settings=module");
      }}),
      row({icon:"data",tint:"grey",title:"Your data",onclick:()=>openSheet(exportView)}),
      row({icon:"signout",tint:"grey",title:"Sign out",sub:"On this device",onclick:()=>settingsWindow.location.assign("/#settings=signout")}));
    if (embeddedAccount) return [h("div.account-layout", {},
      h("div.account-detail", {}, top.filter(Boolean), security, ...ending.filter(Boolean)))];
    return [heading, h("div.cols.account-layout", {},
      h("aside.col-a", {}, navigation),
      h("div.col-b.account-detail", {}, top.filter(Boolean), security, ...ending.filter(Boolean)))];
  }
  return [r(sec("title", acctHead(m, todo))), h("div.cols", {}, h("div.col-a", {}, top.filter(Boolean), acctNav([account, prefs, ...ending], !!m.admin)), h("div.col-b", {}, [apps, pane() && glanceSec(m), account, prefs, ...ending].filter(Boolean)))];
}
// At a glance, under your apps on a computer (styles.css shows it only there): your account's recent activity, and what
// notifies you, each with the way into its part
let glanceAct = null;
function glanceSec(m) {
  const td = m.apps?.today || {};
  const act = h("div.gl-rows", {}, h("div.empty", {}, h("span.spin")));
  const fill = (evs) => act.replaceChildren(...(evs.length ? evs.slice(0, 3).map((e) => h("div.row.plain.info", {},
    h("span.tx", {}, h("b", { text: (DID[e.kind] || (() => e.kind))(e) }), h("small", { text: [e.device || e.app, `${dayWord(e.at)} ${new Date(e.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`].filter(Boolean).join(" · ") }))))
    : [h("div.empty", { text: "Nothing in the last 30 days." })]));
  if (glanceAct) fill(glanceAct);
  else if (pane()) call("activity").then((r) => { glanceAct = r.events || []; fill(glanceAct); }, () => act.replaceChildren(h("div.empty", { text: "Couldn’t get your recent activity." })));
  const go = (label, part) => h("button.gl-go", { type: "button", onclick: () => openPart(part) }, label);
  const info = (t, sub, v, part) => h("button.row", { type: "button", onclick: () => openPart(part) }, h("span.tx", {}, h("b", { text: t }), sub && h("small", { text: sub })), v && h("span.val", { text: v }), h("span.chev", {}, icon("chev", 16, 2.4)));
  return h("section.section.glance-sec", { "data-sec": "glance" }, h("h3", { text: "At a glance" }),
    h("div.glance", {},
      h("div.group.glass.gl-box", {}, h("h4.gl-h", {}, "Recent activity", go("See all", "security")), act),
      h("div.group.glass.gl-box", {}, h("h4.gl-h", {}, "What notifies you", go("Open", "notify")),
        info("Quiet Hours", "Everything waits, except warnings", ntSaid(m.prefs)?.replace(/^Quiet /, "") || "Off", "notify"),
        info("Today’s morning", "One notification, from all your apps", td.morning?.on ? hhmm(td.morning.at ?? 420) : "Off", "notify"),
        info("Emails", "Security emails always come", NT ? emailsSaid() : null, "emails"))));
}
// Each part, by its address (#open=<part>): opened from the list, a link, or an app; the address follows the part you're
// on, so Reload, Back and Forward keep your place
const PARTS = { confirm:()=>securityConfirmView, security: () => securityView, data: () => exportView, appearance: () => appearanceView, units: () => unitsView, notify: () => notifyView, emails: () => emailsView, profile: () => profileView };
function partOf(fn) {
  // (none on the sign-in page, whose script leaves the account's parts out: .tools/minify.mjs signinPage)
  if (SIGNIN_PAGE) return null;
  for (const [k, f] of Object.entries(PARTS)) if (f() === fn) return k;
  if (ADM?.parts) for (const [k, f] of Object.entries(ADM.parts)) if (f === fn) return k;
  return null;
}
function openPart(k) {
  if (SIGNIN_PAGE) return;
  if (embeddedAccount && k === "notify-inflight") return openSheet(chatNotifyView);
  const f = PARTS[k]?.();
  if (f) return openSheet(f);
  if ((k === "admin" || k.startsWith("admin/")) && S.me?.admin) return loadAdmin().then((a) => { const v = a.parts?.[k]; if (v) openSheet(v); }, () => toast("Admin couldn’t be loaded. Try again.", true));
}
const OPEN_HASH = /^#open=([\w/-]{1,40})$/;
const partAddress = (k) => { if (host) return; try { history.replaceState(history.state, "", `${location.pathname}${location.search}${k ? `#open=${k}` : ""}`); } catch (_) {} };
// (search: every part, and what's in each, by name: typed in the list's field, "/" from anywhere)
const FINDS = () => [
  ["Sign-in and Security", "security"], ["Password", "security", () => passwordView], ["Passkeys", "security", () => passkeysView], ["Email address", "security", () => emailView],
  ["Signed-in devices", "security", () => devicesView], ["Recent activity", "security", () => activityView], ["Sign in on a computer", "security", () => scanView],
  ["Your Data", "data"], ["Download your data (PDF)", "data"], ["Delete account", "data", () => deleteView],
  ["Appearance", "appearance"], ["Dark mode", "appearance"], ["Light mode", "appearance"],
  ["Units", "units"], ["Temperature (°C or °F)", "units"], ["Wind speed", "units"], ["Rain", "units"], ["Pressure", "units"], ["12 or 24-hour time", "units"],
  ["Notifications", "notify"], ["Quiet Hours", "notify"], ["Today’s morning notification", "notify", () => todayNotifyView], ["Chat notifications", "notify", () => chatNotifyView],
  ["Weather notifications", "notify", () => weatherNotifyView], ["Fitness notifications", "notify", () => fitnessNotifyView], ["Markets notifications", "notify", () => marketsNotifyView],
  ["Emails", "emails"], ["Edit profile", "profile"],
  ...(S.me?.admin ? ADMIN_PARTS.map(([k, t]) => [`Admin: ${t}`, k]) : []),
];
const ADMIN_PARTS = [["admin/accounts", "Accounts"], ["admin/invites", "Invites"], ["admin/astra-licences", "Astra licences"], ["admin/messages", "Messages"], ["admin/insights", "Insights"], ["admin/storage", "Storage"],
  ["admin/email", "Email"], ["admin/desk", "Incident Desk"], ["admin/log", "Admin log"], ["admin/jobs", "Scheduled jobs"]];
function findGo([, part, sub]) {
  const r = openPart(part);
  if (sub) Promise.resolve(r).then(() => pushSheet(sub()));
}
// On a computer (from 1100 px, styles.css) the account is two panes: under your card, a list of its parts (Your Apps,
// then each row of Account and Preferences, and Admin), and beside it the one you're on, its sheet drawn there rather
// than over the page (pane()). Each item does just what its row does. Not shown at a phone's or a tablet's size.
const PANE_MQ = matchMedia("(min-width: 1100px)");
const pane = () => !embeddedAccount && PANE_MQ.matches;
// (a part's two columns in the pane, or three; on a phone, and in a sheet, the same things one after another: styles.css)
const cols = (...parts) => h("div.pcols" + (parts.length > 2 ? ".three" : ""), {}, ...parts.map((p) => h("div.pcol", {}, ...[p].flat(Infinity).filter((x) => x != null && x !== false && x !== ""))));
function acctNav(groups, admin) {
  const rows = groups.filter(Boolean).flatMap((g) => [...g.querySelectorAll("button.row[data-k], .row[data-k]")]).filter((x, i, a) => a.indexOf(x) === i);
  const cur = sheetEl.open ? navK : "";
  const it = (k, ic, title, value, run, cls = "") => h("button.nav-it" + cls, { type: "button", "data-nav": k, "aria-current": cur === k ? "page" : null, onclick: () => { run(); navOn(k); } },
    ic, h("span.nav-t", { text: title }), value ? h("span.nav-v", { text: value }) : null);
  const items = [it("", h("span.ic.blue", {}, icon("home", 19)), "Your Apps", "", () => { if (sheetEl.open) closeSheet(); }),
    ...rows.flatMap((rw) => [it(rw.dataset.k, rw.querySelector(".ic")?.cloneNode(true) || null, rw.querySelector(".tx b")?.textContent || rw.dataset.k,
      rw.querySelector(".val")?.textContent || "", () => rw.click()),
      // (Admin's own pages under it, shown while you're in Admin)
      ...(admin && rw.dataset.k === "Admin" ? ADMIN_PARTS.map(([k, t]) => it(k, null, t, "", () => openPart(k), ".nav-sub")) : [])])];
  // (search: what's typed narrows the list to what matches, in every part; Enter opens the first, Escape clears it)
  const found = h("div.nav-found", { hidden: true });
  const q = h("input.nav-q", { type: "search", placeholder: "Search settings", "aria-label": "Search settings", autocomplete: "off", spellcheck: "false" });
  const nav = h("nav.acct-nav.group.glass" + (cur === "Admin" || cur.startsWith("admin/") ? ".adm-open" : ""), { "aria-label": "Your account’s parts" },
    h("label.nav-search", {}, icon("search", 16, 2.2), q, h("kbd", { text: "/" })), found, ...items);
  const show = () => {
    const t = q.value.trim().toLowerCase();
    nav.classList.toggle("finding", !!t); found.hidden = !t;
    if (!t) return found.replaceChildren();
    const hits = FINDS().filter(([label]) => label.toLowerCase().includes(t)).slice(0, 8);
    found.replaceChildren(...(hits.length ? hits.map((f) => h("button.nav-it.nav-hit", { type: "button", onclick: () => { q.value = ""; show(); findGo(f); } }, h("span.nav-t", { text: f[0] })))
      : [h("p.nav-none", { text: `Nothing for “${q.value.trim()}”` })]));
  };
  q.addEventListener("input", show);
  q.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); found.querySelector(".nav-hit")?.click(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); q.value = ""; show(); q.blur(); }
  });
  return nav;
}
// (the part you're on, in the list: its item marked; none open, Your Apps)
let navK = "";
function navOn(k) {
  navK = k || "";
  for (const n of document.querySelectorAll(".acct-nav")) n.classList.toggle("adm-open", navK === "Admin" || navK.startsWith("admin/"));
  for (const b of document.querySelectorAll(".acct-nav .nav-it")) { if (b.dataset.nav === (k || "")) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
}
// (all done: a small green padlock after the handle, said as "secure")
const SECURE = `<span class="ifh-secure" role="img" aria-label="secure"><svg width="12" height="13" viewBox="0 0 12 13" aria-hidden="true"><path d="M3.4 5.6V4a2.6 2.6 0 0 1 5.2 0v1.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><rect x="1.3" y="5.4" width="9.4" height="7" rx="2" fill="currentColor"/></svg></span>`;
// InFlite's header, the same in every app: your photo (InFlite's menu), Account large with its line under it (your
// handle, and how safe it is), and, opened from an app, the way back to it in the capsule; compact as it's scrolled
function acctHead(m, todo) {
  const hd = IFL.header({ title: "Account", me: avatar(m), onMe: (b) => youMenu(b, m), cls: "ahead",
    line: `@${String(m.handle).replace(/[&<>"]/g, "")}${todo ? ` · <i>${todo} to do</i>` : SECURE}` });
  if (fromApp()) hd.querySelector(".ifh-acts").append(doneBtn());
  return hd;
}
function youMenu(at, m) {
  IFL.menu(at, {
    app: "account", build: BUILD,
    me: { name: m.name, line: `@${m.handle}`, photo: avatar(m) },
    // (the page is the account's settings, so just what isn't on it: your passkeys, the way into every app)
    rows: [
      { icon: "key", color: "indigo", label: "Passkeys", value: String(m.passkeys?.length || "Add one"), open: () => openSheet(passkeysView) },
    ],
    account: () => scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" }),
    // (not on a page an app opened, as that's the app's to sign out of; unless it's the browser's own sign-in here, as
    // another account, that the app's was refused over)
    signOut: (!fromApp() || fromApp() === "home") ? () => signOut() : S.refused ? () => signOut(null, takeRefused) : null,
  });
}
// Your card: your photo as its poster (the point of it you chose in view), carried on, blurred, behind the buttons under
// it, your name and handle on it (your email's in Edit profile, and Sign-in and security); no photo, your colours and initial, and Add a photo. The camera opens Your photo.
const posterSrc = (m) => (m.poster?.at ? `${API}/me/poster?v=${m.poster.at}` : `${API}/me/photo?v=${m.photoAt}`);
const focusOf = (m) => (m.poster?.focus || "50 50").split(" ").map(Number);
const placed = (img, f) => { img.style.objectPosition = `${f[0]}% ${f[1]}%`; return img; };
// (the card as it was last drawn, and what it showed: the same one put back while none of that's changed, so its photo
// isn't put in anew each time the page is drawn)
let card = null;
// (its buttons each with a data-k, so a sheet one opened gives it the focus back once it closes, even with the card drawn
// anew meanwhile: the camera and Add a photo the same one, as each becomes the other)
function posterCard(m) {
  const key = [m.photoAt, m.poster?.at, m.poster?.focus, m.name, m.handle].join("|");
  if (card?.key === key) return card.el;
  const pic = !!m.photoAt, file = photoInput();
  const el = h("section.hero.poster-card.glass" + (pic ? "" : ".none"), { "aria-label": "Your profile" },
    h("div.pc-blur", { "aria-hidden": "true" }, pic && photo(`${API}/me/photo?v=${m.photoAt}`)),
    h("div.pc-top", {},
      h("div.pc-photo", { "aria-hidden": "true" }, pic ? placed(photo(posterSrc(m)), focusOf(m))
        : h("span.pc-initial", { text: [...String(m.name || m.handle || "?").trim()][0]?.toUpperCase() || "?" })),
      h("div.pc-shade", { "aria-hidden": "true" }),
      pic ? h("button.pc-cam", { type: "button", "aria-label": "Your photo", "data-k": "photo", onclick: () => { forgetPhoto(); openSheet(photoView); } }, icon("camera", 19, 2))
        : h("button.pc-add", { type: "button", "data-k": "photo", onclick: () => file.click() }, icon("camera", 17, 2.2), "Add a photo"),
      h("div.pc-id", {}, inSettings && h("span.pc-handle", {text: "@" + m.handle}), h("h2" + ([...m.name].length > 14 ? ".long" : ""), { text: m.name }))),
    file);
  // (Edit profile and Your code under it, on the page)
  const wrap = h("div.pc-wrap", {}, el,
    h("div.hero-acts.pc-acts", {},
      h("button.pill.primary", { type: "button", "data-k": "edit-profile", onclick: () => openSheet(profileView) }, icon("pencil", 17, 2.2), "Edit profile"),
      h("button.pill", { type: "button", "data-k": "your-code", onclick: () => openSheet(codeView) }, icon("qr", 17, 2), "Your code")));
  card = { key, el: wrap };
  return wrap;
}
// (a photo picked: into Your photo, to choose what shows before it's saved)
function photoInput() {
  const file = h("input.vh", { type: "file", accept: "image/*", tabindex: "-1", "aria-hidden": "true", onchange: () => {
    const f = file.files[0]; file.value = "";
    if (!f) return;
    if (PV.url) URL.revokeObjectURL(PV.url);
    Object.assign(PV, { file: f, url: URL.createObjectURL(f), focus: [50, 50] });
    if (sheetEl.open && Sheet.stack.at(-1) === photoView) redraw(); else openSheet(photoView);
  } });
  return file;
}

// Your photo: what shows of it, chosen by dragging it (the card's poster, and the circle every app shows), another one,
// or none. A new one is saved twice: the circle, 512 pixels square, and the poster, at most 1600 across.
const PV = { file: null, url: null, focus: [50, 50], shown: null };
function photoView() {
  const m = S.me, fresh = !!PV.url, src = fresh ? PV.url : posterSrc(m), said = h("p.said", { role: "alert" }), file = photoInput();
  if (!fresh && PV.shown !== m.photoAt) { PV.focus = focusOf(m); PV.shown = m.photoAt; }
  // (another photo chosen: it fades in, once it's ready)
  const big = photo(src, { draggable: "false" }), small = photo(src);
  const place = () => { placed(big, PV.focus); placed(small, PV.focus); };
  place();
  const frame = h("div.pv-frame", { tabindex: "0", role: "group", "aria-label": "Your photo: drag it, or use the arrow keys, to choose what shows" },
    big, h("span.pv-tip", { "aria-hidden": "true" }, "Drag to choose what shows"));
  dragFocus(frame, big, place);
  const save = h("button.link.done", { type: "button", onclick: () => savePhoto(save, said) }, "Save");
  return { title: "Your photo",
    left: h("button.link", { type: "button", onclick: () => { forgetPhoto(); closeSheet(); } }, "Cancel"), right: save,
    body: [frame,
      h("div.pv-also", {}, h("span.pv-circle", { "aria-hidden": "true" }, small),
        h("p", { text: "Your card shows the photo across; every app shows the circle." })),
      h("div.group", {},
        h("button.row.action", { type: "button", onclick: () => file.click() }, fresh || m.photoAt ? "Choose another photo" : "Choose a photo"),
        !fresh && m.photoAt && h("button.row.action.danger", { type: "button", onclick: async (e) => {
          try { S.me = await busy(e.currentTarget, "Removing…", () => call("me/photo", { method: "DELETE" })); forgetPhoto(); closeSheet(); render(); toast("Photo removed."); }
          catch (err) { say(said, err.message); }
        } }, "Remove photo")),
      file, said] };
}
function forgetPhoto() { if (PV.url) URL.revokeObjectURL(PV.url); Object.assign(PV, { file: null, url: null, shown: null }); }
// dragging the photo moves what shows (as the image moves under a finger); the arrow keys, a little at a time
function dragFocus(frame, img, moved) {
  let at = null;
  const clamp = (v) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
  frame.addEventListener("pointerdown", (e) => {
    const r = frame.getBoundingClientRect(), w = img.naturalWidth, ht = img.naturalHeight;
    if (!w || !ht) return;
    const s = Math.max(r.width / w, r.height / ht);
    at = { x: e.clientX, y: e.clientY, f: [...PV.focus], ox: w * s - r.width, oy: ht * s - r.height };
    frame.setPointerCapture(e.pointerId); frame.classList.add("dragging");
  });
  frame.addEventListener("pointermove", (e) => {
    if (!at) return;
    PV.focus = [at.ox > 1 ? clamp(at.f[0] - ((e.clientX - at.x) / at.ox) * 100) : at.f[0], at.oy > 1 ? clamp(at.f[1] - ((e.clientY - at.y) / at.oy) * 100) : at.f[1]];
    moved();
  });
  const up = () => { at = null; frame.classList.remove("dragging"); };
  frame.addEventListener("pointerup", up); frame.addEventListener("pointercancel", up);
  frame.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[e.key];
    if (!d) return;
    e.preventDefault(); PV.focus = [clamp(PV.focus[0] + d[0]), clamp(PV.focus[1] + d[1])]; moved();
  });
}
async function savePhoto(btn, said) {
  const m = S.me, f = PV.focus;
  say(said, "");
  try {
    await busy(btn, "Saving…", async () => {
      // a new photo, or the poster cut again so the circle follows what shows; with only the small one (sent before
      // posters were), just the point that shows
      const source = PV.file || (m.poster?.at ? await fetch(posterSrc(m), { credentials: "same-origin" }).then((r) => (r.ok ? r.blob() : null)) : null);
      if (!source) { S.me = await call("me/poster", { method: "PATCH", body: { focus: { x: f[0], y: f[1] } } }); return; }
      const img = await readImage(source);
      // (the same photo, what shows of it moved: only the circle sent again, the poster kept as it is, with its new
      // focus, rather than made again and sent again whole)
      if (!PV.file) { S.me = await call(`me/photo?at=${m.poster.at}&focus=${f[0]},${f[1]}`, { method: "PUT", body: await asAvatar(img, f), type: "image/jpeg" }); return; }
      const [circle, poster] = await Promise.all([asAvatar(img, f), asPoster(img)]);
      S.me = await call("me/photo", { method: "PUT", body: circle, type: "image/jpeg" });
      S.me = await call(`me/poster?focus=${f[0]},${f[1]}`, { method: "PUT", body: poster, type: "image/jpeg" });
    });
    const was = !!PV.file;
    forgetPhoto(); closeSheet(); render(); toast(was ? "Photo updated." : "Saved.");
  } catch (e) {
    // (refused, the photo having changed elsewhere since: the account asked for again, so the card, and Your photo
    // opened again, show the one there now, and its next Save goes by that one's poster)
    if (e.status === 409) try { S.me = await call("me"); S.pulled = Date.now(); forgetPhoto(); closeSheet(); render(); return toast(e.message, true); } catch (_) {}
    say(said, e.message);
  }
}
// Your code: a QR code of the link that adds you in Chat, to show a friend (or share the link itself)
function codeView() {
  const m = S.me, link = `${siteUrl("chat")}#add=${m.handle}`, qr = h("div.qr");
  import("./qr.js").then(({ qrSvg }) => {
    qr.innerHTML = qrSvg(link, { dark: "#0d1020", light: "transparent", title: `Add @${m.handle} in Chat` });   // (on its card, whichever its colour: styles.css --qr-card)
    // (drawn in on its card, not just there)
    qr.firstElementChild?.animate(still.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "scale(0.96)" }, { opacity: 1, transform: "none" }], { duration: 250, easing: tok("--ease-out") });
  })
    .catch(() => qr.replaceChildren(h("span.qr-none", { text: "The code couldn’t be drawn here. Copy the link instead." })));
  return { title: "Your code", body: [
    // (who it adds, as a contact is shown; then the code itself, as large as the sheet allows, on its white card)
    h("div.code-who", {}, avatar(m, true), h("div", {}, h("b", { text: m.name }), h("span", { text: `@${m.handle}` }))),
    h("div.code-big", {}, qr),
    h("div.code-acts" + (navigator.share ? ".two" : ""), {},
      navigator.share && h("button.btn", { type: "button", onclick: () => navigator.share({ title: `${m.name} on Chat`, text: `Add me on Chat: @${m.handle}`, url: link }).catch(() => {}) }, icon("share", 19, 2), "Share"),
      h("button.btn" + (navigator.share ? ".quiet" : ""), { type: "button", onclick: async () => { try { await navigator.clipboard.writeText(link); toast("Link copied."); } catch (_) { toast(link); } } }, "Copy link")),
  ] };
}
// A computer asking to be signed in, from its QR code scanned on this phone (functions/_qrsign.js): which computer, and
// roughly where; then the number it shows, picked from three; or Don't sign in. A wrong number's a no.
// First (for a code that came by the camera or a link, not this page's own scanner), whether you opened it yourself at
// the computer showing it: nothing's asked of the server, nor the number shown there, till you say so. Then, unless it's
// been shown in the last ten minutes, that it's you (a passkey or the password).
const QRV = { code: null, look: null, err: null, done: null, busy: false, go: false, scanned: false, asking: false };
function qrView() {
  if (QRV.code !== QR_IN.code) Object.assign(QRV, { code: QR_IN.code, look: null, err: null, done: null, busy: false, go: QR_IN.scanned, scanned: QR_IN.scanned, declined: false });
  QRV.asking = false;               // (drawn: the sheet asking it's you isn't up, however it went)
  const close = () => { QR_IN.code = null; QR_IN.scanned = false; closeSheet(); };
  // (it's you, shown here first, then back to this, on to the computer)
  // (once at a time; not showing it, the whole thing's left)
  const shown = (then) => { if (QRV.asking) return; QRV.asking = true;
    pushSheet(() => confirmView(() => { QRV.asking = false; S.me.fresh = true; then(); popSheet(); }, () => { QRV.asking = false; close(); })); };
  if (!QRV.go) return { title: "Sign-in request", body: [
    h("div.qrask", {}, h("div.qrhero", {}, icon("laptop", 36, 2)), h("h2", { text: "Signing in on a computer?" }),
      h("p", { text: "Go on only if you’re at a computer that’s showing this code, and you opened it yourself." })),
    h("div.qrwarn", {}, icon("alert", 19, 2.2), h("span", { text: "If someone sent you this link, or asked you to scan a code, stop: they’d be signed in as you." })),
    h("button.btn", { type: "button", onclick: () => { if (S.me.fresh) { QRV.go = true; redraw(); } else shown(() => { QRV.go = true; }); } }, "Continue"),
    h("button.btn.quiet", { type: "button", onclick: close }, "Cancel")] };
  if (!QRV.look && !QRV.err && !QRV.done) {
    if (!S.me.fresh) {
      if (QRV.declined) return { title: "Sign-in request", body: [h("div.qrask", {}, h("div.qrhero", {}, icon("laptop", 36, 2)), h("h2", { text: "Show it’s you first" }), h("p", { text: "Signing in a computer needs your passkey or password on this phone." })),
        h("button.btn", { type: "button", onclick: () => { QRV.declined = false; shown(() => {}); } }, "Continue"), h("button.btn.quiet", { type: "button", onclick: close }, "Cancel")] };
      QRV.declined = true; setTimeout(() => shown(() => { QRV.declined = false; }));
      return { title: "Sign-in request", body: [h("div.empty", { "aria-busy": "true" }, h("span.spin"))] };
    }
    post("qr/look", { code: QRV.code }).then((r) => { QRV.look = r; redraw(); }, (e) => {
      // (it's you, asked again, if the server's word for when you last showed it is older than this page's)
      if (e.field === "reauth") { S.me.fresh = false; return shown(() => {}); }
      QRV.err = { title: "That code didn’t work", text: e.message }; redraw(); });
    return { title: "Sign-in request", body: [h("div.empty", { "aria-busy": "true" }, h("span.spin"))] };
  }
  const end = (ic, title, text, cls) => ({ title: "Sign-in request", body: [h("div.qrend" + (cls || ""), {}, h("div.qrhero", {}, icon(ic, 34, 2.2)), h("h2", { text: title }), h("p", { text }),
    h("button.btn", { type: "button", onclick: close }, "Done"))] });
  if (QRV.err) return end(QRV.err.bad ? "x" : "alert", QRV.err.title, QRV.err.text, ".bad");
  const dev = String(QRV.look.label || "").split(" · "), kind = { Mac: "a Mac", Windows: "a Windows PC", Linux: "a Linux computer", Chromebook: "a Chromebook", iPad: "an iPad" }[dev[0]] || "a computer";
  if (QRV.done) return end("check", `Signed in on ${kind.replace(/^an? /, "the ")}`, `${dev[1] || "Its browser"} there is signed in to your account, for every app. You can put your phone down.`, ".good");
  const answer = async (num, b) => {
    if (QRV.busy) return; QRV.busy = true; b?.classList.add("working");
    try { await post("qr/answer", { code: QRV.code, num }); if (num == null) { toast("Not signed in."); return close(); } QRV.done = true; }
    catch (e) {
      if (e.field === "reauth") { QRV.busy = false; S.me.fresh = false; return shown(() => {}); }
      QRV.err = { title: e.field === "mismatch" ? "That wasn’t its number" : "That code didn’t work", text: e.message, bad: true };
    }
    QRV.busy = false; redraw();
  };
  // (which computer, in a line: its browser and what it is; then roughly where, and when)
  const what = dev[1] ? `${dev[1]} on ${kind}` : kind.replace(/^a/, "A");
  return { title: "Sign-in request", body: [
    h("div.qrask", {}, h("div.qrhero", {}, icon(dev[0] === "iPad" ? "phone" : "laptop", 36, 2)), h("h2", { text: `Sign in on ${kind}?` }),
      h("p", {}, "Only if you’re using it now, and its address bar shows ", h("b", { text: AUTH ? new URL(AUTH.auth).host : location.host }), ". Whoever’s at it will be signed in as you, on every app.")),
    QRV.look.far && h("div.qrwarn", { role: "alert" }, icon("alert", 19, 2.2), h("span", { text: `${QRV.look.far === "elsewhere" ? "This computer looks to be in a different country from this phone." : "We can’t tell where this computer is."} If you’re not at it, don’t sign in.` })),
    h("div.group", {},
      h("div.row.static", {}, h("span.ic.blue", {}, icon("laptop", 19)), h("span.tx", {}, h("b", { text: what }), h("small", { text: [QRV.look.place && `Near ${QRV.look.place}`, "just now"].filter(Boolean).join(" · ") })))),
    // (far, or not known to be near: the number typed, not picked from three, so it can't be tapped by chance)
    ...(QRV.look.far ? (() => {
      const typed = h("input.qrtype", { type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "2", pattern: "[0-9]*", "aria-label": "The number on the computer", placeholder: "––" });
      const go = h("button.btn", { type: "submit" }, "Sign in");
      return [h("p.qrpick-said", { text: "Type the number showing on its screen" }),
        h("form.qrtyped", { onsubmit: (e) => { e.preventDefault(); if (/^\d{2}$/.test(typed.value)) answer(Number(typed.value), go); else typed.focus(); } }, typed, go)];
    })() : [h("p.qrpick-said", { text: "Tap the number showing on its screen" }),
      h("div.qrpick", { role: "group", "aria-label": "The number on the computer" }, QRV.look.picks.map((n) => h("button", { type: "button", onclick: (e) => answer(n, e.currentTarget), text: String(n) })))]),
    h("button.btn.quiet", { type: "button", onclick: () => answer(null) }, "Don’t sign in"),
    QRV.look.place && h("p.qrfoot", { text: "Where it is comes from its internet address, so it’s only roughly right." }),
  ] };
}
// Scanning a computer's QR code from here, for when the Camera app isn't to hand (the browser's own reader where there
// is one, else jsQR, loaded only now, as Chat's Verify in Person does): on to qrView with its code. Only the account's
// own codes are taken (this address, #qr=); the camera stops as soon as one's read, or once the sheet's left.
const SCAN = { stream: null, last: null };
function scanView() {
  const video = h("video", { playsinline: "", muted: "", autoplay: "", "aria-label": "What the camera sees" }), said = h("p.scan-said", { role: "status", text: "Starting the camera…" });
  requestAnimationFrame(() => startScan(video, said));
  return { title: "Sign in on a computer", body: [
    h("div.scanbox", {}, video, h("i.scanframe", { "aria-hidden": "true" }), h("i.scanline", { "aria-hidden": "true" })), said,
    h("ol.scan-how", {},
      h("li", {}, "On the computer, open ", h("b", { text: AUTH ? new URL(AUTH.auth).host : location.host }), ", or Sign in from any app"),
      h("li", {}, "Point this at the QR code there"),
      h("li", {}, "Tap the number the computer shows")),
  ] };
}
async function startScan(video, said) {
  stopScan(); SCAN.last = null;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }); }
  catch (e) { said.textContent = e?.name === "NotAllowedError" ? "The camera’s off for this page. Allow it in Settings, or use your phone’s Camera app instead." : "There’s no camera to use here. Use your phone’s Camera app instead."; said.classList.add("bad"); return; }
  if (!video.isConnected) return stopScan(stream);
  SCAN.stream = stream; video.srcObject = stream; video.play().catch(() => {});
  said.textContent = "Point it at the QR code on the computer’s screen.";
  let det = null;
  try { if ("BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats()).includes("qr_code")) det = new BarcodeDetector({ formats: ["qr_code"] }); } catch (_) {}
  const jsQR = det ? null : (await import("./jsqr.js").catch(() => null))?.default;
  if (!det && !jsQR) { said.textContent = "Couldn’t start reading codes here. Use your phone’s Camera app instead."; said.classList.add("bad"); return stopScan(stream); }
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
  const look = async () => {
    if (!video.isConnected || SCAN.stream !== stream) return stopScan(stream);
    let text = null;
    if (video.readyState >= 2 && video.videoWidth) {
      try {
        if (det) text = (await det.detect(video))[0]?.rawValue || null;
        else { const w = c.width = Math.min(640, video.videoWidth), hh = c.height = Math.round((w * video.videoHeight) / video.videoWidth); g.drawImage(video, 0, 0, w, hh); text = jsQR(g.getImageData(0, 0, w, hh).data, w, hh, { inversionAttempts: "attemptBoth" })?.data || null; }
      } catch (_) {}
    }
    const m = text && /^(.+)\/#qr=([A-Za-z0-9_-]{32})$/.exec(text);
    // (a code from the sign-in page, where computers sign in: said yes or no to here, as you scanned it yourself)
    if (m && [AUTH ? AUTH.auth : location.origin, location.origin.replace("//account.", "//auth.")].includes(m[1])) { stopScan(stream); navigator.vibrate?.(25); QR_IN.code = m[2]; QR_IN.scanned = true; return pushSheet(qrView); }
    if (text && text !== SCAN.last) { SCAN.last = text; said.textContent = "That isn’t an InFlite sign-in code. Point it at the one on the computer’s sign-in page."; said.classList.add("bad"); }
    setTimeout(look, det ? 150 : 250);
  };
  look();
}
function stopScan(s = SCAN.stream) { s?.getTracks().forEach((t) => t.stop()); if (SCAN.stream === s) SCAN.stream = null; }
const notifySaid = (n) => [n?.places && `${n.places} ${n.places === 1 ? "place" : "places"}`, n?.brief && "morning brief"].filter(Boolean).join(" · ") || "Off";
// An app: what it keeps of yours, in a word or two, and the way into it
function appView(id) {
  if (id === "fitness") return fitnessView();
  if (id === "markets") return marketsView();
  if (id === "mail") return mailView();
  if (id === "today") return todayAboutView();
  const m = S.me, ap = m.apps || {}, inflight = id === "inflight";
  const head = h("div.app-head", {}, h("img", { src: inflight ? identityAsset("/apps/inflight.png") : identityAsset("/apps/weather.png"), alt: "", width: 64, height: 64 }),
    h("b", { text: inflight ? "Chat" : "Weather" }), h("span", { text: inflight ? "Messages, and letters by pigeon" : "A forecast that explains itself" }));
  const stat = (n, label) => h("div.stat", {}, h("b", { text: String(n) }), h("span", { text: label }));
  const open = h("a.btn", { href: siteUrl(inflight ? "chat" : "weather") }, `Open ${inflight ? "Chat" : "Weather"}`, icon("open", 18, 2.4));
  if (inflight) {
    const f = ap.inflight || {};
    // (with pigeons off, friends and groups only)
    return { title: "Chat", quiet: true, body: [head,
      f.pigeons === false ? h("div.stats", {}, stat(f.friends || 0, f.friends === 1 ? "friend" : "friends"), stat(f.groups || 0, f.groups === 1 ? "group" : "groups"))
        : h("div.stats", {}, stat(f.friends || 0, f.friends === 1 ? "friend" : "friends"), stat(f.sent || 0, f.sent === 1 ? "pigeon sent" : "pigeons sent"),
          stat(f.places || 0, f.places === 1 ? "place in your passport" : "places in your passport"), stat(f.groups || 0, f.groups === 1 ? "group" : "groups")),
      open] };
  }
  const w = ap.weather || {}, names = w.placeNames || [];
  return { title: "Weather", quiet: true, body: [head,
    h("div.group", {},
      h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: "Saved places" })), h("span.val", { text: String(w.places || 0) })),
      names.length > 0 && h("div.row.plain.places", {}, h("span.tx", {}, h("small", { text: names.join(" · ") + (w.places > names.length ? ` · and ${w.places - names.length} more` : "") }))),
      h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: "Notifications" })), h("span.val", { text: notifySaid(w.notify) })),
      h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: "Units" })), h("span.val", { text: unitsSaid({ ...unitsHere(), ...(m.prefs.units || {}) }) }))),
    open] };
}

// What Fitness keeps of yours: your activities (each with its file), the space they take, your plan and your own workouts
// What Markets keeps of yours: what you own and follow (prices are the markets', fetched for everyone)
function marketsView() {
  const x = S.me.apps?.markets || {};
  const row = (k, v) => h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: k })), h("span.val", { text: v }));
  return { title: "Markets", quiet: true, body: [
    h("div.app-head", {}, h("img", { src: identityAsset("/apps/markets.png"), alt: "", width: 64, height: 64 }), h("b", { text: "Markets" }), h("span", { text: "Your money, said simply" })),
    h("div.group", {}, row("In your list", String(x.holdings || 0)), row("That you own", String(x.owned || 0))),
    h("p.hint", { text: "Markets keeps what you add with your account: each one, how many you own and what you paid, if you said. Prices and news are the markets’, fetched for everyone, not about you." }),
    h("a.btn", { href: siteUrl(APPS.markets.sub) }, "Open Markets", icon("open", 18, 2.4))] };
}
// (InFlite Today: the cards it shows, in your order, its morning notification, and its version, asked of it as this
// opens (GET apps/today-build), once for the page; "–" till it says, or if it doesn't. A read always has every card
// in its order, so none means the settings couldn't be read: then neither the cards nor the morning is said)
let todayAsked = null, todayBuild = null;
const CARD_NAMES = { weather: "Weather", chat: "Chat", fitness: "Fitness", markets: "Markets", mail: "Mail" };
function todayAboutView() {
  const x = S.me.apps?.today || {}, known = !!x.order?.length, hidden = x.hidden || [], shown = (x.order || []).filter((k) => !hidden.includes(k)), mo = x.morning || {};
  const row = (k, v) => h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: k })), h("span.val", { text: v }));
  todayAsked ||= call("apps/today-build").then((r) => (todayBuild = r.build || null), () => { todayAsked = null; return null; });
  const ver = row("Version", todayBuild || "–");
  if (!todayBuild) todayAsked.then((b) => { if (b) ver.querySelector(".val").textContent = b; });
  return { title: "Today", quiet: true, body: [
    h("div.app-head", {}, h("img", { src: identityAsset("/apps/today.png"), alt: "", width: 64, height: 64 }), h("b", { text: "Today" }), h("span", { text: "One page, every app" })),
    h("div.group", {},
      known && row("Cards", shown.length ? `${shown.length} of ${x.order.length} shown` : "All hidden"),
      known && h("div.row.plain.places", {}, h("span.tx", {}, h("small", { text: [shown.map((k) => CARD_NAMES[k]).join(" · "), hidden.length && `Hidden: ${hidden.map((k) => CARD_NAMES[k]).join(", ")}`].filter(Boolean).join(" · ") }))),
      known && row("Morning notification", mo.on ? hhmm(mo.at ?? 420) : "Off"),
      ver),
    h("p.hint", { text: "Today shows your day from every app on one page, at inflite.ai. It keeps only your cards’ order and its morning notification’s settings with your account; the rest is each app’s own." }),
    h("a.btn", { href: siteUrl(APPS.today.sub) }, "Open Today", icon("open", 18, 2.4))] };
}
// (Mail: what it is, and where; its mail is kept by Mail itself, not here)
function mailView() {
  return { title: "Mail", quiet: true, body: [
    h("div.app-head", {}, h("img", { src: MAIL_ICON, alt: "", width: 64, height: 64 }), h("b", { text: "Mail" }), h("span", { text: "The site’s inbox" })),
    h("p.hint", { text: "Mail sent to any address at inflite.ai arrives here, and you can send from any of them. Only the site’s admin can open it, with a passkey, confirming it’s you every 12 hours." }),
    h("a.btn", { href: siteUrl("email") }, "Open Mail", icon("open", 18, 2.4))] };
}
function fitnessView() {
  const x = S.me.apps?.fitness || {}, mb = (x.bytes || 0) / 1048576;
  const row = (k, v) => h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: k })), h("span.val", { text: v }));
  return { title: "Fitness", quiet: true, body: [
    h("div.app-head", {}, h("img", { src: identityAsset("/apps/fitness.png"), alt: "", width: 64, height: 64 }), h("b", { text: "Fitness" }), h("span", { text: "Training, using AI" })),
    h("div.group", {}, row("Activities", String(x.activities || 0)), x.last && row("Latest", day(x.last)),
      row("Files", mb < 0.1 ? "None" : mb < 1000 ? `${mb.toFixed(mb < 10 ? 1 : 0)} MB` : `${(mb / 1024).toFixed(1)} GB`),
      row("Plan", x.plan ? "On a plan" : "None"), row("Your workouts", String(x.workouts || 0))),
    h("a.btn", { href: siteUrl("fitness") }, "Open Fitness", icon("open", 18, 2.4))] };
}

// (a confirm link sent this last week, as one is as the account's made: said so, rather than offered as if none had
// gone, as a new one would stop that one working)
const linkSent = (m) => !!m.emailSentAt && Date.now() - m.emailSentAt < 7 * 864e5;
// (and one just sent: the page drawn again to say so)
const confirmSent = (r) => { if (!r.already) { S.me.emailSentAt = Date.now(); patch(); } };
// Your email isn't confirmed (or a new one's waiting to be): said up top, with what to do
function banner(m) {
  const sent = linkSent(m);
  const sending = async (b) => {
    try { confirmSent(await busy(b, "Sending…", () => post("email/confirm-send"))); toast(`A link is on its way to ${m.email}.`); }
    catch (e) { toast(e.message, true); }
  };
  return m.emailNew
    ? h("section.banner.glass", {}, h("span.ic.blue", {}, icon("mail", 19)),
      h("span.tx", {}, h("b", { text: "Confirm your new email" }), h("small", { text: `We sent a link to ${m.emailNew}. Your email changes when you open it.` })),
      h("button.mini.go", { type: "button", onclick: () => openSheet(emailView) }, "Details"))
    : h("section.banner.warn.glass", {}, h("span.ic.amber", {}, icon("alert", 19)),
      h("span.tx", {}, h("b", { text: "Confirm your email" }), h("small", { text: sent ? `We sent a link to ${m.email}. Open it to confirm.` : "So password resets and security notes reach you. We’ll send a link to it." })),
      h("button.mini.go", { type: "button", onclick: (e) => sending(e.currentTarget) }, sent ? "Send again" : "Send link"));
}
// Opened from an app for its account while this browser's signed in to another here (S.refused): the way to the app's,
// signing out here first, said up top, where it can't be missed (the menu's Sign Out isn't there for a page an app opened)
function refusedBanner(m) {
  const w = S.refused.who, app = APPS[fromApp()]?.name;
  return h("section.banner.warn.glass", {}, h("span.ic.amber", {}, icon("signout", 19)),
    h("span.tx", {}, h("b", { text: `Signed in here as @${m.handle}` }), h("small", { text: `${app ? `${app} is signed in as @${w.handle}. ` : ""}Sign out here to use @${w.handle} instead.` })),
    h("button.mini.go", { type: "button", onclick: (e) => signOut(e.currentTarget, takeRefused) }, "Sign Out"));
}
// (signed out for it: carrying on as the app's account, asked first as ever (handoffPage), while the app's code is still
// good; run out, on to the sign-in page as any sign-out here is)
async function takeRefused() {
  const k = S.refused; S.refused = null;
  const who = k && await post("handoff/who", { code: HANDOFF.code }).catch(() => null);
  if (!who) return false;
  HANDOFF.open = k.open; S.me = { signedIn: false }; S.handoff = who;
  duskFall();
  anew(() => { S.settled = false; render(); scrollTo(0, 0); });
  return true;
}
// Your password found in a data breach: said up top, as it's the one check that can't wait
function leakBanner() {
  // (no live role on these: the page is drawn again with every change, and each time it would be read out again)
  return h("section.banner.warn.glass", {}, h("span.ic.red", {}, icon("alert", 19)),
    h("span.tx", {}, h("b", { text: "Your password is in a data breach" }), h("small", { text: "It’s one of the first anyone would try. Change it to keep your account safe." })),
    h("button.mini.go", { type: "button", onclick: () => openSheet(passwordView) }, "Change"));
}
// The security check-up: what keeps the account safe, done or to do. A row in Sign-in and security says how it
// stands; tapped, a sheet with a ring for how far along and each check with its fix (opened over it, Back to return).
function checks(m) {
  const stale = m.devices.filter((d) => d.stale).length, pw = m.password || {};
  return [
    { ok: m.emailOk, label: m.emailOk ? "Email confirmed" : "Confirm your email", go: linkSent(m) ? "Send again" : "Send link", act: async (b) => {
      try { confirmSent(await busy(b, "", () => post("email/confirm-send"))); redraw(); toast(`A link is on its way to ${m.email}.`); } catch (e) { toast(e.message, true); } } },
    { ok: m.passkeys.length > 0, label: m.passkeys.length ? `Passkey saved${m.passkeys.length > 1 ? ` (${m.passkeys.length})` : ""}` : "Add a passkey", go: "Add", act: () => pushSheet(passkeysView) },
    { ok: pw.leaked === false, label: pw.leaked ? "Password found in a data breach" : pw.leaked === false ? "Password not in a known data breach" : "Check your password for data breaches",
      go: pw.leaked ? "Change" : "Check", act: () => pushSheet(pw.leaked ? passwordView : checkView) },
    { ok: !stale, label: stale ? `${stale} device${stale > 1 ? "s" : ""} unused for 3 months` : "No devices left unused", go: "Review", act: () => pushSheet(devicesView) },
  ];
}
// Sign-in and security: the check-up at its head (what's left to do, each a tap; all done, just that), then how you
// sign in, and where and when; each row says how things are, and opens its own sheet
function securityView() {
  const m = S.me, pw = m.password || {}, here = m.devices.find((d) => d.current);
  // (on a computer: how you sign in, your passkeys, where you're signed in and what's happened, all in place, side by
  // side; each a sheet of its own on a phone)
  if (pane()) return { title: "Sign-in and Security", body: [
    ...checkupView(true).body,
    cols([h("h4.app-k", { text: "Signing in" }),
      h("div.group", {},
        row({ icon: "mail", tint: "blue", title: "Email", sub: m.email, value: m.emailOk ? "Confirmed" : "Not confirmed", warn: !m.emailOk, onclick: () => pushSheet(emailView) }),
        row({ icon: "key", tint: "blue", title: "Password", sub: pw.leaked === false ? "Not in any known data breach" : pw.leaked ? "Found in a data breach" : null, subWarn: !!pw.leaked,
          value: pw.setAt ? `${Math.abs(pw.setAt - m.since) < 5 * 60e3 ? "Set" : "Changed"} ${when(pw.setAt)}` : null, onclick: () => pushSheet(passwordView) })),
      h("h4.app-k", { text: "Passkeys" }), ...passkeysView().body,
      h("h4.app-k", { text: "Sign in on a computer" }),
      h("div.group", {}, row({ icon: "qr", tint: "teal", title: "Scan a code", sub: "Open the sign-in page on the computer, and scan its code with your phone", onclick: () => pushSheet(scanView) }))],
    [h("h4.app-k", { text: "Signed in on" }), ...devicesView().body,
      h("h4.app-k", { text: "Recent activity" }), ...activityView().body.slice(1)])] };
  return { title: "Sign-in and Security", body: [
    ...checkupView(true).body,
    h("h4.app-k", { text: "Signing in" }),
    h("div.group", {},
      row({ icon: "mail", tint: "blue", title: "Email", value: m.emailOk ? "Confirmed" : "Not confirmed", warn: !m.emailOk, onclick: () => pushSheet(emailView) }),
      row({ icon: "key", tint: "blue", title: "Password",
        value: pw.setAt ? `${Math.abs(pw.setAt - m.since) < 5 * 60e3 ? "Set" : "Changed"} ${when(pw.setAt)}` : null, onclick: () => pushSheet(passwordView) }),
      row({ icon: "passkey", tint: "indigo", title: "Passkeys", value: m.passkeys.length || h("span.mini.go", { text: "Add one" }), onclick: () => pushSheet(passkeysView) })),
    h("h4.app-k", { text: "Where and when" }),
    h("div.group", {},
      row({ icon: "qr", tint: "teal", title: "Sign in on a computer", sub: "Scan the QR code on its sign-in page", onclick: () => pushSheet(scanView) }),
      row({ icon: "devices", tint: "green", title: "Signed-in devices", value: m.devices.length === 1 && here ? thisOne(here) : m.devices.length, onclick: () => pushSheet(devicesView) }),
      row({ icon: "clock", tint: "grey", title: "Recent activity", value: m.lastActivity ? cap(when(m.lastActivity)) : null, onclick: () => pushSheet(activityView) })),
  ] };
}
// (brief: all done, just that it is, not the list)
function checkupView(brief = false) {
  const items = checks(S.me), todo = items.filter((x) => !x.ok).length, frac = (items.length - todo) / items.length;
  // (the ring fills, from where it stood, and a check that's just been done pops, only when how it stands has changed:
  // the first time it's shown in a sheet, and after a fix; not again each time it's drawn, on coming back to it)
  const was = Sheet.ck; Sheet.ck = { frac, ok: items.map((x) => x.ok) };
  const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  ring.setAttribute("viewBox", "0 0 64 64"); ring.setAttribute("aria-hidden", "true"); ring.classList.add("ring");
  if (was?.frac !== frac) { ring.classList.add("grow"); ring.style.setProperty("--from", ((was?.frac || 0) * 100).toFixed(1)); }
  ring.innerHTML = `<circle class="trk" cx="32" cy="32" r="27"/><circle class="arc" cx="32" cy="32" r="27" pathLength="100" stroke-dasharray="${(frac * 100).toFixed(1)} 100"/>`;
  return { title: "Security check-up", body: [h(`div.checkup${todo ? ".todo" : ".ok"}`, {},
    h("div.ck-top", {}, h("span.ck-ring", {}, ring, icon("shield", 24, 1.9)),
      h("span.tx", {}, h("b", { text: todo ? `${todo} thing${todo > 1 ? "s" : ""} to do` : "Well protected" }),
        h("small", { text: todo ? "A minute each, and your account is safer." : "Everything that keeps your account safe is on." }))),
    !(brief && !todo) && h("div.group.ck-list", {}, items.map((x, i) => h("div.ck-row" + (x.ok ? ".ok" : "") + (x.ok && !was?.ok[i] ? ".pop" : ""), {},
      h("span.ck-dot", { "aria-hidden": "true" }, x.ok && icon("check", 13, 3)), h("span.ck-t", { text: x.label }),
      !x.ok && h("button.mini.go", { type: "button", onclick: (e) => x.act(e.currentTarget) }, x.go)))))] };
}
// Being deleted: when, and keeping it
function deleting(r) {
  const m = S.me;
  return authPage(r, { state: "deletion-pending", title: "Your account is being deleted", mark: icon("trash", 26, 1.7),
    description: `On ${new Date(m.deleteAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, @${m.handle} and everything kept with it, in every app on the site, will be deleted. Until then, you can keep it.`,
    content: [h("button.btn", { type: "button", onclick: async (e) => {
        try { S.me = await busy(e.currentTarget, "Keeping it…", () => post("delete/cancel")); anew(() => { S.settled = false; theme(S.me.prefs?.appearance); render(); toast("Your account is staying."); }); }
        catch (err) { toast(err.message, true); }
      } }, icon("undo", 20, 2.2), "Keep my account"),
      h("button.btn.quiet", { type: "button", onclick: (e) => signOut(e.currentTarget) }, "Sign Out")] });
}
function gonePage(r) {
  const g = S.gone, on = new Date(g.at).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const signIn = () => (AUTH ? location.assign(`${AUTH.auth}/`) : anew(() => { S.gone = null; S.settled = false; render(); scrollTo(0, 0); }));
  return authPage(r, { state: "deletion-requested", title: "Your account will be deleted", mark: icon("trash", 26, 1.7),
    description: `On ${on}, with everything kept with it, in every app on InFlite. It’s signed out everywhere now.`,
    content: [h("p.hint", { text: `Changed your mind? Sign in before then to keep it${g.email ? `, or use the link we’re emailing to ${g.email}` : ""}.` }),
      h("button.btn", { type: "button", onclick: signIn }, icon("signin", 20, 1.9), "Sign In to Keep It")] });
}
const LINKS = {
  keep: { mark: ["trash", "red"], title: "Keep your account?", text: "It’s being deleted. Tap below to keep it.", go: ["undo", "Keep my account", "Keeping it…"], path: "delete/keep",
    done: () => "Your account is staying. Sign in to carry on." },
  secure: { mark: ["shield", ""], title: "Secure your account", text: "We’ll sign out every device, remove anything added since the change, like a passkey, and email you a link to choose a new password.",
    go: ["shield", "Sign out everywhere", "Securing it…"], path: "secure",
    done: (r) => `Every device is signed out.${r.email ? ` We’ve sent a link to ${r.email} to choose a new password.` : " Use “Forgot password?” to choose a new password."}` },
  undo: { mark: ["undo", ""], title: "Undo the email change?", text: "Your account’s email goes back to this address, every device is signed out, and we’ll email you a link to choose a new password.",
    go: ["undo", "Undo the change", "Undoing it…"], path: "email/undo",
    done: (r) => `Your account’s email is ${r.email} again.${r.sent ? " Check it for a link to choose a new password." : ""}` },
};
function keepPage(r) {
  const L = LINKS[S.keep.kind] || LINKS.keep;
  const go = h("button.btn", { type: "button", onclick: async () => {
    try { const res = await busy(go, L.go[2], () => post(L.path, { token: S.keep.token })); S.said = { text: L.done(res || {}) }; }
    catch (err) { if (err.status !== 400 && err.status !== 409) return toast(err.message, true); S.said = { text: err.message, bad: true }; }
    let m = S.me;
    try { m = await call("me"); S.pulled = Date.now(); } catch (_) {}
    anew(() => { S.keep = null; S.me = m; S.settled = false; render(); });
  } }, icon(L.go[0], 20, 2.2), L.go[1]);
  return authPage(r, { state: "security-link", title: L.title, description: L.text, mark: icon(L.mark[0], 26, 1.7),
    content: [go, h("button.btn.quiet", { type: "button", onclick: () => anew(() => { S.keep = null; S.settled = false; render(); }) }, "Not now")] });
}

// ---- signed out: signing in; or making an account (by invite: accounts are made here, and only here); or a forgotten
// password (a link to the email), and a new one from its link (resetPage). Which: S.gate, "signin", "join" or "forgot"
// (#join, #forgot and #invite= open the last two, as the apps link here) ----
const HANDLE_OK = /^[a-z0-9_]{3,20}$/, EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// the way between them: the form below changed in place, the rest of the page staying put
// InFlite's own mark (inflite.svg: a petal in each app's colour round the sun), where you sign in to them all; the
// account's icon (icon.svg: a warm head, frosted glass shoulders) is kept for the account among the apps
// Every authentication state composes the same frame. Only the card enters; the brand and destination stay put.
function authPage(r, options) {
  const app = S.signFor?.app, target = APPS[app];
  const destination = options.destination === false ? null : options.destination || (target && {
    icon: app === "home" || forAstra(S.signFor) ? null : appIcon(app), label: `Continue to ${signInName(S.signFor)}`,
  });
  const back = options.back === undefined ? backButton() : options.back;
  // The app's return control already names the destination. Recovery keeps its destination beside its own way back.
  const screen = authScreen({ ...options, destination: options.back === undefined && back ? null : destination, back });
  const panel = screen.querySelector(".auth-panel");
  if (options.panelClass) panel.classList.add(...options.panelClass.split(" "));
  r(panel);
  return [screen];
}
const authBack = () => h("button.pill.quiet.backapp", { type: "button", onclick: () => {
  S.reset = null; S.handoff = null; S.out = null; S.keep = null; S.gone = null;
  gate("signin");
}, "aria-label": "Back to sign in" }, icon("back", 17, 2.4), "Sign in");
// (where the browser can, and motion's welcome, the card goes to its new size as the title and what's in it cross-fade:
// the page as a picture of before and after, .vt-gate naming its parts while it's happening; else what's new fades in)
let gating = 0, gateRevision = 0;
function gate(to) {
  // (the account's page: on the sign-in page, where every way in is)
  if (AUTH && !AUTH.here) return location.assign(`${AUTH.auth}/${to === "signin" ? "" : "#" + to}`);
  const revision = ++gateRevision;
  const go = () => { S.gate = to; S.settled = true; render(); }, ready = () => {
    if (revision !== gateRevision) return;
    const field = [...main.querySelectorAll(".signin input:not(.vh):not([disabled])")].find(el => el.getClientRects().length);
    (field || $("main .signin > .btn:not([disabled])") || $("main h1"))?.focus();
  };
  if (!document.startViewTransition || still.matches || document.hidden) {
    go();
    if (!still.matches && !document.hidden) for (const k of $("main .welcome")?.children || []) k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms("--dur-fast"), easing: tok("--ease-out") });
    return ready();
  }
  gating++; main.classList.add("vt-gate");
  const t = viewTransition(go), done = () => { if (!--gating) main.classList.remove("vt-gate"); };
  t.updateCallbackDone.then(ready).catch(error => {
    // A failed render or focus callback is still an application error. Only the
    // browser-owned transition promises are observed by the helper above.
    if (globalThis.reportError) reportError(error); else setTimeout(() => { throw error; });
  });
  t.finished.then(done, done);
}
function signedOut(r) {
  if (S.handoff) return handoffPage(r);
  const mode = S.gate || "signin", last = mode === "signin" ? lastHere() : null;
  if (!S.join) joinState();
  if (mode !== "signin") stopAutofill();
  const to = S.signFor && S.signFor.app !== "home" ? signInName(S.signFor) : null;
  if (mode === "signin") return signinScreen(r, last, to, !!QR_IN.code);
  const needInvite = mode === "join" && S.join && !S.join.pending && !(S.join.open || S.join.ok);
  const head = mode === "forgot" ? ["Forgot your password?", "We’ll email you a link to choose a new one. It works once, for an hour."]
    : needInvite ? (S.invite ? ["That invite didn’t work", `${S.join.error || "It may have been used already, or have run out."} Ask for a new one, or paste another below.`] : ["You’ll need an invite", "Open the link you were sent, or paste it below."])
    : forAstra(S.signFor) ? ["Create your InFlite account", "You’ll return to Astra when your account is ready."]
    : ["Create your account", to ? `One account for every app. Once it’s ready, you’re back in ${to}.` : "One account for all your InFlite apps."];
  return authPage(r, { state: mode, title: head[0], description: head[1], mark: icon(mode === "forgot" ? "key" : "mail", 26, 1.8),
    content: mode === "join" ? joinCard() : forgotCard(), back: authBack() });
}
// The two sign-in states share one responsive frame; phone sign-in opens only when requested.
function signinScreen(r, last, to, phoneFirst = false) {
  const card = last ? rememberedCard(last, true) : signinCard(true);
  const title = phoneFirst ? "Sign in on this phone first" : last ? `Welcome back, ${String(last.name).trim().split(/\s+/)[0]}` : "Sign in";
  const description = phoneFirst ? "Then you can approve the computer that showed the code." : last ? last.email
    : forAstra(S.signFor) ? "Use your InFlite account to ride in Astra." : "One account for all your apps.";
  const alternatives = h("div.auth-alternatives", {}, last ? h("div.signin-switch", {}, notYouLine()) : joinLine());
  let qr = null;
  const phone = !phoneFirst && h("button.link.signin-phone", { type: "button", id: "qrask", "aria-expanded": "false", "aria-controls": "auth-content", onclick: () => {
    const panel = card.closest(".auth-panel") || qr?.closest(".auth-panel");
    if (!panel) return;
    morph(panel, () => {
      if (!qr) {
        stopAutofill(); qr = qrCard("alone");
        qr.setAttribute("tabindex", "-1"); qr.setAttribute("aria-label", "Sign in with your phone");
        card.replaceWith(qr);
      } else {
        clearTimeout(QRS.t); qr.replaceWith(card); qr = null;
        resumeSignin.get(card)?.();
      }
      alternatives.hidden = !!qr;
      phone.textContent = qr ? "Use a password or passkey instead" : "Sign in with your phone";
      phone.setAttribute("aria-expanded", String(!!qr));
      updateAuthScreen(qr || card, { state: qr ? "phone" : "signin", title: qr ? "Sign in with your phone" : title,
        description: qr ? "Use a phone that’s already signed in." : description });
      // The remembered identity belongs to the password/passkey view.
      panel.querySelector(".signin-identity > .avatar")?.toggleAttribute("hidden", !!qr);
    });
    (qr || phone).focus({ preventScroll: true });
  } }, "Sign in with your phone");
  return authPage(r, { state: phoneFirst ? "phone-first" : "signin", title, description,
    identity: last ? avatar(last, true) : null, content: card, footer: [alternatives, phone] });
}
// (how a new account's made: here, where anyone can, or with the invite this page was opened with; else, by invitation,
// nothing said: the line kept, empty)
function joinLine() {
  const open = S.join?.open || S.join?.ok;
  return h("p.signin-join", { id: "joinline" },
    h("button.link", { type: "button", onclick: () => gate("join") }, open ? (forAstra(S.signFor) ? "Create an InFlite account" : "Create an account") : "Use an invite"));
}
// The sign-in page, signed in: who, while a computer's code is asked about (a sheet over this), with the way to the account
function authHome(r) {
  const m = S.me;
  return authPage(r, { state: "signed-in", title: m.name, description: `@${m.handle}. You’re signed in on this device.`, identity: avatar(m, true),
    content: h("button.btn", { type: "button", onclick: () => location.assign(`${AUTH.account}/`) }, "Go to your account"),
    footer: h("p.foot.new", {}, "Not you? ", h("button.link", { type: "button", onclick: (e) => signOut(e.currentTarget) }, "Sign out")) });
}
// Signed out of an app (S.out): of every app on the site in this browser, as they share the one sign-in; back to that
// app (where Sign in brings you back here), and this browser's memory of you let go, if you'd like
function outPage(r) {
  const o = S.out, name = APPS[o.app]?.name, last = lastHere(), said = h("p.said", { role: "status" });
  // (still signed in, as an app or the account's page signs you out before sending you here: a link from somewhere
  // else, asked about first. Staying, back where it came from)
  if (o.ask) {
    const go = h("button.btn.danger", { type: "button", onclick: async () => {
      try { await busy(go, "Signing out…", endSession); } catch (e) { return toast(e.offline ? "Reconnect to finish signing out." : e.message, true); }
      S.me = { signedIn: false };
      duskFall();
      anew(() => { S.out = o.app === "account" ? null : { app: o.app, back: o.back }; if (!S.out) { S.said = { text: "Signed out." }; S.left = true; } S.settled = false; render(); scrollTo(0, 0); });
    } }, "Sign Out");
    const stay = h("button.btn.quiet", { type: "button", onclick: () => location.replace(o.app === "home" ? homeVia(o.back) : o.back) }, "Stay Signed In");
    return authPage(r, { state: "signout-confirm", title: "Sign out of InFlite?", destination: false, back: null,
      description: `Of every app on InFlite, in this browser. You’re signed in as @${S.me.handle}.`, mark: icon("signout", 26, 1.8), content: [go, stay] });
  }
  const back = h("button.btn", { type: "button", onclick: () => location.replace(o.app === "home" ? homeVia(o.back) : o.back) }, `Back to ${name}`);
  said.classList.add("signout-notice");
  const drop = last && h("button.link.signout-forget", { type: "button", onclick: (e) => {
    forget();
    e.currentTarget.remove();
    // This is a completed local action, not an error (say() marks errors red).
    said.replaceChildren(icon("check", 18, 2.4), h("span", { text: "Saved account removed from this browser." }));
    said.setAttribute("tabindex", "-1"); said.focus({ preventScroll: true });
  } }, "Forget this account on this device");
  return authPage(r, { state: "signed-out", panelClass: "signout-complete", title: "You’re signed out", destination: false, back: null,
    description: "You’re signed out of every InFlite app in this browser.", mark: icon("signout", 26, 1.8),
    content: h("div.signin.glass.signout-actions", {}, back, drop, said) });
}
// The account's page, signed out, with a word to say first (an email confirmed by its link, or an app's hand-over that
// didn't work): signing in's on the sign-in page, and, opened from an app, the way back to it
function awayPage(r) {
  return authPage(r, { state: "signin-needed", title: "Your account", description: "One account for every app on InFlite.",
    content: h("button.btn", { type: "button", onclick: () => location.assign(`${AUTH.auth}/`) }, icon("signin", 20, 1.9), "Sign in") });
}
// Opened from an app, signed in there: carry on as that account here, said yes to
function handoffPage(r) {
  const w = S.handoff, said = h("p.said", { role: "alert" }), app = APPS[fromApp()]?.name;
  const go = h("button.btn", { type: "button", onclick: async () => {
    try {
      const m = await busy(go, "Signing in…", () => post("handoff", { code: HANDOFF.code }));
      S.handoff = null; welcome(m, null, opens());
    } catch (err) { anew(() => { S.handoff = null; S.settled = false; render(); }); toast(err.message, true, 4000); }
  } }, `Continue as ${String(w.name).trim().split(/\s+/)[0]}`);
  return authPage(r, { state: "handoff", title: w.name, identity: avatar(w, true),
    description: `@${w.handle}${app ? `, from ${app}` : ""}. Carry on as this account in this browser?`, content: [go, said],
    footer: h("button.link", { type: "button", onclick: () => { S.handoff = null; gate("signin"); } }, "Not you? Sign in") });
}
// ---- sent here by an app to sign in (S.signFor): back to it once you're in, the sign-in handed back (functions/
// _handback.js), and for Chat what unlocks its key there, sealed to its tab ----
// Signed in here already: carrying on as yourself. For Chat, once you've shown it's you, as what opens its key goes
// back with you: a passkey with its own copy of the key, or your password (just the password, after signing in with a
// passkey that hasn't one, or can't give its secret in this browser: S.need).
function continuePage(r) {
  const m = S.me, a = S.signFor, name = signInName(a), said = h("p.said" + (S.said?.bad ? ".bad" : ""), { role: "alert", text: S.said?.text || "" });
  S.said = null;
  const go = a.app !== "inflight" && h("button.btn", { type: "button", onclick: () => handBack(m, {}, go) }, a.app === "home" ? "Continue" : `Continue to ${name}`);
  return authPage(r, { state: S.need || a.app === "inflight" ? "unlock" : "continue", title: m.name, identity: avatar(m, true),
    description: forAstra(a) ? `@${m.handle} · InFlite account` : `@${m.handle}. ${a.app === "home" ? "Carry on as this account?" : S.need ? `One more step for ${name}.` : `Continue to ${name} as this account?`}`,
    content: go ? [go, said] : unlockCard(m, said),
    footer: h("p.foot.new", {}, "Not you? ", h("button.link", { type: "button", onclick: (e) => { S.need = null; signOut(e.currentTarget); } }, "Sign out")) });
}
// (Chat's key, opened there with what you show here)
function unlockCard(m, said) {
  const pks = S.need ? [] : (m.passkeys || []).filter((p) => p.messages), byKey = passkeysWork() && pks.length > 0;
  const pw = h("input", { type: "password", name: "password", autocomplete: "current-password", required: true, onfocus: warmUp });
  const go = h("button.btn" + (byKey ? ".quiet" : ""), { type: "submit" }, "Continue");
  const form = h("form.form", { onsubmit: async (e) => {
    e.preventDefault(); say(said, "");
    if (!pw.value) return say(said, "Enter your password.", pw, true, true);
    try {
      const k = await working(go, "Checking", async () => {
        const k = await E2E.fromPassword(pw.value, m.salt);
        await post("reauth", { proof: k.proof });
        const nk = !E2E.isCurrent(m.salt) && await restretch(pw.value, k);
        if (nk) m.salt = nk.salt;
        return nk || k;
      });
      handBack(m, { lock: k.lock }, go);
    } catch (err) { say(said, err.message, pw); }
  } }, h("input.vh", { type: "email", autocomplete: "username", value: m.email || "", tabindex: "-1", "aria-hidden": "true", readonly: true }), pwField("Password", pw), go);
  const key = byKey && h("button.btn", { type: "button", onclick: async (e) => {
    const b = e.currentTarget; say(said, "");
    try {
      const way = await working(b, "Waiting for your passkey", async () => {
        const o = await post("signin/options", rpAsk());
        let a;
        try { a = await passkeyAsk({ publicKey: { challenge: fromB64url(o.challenge), rpId: o.rpId, userVerification: "required", timeout: 120000,
          allowCredentials: ofRp(pks, o.rpId), extensions: { prf: { eval: { first: await E2E.prfSalt() } } } } }); }
        catch (_) { throw new Error("No passkey was used."); }
        usedRp(o.rpId);
        await post("reauth", { challenge: o.challenge, id: a.id, clientDataJSON: b64url(a.response.clientDataJSON),
          authenticatorData: b64url(a.response.authenticatorData), signature: b64url(a.response.signature) });
        return { prf: prfOf(a), id: a.id };
      });
      if (way.prf) return handBack(m, way, b);
      // (a passkey that can't give its secret in this browser: the password, then)
      morph(b.parentElement, () => { b.remove(); or.remove(); go.classList.remove("quiet"); });
      say(said, "That passkey can’t open your messages in this browser. Use your password.", pw);
    } catch (err) { say(said, err.message); }
  } }, icon("face", 21, 1.9), "Continue with a passkey");
  const or = key && h("div.or", { text: "or with your password" });
  return h("div.signin.glass", {},
    h("p.hint.center", { text: S.need ? "Your Chat messages are locked with a key only your devices hold, and that passkey can’t open it here. Enter your password, and they open in Chat."
      : "Your Chat messages are locked with a key only your devices hold. Show it’s you, and they open in Chat." }),
    key, or, form, said);
}
// Back to the app, signed in (way: what opens Chat's key, for Chat: { lock } or { prf, id }): its code made, and
// off there with it; for the home page, which shares this page's sign-in, just back. With nothing to open Chat's key
// with (a passkey that can't), the password's asked for first; with anything else wrong, it's said, to try again.
async function handBack(m, way, btn) {
  const a = S.signFor;
  S.me = m; S.pulled = Date.now(); stopAutofill(); signalPasskeys(m);
  // (a sign-in an app handed over to this browser, signed in to nothing, is this page's alone: it goes on to an app once
  // you've shown it's you here, as Chat's way on always asks anyway)
  if (m.handed && a.app !== "inflight") { if (!(await shownHere())) return; m.handed = false; m.fresh = true; }
  // (Mail, the site's inbox, is the admin's alone, and opens only once you've shown it's you: as Admin's lists do)
  if (a.app === "mail" && !m.fresh) { if (!(await shownHere())) return; m.fresh = true; }
  // (the home page: back, saying it's from signing in, so it greets you)
  if (a.app === "home") { const face = await leaving(btn, m); return leaveFor(homeVia(`${a.back}#signedin${faceHint(m, face)}`, true)); }
  // (an app in a tab that shares this sign-in: back, saying so, with the picture this page ends on; no code to swap)
  // Astra draws from its own session. It never needs a name or photo in the URL.
  const preview = face => forAstra(a) ? "" : faceHint(m, face);
  if (a.shared) { const face = await leaving(btn, m); return leaveFor(`${a.back}#signin=shared${preview(face)}`); }
  const go = async () => {
    const key = a.app === "inflight" ? await keyFor(m, way) : {};
    if (!key) throw Object.assign(new Error(""), { more: true });
    // (its code asked for as the page lets go, not before: so the one's done as the other is)
    // (one that fails is said once the page has let go, so it can come back whole)
    const asked = post("handback", { app: a.app, ask: a.ask, ...key }).then((r) => r, (e) => ({ e }));
    const [face, { code, e }, chat] = await Promise.all([leaving(btn, m), asked, chatBack(m, way)]);
    if (e) throw e;
    leaveFor(`${a.back}#signin=${code}${chat ? `&chat=${chat}` : ""}${preview(face)}`);
    await new Promise(() => {});             // (going: you, there, until the app's there)
  };
  try { await (!btn?.isConnected ? go() : btn.classList.contains("working") ? go() : working(btn, `Opening ${signInName(a)}`, go)); }
  catch (e) {
    stayed();
    S.need = e.more ? "password" : S.need; S.said = e.more ? null : { text: e.message, bad: true };
    anew(() => { S.settled = false; render(); scrollTo(0, 0); });
  }
}
// (showing it's you, in a sheet of its own, from the page itself: → whether it was)
const shownHere = () => new Promise((ok) => {
  Sheet.cancel = () => ok(false);
  openSheet(() => confirmView(() => { Sheet.cancel = null; closeSheet(); ok(true); }, closeSheet));
});
// Today, on a phone where Chats runs beside it, signed in with what opens Chat's key (the password just typed, or a
// passkey with its own copy of the key): a code for Chat too, made for Chats' word, with that sealed to the key pair
// Today's tab made for it, so Chats is open as soon as Today is, with no trip of its own. → the code, or null (signed in
// any other way, or anything not so: Chats asks to be unlocked when it's opened, as before)
async function chatBack(m, way) {
  const a = S.signFor;
  if (a?.app !== "today" || !a.chat || !a.seal) return null;
  try {
    const key = await keyFor(m, way);
    return key ? (await post("handback", { app: "inflight", ask: a.chat, ...key })).code || null : null;
  } catch (_) { return null; }
}
// what opens Chat's key there, sealed to its tab: the password's first half; or the PRF secret of the passkey just
// used, if it has its own copy of the key; else nothing (the password's needed)
async function keyFor(m, way) {
  if (way.lock) return { box: await E2E.sealFor(S.signFor.seal, { lock: way.lock }) };
  if (way.prf && m.passkeys?.some((p) => p.id === way.id && p.messages)) return { box: await E2E.sealFor(S.signFor.seal, { prf: b64url(way.prf) }), pk: way.id };
  return null;
}
// (off to the app, in this page's place in the history)
function leaveFor(url) {
  try { sessionStorage.removeItem("acct-for"); sessionStorage.removeItem("acct-from"); } catch (_) {}
  S.signFor = null; S.need = null;
  location.replace(url);
}
// An account from before Argon2id, signed in to with its password: stretched again the new way (a new salt, and the
// key locked anew with what that gives; the same password and key), as Chat did when it signed in itself. → what
// the new one gives, and its salt; or nothing, if that didn't happen (the old one still works)
async function restretch(pw, k) {
  try {
    const { vault } = await post("password/vault", { proof: k.proof });
    const inner = await E2E.unlock(k.lockKey, vault), salt = E2E.newSalt(), nk = await E2E.fromPassword(pw, salt);
    await post("password/upgrade", { oldProof: k.proof, salt, proof: nk.proof, vault: await E2E.lock(nk.lockKey, inner) });
    return { ...nk, salt };
  } catch (_) { return null; }
}
// (can an account be made: by anyone, on a test server; else with the invite this page was opened with)
async function joinState() {
  S.join = { pending: true };
  try { S.join = await post("join", { invite: S.invite || undefined }); } catch (_) { S.join = { open: false, ok: !!S.invite }; }
  if (S.me?.signedIn || S.reset) return;
  // (said in place, the rest of the page as it was: the card that was waiting, going to the form's size; or the line
  // under the card, still rising with the rest if it is, else faded in)
  const waiting = $("main .signin.joining"), line = $("#joinline");
  if (S.gate === "join") { if (waiting && (S.join.open || S.join.ok)) cardTo(waiting, joinCard()); else { S.settled = true; render(); } }
  else if (line) {
    const nu = joinLine(), rising = line.getAnimations().some((a) => a.animationName === "rise");
    line.className = nu.className + (line.classList.contains("rise") ? " rise" : ""); line.replaceChildren(...nu.childNodes);
    if (!rising && !still.matches && !document.hidden) line.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: tok("--ease-out") });
  }
}
// a card on a signed-out page given what's new, in place: it goes to its new size as what's in it fades in
function cardTo(old, nu) {
  morph(old, () => { old.className = nu.className + (old.classList.contains("rise") ? " rise" : ""); old.replaceChildren(...nu.childNodes); });
}
const resumeSignin = new WeakMap();
function signinCard(refined = false) {
  const said = h("p.said" + (refined ? ".signin-feedback" : ""), { role: "status", "aria-atomic": "true" });
  const email = h("input", { type: "email", name: "email", autocomplete: "username webauthn", inputmode: "email", autocapitalize: "none", spellcheck: "false", required: true, placeholder: "you@example.com",
    onchange: () => saltSoon(email.value) });
  const pw = h("input", { type: "password", name: "password", autocomplete: "current-password", required: true, placeholder: "Enter your password", onfocus: () => { warmUp(); saltSoon(email.value); } });
  const go = h("button.btn" + (passkeysWork() ? ".quiet" : ""), { type: "submit" }, "Sign in");
  const forgot = h("button.link.forgot", { type: "button", onclick: () => gate("forgot") }, "Forgot password?");
  const form = h("form.form", { onsubmit: (e) => { e.preventDefault(); withPassword(email.value.trim(), email, pw, go, said); } }, field("Email", email), pwField("Password", pw), refined && forgot, go);
  const pk = passkeysWork() && h("button.btn", { type: "button", onclick: (e) => withPasskey(e.currentTarget, said, () => signInWithPasskey()) }, icon(refined ? "key" : "face", 21, 1.9), "Sign in with a passkey");
  if (pk) passkeySoon();
  const resume = () => startAutofill(email, (o, a) => withPasskey(pk?.hidden ? go : pk || go, said, () => passkeySignedIn(o, a)));
  resume();
  const hint = pk && refined && h("p.signin-keyhint", { text: "Use your fingerprint, face or device PIN." });
  const pwBox = refined && h("div.pwbox", { hidden: !!pk, id: "signin-password" }, form);
  const card = h("div.signin.glass", {}, pk, hint, pk && !refined && h("div.or", { text: "or with your email" }), pwBox || form,
    !refined && forgot, said);
  if (pk && refined) card.insertBefore(passwordChoice(card, pwBox, email, pk, go, hint, said), said);
  resumeSignin.set(card, resume);
  return card;
}
// You, signed in here before: your passkey first, if that's how you did (the password a tap away), or your password, your
// email known (a passkey offered in its keyboard too, and a button for one)
function rememberedCard(l, refined = false) {
  const said = h("p.said" + (refined ? ".signin-feedback" : ""), { role: "status", "aria-atomic": "true" }), can = passkeysWork(), byKey = can && l.way === "passkey" && (related || l.rp === APPS_RP);
  const pw = h("input", { type: "password", name: "password", autocomplete: "current-password webauthn", required: true, onfocus: () => { warmUp(); saltSoon(l.email); } });
  const go = h("button.btn" + (byKey ? ".quiet" : ""), { type: "submit" }, "Sign in");
  const form = h("form.form", { onsubmit: (e) => { e.preventDefault(); withPassword(l.email, null, pw, go, said); } },
    h("input.vh", { type: "email", autocomplete: "username", value: l.email, tabindex: "-1", "aria-hidden": "true", readonly: true }), pwField("Password", pw), go);
  const forgot = h("button.link.forgot", { type: "button", onclick: () => gate("forgot") }, "Forgot password?");
  const pwBox = h("div.pwbox", { hidden: byKey, id: "signin-password" }, form, refined && forgot);
  const hint = refined && byKey && h("p.signin-keyhint", { text: "Use your fingerprint, face or device PIN." });
  const key = can && h("button.btn" + (byKey ? "" : ".quiet"), { type: "button", onclick: (e) => withPasskey(e.currentTarget, said, () => signInWithPasskey(byKey ? l.id : undefined)) },
    icon(refined ? "key" : "face", 21, 1.9), byKey ? (refined ? "Continue with a passkey" : "Continue with your passkey") : "Sign in with a passkey");
  const resume = () => { if (can) startAutofill(pw, (o, a) => withPasskey(key.hidden ? go : key, said, () => passkeySignedIn(o, a))); };
  resume();
  if (byKey) passkeySoon(l.id);
  const card = h("div.signin.glass.remembered", {},
    !refined && byKey && h("span.last", {}, icon("face", 15, 2), "Last time, you used a passkey"),
    byKey ? [key, hint, pwBox] : [pwBox, key],
    !refined && forgot, said);
  if (byKey) card.insertBefore(passwordChoice(card, pwBox, pw, key, go, hint, said, refined), refined ? said : forgot);
  resumeSignin.set(card, resume);
  return card;
}
// Both sign-in cards reveal the existing password form in place, retaining entries and keeping focus in the active method.
function passwordChoice(card, pwBox, input, key, go, hint, said, refined = true) {
  const label = refined ? "Use your password" : "Use your password instead";
  return h(refined ? "button.btn.quiet.usepw" : "button.link.usepw", { type: "button", "aria-expanded": "false", "aria-controls": pwBox.id, onclick: (e) => {
    const open = pwBox.hidden, b = e.currentTarget;
    morph(card, () => {
      pwBox.hidden = !open; b.textContent = open ? "Use your passkey instead" : label; b.setAttribute("aria-expanded", String(open));
      if (hint) hint.hidden = open;
      key.hidden = open; go.classList.toggle("quiet", !open);
      clearFieldFeedback(said);
      said.textContent = ""; said.classList.remove("bad"); said.setAttribute("role", "status");
    });
    if (open) input.focus(); else key.focus({ preventScroll: true });
  } }, label);
}
// (not you: that account forgotten here, and the usual sign-in)
function notYouLine() {
  return h("p.foot.new", {}, "Not you? ", h("button.link.notyou", { type: "button", onclick: () => { forget(); stopAutofill(); anew(() => { S.settled = false; render(); }); } }, "Use another account"));
}
// Signed out on a computer: a QR code, to scan with a phone that's signed in (functions/_qrsign.js), beside the usual
// way. A new one every two minutes, five in a row at most before it waits to be asked for another (a page left open
// doesn't keep making them); asked after every two and a half seconds while it's in view, and every second and a half
// once a phone's looked, with the number to tap there; once the phone's said yes, whose account it is, to continue as
// (or not: someone else who saw the code may have scanned it), and then signed in here, as with a password (though not
// as having just shown it's you). Something gone wrong is tried again later each time, and after four, left to be asked.
// On a computer, the code appears only when requested. Returning restores the original form node.
// The phone action responds through CSS. No media-query callback rebuilds credential fields.
const QRS = { code: null, poll: null, until: 0, state: "waiting", num: null, phone: null, who: null, note: null, err: null, t: 0, made: 0, fails: 0 };
function qrCard(alone) {
  const card = h("div.qrc.glass" + (alone ? ".alone" : ""), { id: "qrc" });
  drawQr(card);
  clearTimeout(QRS.t); QRS.t = setTimeout(qrTick, QRS.code ? 600 : 0);
  return card;
}
// What the card shows, put in (kids), and what's changed said to a screen reader in a word (word), in a line of its
// own that stays: not the whole card read out again with each new code, as one live card was
function qrPut(card, word, ...kids) {
  let say = card.querySelector(":scope > .qrsay");
  for (const k of [...card.children]) if (k !== say) k.remove();
  if (!say) card.prepend(say = h("p.vh.qrsay", { role: "status" }));
  card.append(...kids.filter(Boolean));
  if ((word || "") !== say.textContent) say.textContent = word || "";
}
function drawQr(card = $("#qrc")) {
  if (!card) return;
  const phone = String(QRS.phone || "").split(" · ")[0] || "phone";
  // (a phone's looked: the number to tap there, with a ring that breathes while it waits)
  if (QRS.state === "seen") return qrPut(card, `Check your ${phone}. Tap ${QRS.num} there to sign in here.`,
    h("h2", { text: `Check your ${phone}` }),
    h("div.qrnum", { "aria-label": `The number: ${QRS.num}` }, h("b", { text: String(QRS.num) })),
    h("p", {}, "Tap ", h("b", { text: String(QRS.num) }), " there to sign in here."),
    h("p.qrwait", {}, h("span.spin.sm"), `Waiting for your ${phone}`),
    h("button.link", { type: "button", onclick: () => qrAnew(null) }, "Not you? Get a new code"));
  // (said yes to on the phone: whose account, before taking it)
  if (QRS.state === "ready") {
    const go = h("button.btn", { type: "button", onclick: () => qrTake(go) }, "Continue");
    return qrPut(card, `Continue as ${String(QRS.who.name).trim()}?`, h("div.qrwho", {}, h("span.av", { text: String(QRS.who.name || "?").trim()[0]?.toUpperCase() || "?" })),
      h("h2", { text: `Continue as ${String(QRS.who.name).trim()}?` }), h("p.qrwhom", {}, h("b", { text: `@${QRS.who.handle}` }), h("span", { text: QRS.who.email })), go,
      h("button.link", { type: "button", onclick: () => qrAnew("Not signed in. This is a new code.") }, "That’s not me"));
  }
  if (QRS.state === "done") return qrPut(card, "Signed in.", h("div.qrdone", {}, icon("check", 34, 2.6)), h("h2", { text: "Signed in" }),
    h("p.qrwait", {}, h("span.spin.sm"), S.signFor && S.signFor.app !== "home" ? `Opening ${signInName(S.signFor)}` : "Opening your account"));
  // (five in a row gone unscanned: resting, till it's asked for again)
  if (QRS.state === "rest") return qrPut(card, QRS.err || "Codes stop after ten minutes unused.", h("h2", { text: "Sign in with your phone" }),
    QRS.err ? h("p.said", { text: QRS.err }) : null,
    h("div.qrbox.rest", {}, h("button.btn.quiet", { type: "button", onclick: () => { Object.assign(QRS, { state: "waiting", made: 0, fails: 0, err: null }); drawQr(); qrTick(); } }, icon("qr", 19, 2), "Show a code")),
    QRS.err ? null : h("p", { text: "Codes stop after ten minutes unused." }));
  const link = QRS.code ? `${AUTH?.auth || location.origin}/#qr=${QRS.code}` : "";
  // (InFlite's mark in its middle: small enough that the code reads without what it covers)
  const qr = h("div.qrbox", { "data-link": link }, QRS.code ? null : h("span.spin"));
  if (QRS.code) import("./qr.js").then(({ qrSvg }) => { qr.innerHTML = qrSvg(link, { dark: "#0d1020", light: "transparent", title: "A QR code to sign in here with your phone" }); qr.append(h("span.qrlogo", { "aria-hidden": "true" }, h("img", { src: identityAsset("/inflite.svg?v=1"), alt: "" }))); },
    () => qr.replaceChildren(h("span.qr-none", { text: "The code couldn’t be drawn here." })));
  qrPut(card, QRS.err || QRS.note,
    h("h2.qrc-title", { text: "Sign in with your phone" }),
    QRS.err || QRS.note ? h("p.said", { text: QRS.err || QRS.note }) : null,
    qr, h("div.qrtime", { "aria-hidden": "true", title: "A new code comes by itself" }, qrBar()),
    h("ol.qrsteps", {}, h("li", {}, "Open the camera on a phone that’s signed in"), h("li", {}, "Point it at this code"), h("li", {}, "Tap the number you’ll see here")),
    h("p.qrhint", {}, "Or, in your account on the phone: ", h("b", { text: "Sign-in and Security" }), " › ", h("b", { text: "Sign in on a computer" })));
}
// (the time the code has left, running down: set on the element itself, as the page allows no style attributes)
function qrBar() { const i = h("i"); if (QRS.code) i.style.animationDuration = `${Math.max(1, QRS.until - Date.now())}ms`; else i.style.animation = "none"; return i; }
async function qrTick() {
  clearTimeout(QRS.t);
  if (!$("#qrc") || S.me?.signedIn) { QRS.code = null; return; }               // (the card gone: nothing kept)
  if (document.hidden || QRS.state === "rest" || QRS.state === "ready") { QRS.t = setTimeout(qrTick, 2500); return; }
  try {
    if (!QRS.code || Date.now() > QRS.until) {
      if (QRS.made >= 5) { Object.assign(QRS, { code: null, state: "rest", note: null }); return drawQr(); }
      const r = await post("signin/qr");
      Object.assign(QRS, { code: r.code, poll: r.poll, until: Date.now() + r.ttl - 4000, state: "waiting", num: null, err: null, made: QRS.made + 1, fails: 0 });
      drawQr();
    } else {
      const r = await post("signin/qr/wait", { code: QRS.code, poll: QRS.poll });
      if (r.state === "ready") { Object.assign(QRS, { state: "ready", who: { name: r.name, handle: r.handle, email: r.email }, phone: r.phone || QRS.phone }); return drawQr(); }
      if (r.state === "seen" && QRS.state !== "seen") { Object.assign(QRS, { state: "seen", num: r.num, phone: r.phone, note: null, until: Date.now() + 2 * 60e3 - 4000 }); drawQr(); }
      else if (r.state === "no" || r.state === "gone") {
        Object.assign(QRS, { code: null, state: "waiting", made: r.state === "no" ? 0 : QRS.made, note: r.state === "no" ? "That phone didn’t say yes, so you’re not signed in here. This is a new code." : null });
        return qrTick();
      }
    }
  } catch (e) {
    // (later each time: 5, 10, 20 seconds; after four, left till it's asked for)
    QRS.fails++; QRS.code = null;
    if (QRS.fails >= 4) { Object.assign(QRS, { state: "rest", err: e.status === 429 ? e.message : "Couldn’t make a code just now." }); return drawQr(); }
    QRS.err = e.offline ? e.message : "Couldn’t make a code just now. Trying again…"; drawQr(); QRS.t = setTimeout(qrTick, 5000 * 2 ** (QRS.fails - 1)); return;
  }
  QRS.t = setTimeout(qrTick, QRS.state === "seen" ? 1500 : 2500);
}
// (That's not me, or a new code: this one ended on the server too, so the phone's yes signs nothing in)
function qrAnew(note) {
  if (QRS.code) post("signin/qr/refuse", { code: QRS.code, poll: QRS.poll }).catch(() => {});
  Object.assign(QRS, { code: null, state: "waiting", who: null, made: 0, note }); drawQr(); qrTick();
}
// (Continue: the sign-in taken, once)
async function qrTake(btn) {
  try {
    const m = await busy(btn, "Signing in…", () => post("signin/qr/take", { code: QRS.code, poll: QRS.poll, app: S.signFor?.app }));
    if (!m.signedIn) throw new Error("That code has run out. Here’s a new one.");
    Object.assign(QRS, { code: null, state: "done" }); drawQr(); qrSignedIn(m);
  } catch (e) { Object.assign(QRS, { code: null, state: "waiting", who: null, note: e.message }); drawQr(); qrTick(); }
}
// (not remembered here, as a computer signed in by phone may well not be yours: no name to greet the next person with)
async function qrSignedIn(m) {
  await new Promise((ok) => setTimeout(ok, 700));                                 // (Signed in, seen a moment)
  if (S.signFor && !m.deleting) return handBack(m, {}, null);
  welcome(m, `Signed in with your ${String(QRS.phone || "phone").split(" · ")[0]}.`, null, "phone");
}

// (the password's stretching needs its WebAssembly: fetched as soon as a password field's used, not when it's sent)
function warmUp() { import("./argon2.js").catch(() => {}); }
// An email's salt, asked for as soon as the email's there (typed and left, filled in by a password manager, or known
// from last time, as the password's started), so signing in doesn't wait on it. (The same for any email, real or not.)
const SALTS = new Map();
function saltOf(email) {
  email = String(email || "").trim().toLowerCase();
  if (!SALTS.has(email)) { const p = post("signin/salt", { email }).then((r) => r.salt); SALTS.set(email, p); p.catch(() => SALTS.delete(email)); }
  return SALTS.get(email);
}
const saltSoon = (email) => { if (EMAIL_OK.test(String(email || "").trim())) { warmUp(); saltOf(email).catch(() => {}); } };

// A new account: name, handle (suggested from the name, and checked as it's typed), email and password. The slow parts
// (the key pair, the password's stretching) start while it's typed, so creating it is quick; the key's made, and locked
// with the password, here: the server only ever has it locked.
const handleFrom = (name) => { const p = String(name).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/\s+/).filter(Boolean); return (p.length > 1 ? p[0] + "_" + p[p.length - 1][0] : p[0] || "").replace(/[^a-z0-9_]/g, "").slice(0, 20); };
function joinCard() {
  const said = h("p.said", { role: "alert" });
  if (S.join?.pending) return h("div.signin.glass.joining", {}, h("div.empty", {}, h("span.spin")));
  if (!(S.join?.open || S.join?.ok)) return inviteCard();
  const prep = {};
  const ready = () => { prep.keys ||= E2E.newIdentity(); };
  const name = h("input", { type: "text", name: "name", autocomplete: "name", maxlength: "50", required: true });
  const handle = h("input", { type: "text", name: "handle", autocomplete: "off", autocapitalize: "none", spellcheck: "false", maxlength: "20", required: true });
  const email = h("input", { type: "email", name: "email", autocomplete: "username", inputmode: "email", autocapitalize: "none", spellcheck: "false", required: true });
  const pw = h("input", { type: "password", name: "password", autocomplete: "new-password", required: true, onfocus: warmUp });
  const hstat = h("p.hint.handle", { "aria-live": "polite", text: "Friends find you by your handle." }), { meter, hint } = rated(pw);
  const go = h("button.btn", { type: "submit" }, "Next");
  let touched = false, hT = 0, pT = 0, known = { v: "", r: null };
  const handleNow = () => handle.value.trim().replace(/^@/, "").toLowerCase();
  // (→ what's said of the handle there now: free, or taken and why; null if it couldn't be asked)
  const check = async () => {
    const v = handleNow();
    if (v.length < 3) { hstat.className = "hint handle"; hstat.textContent = "Friends find you by your handle."; return null; }
    try {
      const r = known.v === v ? known.r : await call(`handle?h=${encodeURIComponent(v)}`);
      known = { v, r };
      if (handleNow() !== v) return r;
      hstat.className = "hint handle " + (r.free ? "ok" : "bad");
      hstat.replaceChildren(r.free ? `@${v} is yours.` : r.reason, ...(r.try?.length ? [" Try ", ...r.try.flatMap((t, i) => [i ? " or " : "",
        h("button.link", { type: "button", onclick: () => { handle.value = t; touched = true; check(); handle.focus(); } }, `@${t}`)]), "."] : []));
      return r;
    } catch (_) { return null; }    // (checked again when it's made)
  };
  name.addEventListener("input", () => { ready(); if (!touched) { handle.value = handleFrom(name.value); clearTimeout(hT); hT = setTimeout(check, 350); } });
  handle.addEventListener("input", () => { ready(); touched = true; clearTimeout(hT); hT = setTimeout(check, 350); });
  pw.addEventListener("input", () => {
    ready(); clearTimeout(pT);
    if (pw.value.length >= 10) { const v = pw.value; pT = setTimeout(() => { const salt = E2E.newSalt(); prep.pw = { pw: v, salt, p: E2E.fromPassword(v, salt) }; prep.pw.p.catch(() => {}); }, 700); }
  });
  // One thing at a time: your name, a handle, your email, then a password, each its own step, the card growing or
  // shrinking to each as it slides in. (Back keeps what's typed.)
  const steps = [
    h("div.jstep", {}, field("Your name", name), h("p.hint", { text: "As your friends will see it." })),
    h("div.jstep", { hidden: true }, field("Choose a handle", h("div.at", {}, "@", handle)), hstat),
    h("div.jstep", { hidden: true }, field("Email", email), h("p.hint", { text: "For sign-in alerts and a forgotten password. Never shown to anyone." })),
    h("div.jstep", { hidden: true }, pwField("Choose a password", pw), meter, hint,
      h("p.hint", { text: "It also locks your Chat encryption key, here on this device: the key is never sent anywhere unlocked." })),
  ];
  let at = 0;
  const back = h("button.link.back", { type: "button", disabled: true, onclick: () => { say(said, ""); toStep(at - 1); } }, icon("back", 16, 2.4), "Back");
  const dots = h("span.d", { "aria-hidden": "true" }, steps.map((_, i) => h(i ? "i" : "i.on")));
  const of = h("span.of", { "aria-live": "polite", text: `1 of ${steps.length}` });
  const toStep = (n, focus = true) => {
    if (n === at || !steps[n]) return;
    const dir = n > at ? 1 : -1, now = steps[n], box = form.closest(".signin") || form;
    morph(box, () => {
      steps[at].hidden = true; now.hidden = false; at = n;
      [...dots.children].forEach((d, i) => { d.classList.toggle("on", i === n); d.classList.toggle("done", i < n); });
      of.textContent = `${n + 1} of ${steps.length}`; back.disabled = n === 0;
      go.textContent = n === steps.length - 1 ? "Create account" : "Next";
    }, false);
    if (!still.matches) now.animate([{ opacity: 0, transform: `translateX(${36 * dir}px)` }, { opacity: 1, transform: "none" }], { duration: ms("--dur-base"), easing: tok("--ease-out") });
    if (focus) now.querySelector("input")?.focus({ preventScroll: true });
  };
  const form = h("form.form", { onsubmit: async (e) => {
    e.preventDefault(); say(said, "");
    if (go.disabled) return;
    const v = { name: name.value.trim(), handle: handleNow(), email: email.value.trim(), password: pw.value };
    if (at === 0) return v.name ? toStep(1) : say(said, "Enter your name.", name);
    if (at === 1) {
      if (!HANDLE_OK.test(v.handle)) return say(said, "Handles use 3 to 20 letters, numbers or underscores.", handle);
      clearTimeout(hT); go.disabled = true;
      const r = await check().finally(() => { go.disabled = false; });
      // (taken: said where the handle is, with some free ones to tap)
      if (r && !r.free) { shake(hstat); return handle.focus(); }
      return toStep(2);
    }
    if (at === 2) return EMAIL_OK.test(v.email) ? toStep(3) : say(said, "That doesn’t look like an email address.", email);
    if (v.password.length < MIN_PW) return say(said, `Use at least ${MIN_PW} characters for your password.`, pw);
    try {
      let proof, lock, checked = false;
      const m = await working(go, "Creating your account", async () => {
        const n = await leakedCount(v.password);
        if (n) throw Object.assign(new Error(leakedSay(n)), { field: "password" });
        checked = n === 0;
        ready();
        const { privJwk, pub } = await prep.keys;
        const done = prep.pw?.pw === v.password ? prep.pw : null, salt = done ? done.salt : E2E.newSalt();
        const k = await (done ? done.p : E2E.fromPassword(v.password, salt));
        proof = k.proof; lock = k.lock;
        return post("signup", { name: v.name, handle: v.handle, email: v.email, salt, proof, vault: await E2E.lock(k.lockKey, { ecdh: privJwk }), pub, invite: S.invite || undefined });
      });
      S.invite = null; S.gate = null; try { sessionStorage.removeItem("acct:invite"); } catch (_) {}
      remember(m, "password");
      // (made for an app: straight back to it, the password already checked against data breaches, above, if it could be)
      if (S.signFor) { if (checked) post("password/checked", { proof, leaked: false }).catch(() => {}); return handBack(m, { lock }, go); }
      dawnBreak(true); await ticked(go);
      welcome(m, `Welcome, ${String(m.name).trim().split(/\s+/)[0]}. Your account is ready.`, null, "new");
      checkQuietly(v.password, proof); maybeNudge(m);
    } catch (err) {
      if (err.field === "invite") { S.join = { open: false, ok: false, error: err.message }; return cardTo(form.closest(".signin"), joinCard()); }
      // (something about an earlier step, found as it's made: back to it, to say so there)
      const i = ["name", "handle", "email", "password"].indexOf(err.field);
      if (i >= 0) toStep(i, false);
      say(said, err.message, [name, handle, email, pw][i] || null);
    }
  } }, ...steps, go);
  return h("div.signin.glass.joinsteps", {}, S.invite && !S.join.open && h("p.invited", { text: "You’ve been invited." }),
    h("div.jhead", {}, back, dots, of), form, said);
}
// No account without an invite: what it takes, at a glance (open the invite, make the account, back in the app that
// sent you), and a place for the link, if it was sent somewhere it can't be opened from (a Home Screen app, say):
// pasted, it's taken as if it had been opened (#invite=, fromGate), the way back to the app kept
function inviteCard() {
  const said = h("p.said", { role: "alert" }), to = S.signFor && S.signFor.app !== "home" ? S.signFor.app : null;
  const link = h("input", { type: "url", name: "invite", inputmode: "url", autocomplete: "off", autocapitalize: "none", spellcheck: "false", placeholder: "Paste the link you were sent" });
  const step = (ic, text) => h("li", {}, h("span.step-ic", { "aria-hidden": "true" }, ic), h("span", { text }));
  return h("div.signin.glass.invite", {},
    h("ol.invite-steps", { "aria-label": "How it works" },
      step(icon("mail", 22, 1.9), "Open your invite"),
      step(icon("person", 22, 1.9), "Make your account"),
      step(to && !forAstra(S.signFor) ? h("img", { src: appIcon(to), alt: "" }) : icon("check", 22, 2.4), to ? `Back in ${signInName(S.signFor)}` : "Use it everywhere")),
    h("form.form", { onsubmit: (e) => {
      e.preventDefault(); say(said, "");
      const m = /(?:#invite=|^)([A-Za-z0-9_-]{40,50})(?=[&\s]|$)/.exec(link.value.trim());
      if (!m) return say(said, "That doesn’t look like an invite link: it ends in #invite= and a long code.", link);
      location.hash = `#invite=${m[1]}`;
    } }, field("Invite link", link), h("button.btn", { type: "submit" }, "Continue")),
    said);
}
// A forgotten password: a link to the email (said the same whether there's an account for it or not)
function forgotCard() {
  const said = h("p.said", { role: "alert" });
  const email = h("input", { type: "email", name: "email", autocomplete: "username", inputmode: "email", autocapitalize: "none", spellcheck: "false", required: true });
  const go = h("button.btn", { type: "submit" }, "Email me a link");
  const box = h("div.signin.glass");
  const form = h("form.form", { onsubmit: async (e) => {
    e.preventDefault(); say(said, "");
    if (!EMAIL_OK.test(email.value.trim())) return say(said, "Enter the email your account uses.", email, true, true);
    try {
      const response = await busy(go, "Sending…", () => post("reset/request", { email: email.value.trim() }));
      morph(box, () => {
        updateAuthScreen(box, { state: "email-sent", title: "Check your email", description: "The link works once, for an hour.", back: null });
        box.replaceChildren(h("div.sent", {}, h("p", { role: "status", text: response.message })),
          h("button.btn", { type: "button", onclick: () => gate("signin") }, "Back to sign in"),
          h("button.btn.quiet", { type: "button", onclick: () => {
            updateAuthScreen(box, { state: "forgot", title: "Forgot your password?", description: "We’ll email you a link to choose a new one. It works once, for an hour.", back: authBack() });
            draw(); email.focus();
          } }, "Change email address"));
      });
      box.querySelector("button.btn")?.focus({ preventScroll: true });
    } catch (err) { say(said, err.message, email); }
  } }, field("Email", email), go);
  const draw = () => box.replaceChildren(form, h("p.hint", { text: "A compatible passkey may help you keep your Chat messages when you reset your password." }), said);
  draw();
  return box;
}
// A reset link's own page: who it's for, and a new password. With a passkey that holds a copy of the key (one made in
// Chat, where it can), the key's kept: unlocked with it here, and locked anew with the new password. Otherwise a
// new key pair, and older messages stay sealed.
// (again: asked again from Try again, the page drawn anew only if the answer's changed)
async function resetCheck(again) {
  const R = S.reset, was = R.error;
  R.error = null; R.away = false;
  // (no signal, or the server not answering, isn't the link's fault: said so, with Try again, not "get a new one")
  try { R.info = await post("reset/check", { token: R.token, ror: related }); } catch (e) { R.error = e.message; R.away = !!e.offline || e.status >= 500; }
  if (again && R.away && R.error === was) return;
  anew(() => { S.settled = false; render(); });
}
function resetPage(r) {
  const R = S.reset, info = R.info;
  if (!info && !R.error) return authPage(r, { state: "checking-link", title: "Checking your link", description: "This will only take a moment.",
    content: h("div.empty", { role: "status", "aria-label": "Checking your link" }, h("span.spin")) });
  if (R.error && R.away) return authPage(r, { state: "link-unavailable", title: "Can’t check this link", description: R.error, mark: icon("key", 26, 1.8),
    content: h("button.btn", { type: "button", onclick: (e) => busy(e.currentTarget, "Checking…", () => resetCheck(true)) }, "Try again") });
  if (R.error) return authPage(r, { state: "link-invalid", title: "This link won’t work", description: R.error, mark: icon("key", 26, 1.8), back: authBack(),
    content: h("button.btn", { type: "button", onclick: () => { S.reset = null; gate("forgot"); } }, "Get a new link") });
  const said = h("p.said", { role: "alert" });
  const pw = h("input", { type: "password", name: "password", autocomplete: "new-password", required: true, onfocus: warmUp }), { meter, hint } = rated(pw);
  const canKeep = info.passkeys.length > 0 && passkeysWork(), other = S.me?.signedIn && S.me.handle !== info.handle;
  const act = (mode) => async (e) => {
    const b = e.currentTarget; say(said, "");
    if (pw.value.length < MIN_PW) return say(said, `Use at least ${MIN_PW} characters.`, pw);
    try {
      let proof;
      const m = await busy(b, mode === "keep" ? "Waiting for your passkey…" : "Making your new key…", async () => {
        const n = await leakedCount(pw.value);
        if (n) throw new Error(leakedSay(n));
        let ecdh, pub;
        if (mode === "keep") {
          let a;
          try { a = await passkeyAsk({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: info.rpId, userVerification: "required", timeout: 120000,
            allowCredentials: ofRp(info.passkeys, info.rpId), extensions: { prf: { eval: { first: await E2E.prfSalt() } } } } }); }
          catch (_) { throw new Error("No passkey was used. You can start fresh instead."); }
          const res = a?.getClientExtensionResults?.().prf?.results?.first, pk = a && info.passkeys.find((p) => p.id === a.id);
          if (!res || !pk) throw new Error("That passkey couldn’t unlock your key here. You can start fresh instead.");
          try { ({ ecdh } = await E2E.unlock(await E2E.fromSecret(new Uint8Array(res)), pk.vault)); }
          catch (_) { throw new Error("That passkey couldn’t unlock your key. You can start fresh instead."); }
        } else ({ privJwk: ecdh, pub } = await E2E.newIdentity());
        const salt = E2E.newSalt(), k = await E2E.fromPassword(pw.value, salt);
        proof = k.proof;
        const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(R.token)))].map((x) => x.toString(16).padStart(2, "0")).join("");
        const keyProof = pub ? undefined : await E2E.keyProof(await E2E.importPriv(ecdh), info.kx, "reset|" + hash);
        return post("reset/complete", { token: R.token, salt, proof, vault: await E2E.lock(k.lockKey, { ecdh }), ...(pub ? { pub } : { keyProof }) });
      });
      S.reset = null; S.gate = null;
      welcome(m, m.kept ? "Password changed. Your messages are safe." : "Password changed. You’re starting fresh with a new key.", null, m.kept ? "kept" : "fresh");
      checkQuietly(pw.value, proof);
    } catch (err) { say(said, err.message, pw); }
  };
  return authPage(r, { state: "reset-password", title: "Choose a new password", mark: icon("key", 26, 1.8), back: authBack(),
    description: `For ${info.name} (@${info.handle}, ${info.email}).`,
    content: h("div.signin.glass", {},
      other && h("p.hint.bad", { text: `You’re signed in as @${S.me.handle}, but this link is for @${info.handle}. Only carry on if it’s yours.` }),
      h("form.form", { onsubmit: (e) => { e.preventDefault(); e.currentTarget.parentNode.querySelector(".btn")?.click(); } },
        h("input.vh", { type: "email", autocomplete: "username", value: info.email, tabindex: "-1", "aria-hidden": "true", readonly: true }),
        pwField("New password", pw), meter, hint),
      h("p.hint.auth-warning", { text: `${canKeep ? "Use your passkey to keep your Chat messages readable. Starting fresh" : "This"} makes a new key: your friends stay, but older messages can’t be opened, and friends see that your key changed. Every device is signed out, and your passkeys are removed: add one again once you’re in.` }),
      canKeep && h("button.btn", { type: "button", onclick: act("keep") }, icon("passkey", 20, 2), "Keep messages with passkey"),
      h("button.btn" + (canKeep ? ".quiet" : ""), { type: "button", onclick: act("fresh") }, canKeep ? "Start fresh instead" : "Set new password"),
      S.me?.signedIn && h("button.link", { type: "button", onclick: () => anew(() => { S.reset = null; S.settled = false; render(); }) }, "Cancel"), said) });
}
// → { m: the account, signed in; prf, id: the passkey's PRF secret and id, for Chat (where it sent you here: what
// opens the passkey's own copy of its key, if it has one) }. (only: the one passkey to ask for, yours, remembered here)
// (a passkey button's challenge asked for as the button's drawn, so a tap goes straight to Face ID, not first to the
// server and back. Each kept 4 minutes of the 5 it's good for, and used once; one that couldn't be had is asked for again)
const PK_READY = new Map();
function passkeySoon(only) {
  const k = only || "", e = PK_READY.get(k);
  if (e && Date.now() - e.at < 4 * 60e3) return;
  const p = post("signin/options", rpAsk(only));
  PK_READY.set(k, { at: Date.now(), p }); p.catch(() => PK_READY.delete(k));
}
function passkeyOptions(only) {
  const k = only || "", e = PK_READY.get(k), again = () => post("signin/options", rpAsk(only));
  PK_READY.delete(k);
  return e && Date.now() - e.at < 4 * 60e3 ? e.p.catch(again) : again();
}
async function signInWithPasskey(only) {
  const o = await passkeyOptions(only), inflight = wantsPrf();
  RP = o.rpId;
  let a;
  try { a = await passkeyAsk({ publicKey: { challenge: fromB64url(o.challenge), rpId: o.rpId, userVerification: "required", timeout: 120000,
    allowCredentials: only ? [{ type: "public-key", id: fromB64url(only) }] : undefined,
    extensions: inflight ? { prf: { eval: { first: await E2E.prfSalt() } } } : undefined } }); }
  catch (e) {
    const cancelled = e?.name === "NotAllowedError";
    told(cancelled ? "passkey-cancelled" : "passkey-unusable");
    throw Object.assign(new Error(cancelled ? "No passkey was used." : "Your passkey couldn’t be used here."), { cancelled });
  }
  if (!a) throw Object.assign(new Error("No passkey was used."), { cancelled: true });
  usedRp(o.rpId);
  return passkeySignedIn(o, a);
}
async function passkeySignedIn(o, a) {
  const m = await post("signin/passkey", { challenge: o.challenge, id: a.id, clientDataJSON: b64url(a.response.clientDataJSON),
    authenticatorData: b64url(a.response.authenticatorData), signature: b64url(a.response.signature), app: S.signFor?.app })
    .catch((e) => {
      const whose = e.field === "unknownpasskey" ? passkeyWhose(a) : "";
      if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(whose)) signalGone(a.id);
      // (InFlite 2's: for the same site, so offered here too, and still good there)
      if (whose.startsWith("acc_")) throw new Error("That passkey is for InFlite 2. Use another one, or your password.");
      throw e;
    });
  return { m, prf: wantsPrf() ? prfOf(a) : null, id: a.id };
}
// Signed in, with a passkey (get: asked for, or picked from the keyboard) or a password: who it was kept here, then back to
// the app that sent you, or this page as yours
async function withPasskey(btn, said, get) {
  say(said, "");
  try {
    const { m, prf, id } = await working(btn, "Waiting for your passkey", get);
    remember(m, "passkey", id);
    if (S.signFor && !m.deleting) return handBack(m, { prf, id }, btn);
    if (!m.deleting) { dawnBreak(true); await ticked(btn); }
    welcome(m);
  } catch (err) { say(said, err.message, null, !err.cancelled); }
}
async function withPassword(email, emailIn, pw, go, said) {
  say(said, "");
  if (!email) return say(said, "Enter your email.", emailIn, true, true);
  if (!pw.value) return say(said, "Enter your password.", pw, true, true);
  try {
    let k;
    const m = await working(go, "Signing in", async () => {
      const salt = await saltOf(email);
      k = await E2E.fromPassword(pw.value, salt);
      const m = await post("signin/password", { email, proof: k.proof, app: S.signFor?.app });
      // (an account from before Argon2id: stretched the new way, now the password's here)
      const nk = !m.deleting && !E2E.isCurrent(salt) && await restretch(pw.value, k);
      if (nk) { k = nk; m.salt = nk.salt; }
      return m;
    });
    remember(m, "password"); SALTS.clear();
    if (S.signFor && !m.deleting) {
      if (!(await offerFits(m))) return handBack(m, { lock: k.lock }, go);
      // (one made by itself first, where the browser can: then there's nothing to offer, or tap)
      if (await quietPasskey(m, k)) return handBack(S.me, { lock: k.lock }, go);
      return offerThen(m, k, go.closest(".signin"));
    }
    if (!m.deleting) { dawnBreak(true); await ticked(go); }
    // (on the sign-in page, which goes on to the account's: the password checked and a passkey made first, a moment and a
    // half at most, then greeted there for whichever)
    if (AUTH?.here && !m.deleting && !QR_IN.code) {
      const made = await Promise.race([Promise.all([checkQuietly(pw.value, k.proof), quietPasskey(m, k)]).then(([, x]) => x), pause(1600).then(() => null)]);
      return welcome(S.me?.signedIn ? S.me : m, null, null, made ? "passkey" : "back");
    }
    welcome(m);
    if (!m.deleting) {
      checkQuietly(pw.value, k.proof);
      quietPasskey(m, k).then((made) => {
        if (!made) return maybeNudge(m);
        patch(); toast("Passkey saved. Next time, just a glance.", false, 4000);
      });
    }
  } catch (err) { if (err.noWasm) told("no-wasm"); else if (err.offline) told("offline"); say(said, err.message, err.field === "email" ? emailIn : pw); }
}
// Who signed in here last (in this browser only): their name, handle and email, and how (with a passkey: which), so that
// coming back is a tap. Forgotten with Not you? (Forget, once you've signed out here)
const LAST = "acct:last";
function lastHere() { try { const l = JSON.parse(localStorage.getItem(LAST) || "null"); return l?.email && l.name ? l : null; } catch (_) { return null; } }
function remember(m, way, id) {
  let rp; try { rp = localStorage.getItem(RP_KEY) || undefined; } catch (_) {}
  try { localStorage.setItem(LAST, JSON.stringify({ name: m.name, handle: m.handle, email: m.email, way, id: way === "passkey" ? id : undefined, rp: way === "passkey" ? rp : undefined })); } catch (_) {}
}
function forget() { try { localStorage.removeItem(LAST); } catch (_) {} }
// Signed in with a password, for an app, on a device that can make a passkey, with none yet: one offered before going
// back, once a month at most (with a nudge here, the same month); for Chat with its own copy of the key, made now
// the password's here to open it
async function offerFits(m) {
  if (!passkeysWork() || m.passkeys?.length || m.deleting) return false;
  try { if (Date.now() - Number(localStorage.getItem("acct:nudged") || 0) < 30 * 86400e3) return false; } catch (_) {}
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (_) { return false; }
}
function offerThen(m, k, card) {
  try { localStorage.setItem("acct:nudged", String(Date.now())); } catch (_) {}
  const said = h("p.said", { role: "alert" }), inflight = S.signFor?.app === "inflight";
  const yes = h("button.btn", { type: "button", onclick: async () => {
    try {
      let made;
      await working(yes, "Waiting for your device", async () => {
        made = await addPasskey();
        if (made.secret) await keyCopy(made, k);
      });
      remember(S.me?.signedIn ? S.me : m, "passkey", made.id);
      handBack(S.me?.signedIn ? S.me : m, { lock: k.lock }, yes);
    } catch (e) { say(said, e.message); }
  } }, icon("face", 21, 1.9), "Add a passkey");
  const no = h("button.link", { type: "button", onclick: () => handBack(m, { lock: k.lock }, no) }, "Not now");
  cardTo(card, h("div.signin.glass.offer", {},
    h("div.offer-art", { "aria-hidden": "true" }, icon("face", 40, 1.6)),
    h("h2", { text: "Next time, just a glance" }),
    h("p", { text: `A passkey signs you in with Face ID, Touch ID or your device’s passcode, in every app on the site${inflight ? ", and opens your Chat messages too" : ""}.` }),
    yes, no, said));
}
// (next: a sheet to open straight away, over the page there already rather than rising under it)
async function welcome(m, word, next, code = "back") {
  S.me = m;
  next ||= qrNext();
  // (signed in on the sign-in page, for nothing else: on to the account's page, which greets you, or, for an account
  // being deleted, asks whether to keep it)
  if (AUTH?.here && !next) { stopAutofill(); return location.replace(accountAfterSignIn(code)); }
  S.pulled = Date.now(); stopAutofill(); signalPasskeys(m);
  await anew(() => {
    S.settled = !!next;
    if (m.prefs) theme(m.prefs.appearance);
    render(); scrollTo(0, 0);
    if (next) openSheet(next);
    toast(word || `Welcome back, ${String(m.name).trim().split(/\s+/)[0]}.`, false, word ? 4000 : 2800);
  });
}
// Signed in with a password, no passkey yet, on a device that can make one (Face ID, Touch ID, Windows Hello…): a word
// about one, once a month at most
async function maybeNudge(m) {
  if (!passkeysWork() || m.passkeys?.length) return;
  try { if (Date.now() - Number(localStorage.getItem("acct:nudged") || 0) < 30 * 86400e3) return; } catch (_) {}
  let can = false;
  try { can = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (_) {}
  if (!can) return;
  // (once the page has settled in after signing in, so it doesn't come up as everything else is moving)
  afterRise(() => {
    if (sheetEl.open || !S.me?.signedIn || S.me.passkeys.length) return;
    try { localStorage.setItem("acct:nudged", String(Date.now())); } catch (_) {}
    openSheet(nudgeView);
  }, 1500);
}
function nudgeView() {
  const add = h("button.btn", { type: "button", onclick: async () => {
    try {
      const made = await freshly(() => busy(add, "Waiting for your device…", addPasskey)); patch();
      if (made?.secret) { await swapped(); openSheet(() => keyCopyView(made.id, made.secret, "Passkey added.")); }
      else { closeSheet(); toast("Passkey added."); }
    }
    catch (e) { if (!e.quiet) say(sheetEl.querySelector(".said"), e.message); }
  } }, icon("face", 21, 1.9), "Add a passkey");
  return { title: "Add a passkey", quiet: true, right: h("button.x", { type: "button", "aria-label": "Not now", onclick: closeSheet }, icon("x", 17, 2.6)), body: [
    h("div.nudge", {}, h("div.nudge-art", { "aria-hidden": "true" }, icon("face", 56, 1.5)),
      h("h3", { text: "Sign in faster next time" }),
      h("p", { text: "A passkey signs you in with Face ID, Touch ID or your device’s passcode, in every app on the site. Nothing to type, and nothing for anyone to steal." })),
    add, h("button.btn.quiet", { type: "button", onclick: closeSheet }, "Not now"), h("p.said", { role: "alert" })] };
}
// The password just typed, checked against data breaches (only 5 characters of its hash asked), and how it went kept
// with the account (with its proof), for the check-up (no answer: nothing kept)
async function checkQuietly(pw, proof) {
  try { const n = await leakedCount(pw); if (n === null) return; S.me = await post("password/checked", { proof, leaked: n > 0 }); patch(); } catch (_) {}
}
async function signOut(btn, next) {
  // (from InFlite's menu, whose button's gone with it: your photo up top turning instead, till the page moves on)
  const letGo = btn ? null : photoBusy("Signing out…");
  try { await (btn ? busy(btn, "Signing out…", endSession) : endSession()); }
  catch (e) { letGo?.(); return toast(e.offline ? "Reconnect to finish signing out." : e.message, true); }
  fxKeep(null);                     // (Apple Health's new key, kept on this device: gone with the sign-in)
  // (signed out for something to follow, that's taken it from here: takeRefused)
  if (next && await next()) return;
  // (on the account's page: then on to the sign-in page, signed out already, which says so)
  if (AUTH && !AUTH.here) { duskFall(); return location.assign(`${AUTH.auth}/#signout=account`); }
  S.me = { signedIn: false }; S.left = true;
  duskFall();
  anew(() => { S.settled = false; render(); scrollTo(0, 0); toast("Signed out."); });
}

// ---- small things ----
function field(label, input) { return h("label.field", {}, h("span", { text: label }), input); }
// A password field: an eye, to see what's been typed (struck through while it shows), and a word under it while Caps
// Lock is on, before a password typed in capitals is found to be wrong
function pwField(label, input) {
  const eye = h("button.eye", { type: "button", "aria-label": "Show password", "aria-pressed": "false",
    onpointerdown: (e) => e.preventDefault(),        // (the field keeps the focus, and the keyboard stays up)
    onclick: () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password"; eye.classList.toggle("on", show);
      eye.setAttribute("aria-label", show ? "Hide password" : "Show password"); eye.setAttribute("aria-pressed", String(show));
    } }, icon("eye", 22, 1.9));
  const caps = h("p.caps", { role: "status", hidden: true }, icon("caps", 16, 2), "Caps Lock is on");
  const shown = (on) => {
    if (caps.hidden === !on) return;
    const change = () => { caps.hidden = !on; }, box = !caps.closest("#sheet") && caps.closest(".signin");
    if (box) morph(box, change, false); else change();
    if (on && !still.matches && !document.hidden) caps.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms("--dur-fast"), easing: tok("--ease-out") });
  };
  const sense = (e) => { if (e.getModifierState) shown(e.getModifierState("CapsLock")); };
  input.addEventListener("keydown", sense); input.addEventListener("keyup", sense);
  input.addEventListener("blur", () => shown(false));
  return h("div.pwf", {}, h("label.field", {}, h("span", { text: label }), h("div.pw", {}, input, eye)), caps);
}
// (feedback remains readable during its small movement; in a card on the page the
// card goes to its new size as it's said or cleared; a sheet fits itself)
const feedbackFields = new WeakMap();
let feedbackSerial = 0;
function clearFieldFeedback(el) {
  const held = feedbackFields.get(el);
  if (!held) return;
  const descriptions = (held.input.getAttribute("aria-describedby") || "").split(/\s+/).filter(id => id && id !== el.id);
  if (descriptions.length) held.input.setAttribute("aria-describedby", descriptions.join(" "));
  else held.input.removeAttribute("aria-describedby");
  if (held.invalid === null) held.input.removeAttribute("aria-invalid");
  else held.input.setAttribute("aria-invalid", held.invalid);
  held.input.removeEventListener("input", held.clear);
  feedbackFields.delete(el);
}
function say(el, text, input, bad = !!text, invalidField = false) {
  if (!el) return;
  clearFieldFeedback(el);
  const change = () => { el.setAttribute("role", bad ? "alert" : "status"); el.textContent = text; el.classList.toggle("bad", bad); }, box = text !== el.textContent && !el.closest("#sheet") && el.closest(".signin");
  if (box) morph(box, change, false); else change();
  // Keep the explanation available when the field is revisited. A changed value
  // retires this association without removing any other hint the field already had.
  if (input && text) {
    if (!el.id) {
      let id; do { id = `account-feedback-${++feedbackSerial}`; } while (scope.getElementById(id));
      el.id = id;
    }
    const descriptions = new Set((input.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
    descriptions.add(el.id); input.setAttribute("aria-describedby", [...descriptions].join(" "));
    const clear = () => { clearFieldFeedback(el); say(el, ""); };
    const invalid = input.getAttribute("aria-invalid");
    if (bad && invalidField) input.setAttribute("aria-invalid", "true");
    feedbackFields.set(el, { input, clear, invalid }); input.addEventListener("input", clear, { once: true });
  }
  if (text && bad) shake(el);
  if (input) input.focus();
}
function shake(el) {
  // A method-switch fade can still be running when a fast failure arrives.
  // Its empty feedback line must not keep the newly available error dimmed.
  for (const animation of el.getAnimations()) animation.cancel();
  if (still.matches || document.hidden) return;
  const animation = el.animate([{ transform: "translateX(0)" }, { transform: "translateX(-3px)" },
    { transform: "translateX(2px)" }, { transform: "translateX(-1px)" }, { transform: "translateX(0)" }],
    { duration: 220, easing: tok("--ease-out") });
  animation.id = "account-feedback";
}
// (a button busy: as wide as it was, so what's beside it stays put, and what it says now faded in; the focus back on
// it after, if it had it, as being held loses it)
async function busy(btn, label, fn) {
  const kids = [...btn.childNodes], was = btn.disabled, wasBusy = btn.getAttribute("aria-busy"), wide = btn.style.minWidth, had = scope.activeElement === btn;
  btn.style.minWidth = `${btn.offsetWidth}px`;
  btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.replaceChildren(h("span.spin"), h("span", { text: label }));
  if (!still.matches && !document.hidden) for (const k of btn.children) k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms("--dur-fast"), easing: tok("--ease-out") });
  try { return await fn(); }
  finally {
    btn.disabled = was; btn.replaceChildren(...kids); btn.style.minWidth = wide;
    if (wasBusy === null) btn.removeAttribute("aria-busy"); else btn.setAttribute("aria-busy", wasBusy);
    if (had && btn.isConnected && (!scope.activeElement || scope.activeElement === document.body)) btn.focus({ preventScroll: true });
  }
}
// (your photo up top, busy: a ring turning round it, the photo kept, as busy's words don't fit in it; said to a screen
// reader in its name) → what lets it go, as it was
function photoBusy(label) {
  const me = $(".ahead .ifh-me");
  if (!me) return () => {};
  const was = me.getAttribute("aria-label"), had = scope.activeElement === me, ring = h("span.spin", { "aria-hidden": "true" });
  me.append(ring); me.disabled = true; me.setAttribute("aria-busy", "true"); me.setAttribute("aria-label", label);
  return () => {
    ring.remove(); me.disabled = false; me.removeAttribute("aria-busy"); me.setAttribute("aria-label", was);
    if (had && me.isConnected && (!scope.activeElement || scope.activeElement === document.body)) me.focus({ preventScroll: true });
  };
}
// A switch or a list held while its change is kept (disabled, so it isn't changed again meanwhile): let go by what this
// gives back, once the sheet's been drawn again (if it is), with the focus it had put back, as being held loses it: on
// it, or on the one drawn in its place, found by its id
function hold(input) {
  const had = scope.activeElement === input;
  input.disabled = true;
  return () => {
    input.disabled = false;
    const el = input.isConnected ? input : input.id && scope.getElementById(input.id);
    if (had && el && (!scope.activeElement || scope.activeElement === document.body)) el.focus({ preventScroll: true });
  };
}
// A sign-in's button while it works: drawn in to a circle, turning (what it's doing said to a screen reader); and, once
// it's done (ticked), a tick drawn in it, in green. As it was, if it fails. (No drawing in, with Reduce Motion: the circle.)
async function working(btn, label, fn) {
  const kids = [...btn.childNodes];
  btn.style.width = `${btn.offsetWidth}px`; void btn.offsetWidth;
  btn.disabled = true; btn.classList.add("working"); btn.setAttribute("aria-busy", "true"); btn.setAttribute("aria-label", label);
  btn.replaceChildren(h("span.spin"));
  btn.firstChild.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none" }], { duration: ms("--dur-fast"), easing: tok("--ease-out") });
  try { return await fn(); }
  catch (e) { if (btn.isConnected) unwork(btn, kids); throw e; }
}
function unwork(btn, kids) {
  btn.classList.remove("working", "done"); btn.removeAttribute("aria-busy"); btn.removeAttribute("aria-label");
  btn.replaceChildren(...kids); btn.disabled = false;
  const clear = () => { btn.style.width = ""; };
  if (still.matches) clear(); else { btn.addEventListener("transitionend", clear, { once: true }); setTimeout(clear, ms("--dur-base") + 120); }
}
const pause = (t) => new Promise((r) => setTimeout(r, t));
async function ticked(btn, held = 260) {
  const t = icon("check", 26, 2.8); t.classList.add("tick");
  btn.classList.add("done"); btn.replaceChildren(t);
  if (!still.matches) btn.animate([{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: 460, easing: tok("--ease-spring") });
  await pause(still.matches ? Math.min(160, held) : held);
}
// Dawn over the sky, as you're signed in: in, as the page hands you on; or in and away again (passing), staying here
function dawnBreak(passing, dur = 1100) {
  const d = $(".sky .dawn"); if (!d) return;
  $(".sky").classList.add("lit");
  d.getAnimations().forEach((a) => a.cancel());
  d.animate(passing ? [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }],
    { duration: still.matches ? 400 : passing ? 2600 : dur, easing: tok("--ease-out"), fill: passing ? "none" : "forwards" })
    .finished.then(() => { if (passing) $(".sky").classList.remove("lit"); }).catch(() => {});
}
function duskFall() {
  const d = $(".sky .dusk"); if (!d) return;
  $(".sky").classList.add("dim");
  d.getAnimations().forEach((a) => a.cancel());
  d.animate([{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: still.matches ? 400 : 2400, easing: tok("--ease-out") })
    .finished.then(() => $(".sky").classList.remove("dim")).catch(() => {});
}
// Leaving for the app, signed in: the tick lifts out of the page as the page lets go, to where the app takes over (the
// middle, a third of the way down), turning into you (your photo, or your initial) on the way, as dawn breaks over the
// sky and its drifting lights go, leaving just what the app opens on: the sky, its dawn and you. One movement, with
// nothing held. (With Reduce Motion: there, without the journey.) → you, as you're left there (for the app's picture)
async function leaving(btn, m) {
  dawnBreak(false, 500);
  if (btn?.isConnected && btn.classList.contains("working")) await ticked(btn, 120);
  const r = btn?.isConnected ? btn.getBoundingClientRect() : { left: innerWidth / 2 - 26, top: innerHeight / 2 - 26, width: 52, height: 52 };
  const face = h("span.face", {}, initialOf(m));
  if (m.photoAt) face.append(h("img", { src: `${API}/me/photo?v=${m.photoAt}`, alt: "" }));
  const me = h("div.leave", { "aria-hidden": "true" }, icon("check", 26, 2.8), face);
  const x = r.left + r.width / 2, y = r.top + r.height / 2, tx = innerWidth / 2 - x, ty = innerHeight * 0.3 - y;
  me.style.left = `${x}px`; me.style.top = `${y}px`;
  document.body.append(me);
  if (btn?.isConnected) btn.style.visibility = "hidden";
  const page = $("main"), ease = tok("--ease-out"), glide = tok("--ease-glide");
  for (const a of document.querySelectorAll(".sky .aura")) a.animate([{ opacity: getComputedStyle(a).opacity }, { opacity: 0 }], { duration: still.matches ? 300 : 560, easing: ease, fill: "forwards" });
  if (still.matches) {
    me.style.transform = `translate(${tx}px, ${ty}px) scale(1.5)`; face.style.opacity = "1"; me.firstChild.style.opacity = "0";
    await page.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: ease, fill: "forwards" }).finished.catch(() => {});
    return face;
  }
  page.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.96)" }], { duration: 260, easing: ease, fill: "forwards" });
  const move = me.animate([{ transform: "none" }, { transform: `translate(${tx}px, ${ty}px) scale(1.5)` }], { duration: 300, easing: glide, fill: "forwards" });
  await pause(90);
  me.firstChild.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: ease, fill: "forwards" });
  face.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: tok("--ease-spring"), fill: "forwards" });
  await move.finished.catch(() => {});
  return face;
}
// (staying after all, the app's code not given: the page back as it was before it let go)
function stayed() {
  document.querySelectorAll("body > .leave").forEach((e) => e.remove());
  for (const el of [$("main"), ...document.querySelectorAll(".sky .aura")]) el?.getAnimations().forEach((x) => x.cancel());
}
const initialOf = (m) => [...String(m.name || m.handle || "?").trim()][0]?.toUpperCase() || "?";
// Who's coming, for the app to draw from its very first frame: the initial and, if your photo's here, a small copy of
// it (only ever in the address's #, which goes to no server, and taken out of it at once). So the picture this page
// ends on carries straight on, rather than going and coming back once the app has the sign-in.
function faceHint(m, face) {
  const q = new URLSearchParams({ f: initialOf(m) }), img = face?.querySelector("img");
  try {
    if (img?.complete && img.naturalWidth) {
      const c = document.createElement("canvas"), s = Math.min(img.naturalWidth, img.naturalHeight);
      c.width = c.height = 156;
      c.getContext("2d").drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 156, 156);
      q.set("p", c.toDataURL("image/jpeg", 0.72).split(",")[1].replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
    }
  } catch (_) {}
  return `&${q}`;
}
// What's in a box changed, the box going smoothly from its size to its new one (what's under it moving with it) as
// what's new fades in (fade: all of what's in it); from where it is, if it was already on its way. Just the fade with
// Reduce Motion.
function morph(box, change, fade = true) {
  const run = box.getAnimations().find((a) => a.id === "morph"), from = box.offsetHeight;
  run?.cancel();
  change();
  if (fade && !still.matches && !document.hidden) for (const k of box.children) k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms(still.matches ? "--dur-fast" : "--dur-base"), easing: tok("--ease-out") });
  const to = box.offsetHeight;
  if (still.matches || !box.isConnected || Math.abs(to - from) < 2) return;
  box.style.overflow = "hidden";
  const a = box.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: ms("--dur-base"), easing: tok("--ease-glide") });
  a.id = "morph"; a.onfinish = a.oncancel = () => { box.style.overflow = ""; };
}
let toastT = 0, toastAt = 0;
// (act: { label, fn }, a button on it, Undo, there while it shows: the toast takes taps then, and stays longer)
function toast(text, bad, ms = bad ? 5000 : 2800, act = null) {
  if (!alive()) return;     // (something gone wrong stays long enough to read)
  const top = !!toastEl.showPopover, showing = toastEl.classList.contains("on");
  if (act) ms = Math.max(ms, 8000);
  const btn = act && h("button.toast-act", { type: "button", onclick: () => { clearTimeout(toastT); toastEl.classList.remove("on"); act.fn(); } }, act.label);
  toastEl.replaceChildren(bad ? icon("x", 18, 2.4) : icon("check", 18, 2.4), h("span", { text }), btn || "");
  toastEl.classList.toggle("acts", !!act);
  toastEl.classList.toggle("bad", !!bad);
  // (a new word over one still showing fades in, rather than taking its place in a frame)
  if (showing) for (const k of toastEl.children) k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: tok("--ease-out") });
  // (clear of the way back to the app at the top of the page, where there's one in sight)
  const back = $("main .ifh .backapp")?.getBoundingClientRect();
  if (back && back.bottom > 0 && back.top < 120) toastEl.style.setProperty("--below", `${Math.round(back.bottom + 8)}px`); else toastEl.style.removeProperty("--below");
  // (above an open sheet too: the top layer)
  // (over an open sheet, inside it: a modal sheet leaves everything outside it inert, so a toast outside would be seen
  // but its Undo couldn't be tapped, nor its words heard; back outside once there's no sheet)
  toastHome();
  if (top && !toastEl.matches(":popover-open")) { toastEl.showPopover(); void toastEl.offsetWidth; }
  toastEl.classList.add("on"); toastAt = Date.now();
  // (a sheet that's up is modal, so the toast, outside it, is seen but never read out: said in the sheet as well, on the
  // next frame, so the same words again are said again)
  const at = toastAt, heard = sheetEl.open && !sheetEl.contains(toastEl) && !sheetEl.classList.contains("closing") && $("#sheet-say", sheetEl);
  if (heard) { heard.textContent = ""; requestAnimationFrame(() => { heard.textContent = text; }); }
  // (a sheet on its way out is still modal, so the toast is too: said again once it's gone, the same words put back)
  else if (sheetEl.classList.contains("closing")) Sheet.closed?.then(() => {
    const s = toastAt === at && toastEl.classList.contains("on") && toastEl.querySelector("span");
    if (s) s.replaceWith(h("span", { text: s.textContent }));
  });
  clearTimeout(toastT);
  toastT = setTimeout(() => { toastEl.classList.remove("on"); $("#sheet-say", sheetEl)?.replaceChildren(); toastT = setTimeout(() => top && toastEl.matches(":popover-open") && toastEl.hidePopover(), 600); }, ms);
}
// (where the toast lives: in the open sheet, else the page; moved shut and shown again, as a popover moved is shut)
function toastHome() {
  const home = sheetEl.open && !sheetEl.classList.contains("closing") ? sheetEl : (host?.root || document.body);
  if (toastEl.parentNode === home) return;
  const open = !!toastEl.matches?.(":popover-open");
  if (open) toastEl.hidePopover();
  home.append(toastEl);
  if (open && toastEl.classList.contains("on")) toastEl.showPopover();
}
// (a sheet opened since: the word put back above it, dropping in again if it had only just started to)
function toastOnTop() {
  if (!toastEl.matches?.(":popover-open") || !toastEl.classList.contains("on")) return;
  toastHome();
  toastEl.hidePopover(); toastEl.showPopover();
  if (Date.now() - toastAt > 400) return;
  toastEl.style.transition = "none"; toastEl.classList.remove("on"); void toastEl.offsetWidth;
  toastEl.style.transition = ""; toastEl.classList.add("on");
}
if (toastEl.showPopover) toastEl.popover = "manual";
// a button that asks once more before it acts ("Remove" → "Remove?"), going back after a moment
function twice(label, sure, act, spec = "button.mini") {
  let t = 0;
  // (its colour eases over, and its width to the new word's, rather than both changing in a frame)
  const word = (text, on) => {
    const w = b.offsetWidth; b.classList.toggle("sure", on); b.textContent = text;
    if (!still.matches && b.offsetWidth !== w) b.animate([{ width: `${w}px` }, { width: `${b.offsetWidth}px` }], { duration: ms("--dur-fast"), easing: tok("--ease-out") });
  };
  const b = h(spec, { type: "button", onclick: () => {
    if (!b.classList.contains("sure")) { word(sure, true); clearTimeout(t); t = setTimeout(() => word(label, false), 3500); return; }
    clearTimeout(t); act(b);
  } }, label);
  return b;
}
// A row that slides left to show what it does (sign out, remove), as a list does on a phone; the button's there
// for a keyboard too. One open at a time: another touched, or the sheet scrolled, and it shuts (slid).
let slid = null;
sheetEl.addEventListener("scroll", () => slid?.(), true);
function swipeable(row, label, act) {
  const btn = h("button.swipe-act", { type: "button", tabindex: "-1", onclick: (e) => act(e.currentTarget) }, label);
  const box = h("div.swipe", {}, btn, row), W = 92;
  let down = false, x0 = 0, y0 = 0, dx = 0, open = false, way = null;
  const slide = (x, held) => { box.classList.toggle("dragging", held); box.style.setProperty("--dx", `${x}px`); };
  const shut = () => { open = false; slide(0, false); box.classList.remove("open"); if (slid === shut) slid = null; };
  row.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") return; if (slid !== shut) slid?.(); down = true; x0 = e.clientX; y0 = e.clientY; way = null; });
  row.addEventListener("pointermove", (e) => {
    if (!down) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    // (sideways or not, decided by the first few pixels: up and down scrolls the sheet as ever)
    if (!way && Math.abs(mx) + Math.abs(my) > 8) way = Math.abs(mx) > Math.abs(my) ? "x" : "y";
    if (way !== "x") return;
    dx = Math.max(-W * 1.6, Math.min(0, (open ? -W : 0) + mx)); slide(dx, true);
  });
  const up = () => {
    if (down && way === "x") { open = dx < -W / 2; slide(open ? -W : 0, false); box.classList.toggle("open", open); if (open) slid = shut; else if (slid === shut) slid = null; }
    down = false; way = null;
  };
  row.addEventListener("pointerup", up); row.addEventListener("pointercancel", up);
  // (a tap on a row that's open closes it, rather than doing what the row does)
  row.addEventListener("click", (e) => { if (open) { e.preventDefault(); e.stopImmediatePropagation(); shut(); } }, true);
  return box;
}
// (a row going: signed out, removed)
const leave = (el) => fold(el);

// ---- sheets: one dialog, each view drawn into it; the page steps back while it's up ----
// Each sheet, and each one gone on to inside it, is a step in the browser's history too, so the phone's back swipe (or
// a computer's Back) closes it, or goes back a step in it, rather than leaving the page. (Sheet.hist: the steps added.)
const Sheet = { stack: [], cancel: null, ask: null, from: null, hist: 0 };
let histSkip = 0;
function histPush() { if (host) return; try { history.pushState({ sheet: Sheet.hist + 1 }, ""); Sheet.hist++; } catch (_) {} }
function histDrop(n) { n = Math.min(n, Sheet.hist); if (n > 0) { Sheet.hist -= n; histSkip++; history.go(-n); } }
if (!host) addEventListener("popstate", () => {
  if (histSkip) { histSkip--; return; }                 // (ours, from a sheet closed here)
  if (!sheetEl.open || !Sheet.hist) return;
  Sheet.hist--; stepBack();
});
let shellSheet;
function openSheet(view) {
  if (!alive()) return;
  if (sheetEl.classList.contains("closing")) Sheet.shut?.();      // (opened again as one goes: that one's gone at once)
  // (one opened over another: on to it, as from one sheet to the next)
  if (sheetEl.open) {
    Sheet.ask?.no(); Sheet.stack = [view]; draw("push");
    const pk = partOf(view), n = Sheet.hist - 1;
    if (n > 0 && pk) addEventListener("popstate", () => partAddress(pk), { once: true });
    histDrop(n);
    if (n <= 0) partAddress(pk);
    if (pk) navOn(navFor(pk));
    return;
  }
  Sheet.stack = [view]; draw();
  // (the sheet itself takes the focus, not a field in it, so a phone's keyboard doesn't jump up before you ask for it,
  // nor a button, with a ring round it; the row it was opened from has it back when it closes)
  Sheet.from = scope.activeElement?.closest?.("[data-k]")?.dataset.k || null; Sheet.at = performance.now();
  $("#page").style.setProperty("--sy", `${scrollY}px`);       // (the page steps back where it's scrolled to)
  // (on a computer: beside the list of the account's parts, in place of the page's right-hand column, the page still
  // there and in reach; elsewhere over the page, which steps back)
  if (host) {
    Sheet.closed = new Promise(resolve => {
      shellSheet = host.sheets.openEl(sheetEl, {onClose() {
        releaseSheetView();
        const cancel = Sheet.cancel;
        Sheet.stack = []; Sheet.cancel = Sheet.ask = null;
        shellSheet = null; sheetEl.replaceChildren(); cancel?.(); resolve();
        if (alive()) main.querySelector(`[data-k="${CSS.escape(Sheet.from || "")}"]`)?.focus({preventScroll:true});
      }});
    });
  }
  else if (pane()) { paneAt(); sheetEl.classList.add("pane"); sheetEl.show(); navOn(Sheet.from && document.querySelector(`.acct-nav [data-nav="${CSS.escape(Sheet.from)}"]`) ? Sheet.from : null); }
  else { sheetEl.classList.remove("pane"); sheetEl.showModal(); document.body.classList.add("sheet-up"); }
  sheetEl.focus({ preventScroll: true }); histPush();
  const pk = partOf(view);
  if (pk) { partAddress(pk); if (pane()) navOn(navFor(pk)); }
  toastOnTop();
}
// (the list's item for a part: Admin's pages by their own key, the rest by their row's name)
const NAV_OF = { security: "Sign-in and Security", data: "Your Data", appearance: "Appearance", units: "Units", notify: "Notifications", emails: "Notifications", admin: "Admin" };
const navFor = (pk) => (pk.startsWith("admin/") ? pk : NAV_OF[pk] ?? navK);
// (the pane over the right-hand column, wherever that is on the page: where it starts, how wide it is, below the header)
function paneAt() {
  const b = $(".col-b", main)?.getBoundingClientRect();
  if (!b) return;
  const top = Math.max(16, ($(".ifh", main)?.getBoundingClientRect().bottom ?? 0) + 8);
  sheetEl.style.setProperty("--pl", `${Math.round(b.left)}px`);
  sheetEl.style.setProperty("--pw", `${Math.round(b.width)}px`);
  sheetEl.style.setProperty("--pt", `${Math.round(Math.min(top, 140))}px`);
}
if (!host) addEventListener("resize", () => { if (sheetEl.open && sheetEl.classList.contains("pane")) paneAt(); });
// (the window made narrower or wider past where the panes start, with a sheet up: drawn again the other way, as it is)
if (!host) PANE_MQ.addEventListener?.("change", () => {
  if (S.me?.signedIn) patch();      // (At a glance, only on a computer)
  if (!sheetEl.open || sheetEl.classList.contains("closing")) return;
  sheetEl.close();
  if (pane()) { document.body.classList.remove("sheet-up"); paneAt(); sheetEl.classList.add("pane"); sheetEl.show(); }
  else { sheetEl.classList.remove("pane"); sheetEl.showModal(); document.body.classList.add("sheet-up"); navOn(""); }
});
// (on a computer: "/" searches every setting; ↑ and ↓ move through the list, when you're not typing or in a part)
if (!host) addEventListener("keydown", (e) => {
  if (!pane() || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  const t = scope.activeElement, typing = t?.closest?.("input, textarea, select, [contenteditable]");
  if (e.key === "/" && !typing) { const q = document.querySelector(".acct-nav .nav-q"); if (q) { e.preventDefault(); q.focus(); } return; }
  if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !typing && !(sheetEl.contains(t) && t !== sheetEl)) {
    const items = [...document.querySelectorAll(".acct-nav .nav-it:not(.nav-hit)")].filter((b) => b.getClientRects().length);
    if (!items.length) return;
    const i = items.findIndex((b) => b.hasAttribute("aria-current")), j = Math.min(items.length - 1, Math.max(0, (i < 0 ? 0 : i) + (e.key === "ArrowDown" ? 1 : -1)));
    if (j === i) return;
    e.preventDefault(); items[j].click(); items[j].focus({ preventScroll: true });
  }
});
// (Escape closes the pane, as it closes a sheet: a pane isn't modal, so the dialog doesn't hear it itself)
if (!host) addEventListener("keydown", (e) => { if (e.key === "Escape" && sheetEl.open && sheetEl.classList.contains("pane") && !e.defaultPrevented) { e.preventDefault(); closeSheet(); } });
sheetEl.tabIndex = -1;
function pushSheet(view) { Sheet.ask?.no(); Sheet.stack.push(view); draw("push"); histPush(); }
function popSheet() { if (Sheet.hist > 1) histDrop(1); stepBack(); }
function stepBack() { Sheet.ask?.no(); Sheet.stack.pop(); if (Sheet.stack.length) draw("back"); else closeSheet(); }
const redraw = () => sheetEl.open && Sheet.stack.length && !sheetEl.classList.contains("closing") && draw("same");
// The view on top, drawn into the sheet. mode: "push" (on to it) or "back" (back to it), the one that was there sliding
// away under it as it comes in from the side it's coming from; "same", the view that's there drawn again with what's
// new, in place (where it was scrolled to, and what had the focus, kept, and its coming in carrying on); or none, a
// sheet just opened. (What a view's drawn for, so it can tell: Sheet.mode, and Sheet.waited, after a spinner.) The
// sheet fits its new height by itself: below.
// Drop sensitive view state before the outgoing DOM is retained for a slide animation.
function releaseSheetView() {
  Sheet.privateView?.clear();
  Sheet.privateView = null;
}
function draw(mode) {
  if (mode !== "same") releaseSheetView();
  const body0 = $(".sheet-body:not(.going)", sheetEl), head0 = $(".sheet-head:not(.going)", sheetEl);
  Sheet.mode = mode; Sheet.waited = !!body0?.querySelector(".adm-wait, [aria-busy='true']");
  const v = Sheet.stack.at(-1)(), deep = Sheet.stack.length > 1;
  Sheet.privateView = v.privateView;
  const left = v.left || (deep || host?.action ? h("button.link.back", { type: "button", onclick: () => (v.onBack || popSheet)() }, h("span.vh", { text: "Back" }), icon("back", 22, 2.4)) : null);
  const right = v.right || h("button.x", { type: "button", "aria-label": "Close", onclick: closeSheet }, icon("x", 17, 2.6));
  if (mode === "same" && body0 && head0) return again(v, left, right, body0, head0);
  const head = h("div.sheet-head", {}, h("div.l", {}, left), h(v.quiet ? "h2.vh" : "h2", { id: "sheet-title", text: v.title, tabindex: "-1" }), h("div.r", {}, right));
  const body = h(host ? "div.sheet-body.ifs-body" : "div.sheet-body", {}, ...v.body);
  // (still waiting for what it shows: as tall as the one before meanwhile, so the sheet fits just once, to what comes)
  if (body0 && body.querySelector(".adm-wait, [aria-busy='true']")) body.style.minHeight = `${body0.offsetHeight}px`;
  body.classList.add("arriving"); setTimeout(() => body.classList.remove("arriving"), 250);
  const swap = (mode === "push" || mode === "back") && body0 && head0;
  // (with somewhere in it for a toast to be read out: toast())
  if (!swap) {
    const kept = toastEl.parentNode === sheetEl;
    sheetEl.replaceChildren(h("div.grab", { "aria-hidden": "true" }), head, body, h("p.vh", { id: "sheet-say", role: "status" }));
    // (a toast that was in it kept there, showing again if it was)
    if (kept) { sheetEl.append(toastEl); if (toastEl.classList.contains("on") && toastEl.showPopover && !toastEl.matches(":popover-open")) toastEl.showPopover(); }
  }
  else if (still.matches) { head.classList.add("swap"); body.classList.add("swap"); head0.replaceWith(head); body0.replaceWith(body); }
  else {
    const going = [head0, body0].map((el) => ({ el, y: el.offsetTop, h: el.offsetHeight, cs: getComputedStyle(el) })).map((g) => ({ ...g, o: g.cs.opacity, tf: g.cs.transform }));
    head.classList.add("swap", mode); body.classList.add("swap", mode);
    head0.before(head); body0.before(body);
    for (const { el, y, h: ht, o, tf } of going) {
      // (the one before, kept a moment where it was, sliding away from however far it had come in)
      for (const [k, x] of [["--y", `${y}px`], ["--h", `${ht}px`], ["--o", o], ["--tf", tf]]) el.style.setProperty(k, x);
      el.querySelector("#sheet-title")?.removeAttribute("id");
      el.classList.remove("swap", "push", "back"); el.classList.add("going", mode); el.inert = true; el.setAttribute("aria-hidden","true");
      el.addEventListener("animationend", (e) => { if (e.target === el) el.remove(); });
      setTimeout(() => el.remove(), 600);
    }
  }
  // (on to another sheet, or back: the new one's title has the focus, so it's read out, and you're not left nowhere)
  if (swap) $("#sheet-title", sheetEl)?.focus({ preventScroll: true });
}
// The view drawn again in place: its title, its buttons (each drawn afresh, for what they do now) and what's in it, in
// the same sheet; where it was scrolled to and what had the focus kept; what's come in place of a spinner faded in, and
// anything new in a list growing in where it goes
function again(v, left, right, body, head) {
  const active = sheetEl.contains(scope.activeElement) ? scope.activeElement : null, key = keyOf(active), top = body.scrollTop;
  const sel = active?.selectionStart != null ? [active.selectionStart, active.selectionEnd] : null;
  const had = new Set([...body.querySelectorAll("[data-id]")].map((x) => x.dataset.id));
  const t = $("#sheet-title", head); t.textContent = v.title; t.classList.toggle("vh", !!v.quiet);
  $(".l", head).replaceChildren(...[left].filter(Boolean)); $(".r", head).replaceChildren(right);
  body.replaceChildren(...v.body.flat(Infinity).filter((x) => x != null && x !== false && x !== ""));
  if (Sheet.ask) { body.classList.add("asking"); askAt(body); }
  body.style.minHeight = "";
  body.scrollTop = top;
  if (key && !sheetEl.contains(scope.activeElement)) refocus(sheetEl, key, sel);
  if (Sheet.waited) for (const k of body.children) k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: tok("--ease-out") });
  else for (const el of body.querySelectorAll("[data-id]")) if (!had.has(el.dataset.id)) grow(el);
}
// something new in a list: it opens up room for itself as it fades in (just fades, with Reduce Motion)
function grow(el) {
  if (still.matches) return el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms("--dur-fast") });
  const cs = getComputedStyle(el), full = { height: `${el.offsetHeight}px`, minHeight: least(cs), paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, opacity: 1 };
  el.style.overflow = "hidden";
  el.animate([{ height: "0px", minHeight: "0px", paddingTop: "0px", paddingBottom: "0px", opacity: 0 }, full], { duration: ms("--dur-base"), easing: tok("--ease-glide") })
    .finished.then(() => { el.style.overflow = ""; }, () => {});
}
// (once the sheet's done swapping, if it is, so one swap doesn't break into the next)
const swapped = () => Promise.all(($(".sheet-body:not(.going)", sheetEl)?.getAnimations() || []).map((a) => a.finished.catch(() => {})));
// (done once it's gone: Sheet.closed, for what waits on that)
function closeSheet() {
  releaseSheetView();
  if (shellSheet) { shellSheet.close(); return Sheet.closed; }
  if (!sheetEl.open) return Promise.resolve();
  if (sheetEl.classList.contains("closing")) return Sheet.closed;
  queueMicrotask(toastHome);     // (a toast in it, out to the page as it goes)
  const cancel = Sheet.cancel, from = Sheet.from; Sheet.cancel = null; Sheet.from = null;
  histDrop(Sheet.hist);
  // (going from wherever it is, still on its way up or where a finger let it go, the dim from as dark as it had got)
  const cs = getComputedStyle(sheetEl);
  let dim = 1; try { dim = parseFloat(getComputedStyle(sheetEl, "::backdrop").opacity); } catch (_) {}
  sheetEl.style.setProperty("--from-tf", cs.transform); sheetEl.style.setProperty("--from-o", cs.opacity); sheetEl.style.setProperty("--dim-o", Number.isFinite(dim) ? dim : 1);
  document.body.classList.remove("sheet-up");
  let gone;
  Sheet.closed = new Promise((ok) => { gone = ok; });
  const done = () => {
    clearTimeout(t); sheetEl.removeEventListener("animationend", end); Sheet.shut = null;
    sheetEl.classList.remove("closing");
    for (const p of ["--from-tf", "--from-o", "--dim-o", "transform", "opacity"]) sheetEl.style.removeProperty(p);
    sheetEl.close(); sheetEl.replaceChildren(); sheetEl.classList.remove("pane"); Sheet.stack = []; Sheet.ck = null; cancel?.(); navOn("");
    // (the page may have been drawn again meanwhile: the row it was opened from, found again by what it says)
    const back = from && [...main.querySelectorAll("[data-k]")].find((el) => el.dataset.k === from);
    if (back && (scope.activeElement === document.body || !scope.activeElement)) back.focus({ preventScroll: true });
    gone();
  };
  const end = (e) => { if (e.target === sheetEl && !e.pseudoElement) done(); };
  // (in case it never says it's ended: no longer than it takes, or a quick fade with Reduce Motion)
  const t = setTimeout(done, still.matches ? 300 : 700);
  Sheet.shut = done;
  sheetEl.classList.add("closing");
  sheetEl.addEventListener("animationend", end);
  return Sheet.closed;
}
sheetEl.addEventListener("cancel", (e) => { e.preventDefault(); closeSheet(); });
// A tap on the dim closes it: only one that began there (a press on its title, carried off it, isn't one), and not the
// second tap of a double tap that opened it
{
  let downOut = false;
  const outside = (e) => { const b = sheetEl.getBoundingClientRect(); return e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom; };
  sheetEl.addEventListener("pointerdown", (e) => { downOut = e.target === sheetEl && outside(e); }, true);
  sheetEl.addEventListener("click", (e) => {
    if (e.target !== sheetEl || !downOut || !outside(e) || performance.now() - (Sheet.at || 0) < 450) return;
    closeSheet();
  });
}
// the page behind holds still while it's up: a finger (or a wheel) on the dim, or on what in the sheet doesn't scroll,
// moves nothing (done here, not by stopping the page scrolling, which has iOS Safari put the sheet in the wrong place)
{
  let free = false;
  sheetEl.addEventListener("touchstart", (e) => { free = e.touches.length > 1 || scrollsIn(e.target, sheetEl); }, { passive: true });
  sheetEl.addEventListener("touchmove", (e) => { if (!free && e.cancelable) e.preventDefault(); }, { passive: false });
  sheetEl.addEventListener("wheel", (e) => { if (!sheetEl.classList.contains("pane") && !scrollsIn(e.target, sheetEl) && e.cancelable) e.preventDefault(); }, { passive: false });
}
// (whether what's under a finger, inside a sheet, would scroll: a list longer than it is, a row wider; or a field,
// which has its own)
function scrollsIn(el, top) {
  if (el.closest?.("input, select, textarea, [contenteditable]")) return true;
  for (; el && el !== top; el = el.parentElement) {
    const y = el.scrollHeight > el.clientHeight + 1, x = el.scrollWidth > el.clientWidth + 1;
    if (!y && !x) continue;
    const s = getComputedStyle(el);
    if ((y && /auto|scroll/.test(s.overflowY)) || (x && /auto|scroll/.test(s.overflowX))) return true;
  }
  return false;
}
// swiping it down, by its top (caught still on its way up, it's held there, where it is, not sent back to start again)
{
  let y0 = null, dy = 0, t0 = 0, at = "";
  sheetEl.addEventListener("pointerdown", (e) => {
    if (!e.target.closest(".grab, .sheet-head") || e.target.closest("button, input, a") || sheetEl.classList.contains("pane")) return;
    const rising = sheetEl.getAnimations().find((a) => a.animationName === "sheet-in");
    at = "";
    if (rising) { const cs = getComputedStyle(sheetEl); at = cs.transform === "none" ? "" : cs.transform; sheetEl.style.opacity = cs.opacity; rising.cancel(); sheetEl.style.transform = at; }
    y0 = e.clientY; t0 = e.timeStamp; dy = 0;
    sheetEl.setPointerCapture(e.pointerId); sheetEl.classList.add("dragging");
  });
  sheetEl.addEventListener("pointermove", (e) => {
    if (y0 == null) return;
    const d = e.clientY - y0; dy = d > 0 ? d : d / 6;
    sheetEl.style.transform = `translateY(${dy}px) ${at}`;
  });
  const up = (e) => {
    if (y0 == null) return;
    y0 = null; sheetEl.classList.remove("dragging");
    const fast = dy / Math.max(1, e.timeStamp - t0) > 0.55;
    // (let go far enough, or flicked: it goes from there; else back up into place from there)
    if (dy > 110 || (fast && dy > 30)) return closeSheet();
    const from = getComputedStyle(sheetEl), tf = from.transform, o = from.opacity;
    sheetEl.style.transform = ""; sheetEl.style.opacity = "";
    if (tf !== "none" || o !== "1") sheetEl.animate([{ transform: tf, opacity: o }, { transform: "none", opacity: 1 }], { duration: ms("--dur-release"), easing: tok("--ease-glide") });
  };
  sheetEl.addEventListener("pointerup", up);
  sheetEl.addEventListener("pointercancel", up);
}
// A sheet fits what's in it as that changes (on to another view, back, something arriving or changing in it), going
// smoothly from the height it's at, even partway to another, to its new one; in a frame with Reduce Motion. (Its
// height, as layout, for that moment: cheap enough on the one sheet. What's in it doesn't scroll meanwhile.)
{
  let shown = 0;
  const sizeObserver = new ResizeObserver(([e]) => { shown = e.borderBoxSize?.[0]?.blockSize ?? sheetEl.offsetHeight; });
  sizeObserver.observe(sheetEl);
  host?.signal.addEventListener("abort", () => sizeObserver.disconnect(), {once:true});
  const fit = (start, more = 1) => {
    if (!sheetEl.open || !shown || sheetEl.matches(".closing, .dragging")) return;
    const run = sheetEl.getAnimations().find((a) => a.id === "fit"), from = start ?? (run ? sheetEl.offsetHeight : shown);
    run?.cancel();
    const to = sheetEl.offsetHeight;
    if (still.matches || Math.abs(to - from) < 2) return;
    const body = $(".sheet-body:not(.going)", sheetEl);
    if (body) body.style.overflowY = "hidden";
    const a = sheetEl.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: ms("--dur-base"), easing: tok("--ease-glide") });
    a.id = "fit";
    a.oncancel = () => { if (body) body.style.overflowY = ""; };
    // (and on from there, once, should what's in it have changed size meanwhile without anything new in it)
    a.onfinish = () => { if (body) body.style.overflowY = ""; if (more) fit(to, 0); };
  };
  // (not its class, nor style, which change as it fits)
  new MutationObserver(() => fit()).observe(sheetEl, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
}

// ---- showing it's you: for what needs it, asked when it's needed, then on with what you were doing ----
// (here: in the sheet you're in, a card under what you were doing, not a sheet of its own: Admin's changes; the button
// that asked, so the card goes just after what it's in, not at the foot of a long sheet)
async function freshly(act, here) {
  try { return await act(); }
  catch (e) { if (e.status !== 403 || e.field !== "reauth") throw e; }
  await new Promise((ok, no) => {
    const quiet = () => no(Object.assign(new Error(""), { quiet: true }));
    if (here && sheetEl.open) {
      const done = (yes) => {
        const card = Sheet.ask?.card, b = card?.parentElement;
        Sheet.cancel = null; Sheet.ask = null;
        // (the card goes, and what was held back behind it comes back)
        if (b) { b.classList.remove("asking"); for (const k of b.children) if (k !== card) k.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 250, easing: tok("--ease-out") }); }
        if (card) { card.inert = true; card.animate(still.matches ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(6px) scale(0.98)" }],
          { duration: 150, easing: tok("--ease-in"), fill: "forwards" }).finished.then(() => card.remove(), () => card.remove()); }
        (yes ? ok : quiet)();
      };
      const b = $(".sheet-body:not(.going)", sheetEl);
      let at = here instanceof Element ? here : null;
      while (at && at.parentElement !== b) at = at.parentElement;
      Sheet.ask = { card: confirmCard(() => done(true), () => done(false)), no: () => done(false), at: at ? [...b.children].indexOf(at) : -1 };
      Sheet.cancel = Sheet.ask.no;
      b.classList.add("asking"); askAt(b);
      // (lifted in once, here, so it isn't lifted in again each time the sheet's drawn anew under it)
      Sheet.ask.card.animate(still.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 400, easing: tok("--ease-out") });
      Sheet.ask.card.scrollIntoView({ block: "nearest", behavior: still.matches ? "auto" : "smooth" });
      return;
    }
    Sheet.cancel = quiet;
    pushSheet(() => confirmView(() => { Sheet.cancel = null; Sheet.stack.pop(); draw("back"); ok(); }, () => { Sheet.cancel = null; Sheet.stack.pop(); draw("back"); quiet(); }));
  });
  return act();
}
// (the card asking it's you, in the sheet: just after what asked for it, where that is in it)
function askAt(b) {
  const after = Sheet.ask.at >= 0 && b.children[Sheet.ask.at];
  if (after && after !== Sheet.ask.card) after.after(Sheet.ask.card); else b.append(Sheet.ask.card);
}
// the ways to show it's you: a passkey, or your password (ok once it's done)
function confirmWays(ok, { checkBreaches = true } = {}) {
  const m = S.me, said = h("p.said", { role: "alert" }), pk = passkeysWork() && m.passkeys.length > 0;
  const pw = h("input", { type: "password", autocomplete: "current-password", name: "password" });
  const go = h("button.btn" + (pk ? ".quiet" : ""), { type: "submit" }, "Continue");
  const key = pk && h("button.btn", { type: "button", onclick: async (e) => {
    say(said, "");
    try {
      await busy(e.currentTarget, "Waiting for your passkey…", async () => {
        const o = await post("signin/options", rpAsk());
        let a;
        try { a = await passkeyAsk({ publicKey: { challenge: fromB64url(o.challenge), rpId: o.rpId, userVerification: "required", timeout: 120000,
          allowCredentials: ofRp(m.passkeys, o.rpId) } }); }
        catch (_) { throw new Error("No passkey was used."); }
        usedRp(o.rpId);
        await post("reauth", { challenge: o.challenge, id: a.id, clientDataJSON: b64url(a.response.clientDataJSON),
          authenticatorData: b64url(a.response.authenticatorData), signature: b64url(a.response.signature) });
      });
      ok();
    } catch (err) { say(said, err.message); }
  } }, icon("face", 21, 1.9), "Use a passkey");
  const form = h("form.form", { onsubmit: async (e) => {
    e.preventDefault(); say(said, "");
    if (!pw.value) return say(said, "Enter your password.", pw, true, true);
    try {
      let proof;
      await busy(go, "Checking…", async () => { ({ proof } = await E2E.fromPassword(pw.value, m.salt)); return post("reauth", { proof }); });
      ok(); if (checkBreaches) checkQuietly(pw.value, proof);
    }
    catch (err) { say(said, err.message, pw); }
  } }, h("input.vh", { type: "email", autocomplete: "username", value: m.email || "", tabindex: "-1", "aria-hidden": "true", readonly: true }), pwField("Password", pw), go);
  return { pk, key, form, pw, said };
}
function securityConfirmView(){
  const owner=S.me?.id,back=()=>settingsWindow.location.assign(embeddedAccount ? "/#settings=module" : "/#you=security");
  // This dedicated confirmation redirects. Keep optional breach checks on Account, not after leaving it.
  return confirmView(()=>{if(S.me?.id!==owner)return;S.me.fresh=true;back()},back,{checkBreaches:false});
}
function confirmView(ok, back, options) {
  const w = confirmWays(ok, options);
  return { title: "Confirm it’s you", onBack: back, body: [
    h("p", { text: "This needs you to show it’s you again, with a passkey or your password." }),
    w.key, w.pk && h("div.or", { text: "or your password" }), w.form, w.said] };
}
// the same in place: the passkey first, the password if you'd rather
function confirmCard(ok, no) {
  const w = confirmWays(ok);
  w.form.hidden = !!w.pk;
  return h("div.confirm-card", { role: "group", "aria-label": "Confirm it’s you" },
    h("span.face", {}, icon("face", 40, 1.6)), h("b", { text: "Confirm it’s you" }),
    h("span", { text: w.pk ? "A quick check with your passkey first." : "Your password first." }),
    w.key, w.form,
    w.pk && h("button.link", { type: "button", onclick: (e) => { w.form.hidden = false; e.currentTarget.remove(); w.pw.focus(); } }, "Use your password instead"),
    h("button.link", { type: "button", onclick: no }, "Not now"),
    w.said);
}

// ---- your profile ----
function profileView() {
  const m = S.me, said = h("p.said", { role: "alert" });
  const name = h("input", { type: "text", value: m.name, autocomplete: "name", maxlength: "50", enterkeyhint: "done" });
  const handle = h("input", { type: "text", value: m.handle, autocomplete: "off", autocapitalize: "none", spellcheck: "false", maxlength: "20", enterkeyhint: "done" });
  const done = h("button.link.done", { type: "button", onclick: save }, "Done");
  async function save() {
    const changes = {};
    if (name.value.trim() !== m.name) changes.name = name.value.trim();
    if (handle.value.trim().replace(/^@/, "").toLowerCase() !== m.handle) changes.handle = handle.value.trim().replace(/^@/, "").toLowerCase();
    if (!Object.keys(changes).length) return justEditing() ? backToApp() : closeSheet();
    try {
      S.me = await busy(done, "Saving…", () => call("me/profile", { method: "PATCH", body: changes }));
      closeSheet(); render(); toast(changes.handle ? `You’re @${S.me.handle} now.` : "Profile saved.");
      if (changes.name) signalPasskeys(S.me);
      if (justEditing()) setTimeout(backToApp, 1100);         // (back to Chat, where it shows already)
    } catch (e) { say(said, e.message, e.field === "handle" ? handle : name); }
  }
  for (const i of [name, handle]) i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); save(); } });
  return { title: "Edit profile",
    left: h("button.link", { type: "button", onclick: () => (justEditing() ? backToApp() : closeSheet()) }, "Cancel"), right: done,
    body: [
      h("div.form", {}, field("Name", name), field("Handle", h("div.at", {}, "@", handle)),
        field("Email", h("input", { type: "email", value: m.email || "", readonly: true, tabindex: "-1" }))),
      said] };
}
// A picture, read (a file, or the poster fetched again)
async function readImage(file) {
  try { return await createImageBitmap(file); }
  catch (_) {
    const url = URL.createObjectURL(file);
    try { return await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); }
    catch (_) { throw new Error("That picture couldn’t be read. Try another one."); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
}
// as a JPEG (which leaves out anything else in the file, such as where it was taken)
async function jpeg(c, q) {
  const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", q));
  if (!b) throw new Error("That picture couldn’t be read. Try another one.");
  return b;
}
// the profile photo: the square of it around the point that shows (f, in percent, as the poster places it), at most
// 512 pixels across
async function asAvatar(img, f) {
  const w = img.width, ht = img.height, side = Math.min(w, ht), size = Math.min(512, side), c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d").drawImage(img, ((w - side) * f[0]) / 100, ((ht - side) * f[1]) / 100, side, side, 0, 0, size, size);
  return jpeg(c, 0.85);
}
// the card's poster: the whole picture, at most 1600 pixels on its longer side (and under 2 MB)
async function asPoster(img) {
  const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const b = await jpeg(c, 0.84);
  return b.size < 1.9e6 ? b : jpeg(c, 0.7);
}

// ---- your password ----
// Has this password turned up in a data breach? Only the first 5 characters of its SHA-1 are asked (k-anonymity), and
// the answers checked here. No answer (Pwned Passwords not reached, or too many asks from here): null, and nothing's
// said or kept. An answer's kept for the visit (LEAKS, by the hash), so one password's asked about once, not again as
// it's sent and again as it's kept with the account; an ask on its way is shared.
const LEAKS = new Map();
async function leakedCount(pw) {
  let hx;
  try { hx = [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(pw)))].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase(); }
  catch (_) { return null; }
  if (!LEAKS.has(hx)) {
    const p = (async () => {
      const r = await fetch(`${API}/pwned?p=${hx.slice(0, 5)}`, { cache: "no-store" });
      const text = r.ok ? await r.text() : "";
      if (!text) throw new Error("no answer");      // (a real one, padded, is never empty: the server's empty 200 is none)
      for (const line of text.split("\n")) { const [suf, n] = line.trim().split(":"); if (suf === hx.slice(5)) return Number(n) || 0; }
      return 0;
    })();
    LEAKS.set(hx, p); p.catch(() => LEAKS.delete(hx));
  }
  return LEAKS.get(hx).catch(() => null);
}
const leakedSay = (n) => `This password has turned up in ${n === 1 ? "a data breach" : `${n.toLocaleString("en-GB")} data breaches`}, so it’s one of the first anyone would try. Choose another.`;
// A new password's least length: 15 characters (NIST SP 800-63B-4, for a password that's all it takes to sign in), with
// no rules about what's in it. (One set before, shorter, still signs in.)
const MIN_PW = 15;
// how strong a password looks, 0 to 4 (at least MIN_PW characters to count at all)
function strength(pw) {
  if (pw.length < MIN_PW || /^(.)\1+$/.test(pw)) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(pw)).length;
  return Math.min(4, 1 + (pw.length >= 18) + (pw.length >= 22) + (kinds >= 3));
}
// A new password, as it's typed: how strong, and whether it's turned up in a data breach (asked a moment after typing
// stops). { meter, hint } go under its field.
function rated(nw) {
  const bar = h("i"), meter = h("div.meter", { "aria-hidden": "true" }, bar), hint = h("p.hint", { "aria-live": "polite" });
  let leakT = 0, leaked = 0;
  const rate = () => {
    const s = strength(nw.value), v = nw.value;
    bar.style.setProperty("--m", v ? (leaked ? 0.12 : [0.12, 0.4, 0.62, 0.84, 1][s]) : 0);
    bar.style.setProperty("--mc", leaked || s === 0 ? "var(--danger)" : s === 1 ? "var(--warn)" : "var(--good)");
    // (only when it's changed: its words are read out each time they're set)
    const c = "hint" + (v && (leaked || !s) ? " bad" : v && s >= 2 ? " ok" : ""), t = !v ? `At least ${MIN_PW} characters. A few unrelated words make a strong one.` : leaked ? leakedSay(leaked) : [`Use at least ${MIN_PW} characters.`, "Fair. Longer would be stronger.", "Good.", "Strong.", "Very strong."][s];
    if (hint.className !== c) hint.className = c;
    if (hint.textContent !== t) hint.textContent = t;
  };
  nw.addEventListener("input", () => {
    leaked = 0; rate(); clearTimeout(leakT);
    if (nw.value.length >= 10) { const v = nw.value; leakT = setTimeout(async () => { const n = await leakedCount(v); if (nw.value === v) { leaked = n; rate(); } }, 450); }
  });
  rate();
  return { meter, hint };
}
// (then: what to open once it's changed, as "Not you?" goes on to the passkeys)
function passwordView({ then } = {}) {
  const m = S.me, said = h("p.said", { role: "alert" });
  const pw = (ac) => h("input", { type: "password", autocomplete: ac });
  const cur = pw("current-password"), nw = pw("new-password"), again = pw("new-password");
  const { meter, hint } = rated(nw);
  const go = h("button.btn", { type: "submit" }, "Change password");
  return { title: "Change password", body: [
    h("p", { text: "Your password signs you in to every app on the site. Changing it signs you out on your other devices." }),
    h("form.form", { onsubmit: async (e) => {
      e.preventDefault(); say(said, "");
      if (!cur.value) return say(said, "Enter your current password.", cur);
      if (nw.value.length < MIN_PW) return say(said, `Use at least ${MIN_PW} characters for your new password.`, nw);
      if (nw.value !== again.value) return say(said, "The new passwords don’t match.", again);
      if (nw.value === cur.value) return say(said, "That’s your current password. Choose a new one.", nw);
      try {
        S.me = await busy(go, "Changing…", async () => {
          const n = await leakedCount(nw.value);
          if (n) throw Object.assign(new Error(leakedSay(n)), { field: "password" });
          // the key, unlocked with the current password, and locked anew with the new one, here
          const old = await E2E.fromPassword(cur.value, m.salt);
          const { vault } = await post("password/vault", { proof: old.proof });
          let inner;
          try { inner = await E2E.unlock(old.lockKey, vault); } catch (_) { throw Object.assign(new Error("Your current password isn’t right."), { field: "current" }); }
          const salt = E2E.newSalt(), next = await E2E.fromPassword(nw.value, salt);
          // (and whether it was checked against data breaches: with no answer, it's kept as not checked yet)
          return post("password", { oldProof: old.proof, salt, proof: next.proof, vault: await E2E.lock(next.lockKey, inner), checked: n === 0 });
        });
        closeSheet(); render(); toast("Password changed. Your other devices were signed out.");
        if (then) setTimeout(() => openSheet(then), 500);
      } catch (err) { say(said, err.message, err.field === "current" ? cur : nw); }
    } }, h("input.vh", { type: "email", autocomplete: "username", value: m.email || "", tabindex: "-1", "aria-hidden": "true", readonly: true }),
      pwField("Current password", cur), pwField("New password", nw), meter, hint, pwField("New password again", again), go),
    said] };
}

// ---- passkeys: each with its name (yours to change) and where it's saved ----
function passkeysView() {
  const m = S.me, said = h("p.said", { role: "alert" }), can = !!(window.PublicKeyCredential && navigator.credentials?.create);
  // (each by its id, data-id: found again to fold away once it's removed, even if showing it's you drew it anew)
  const list = m.passkeys.length
    ? h("div.group", {}, m.passkeys.map((p) => { const box = swipeable(h("button.row", { type: "button", onclick: () => pushSheet(() => passkeyView(p.id)) },
      h("span.ic.indigo", {}, icon("passkey", 19)),
      h("span.tx", {}, h("b", { text: p.label }), h("small", { text: [p.provider, `added ${day(p.createdAt)}`].filter(Boolean).join(" · ") })),
      h("span.chev", {}, icon("chev", 16, 2.4))), "Remove", async (b) => {
        try { S.me = await freshly(() => busy(b, "", () => post("passkeys/remove", { id: p.id }))); signalPasskeys(S.me); await leave(sheetEl.querySelector(`.sheet-body:not(.going) [data-id="${CSS.escape(p.id)}"]`)); redraw(); patch(); toast("Passkey removed."); }
        catch (e) { if (!e.quiet) say(sheetEl.querySelector(".said"), e.message); }
      }); box.dataset.id = p.id; return box; }))
    : h("div.group", {}, h("div.empty", { text: "No passkeys yet." }));
  return { title: "Passkeys", body: [
    list,
    can && h("button.btn", { type: "button", onclick: async (e) => {
      const b = e.currentTarget; say(said, "");
      try {
        const made = await freshly(() => busy(b, "Waiting for your device…", addPasskey)); redraw(); patch();
        if (made?.secret) { await swapped(); pushSheet(() => keyCopyView(made.id, made.secret, "Passkey added.")); }
        else toast("Passkey added.");
      }
      catch (err) { if (!err.quiet) say(sheetEl.querySelector(".said"), err.message); }
    } }, icon("plus", 19, 2.4), "Add a passkey"),
    said] };
}
// One passkey: its name, where it's saved, when it was added and last used, and taking it away
function passkeyView(id) {
  const p = S.me.passkeys.find((x) => x.id === id), said = h("p.said", { role: "alert" });
  if (!p) return { title: "Passkey", body: [h("div.empty", { text: "This passkey has been taken away." })] };
  const name = h("input", { type: "text", value: p.label, maxlength: "40", autocomplete: "off", enterkeyhint: "done", "aria-label": "Name" });
  const save = h("button.link.done", { type: "button", onclick: async () => {
    if (name.value.trim() === p.label) return popSheet();
    try { S.me = await busy(save, "Saving…", () => post("passkeys/rename", { id, label: name.value })); patch(); popSheet(); toast("Renamed."); }
    catch (e) { say(said, e.message, name); }
  } }, "Save");
  name.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); save.click(); } });
  const info = (k, v) => h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: k })), h("span.val", { text: v }));
  return { title: p.label, right: save, body: [
    h("div.form", {}, field("Name", name)),
    h("div.group", {}, info("Saved in", p.provider || "Not known"), info("Added", day(p.createdAt)), info("Last used", p.usedAt ? ago(p.usedAt) : "Not yet"),
      info("Chat messages", p.messages ? "Opens them" : "Needs your password")),
    !p.messages && passkeysWork() && h("div.group", {}, h("button.row.action", { type: "button", onclick: async (e) => {
      const b = e.currentTarget; say(said, "");
      try {
        const secret = await busy(b, "Waiting for your passkey…", async () => prfByUse(p.id, p.rp || (await post("signin/options", rpAsk(p.id))).rpId));
        if (secret) pushSheet(() => keyCopyView(id, secret));
        else say(said, "This passkey can’t open messages from here: it isn’t on this device, or its device doesn’t offer that yet.");
      } catch (err) { say(said, err.message); }
    } }, "Use it for Chat messages")),
    h("div.group", {}, twice("Remove passkey", "Remove it? Tap again", async (b) => {
      try { S.me = await freshly(() => busy(b, "Removing…", () => post("passkeys/remove", { id }))); signalPasskeys(S.me); patch(); popSheet(); toast("Passkey removed."); }
      catch (e) { if (!e.quiet) say(sheetEl.querySelector(".said"), e.message); }
    }, "button.row.action.danger")),
    said] };
}
// (what a new passkey's made with: the site's, this account's, with Face ID or the like, and asking for its PRF secret)
const passkeyFor = async (o, uv = "required") => ({
  challenge: fromB64url(o.challenge), rp: { id: o.rpId, name: "InFlite" },
  user: { id: fromB64url(o.user.id), name: o.user.name, displayName: o.user.displayName },
  pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
  authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: uv },
  excludeCredentials: o.exclude.map((id) => ({ type: "public-key", id: fromB64url(id) })), attestation: "none", timeout: 120000,
  extensions: { prf: { eval: { first: await E2E.prfSalt() } } } });
async function addPasskey() {
  const o = await post("passkeys/options"); RP = o.rpId;
  let cred;
  try { cred = await passkeyMake({ publicKey: await passkeyFor(o) }); }
  catch (e) {
    throw new Error(e?.name === "InvalidStateError" ? "This device already has a passkey for your account." : e?.name === "NotAllowedError" ? "No passkey was saved." : "A passkey couldn’t be made here.");
  }
  return savePasskey(o, cred);
}
// (a passkey just made, kept on the account: → its id, and its PRF secret if it gave one)
async function savePasskey(o, cred, quiet = false) {
  const r = cred.response, spki = r.getPublicKey?.(), alg = r.getPublicKeyAlgorithm?.();
  if (!spki) throw new Error("This browser can’t save passkeys here yet.");
  // (the authenticator data says where it's saved: iCloud Keychain, Google Password Manager…)
  S.me = await post("passkeys", { challenge: o.challenge, id: cred.id, publicKey: b64url(spki), alg, clientDataJSON: b64url(r.clientDataJSON),
    authenticatorData: r.getAuthenticatorData ? b64url(r.getAuthenticatorData()) : undefined, quiet: quiet || undefined });
  usedRp(o.rpId);
  // (its PRF secret, for its own copy of the messages' key: given as it's made, or, by some devices, only once it's used;
  // not asked for then for one made by itself, which would mean asking after all)
  const secret = prfOf(cred) || (!quiet && cred.getClientExtensionResults?.().prf?.enabled ? await prfByUse(cred.id, o.rpId) : null);
  return { id: cred.id, secret };
}
// A passkey made by itself as the password's signed in with, where the browser can (conditional create: Safari 18 on,
// and Chrome, with the password from their own password managers): nothing asked and nothing to tap, the browser
// saying it's saved. So the next sign-in's just Face ID. → { id, secret }, or null where none was made (the offer's
// made instead, as before). k: the password's, for the passkey's own copy of Chat's key where it gave its PRF secret.
// (A browser that can't, this time, may say nothing at all rather than no: so it's given a moment and a half, and only
// asked where the offer would be made anyway, or on this page, where nothing waits on it.)
async function quietPasskey(m, k) {
  if (!passkeysWork() || m.passkeys?.length || m.deleting || m.handed) return null;
  try { if (!(await PublicKeyCredential.getClientCapabilities?.())?.conditionalCreate) return null; } catch (_) { return null; }
  try {
    const o = await post("passkeys/options"); RP = o.rpId;
    const cred = await navigator.credentials.create({ mediation: "conditional", signal: AbortSignal.timeout(1500), publicKey: await passkeyFor(o, "preferred") });
    if (!cred) return null;
    const made = await savePasskey(o, cred, true);
    if (made.secret) await keyCopy(made, k).catch(() => {});
    remember(S.me, "passkey", made.id);
    return made;
  } catch (_) { return null; }
}
// (a passkey's own copy of the key to Chat's messages, made from the password-locked one while the password's here)
async function keyCopy(made, k) {
  const { vault } = await post("password/vault", { proof: k.proof });
  S.me = await post("passkeys/vault", { id: made.id, vault: await E2E.lock(await E2E.fromSecret(made.secret), await E2E.unlock(k.lockKey, vault)) });
}

// ---- a passkey that opens Chat's messages too: what only it can work out (its PRF secret, for the site's one salt)
// locks its own copy of the key to them, made here from the password-locked one, as Chat does with one added there.
// So on a new phone, signing in with it opens the messages with no password. ----
const prfOf = (cred) => { const r = cred?.getClientExtensionResults?.().prf; return r?.results?.first ? new Uint8Array(r.results.first) : null; };
async function prfByUse(id, rpId) {
  try {
    const a = await passkeyAsk({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rpId, userVerification: "required", timeout: 120000,
      allowCredentials: [{ type: "public-key", id: fromB64url(id) }], extensions: { prf: { eval: { first: await E2E.prfSalt() } } } } });
    return prfOf(a);
  } catch (_) { return null; }
}
function keyCopyView(id, secret, added = "") {
  const m = S.me, said = h("p.said", { role: "alert" });
  const pw = h("input", { type: "password", autocomplete: "current-password", name: "password" });
  const go = h("button.btn", { type: "submit" }, "Continue");
  const form = h("form.form", { onsubmit: async (e) => {
    e.preventDefault(); say(said, "");
    if (!pw.value) return say(said, "Enter your password.", pw, true, true);
    try {
      await busy(go, "Locking a copy…", async () => {
        const { lockKey, proof } = await E2E.fromPassword(pw.value, m.salt);
        const { vault } = await post("password/vault", { proof });
        const inner = await E2E.unlock(lockKey, vault);
        S.me = await post("passkeys/vault", { id, vault: await E2E.lock(await E2E.fromSecret(secret), inner) });
      });
      patch(); popSheet(); toast("This passkey opens your Chat messages too.");
    } catch (err) { say(said, err.message, pw); }
  } }, h("input.vh", { type: "email", autocomplete: "username", value: m.email || "", tabindex: "-1", "aria-hidden": "true", readonly: true }), pwField("Password", pw), go);
  return { title: added ? "Passkey added" : "Chat messages", body: [
    h("p.hint", { text: "Your Chat messages are locked with a key only your devices hold. Enter your password once and this passkey gets its own copy of it: on a new phone, signing in with the passkey opens your messages by itself." }),
    form,
    h("button.link", { type: "button", onclick: () => { popSheet(); if (added) toast(added); } }, "Not now"),
    said] };
}

// ---- signed-in devices: each with where and when; those unused for 3 months marked, to sign out in one go ----
function devicesView() {
  const m = S.me, others = m.devices.filter((d) => !d.current), stale = others.filter((d) => d.stale);
  // (the rows it signs out, by their ids: found again to fold away, as showing it's you may have drawn them anew)
  const end = async (b, body, ids) => {
    try {
      const next = await freshly(() => busy(b, "", () => post("devices/end", body)));
      await Promise.all(ids.map((id) => leave(sheetEl.querySelector(`.sheet-body:not(.going) [data-id="${CSS.escape(id)}"]`))));
      S.me = next; redraw(); patch();
      toast(body.id ? "Signed out." : body.stale ? `${stale.length} unused device${stale.length > 1 ? "s were" : " was"} signed out.` : "Your other devices were signed out.");
    } catch (e) { if (!e.quiet) say(sheetEl.querySelector(".said"), e.message); }
  };
  // (each by its app, where it's used in just one, with its icon, or else its browser; what it is and the country left
  // out where they're this one's: "Safari", "Norwich")
  const me = m.devices.find((d) => d.current), home = (me?.place || "").split(", ").pop();
  const where = (p) => (p && home && p.endsWith(`, ${home}`) ? p.slice(0, -home.length - 2) : p);
  const rows = m.devices.map((d) => {
    const name = d.app ? { inflight: "Chat", weather: "Weather", fitness: "Fitness", markets: "Markets", mail: "Mail", today: "Today", account: "Account" }[d.app] : d.browser || d.label;
    const el = h(d.current ? "div.row.current" : "div.row", {},
      d.app && APP_MARK[name] ? h("span.ic.app-ic", {}, photo(APP_MARK[name], { width: 32, height: 32 }))
        : h("span.ic.grey", {}, icon(/iphone|android|phone|ipad|mobile/i.test(d.label) ? "phone" : "computer", 19)),
      h("span.tx", {}, h("b", {}, name, d.current && h("span.tag", { text: thisOne(d) })),
        h(d.stale ? "small.warn" : "small", { text: [d.kind !== me?.kind && d.kind !== name && d.kind, where(d.place),
          d.current ? "Active now" : d.stale ? `Not used for ${monthsSince(d.seenAt)}` : ago(d.seenAt, true)].filter(Boolean).join(" · ") })),
      !d.current && twice("Sign out", "Sign out?", (b) => end(b, { id: d.id }, [d.id])));
    // (marked on what's in the list itself: the row, or the box it slides in)
    const box = d.current ? el : swipeable(el, "Sign out", (b) => end(b, { id: d.id }, [d.id]));
    box.dataset.id = d.id; box.dataset.stale = d.stale ? "1" : "";
    return box;
  });
  return { title: "Signed-in devices", body: [
    h("p", { text: "Where your account’s signed in. On iPhone, each Home Screen app signs in on its own." }),
    h("div.group", {}, rows),
    (stale.length > 0 || others.length > 1) && h("div.group", {},
      stale.length > 0 && h("button.row.action", { type: "button", onclick: (e) => end(e.currentTarget, { stale: true }, rows.filter((r) => r.dataset.stale).map((r) => r.dataset.id)) },
        `Sign out ${stale.length} unused device${stale.length > 1 ? "s" : ""}`),
      // (every other one, each to be signed in again: tapped twice, as one is)
      others.length > 1 && twice("Sign out of all other devices", "Sign out all of them? Tap again", (b) => end(b, { others: true }, rows.filter((r) => !r.classList.contains("current")).map((r) => r.dataset.id)), "button.row.action.danger")),
    h("p.said", { role: "alert" })] };
}
const monthsSince = (t) => { const n = Math.max(3, Math.floor((Date.now() - t) / (30.44 * 86400e3))); return n >= 24 ? `${Math.floor(n / 12)} years` : `${n} months`; };

// ---- the site's admin: its own file (admin.js), fetched only for the account that's the site's admin, so no one
// else's page carries it; until it's here, its row as it will be, without its figures ----
let ADM = null, admComing = null;
function redrawAdmin() {
  const first = Sheet.stack[0];
  if (ADM && (first === ADM.adminView || Object.values(ADM.parts).includes(first))) redraw();
}
function loadAdmin() {
  admComing ||= import("./admin.js").then((mod) => {
    ADM = mod.setup({ $, sheetEl, API, S, Sheet, again, ago, avatar, busy, call, day, draw, field, freshly, grow, h, homeVia, icon, ms, openSheet, passkeysView, patch, photo, popSheet, post, pushSheet, redraw: redrawAdmin, row, say, section, siteUrl, still, toast, tok, when, wide: pane, cols });
    patch();
    return ADM;
  }, (e) => { admComing = null; throw e; });
  return admComing;
}
const ADMIN_HASH = /^#admin(?:=([\w:%.-]{1,80}))?$/;
// (an incident's notification tapped with the page already open: the address's # changes, the page isn't loaded again)
if (!host && !SIGNIN_PAGE) addEventListener("hashchange", () => {
  // (a part's address typed or followed with the page open: that part)
  const part = S.me?.signedIn && OPEN_HASH.exec(location.hash);
  if (part) { if (partOf(Sheet.stack[0]) !== part[1]) { partAddress(null); openPart(part[1]); } return; }
  const adm = S.me?.admin?.ready && ADMIN_HASH.exec(location.hash);
  if (!adm) return;
  history.replaceState(null, "", location.pathname + location.search);
  openAdmin(adm[1] ? decodeURIComponent(adm[1]) : null);
});
const openAdmin = (to) => loadAdmin().then((a) => { openSheet(a.adminView); if (to && a.openTo) a.openTo(to); }, () => toast("Admin couldn’t be loaded. Try again.", true));
function adminRowSoon() {
  loadAdmin().catch(() => {});
  return section(null, h("div.group.glass", {}, row({ icon: "sliders", tint: "indigo", title: "Admin", onclick: openAdmin })));
}

// ---- recent activity: the last 30 days, newest first, by day ----
const DID = {
  signin: (e) => (e.detail === "Passkey" ? "Signed in with a passkey" : e.detail === "Password" ? "Signed in with your password" : "Signed in"),
  signup: () => "Account made", password: () => "Password changed", reset: () => "Password reset by email", upgrade: () => "Password protection strengthened",
  "passkey-add": (e) => `Passkey added${e.detail ? `: ${e.detail}` : ""}`, "passkey-remove": (e) => `Passkey removed${e.detail ? `: ${e.detail}` : ""}`,
  "signout-device": (e) => `Signed out ${e.detail || "a device"}`, "signout-others": () => "Signed out of all other devices",
  "signout-stale": (e) => `Signed out ${e.detail || "some"} unused device${e.detail === "1" ? "" : "s"}`,
  "email-confirmed": () => "Email confirmed", "email-change-asked": (e) => `New email asked for${e.detail ? `: ${e.detail}` : ""}`,
  "email-changed": (e) => `Email changed${e.detail ? ` to ${e.detail}` : ""}`, export: () => "Your data downloaded",
  "delete-asked": () => "Deletion asked for", "delete-cancelled": () => "Deletion called off",
  admin: (e) => `Admin: ${e.detail ? e.detail[0].toLowerCase() + e.detail.slice(1) : "a change"}`,
};
const KIND_LOOK = { signin: ["signin", "green"], signup: ["person", "green"], password: ["key", "blue"], reset: ["key", "amber"], upgrade: ["key", "blue"], "passkey-add": ["passkey", "indigo"],
  "passkey-remove": ["passkey", "grey"], "signout-device": ["signout", "grey"], "signout-others": ["signout", "grey"], "signout-stale": ["signout", "grey"],
  "email-confirmed": ["mail", "blue"], "email-change-asked": ["mail", "amber"], "email-changed": ["mail", "blue"], export: ["download", "green"],
  "delete-asked": ["trash", "red"], "delete-cancelled": ["undo", "green"], admin: ["shield", "indigo"] };
const SIGNINS = new Set(["signin", "signup", "signout-device", "signout-others", "signout-stale"]);
const APP_MARK = { Chat: identityAsset("/apps/inflight.png"), Weather: identityAsset("/apps/weather.png"), Fitness: identityAsset("/apps/fitness.png"), Markets: identityAsset("/apps/markets.png"), Mail: MAIL_ICON, Today: identityAsset("/apps/today.png"), Account: identityAsset("/icon.svg?v=2") };
function activityView() {
  let events = null, show = "all";
  // (as tall as a list, near enough, while it's asked for; the list faded up into place as it comes, and each time the
  // filter changes, the sheet fitting it)
  const box = h("div.activity", { "aria-busy": "true" }, h("div.empty", {}, h("span.spin")));
  box.style.minHeight = "300px";
  const came = () => { box.style.minHeight = ""; box.closest(".sheet-body")?.style.removeProperty("min-height");
    box.animate(still.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: still.matches ? ms("--dur-fast") : 240, easing: tok("--ease-out") }); };
  const draw = () => {
    const list = events.filter((e) => show === "all" || (show === "signins") === SIGNINS.has(e.kind));
    if (!list.length) { box.replaceChildren(h("div.group", {}, h("div.empty", { text: show === "all" ? "Nothing in the last 30 days." : "None of these in the last 30 days." }))); return came(); }
    const byDay = new Map();
    for (const e of list) { const k = dayWord(e.at); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(e); }
    box.replaceChildren(...[...byDay].map(([k, day]) => {
      // (where most of the day's happened, said once by the day; a row's own place only where it's somewhere else)
      const n = new Map(); for (const e of day) if (e.place) n.set(e.place, (n.get(e.place) || 0) + 1);
      const place = [...n].sort((x, y) => y[1] - x[1])[0]?.[0] || null;
      return h("div.day", {}, h("h4", {}, k, place && h("small", { text: ` · ${place}` })),
        h("div.group", {}, day.map((e) => { const [ic, tint] = KIND_LOOK[e.kind] || ["clock", "grey"];
          return h("div.row", {}, h(`span.ic.${tint}`, {}, icon(ic, 18), e.app && APP_MARK[e.app] && photo(APP_MARK[e.app], { alt: e.app }, "img.app-mark")),
            h("span.tx", {}, h("b", { text: (DID[e.kind] || (() => e.kind))(e) }), h("small", { text: [e.device, e.place !== place && e.place].filter(Boolean).join(" · ") || e.app || "" })),
            h("span.end", {}, h("span.t", { text: new Date(e.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) }),
              elsewhere(e) && h("button.mini", { type: "button", onclick: () => pushSheet(() => notMeView(e)) }, "Not you?"))); })));
    }));
    came();
  };
  call("activity").then((r) => { if (!box.isConnected) return; events = r.events; box.removeAttribute("aria-busy"); draw(); })
    .catch((e) => { if (box.isConnected) { box.removeAttribute("aria-busy"); box.replaceChildren(h("div.group", {}, h("div.empty", { text: e.message }))); came(); } });
  return { title: "Recent activity", body: [
    h("p", { text: "What’s happened to your account in the last 30 days, in every app on the site. Something you don’t recognise? Change your password." }),
    seg("Show", [["all", "All"], ["signins", "Sign-ins"], ["changes", "Changes"]], "all", (v) => { show = v; if (events) draw(); }),
    box] };
}
// (a sign-in with a password from a device or place other than this browser's: a passkey one needs your own device)
function elsewhere(e) {
  const here = S.me.devices.find((d) => d.current);
  return e.kind === "signin" && e.detail !== "Passkey" && here && (e.device !== here.label || (e.place && e.place !== here.place));
}
// A sign-in you don't recognise: everywhere else signed out, then a new password, in two steps
function notMeView(e) {
  const said = h("p.said", { role: "alert" });
  const go = h("button.btn.danger", { type: "button", onclick: async () => {
    try {
      S.me = await freshly(() => busy(go, "Signing out…", () => post("devices/end", { others: true })));
      patch(); toast("Every other device was signed out."); pushSheet(() => passwordView({ then: passkeysView }));
    } catch (err) { if (!err.quiet) say(said, err.message); }
  } }, "Secure my account");
  const step = (n, t, sub) => h("li", {}, h("span.n", { text: String(n) }), h("span.tx", {}, h("b", { text: t }), h("small", { text: sub })));
  return { title: "Not you?", body: [
    h("div.group", {}, h("div.row.plain", {}, h("span.ic.amber", {}, icon("signin", 18)),
      h("span.tx", {}, h("b", { text: (DID[e.kind] || (() => e.kind))(e) }),
        h("small", { text: [`${dayWord(e.at)}, ${new Date(e.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`, e.app, e.device, e.place].filter(Boolean).join(" · ") })))),
    h("p", { text: "If this wasn’t you, someone may know your password. Three steps put it right:" }),
    h("ol.steps", {},
      step(1, "Sign out everywhere else", "Every device but this one, in every app on the site."),
      step(2, "Choose a new password", "So whoever it was can’t sign back in."),
      step(3, "Look over your passkeys", "Remove any you don’t know: one someone else added would still sign in.")),
    go, said] };
}
const dayWord = (t) => {
  const d = new Date(t), today = new Date(), y = new Date(Date.now() - 86400e3);
  return d.toDateString() === today.toDateString() ? "Today" : d.toDateString() === y.toDateString() ? "Yesterday" : d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
};

// ---- your email: confirmed or not, and a new one (a link to it; it changes only when that's opened) ----
function emailView() {
  const m = S.me, said = h("p.said", { role: "alert" });
  const input = h("input", { type: "email", autocomplete: "email", inputmode: "email", autocapitalize: "none", spellcheck: "false", placeholder: "you@example.com" });
  const go = h("button.btn", { type: "submit" }, "Send a link to it");
  const sentSay = "We sent a link to it. Open it to confirm.";
  const hint = !m.emailOk && h("p.hint", { text: linkSent(m) ? sentSay : "Not confirmed yet: open the link we send to it." });
  const status = h("div.group", {},
    h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: m.email })),
      m.emailOk ? h("span.badge", {}, "Confirmed") : h("button.mini.go", { type: "button", onclick: async (e) => {
        const b = e.currentTarget;
        try {
          const r = await busy(b, "", () => post("email/confirm-send")); confirmSent(r);
          // (said here in place, not drawn again, so a new email half typed below stays)
          if (!r.already) { b.textContent = "Send again"; hint.textContent = sentSay; }
          toast(`A link is on its way to ${m.email}.`);
        } catch (err) { say(said, err.message); }
      } }, linkSent(m) ? "Send again" : "Send link")));
  return { title: "Email", body: [
    status,
    hint,
    m.emailNew && h("div.pending.glass", {}, h("span.ic.blue", {}, icon("mail", 18)),
      h("span.tx", {}, h("b", { text: `Waiting for ${m.emailNew}` }), h("small", { text: "Open the link we sent there (it lasts 2 days). Until then, nothing changes." })),
      h("button.mini", { type: "button", onclick: async (e) => {
        try { S.me = await busy(e.currentTarget, "", () => post("email/cancel")); redraw(); patch(); toast("Cancelled. Your email stays as it is."); } catch (err) { say(said, err.message); }
      } }, "Cancel")),
    h("form.form", { onsubmit: async (e) => {
      e.preventDefault(); say(said, "");
      const email = input.value.trim();
      if (!email) return say(said, "Enter the new email.", input);
      try { S.me = await freshly(() => busy(go, "Sending…", () => post("email/change", { email }))); redraw(); patch(); toast(`A link is on its way to ${email}.`); }
      catch (err) { if (!err.quiet) say(sheetEl.querySelector(".said"), err.message, sheetEl.querySelector("input[type=email]")); }
    } }, field(m.emailNew ? "Or another new email" : "New email", input), go),
    said] };
}

// ---- checking the password against data breaches (it's typed here; only 5 characters of its hash are asked) ----
function checkView() {
  const m = S.me, said = h("p.said", { role: "alert" });
  const pw = h("input", { type: "password", autocomplete: "current-password" });
  const go = h("button.btn", { type: "submit" }, "Check");
  // (one Change password, shown once a check finds it: checking again doesn't add another)
  const change = h("button.btn.danger", { type: "button", hidden: true, onclick: () => pushSheet(passwordView) }, "Change password");
  return { title: "Check your password", body: [
    h("p", { text: "See if your password has turned up in a known data breach. It’s checked here, on this device: only the first 5 characters of a scrambled copy of it are sent to Have I Been Pwned, so neither they nor the site learn it." }),
    h("form.form", { onsubmit: async (e) => {
      e.preventDefault(); say(said, "");
      if (!pw.value) return say(said, "Enter your password.", pw, true, true);
      try {
        const n = await busy(go, "Checking…", async () => {
          const n = await leakedCount(pw.value);
          if (n === null) throw new Error("Couldn’t reach Have I Been Pwned just now. Try again in a few minutes.");
          const { proof } = await E2E.fromPassword(pw.value, m.salt);
          S.me = await post("password/checked", { proof, leaked: n > 0 });
          return n;
        });
        patch();
        if (n) { say(said, leakedSay(n).replace("Choose another.", "Change it now.")); change.hidden = false; }
        else { if (Sheet.stack.length > 1) popSheet(); else closeSheet(); toast("Your password isn’t in any known data breach."); }
      } catch (err) { say(said, err.message, pw); }
    } }, h("input.vh", { type: "email", autocomplete: "username", value: m.email || "", tabindex: "-1", "aria-hidden": "true", readonly: true }), pwField("Your password", pw), go),
    said, change] };
}

// ---- preferences, for every app on the site that has them ----
/* ==== InFlite day/night · generated by .tools/day-night.mjs ==== */
// Keep the host's native selection, keyboard handling and account save path.
// The moving lens is decorative. The two hit targets never move.
function dayNight(light, dark) {
  const track = document.createElement("div"), lens = document.createElement("span");
  track.className = "ifl-day-night";
  lens.className = "ifl-day-lens";
  lens.setAttribute("aria-hidden", "true");
  function glyph(isSun) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS(svg.namespaceURI, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", isSun
      ? "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z M12 1.2v2.5m0 16.6v2.5M1.2 12h2.5m16.6 0h2.5M4.36 4.36l1.77 1.77m11.74 11.74 1.77 1.77m0-15.28-1.77 1.77M6.13 17.87l-1.77 1.77"
      : "M12.9 2.6A9.5 9.5 0 1 0 21.4 11 7 7 0 0 1 12.9 2.6Z");
    svg.append(path);
    return svg;
  }
  for (const button of [light, dark]) {
    const label = button.textContent;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.replaceChildren(glyph(button === light));
  }
  lens.append(glyph(true));
  track.append(light, dark, lens);

  // A tap uses the button as usual. Only a horizontal drag takes the
  // pointer away from it. A scroll or cancellation leaves the choice intact.
  let drag;
  track.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || light.matches(":disabled")) return;
    const {left, width} = track.getBoundingClientRect();
    e.target.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId, start:e.clientX, left, width};
  };
  track.onpointermove = e => {
    if (e.pointerId !== drag?.id || !e.buttons) return;
    if (!drag.moved) {
      if (Math.abs(e.clientX - drag.start) < 6) return;
      track.setPointerCapture(e.pointerId);
      track.toggleAttribute("data-dragging",true);
      drag.moved = true;
    }
    track.style.setProperty("--ifl-night", Math.max(0, Math.min(1, (e.clientX - drag.left) / drag.width * 2 - .5)));
  };
  function finish(e) {
    // Transferring capture from a button also bubbles a lost event.
    if (e.pointerId !== drag?.id || (e.type === "lostpointercapture" && e.target !== track && drag.moved)) return;
    const {left, width, moved} = drag;
    drag = null;
    track.toggleAttribute("data-dragging",false);
    track.style.removeProperty("--ifl-night");
    if (moved && e.type === "pointerup") {
      const choice = e.clientX < left + width / 2 ? light : dark;
      choice.focus({preventScroll:true});
      choice.click();
    }
  }
  track.onpointerup = track.onpointercancel = track.onlostpointercapture = finish;
  return track;
}
/* ==== End InFlite day/night ==== */
// (S.me is only ever what was kept, so a choice that wasn't is put back from it, and said why: once the last of that
// sheet's saves is back, not as each fails, so replies that come back in another order than they were asked for still
// end on what's kept. out: that sheet's saves on their way, and whether one of them wasn't kept)
const prefsOut = { appearance: { n: 0 }, units: { n: 0 } };
async function setPrefs(changes, out, putBack) {
  out.n++;
  try { S.me = await call("prefs", { method: "PUT", body: changes }); patch(); }
  catch (e) { toast(e.message, true); out.missed = true; }
  if (--out.n || !out.missed) return;
  out.missed = false; putBack();
}
// One in-flight save, with the newest local choice queued behind it. A slow
// response cannot overwrite a newer selection or another signed-in account.
let appearanceWanted = null, appearanceSaving = false, appearanceGlassDraft = null, appearanceGlassOwner = null, appearanceGlassPending = null, appearanceGlassTimer = 0;
function appearanceOwnerMatches(id) {
  const owner = globalThis.InFliteAppearance?.snapshot().id;
  return S.me?.id === id && (!owner || owner === id);
}
function glassSettings(pref) {
  return { glass: typeof pref.glass === "boolean" ? pref.glass : true, glassStrength: Number.isInteger(pref.glassStrength) && pref.glassStrength >= 0 && pref.glassStrength <= 100 ? pref.glassStrength : 70 };
}
const glassStrengthName = (strength) => strength < 35 ? "Subtle" : strength > 75 ? "Pronounced" : "Balanced";
const glassDisplayPreferences = [matchMedia("(prefers-reduced-transparency: reduce)"), matchMedia("(prefers-contrast: more)"), matchMedia("(forced-colors: active)")];
function glassPreferenceExplanation() {
  if (glassDisplayPreferences[0].matches) return "Reduced transparency is on for this device. Surfaces stay solid; your glass setting is saved.";
  if (glassDisplayPreferences[1].matches || glassDisplayPreferences[2].matches) return "Higher contrast is on for this device. Surfaces stay solid and clearly outlined; your glass setting is saved.";
  if (!CSS.supports("backdrop-filter", "blur(1px)") && !CSS.supports("-webkit-backdrop-filter", "blur(1px)")) return "This browser uses solid surfaces. Your glass setting applies in browsers that support it.";
  return "";
}
function cancelAppearanceGlassPreview() {
  if (!appearanceGlassDraft) return;
  appearanceGlassDraft = null; appearanceGlassOwner = null;
  InFliteAppearance.cancelGlassPreview();
  paintAppearance();
}
function paintAppearance() {
  const pref = globalThis.InFliteAppearance?.snapshot() || S.me?.prefs || {};
  if (appearanceGlassDraft && pref.id && pref.id !== appearanceGlassOwner) { appearanceGlassDraft = null; appearanceGlassOwner = null; }
  if (appearanceGlassPending && pref.id && pref.id !== appearanceGlassPending.id) { clearTimeout(appearanceGlassTimer); appearanceGlassTimer = 0; appearanceGlassPending = null; }
  for (const b of sheetEl.querySelectorAll("[data-appearance-mode], [data-appearance-palette]")) {
    const on = b.dataset.appearanceMode ? b.dataset.appearanceMode === pref.appearance : b.dataset.appearancePalette === pref.palette;
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
  }
  const status = sheetEl.querySelector(".appearance-status");
  if (status) status.textContent = appearanceSaving || appearanceGlassPending ? "Saving…" : "Applies across your InFlite apps.";
  const glass = glassSettings(pref), strengthName = glassStrengthName(glass.glassStrength);
  const toggle = sheetEl.querySelector("[data-appearance-glass]");
  if (toggle) { toggle.checked = glass.glass; toggle.setAttribute("aria-checked", String(glass.glass)); }
  const range = sheetEl.querySelector("[data-appearance-glass-strength]");
  if (range) {
    range.value = glass.glassStrength; range.disabled = !glass.glass;
    range.style.setProperty("--appearance-glass-fill", `${glass.glassStrength}%`);
    range.setAttribute("aria-valuetext", `${glass.glassStrength} percent, ${strengthName.toLowerCase()}`);
    range.closest(".appearance-glass-intensity").classList.toggle("off", !glass.glass);
  }
  const value = sheetEl.querySelector(".appearance-glass-value");
  if (value) value.textContent = `${glass.glassStrength}% · ${strengthName}`;
  const hint = sheetEl.querySelector("#appearance-glass-range-hint");
  if (hint) hint.textContent = glass.glass ? "Higher intensity adds depth and translucency." : "Turn on Liquid Glass to adjust intensity. Your level is remembered.";
  const preview = sheetEl.querySelector(".appearance-glass-preview");
  if (preview) {
    preview.classList.toggle("off", !glass.glass);
    preview.setAttribute("aria-label", glass.glass ? `Liquid Glass preview, ${glass.glassStrength} percent intensity, ${strengthName.toLowerCase()}.` : "Liquid Glass preview, solid surfaces.");
    preview.querySelector("small").textContent = glass.glass ? "Glass in your colours." : "Solid surfaces, in your colours.";
  }
  const explanation = sheetEl.querySelector("#appearance-glass-preference");
  if (explanation) { explanation.textContent = glassPreferenceExplanation(); explanation.hidden = !explanation.textContent; }
}
async function chooseAppearance(change, { animate = true } = {}) {
  const id = S.me.id, current = InFliteAppearance.snapshot();
  if (!appearanceOwnerMatches(id)) return paintAppearance();
  // A mode or palette choice includes the latest material level in its save.
  clearTimeout(appearanceGlassTimer); appearanceGlassTimer = 0; appearanceGlassPending = null;
  appearanceWanted = { id, appearance: current.appearance, palette: current.palette, ...glassSettings(current), ...change };
  InFliteAppearance.accept(appearanceWanted, { animate });
  if (appearanceSaving) { paintAppearance(); return; }
  appearanceSaving = true; paintAppearance();
  try {
    while (appearanceWanted && appearanceOwnerMatches(id)) {
      const choice = appearanceWanted; appearanceWanted = null;
      try {
        const kept = await call("prefs", { method: "PUT", body: { appearance: choice.appearance, palette: choice.palette, ...glassSettings(choice) }, keepalive: true });
        if (!appearanceOwnerMatches(id)) break;
        Object.assign(S.me.prefs, { appearance: kept.prefs.appearance, palette: kept.prefs.palette, ...glassSettings(kept.prefs) });
        patch();
        if (!appearanceWanted && !appearanceGlassPending) {
          InFliteAppearance.accept({ ...kept.prefs, ...glassSettings(kept.prefs), id });
          if (appearanceGlassDraft) InFliteAppearance.setGlass(appearanceGlassDraft, { preview: true });
        }
      } catch (e) {
        if (!appearanceOwnerMatches(id)) break;
        toast(e.message, true);
        if (!appearanceWanted && !appearanceGlassPending) {
          InFliteAppearance.accept({ ...S.me.prefs, ...glassSettings(S.me.prefs), id }, { animate: true });
          if (appearanceGlassDraft) InFliteAppearance.setGlass(appearanceGlassDraft, { preview: true });
        }
      }
    }
  } finally {
    appearanceSaving = false;
    const next = appearanceWanted; appearanceWanted = null;
    if (next && appearanceOwnerMatches(next.id)) chooseAppearance(next, { animate: false });
    paintAppearance();
  }
}
listen(window, "inflite:appearance", paintAppearance);
for (const preference of glassDisplayPreferences) preference.addEventListener?.("change", paintAppearance);
function flushGlassAppearance() {
  clearTimeout(appearanceGlassTimer); appearanceGlassTimer = 0;
  const pending = appearanceGlassPending; appearanceGlassPending = null;
  if (pending && appearanceOwnerMatches(pending.id)) chooseAppearance(pending, { animate: false });
  else paintAppearance();
}
sheetEl.addEventListener("close", () => { cancelAppearanceGlassPreview(); flushGlassAppearance(); });
// A committed choice need not wait for its debounce when this page is leaving.
// Keep the same save queue; an unfinished drag is only a preview and is restored.
function settleAppearanceOnLeave() { cancelAppearanceGlassPreview(); flushGlassAppearance(); }
listen(document, "visibilitychange", () => { if (document.hidden) settleAppearanceOnLeave(); });
listen(window, "pagehide", settleAppearanceOnLeave);
function chooseGlass(change, preview) {
  if (!appearanceOwnerMatches(S.me?.id)) return paintAppearance();
  appearanceGlassDraft = preview ? { ...glassSettings(InFliteAppearance.snapshot()), ...change } : null;
  appearanceGlassOwner = preview ? S.me.id : null;
  if (!preview) {
    clearTimeout(appearanceGlassTimer);
    appearanceGlassPending = { id: S.me.id, ...glassSettings(InFliteAppearance.snapshot()), ...change };
    appearanceGlassTimer = setTimeout(flushGlassAppearance, 350);
  }
  InFliteAppearance.setGlass(change, { preview });
  paintAppearance();
}
function glassAppearanceControls(pref) {
  const glass = glassSettings(pref), strengthName = glassStrengthName(glass.glassStrength), explanation = glassPreferenceExplanation();
  const toggle = h("input.switch.appearance-glass-switch", { type: "checkbox", role: "switch", id: "appearance-glass", checked: glass.glass,
    "data-appearance-glass": "", "aria-labelledby": "appearance-glass-label", "aria-describedby": "appearance-glass-description appearance-glass-preference", "aria-checked": String(glass.glass),
    onchange: (e) => chooseGlass({ glass: e.currentTarget.checked }, false) });
  const range = h("input.appearance-glass-range", { type: "range", id: "appearance-glass-strength", min: 0, max: 100, step: 1, value: glass.glassStrength, disabled: !glass.glass,
    "data-appearance-glass-strength": "", "aria-describedby": "appearance-glass-range-hint appearance-glass-preference", "aria-valuetext": `${glass.glassStrength} percent, ${strengthName.toLowerCase()}`,
    oninput: (e) => chooseGlass({ glassStrength: e.currentTarget.valueAsNumber }, true),
    onchange: (e) => chooseGlass({ glassStrength: e.currentTarget.valueAsNumber }, false),
    onpointercancel: cancelAppearanceGlassPreview,
    onkeydown: (e) => { if (e.key === "Escape" && appearanceGlassDraft) { e.preventDefault(); e.stopPropagation(); cancelAppearanceGlassPreview(); } } });
  range.style.setProperty("--appearance-glass-fill", `${glass.glassStrength}%`);
  const preview = h(`div.appearance-glass-preview${glass.glass ? "" : ".off"}`, { role: "img", "aria-label": glass.glass ? `Liquid Glass preview, ${glass.glassStrength} percent intensity, ${strengthName.toLowerCase()}.` : "Liquid Glass preview, solid surfaces." },
    h("div.appearance-glass-preview-content", { "aria-hidden": "true" }, h("span.appearance-glass-preview-orb"),
      h("div.appearance-glass-preview-pane", {}, h("span.appearance-glass-preview-icon", {}, icon("sliders", 22, 1.8)),
        h("span", {}, h("b", { text: "Your InFlite" }), h("small", { text: glass.glass ? "Glass in your colours." : "Solid surfaces, in your colours." })), icon("chev", 16, 2.2))));
  return h("section.appearance-glass", { "aria-labelledby": "appearance-glass-label" },
    h("label.appearance-glass-toggle", { for: "appearance-glass" }, h("span", {}, h("b", { id: "appearance-glass-label", text: "Liquid Glass" }), h("small", { id: "appearance-glass-description", text: "Depth and translucency for app controls." })), toggle),
    preview,
    h(`div.appearance-glass-intensity${glass.glass ? "" : ".off"}`, {},
      h("div.appearance-glass-range-head", {}, h("label", { for: "appearance-glass-strength", text: "Intensity" }), h("span.appearance-glass-value", { "aria-hidden": "true", text: `${glass.glassStrength}% · ${strengthName}` })),
      range, h("div.appearance-glass-range-ends", { "aria-hidden": "true" }, h("span", { text: "Subtle" }), h("span", { text: "Pronounced" })),
      h("p.appearance-glass-hint", { id: "appearance-glass-range-hint", text: glass.glass ? "Higher intensity adds depth and translucency." : "Turn on Liquid Glass to adjust intensity. Your level is remembered." })),
    h("p.appearance-glass-preference", { id: "appearance-glass-preference", hidden: !explanation, text: explanation }));
}
function appearanceView() {
  const pref = InFliteAppearance.snapshot(), palettes = InFliteAppearance.palettes;
  const selectMode = (k,label) => h("button", { type:"button", text:label, "data-appearance-mode":k,
    "aria-pressed":String(pref.appearance === k), onclick:() => {
      if (InFliteAppearance.snapshot().appearance !== k) chooseAppearance({appearance:k}, {animate:false});
    } });
  const manual = dayNight(selectMode("light","Light"),selectMode("dark","Dark"));
  const choices = Object.entries(palettes).map(([k, p]) => {
    const swatches = h("span.appearance-swatches", { "aria-hidden": "true" });
    for (const i of [0, 2, 6, 3]) { const swatch = h("i"); swatch.style.backgroundColor = `light-dark(${p.light[i]}, ${p.dark[i]})`; swatches.append(swatch); }
    return h(`button.appearance-palette${pref.palette === k ? ".on" : ""}`, { type: "button", "data-appearance-palette": k, "aria-pressed": String(pref.palette === k), onclick: () => chooseAppearance({ palette: k }) }, swatches, h("span", { text: p.name }), h("span.appearance-check", { "aria-hidden": "true" }, icon("check", 16, 2.5)));
  });
  return { title: "Appearance", body: [
    h("h3.appearance-label", { text: "Display mode" }), h("div.appears", { role: "group", "aria-label": "Appearance mode" },
      manual,selectMode("auto","System")),
    h("h3.appearance-label", { text: "Colour palette" }), h("div.appearance-palettes", { role: "group", "aria-label": "Colour palette" }, choices),
    glassAppearanceControls(pref),
    h("p.appearance-status", { role: "status", text: appearanceSaving || appearanceGlassPending ? "Saving…" : "Applies across your InFlite apps." }),
    h("p.appearance-foot", { text: "App icons keep their familiar colours." })] };
}
// the units where the account has none chosen yet, whatever the device's language (as Weather starts with them)
const unitsHere = () => ({ temp: "c", wind: "mph", precip: "mm", pressure: "hpa", clock: "24" });
const UNIT_OPTS = [
  ["temp", "Temperature", [["c", "°C"], ["f", "°F"]]],
  ["wind", "Wind", [["mph", "mph"], ["kmh", "km/h"], ["ms", "m/s"], ["kn", "knots"]]],
  ["precip", "Rain", [["mm", "mm"], ["in", "in"]]],
  ["pressure", "Pressure", [["hpa", "hPa"], ["inhg", "inHg"], ["mmhg", "mmHg"]]],
  ["clock", "Time", [["24", "24-hour"], ["12", "12-hour"]]],
];
// a segmented control, its thumb sliding to what's chosen
function seg(name, opts, value, onpick) {
  const thumb = h("span.thumb", { "aria-hidden": "true" }), el = h("div.seg", { role: "radiogroup", "aria-label": name }, thumb);
  const place = (k) => { el.style.setProperty("--n", opts.length); el.style.setProperty("--k", Math.max(0, opts.findIndex(([v]) => v === k))); };
  // (as radio buttons are, by keyboard: one stop for the group, on what's chosen, and the arrow keys move the choice)
  const pick = (b, v, label) => {
    for (const x of el.querySelectorAll("button")) { const on = x.textContent === label; x.setAttribute("aria-checked", String(on)); x.tabIndex = on ? 0 : -1; }
    place(v); onpick(v);
  };
  for (const [v, label] of opts) el.append(h("button", { type: "button", role: "radio", "aria-checked": String(v === value), tabindex: v === value ? "0" : "-1", onclick: (e) => pick(e.currentTarget, v, label) }, label));
  el.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return;
    e.preventDefault();
    const bs = [...el.querySelectorAll("button")], i = bs.indexOf(scope.activeElement), j = (Math.max(0, i) + step + bs.length) % bs.length;
    bs[j].focus(); pick(bs[j], opts[j][0], opts[j][1]);
  });
  if (!opts.some(([v]) => v === value)) el.querySelector("button")?.setAttribute("tabindex", "0");
  place(value);
  return el;
}
// (each set of units at once: the UK's, metric, or the US's)
const UNIT_SETS = [["uk", "UK", { temp: "c", wind: "mph", precip: "mm", pressure: "hpa", clock: "24" }], ["metric", "Metric", { temp: "c", wind: "kmh", precip: "mm", pressure: "hpa", clock: "24" }],
  ["us", "US", { temp: "f", wind: "mph", precip: "in", pressure: "inhg", clock: "12" }]];
function unitsView() {
  const m = S.me, u = { ...unitsHere(), ...(m.prefs.units || {}) };
  const set = UNIT_SETS.find(([, , x]) => Object.entries(x).every(([k, v]) => u[k] === v))?.[0] || "";
  const t = u.temp === "f" ? "52°F" : "11°", wind = { mph: "12 mph", kmh: "19 km/h", ms: "5 m/s", kn: "10 knots" }[u.wind], rain = u.precip === "in" ? "0.1 in" : "2 mm", at = u.clock === "12" ? "8:30 am" : "08:30";
  return { title: "Units", body: [
    h("p", { text: "For Weather, on every device it’s signed in on: forecasts, the map and notifications." }),
    h("div.units", {}, h("div.unit", {}, h("span", { text: "All at once" }), ((el) => { if (!set) el.classList.add("none"); return el; })(seg("All at once", UNIT_SETS.map(([k, l]) => [k, l]), set, (v) => setPrefs({ units: UNIT_SETS.find(([k]) => k === v)[2] }, prefsOut.units, () => Sheet.stack.at(-1) === unitsView && redraw()))))),
    h("div.units", {}, UNIT_OPTS.map(([k, label, opts]) => h("div.unit", {}, h("span", { text: label }), seg(label, opts, u[k], (v) => setPrefs({ units: { [k]: v } }, prefsOut.units, () => Sheet.stack.at(-1) === unitsView && redraw()))))),
    h("div.group", {}, h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: `${t}, wind ${wind}, ${rain} of rain by ${at}` }), h("small", { text: "How Weather says it, with these" })))),
  ] };
}

// What a sheet couldn't fetch, said, with Try Again (drop: what's kept of it let go, so it's asked afresh as the sheet's
// drawn again); and asked afresh by itself once the device is back online (below, unfail)
const failed = (text, drop) => h("div.group", {}, h("div.empty", { text }),
  h("button.row.action", { type: "button", onclick: () => { drop(); redraw(); } }, "Try Again"));

// ---- Notifications, every app's, in one place (functions/api/account notify): Quiet Hours, every app keeps to; and a
// folder for each app, with everything it can tell you, and how (a notification, an email). The apps keep none of it:
// each one's menu has a Notifications row that opens its folder here. Turning notifications on on a device is the one
// thing an app does itself (a phone asks each app for itself): a folder says how many devices it's on, and opens the
// app to turn it on where it isn't ----
let NT = null, ntFor = null, ntAt = 0, ntSeq = 0, ntPlace = null, MAILN = null;
const ntViews = () => [notifyView, todayNotifyView, chatNotifyView, weatherNotifyView, wxPlaceView, wxBriefView, fitnessNotifyView, marketsNotifyView, mailNotifyView, emailsView];
const onNt = () => ntViews().includes(Sheet.stack.at(-1));
const tzHere = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
// (what was last fetched, at once, and fetched again behind it; another account's never shown)
function ntFetch() {
  if (ntFor !== S.me.id) { NT = null; ntAt = 0; ntFor = S.me.id; MAILN = null; }
  if (!NT || Date.now() - ntAt > 5000) {
    ntAt = Date.now();
    const s = ++ntSeq, who = S.me.id;
    call("notify").then((r) => { if (who === S.me?.id && s === ntSeq) { NT = r; quietKept(); if (onNt()) redraw(); } },
      (e) => { if (who === S.me?.id && !NT) { NT = { error: e.message }; if (onNt()) redraw(); } });
  }
  return NT;
}
const ntWait = (title, left) => {
  const n = ntFetch();
  if (!n) return { title, left, body: [h("div.empty", { "aria-busy": "true" }, h("span.spin"))] };
  if (n.error) return { title, left, body: [failed(n.error, () => { NT = null; })] };
  return null;
};
// a change, kept as it's made (put back, and why, if it can't be)
async function ntChange(input, patch) {
  const letGo = input && hold(input);
  ntSeq++;
  try { NT = await call("notify", { method: "PATCH", body: patch }); quietKept(); }
  catch (e) { if (input?.type === "checkbox") input.checked = !input.checked; toast(e.message, true); }
  finally { if (onNt()) redraw(); letGo?.(); }
}
// (Quiet Hours as Preferences says them, kept in step with what's here: that row drawn again once they've changed)
function quietKept() {
  const q = NT?.quiet, m = S.me;
  if (!q || !m?.prefs || ntFor !== m.id) return;
  const now = { on: !!q.on, from: q.from, to: q.to };
  if (JSON.stringify(now) === JSON.stringify(m.prefs.quiet || null)) return;
  m.prefs.quiet = now; patch();
}
const ntSwitch = (id, on, patch, disabled = false) => {
  const el = h("input.switch", { type: "checkbox", role: "switch", id, name: id, checked: !!on, disabled });
  el.onchange = () => ntChange(el, patch(el.checked));
  return el;
};
// a choice from a list, as a row (pick: a select; said: what it shows)
const pickRow = (title, sel, said) => h("label.row.plain.info.pick", {}, h("span.tx", {}, h("b", { text: title })), h("span.val", { text: said }), icon("chev", 16, 2.4), sel);
const hhmm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
const QUARTERS = Array.from({ length: 96 }, (_, i) => hhmm(i * 15));
// (the account's own: its icon, beside the apps')
const appImg = (id) => (id === "mail" ? MAIL_ICON : id === "account" ? identityAsset("/icon.svg") : identityAsset(`/apps/${id}.png`));
const appRow = (id, title, sub, onclick) => h("button.row.app-row", { type: "button", onclick, "data-k": title },
  h("img.ic-img", { src: appImg(id), alt: "" }), h("span.tx", {}, h("b", { text: title }), sub && h("small", { text: sub })), h("span.chev", {}, icon("chev", 16, 2.4)));
// (a folder's head: the app, and how many devices it can tell you on; none, the way to turn it on there)
const devicesSaid = (n) => (n ? `On ${n === 1 ? "1 device" : `${n} devices`}` : "Not on any device yet");
// (opened from that app, which asks once it's back in sight: back to it, not a second copy of it opened here)
const ntHead = (id, name, on) => [h("div.app-head.set", {}, h("img", { src: appImg(id), alt: "", width: 64, height: 64 }), h("b", { text: name }), h("span", { text: devicesSaid(on) })),
  !on && (fromApp() === id && HANDOFF?.asks && HANDOFF.open === `notify-${id}`
    ? h("button.pill.open-in", { type: "button", onclick: () => backToApp("#notify") }, `Turn On in ${name}`, icon("open", 15, 2.6))
    : h("a.pill.open-in", { href: siteUrl(APPS[id].sub) + "#notify" }, `Turn On in ${name}`, icon("open", 15, 2.6)))];
// (opened from the app itself: the way back to it)
const ntBack = (id) => (fromApp() === id && HANDOFF?.open === `notify-${id}` ? h("button.link.back.toapp", { type: "button", onclick: backToApp }, icon("back", 22, 2.4), APPS[id].name) : null);
const and2 = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a.at(-1)}` : a[0] || "");
const CHAT_PIGEONS = ["landed", "takeoff", "rerouted", "lost", "delays"];
// (with pigeons off, the kinds that are only about flights aren't shown: letters still land, so "A pigeon lands" stays)
const CHAT_FLIGHTS = ["takeoff", "rerouted", "lost", "delays", "moments", "streaks", "weekly"];
const chatKinds = (pigeons) => (pigeons === false ? IF_NOTIFY.filter(([k]) => !CHAT_FLIGHTS.includes(k)) : IF_NOTIFY);
function chatSaid(c) { const ks = chatKinds(c.pigeons), on = ks.filter(([k]) => c.kinds[k]).length; return on ? `${on} of ${ks.length}${c.email ? ", and by email" : ""}` : "None"; }
function wxSaid(w) {
  const what = [w.places.some((p) => p.warn) && "warnings", w.places.some((p) => p.rain) && "rain", w.brief && `briefing at ${w.briefAt}`, w.solar?.alert && "your panels"].filter(Boolean);
  return what.length ? cap(and2(what)) : "None";
}
const todaySaid = (t) => (t.on ? `Morning at ${hhmm(t.at ?? 420)}` : "None");
// (while Today's morning notification is on, on a device: it comes instead of Weather's briefing and Fitness's reminder)
const todayInstead = () => !!(NT?.today?.on && NT.today.devices);
const fxNotifySaid = (f) => (f.morning ? `Morning reminder${f.at != null ? ` at ${hhmm(f.at)}` : ""}` : "None");
const mkNotifySaid = (m) => [!m?.off && m?.alerts?.length ? `${m.alerts.length} price ${m.alerts.length === 1 ? "alert" : "alerts"}` : null, m?.wrap ? "Evening wrap" : null].filter(Boolean).join(" · ") || (m?.off ? "Off" : "None");
const ntSaid = (n) => (n?.quiet?.on ? `Quiet ${hh(n.quiet.from)}–${hh(n.quiet.to)}` : null);

function notifyView() {
  const w = ntWait("Notifications"); if (w) return w;
  const q = NT.quiet;
  const hour = (k, title) => {
    const sel = h("select", { "aria-label": title, id: `nt-${k}`, name: k }, Array.from({ length: 24 }, (_, i) => h("option", { value: String(i), selected: q[k] === i, text: hh(i) })));
    sel.onchange = () => ntChange(sel, { quiet: { [k]: Number(sel.value), tz: tzHere() } });
    return pickRow(title, sel, hh(q[k]));
  };
  // (the day, with Quiet Hours on it and the morning notification marked: on a computer)
  const day = q.on && pane() && (() => {
    const bar = h("div.day24", { role: "img", "aria-label": `Quiet from ${hh(q.from)} to ${hh(q.to)}` }), at = (x) => `${(x / 24) * 100}%`;
    const band = (a, b) => { const i = h("i.q"); i.style.left = at(a); i.style.width = at(b - a); bar.append(i); };
    if (q.from < q.to) band(q.from, q.to); else { band(q.from, 24); band(0, q.to); }
    if (NT.today?.on) { const mk = h("i.m"); mk.style.left = `${((NT.today.at ?? 420) / 1440) * 100}%`; bar.append(mk); }
    return h("div.row.plain.day-row", {}, bar, h("div.ax", {}, ["00", "06", "12", "18", "24"].map((x) => h("span", { text: x }))));
  })();
  return { title: "Notifications", body: [cols([
    h("div.group", {},
      switchRow({ icon: "moon", tint: "indigo", title: "Quiet Hours", sub: q.on ? `${hh(q.from)} to ${hh(q.to)}, every app` : "Nothing buzzes overnight, or whenever suits",
        input: ntSwitch("nt-quiet", q.on, (v) => ({ quiet: { on: v, tz: tzHere() } })) }),
      day, q.on && hour("from", "From"), q.on && hour("to", "To")),
    // (messages are held too, and told when they end; with pigeons off, letters rather than pigeons)
    q.on && h("p.hint", { text: `Messages and ${NT.chat?.pigeons === false ? "letters" : "pigeons"} that come meanwhile buzz when they end; rain alerts, your panels and new mail stay quiet. Warnings still come.` })],
    [h("h4.app-k", { text: "Apps" }),
    h("div.group", {},
      NT.today && appRow("today", "Today", todaySaid(NT.today), () => pushSheet(todayNotifyView)),
      appRow("inflight", "Chat", chatSaid(NT.chat), () => pushSheet(chatNotifyView)),
      appRow("weather", "Weather", wxSaid(NT.weather), () => pushSheet(weatherNotifyView)),
      appRow("fitness", "Fitness", fxNotifySaid(NT.fitness), () => pushSheet(fitnessNotifyView)),
      NT.markets && appRow("markets", "Markets", mkNotifySaid(NT.markets), () => pushSheet(marketsNotifyView)),
      // (Mail's asked afresh each time it's opened, where it couldn't answer before)
      NT.mail && appRow("mail", "Mail", "New mail, for each of your addresses", () => { if (MAILN?.error) MAILN = null; pushSheet(mailNotifyView); })),
    h("h4.app-k", { text: "By email" }),
    h("div.group", {}, row({ icon: "mail", tint: "blue", title: "Emails", value: emailsSaid(), onclick: () => pushSheet(emailsView) })),
    h("p.hint", { text: "Which emails each app sends you, in one list. Sign-in and security emails always come." })])] };
}
// ---- Emails: every email the apps can send you, in one list. Those that always come, and why; each app's, a switch
// for each kind (Chat's four, Weather's two, the account's word that a problem you reported is fixed); the apps that
// only tell your phone; all of them off, or back on, at once. Until the email's confirmed, the switches wait, and the
// confirm link's a tap away. (The apps' footers link here: #open=emails) ----
const emailList = () => {
  const c = NT.chat?.emails || {}, w = NT.weather?.email || {}, a = NT.account || {}, pigeons = NT.chat?.pigeons !== false;
  return [["chat", "messages", c.messages], ["chat", "landed", c.landed], ["chat", "requests", c.requests], ...(pigeons ? [["chat", "weekly", c.weekly]] : []),
    ["weather", "warn", w.warn], ["weather", "brief", w.brief], ["account", "fixed", a.fixed !== false]];
};
function emailsSaid(app) {
  if (!NT?.emailOk) return "Confirm your email first";
  const l = emailList().filter(([x]) => !app || x === app);
  return `${l.filter(([, , on]) => on).length} of ${l.length} on`;
}
function emailsView() {
  const w = ntWait("Emails"); if (w) return w;
  const ok = !!NT.emailOk, C = NT.chat, W = NT.weather, off = C.pigeons === false, m = S.me;
  const sw = (id, title, sub, on, patch) => switchRow({ title, sub, input: ntSwitch(id, ok && on, patch, !ok) });
  const always = (title, sub) => h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: title }), h("small", { text: sub })), h("span.val.lock", {}, icon("lock", 16, 2.2)));
  const phoneOnly = (id, name) => h("div.row.plain.info.app-row", {}, h("img.ic-img", { src: appImg(id), alt: "" }), h("span.tx", {}, h("b", { text: name })), h("span.val", { text: "No emails" }));
  const count = (app) => ok ? h("span.n", { text: emailsSaid(app).replace(" on", "") }) : null;
  const head = (id, name, app) => h("h4.app-k", {}, h("img", { src: appImg(id), alt: "" }), name, count(app));
  const warned = W.places.filter((p) => p.warn).map((p) => p.name);
  const all = emailList(), anyOn = all.some(([, , on]) => on);
  const flip = (v) => ({ chat: { emails: Object.fromEntries(["messages", "landed", "requests", ...(off ? [] : ["weekly"])].map((k) => [k, v])) }, weather: { email: { warn: v, brief: v } }, account: { fixed: v } });
  const send = h("button.pill", { type: "button", onclick: async (e) => {
    try { confirmSent(await busy(e.currentTarget, "Sending…", () => post("email/confirm-send"))); toast(`A link is on its way to ${m.email}.`); } catch (err) { toast(err.message, true); }
  } }, "Send Link");
  return { title: "Emails", body: [
    h("div.app-head.set", {}, h("span.mail-tile", {}, icon("mail", 38, 1.9)), h("b", { text: "Emails" }), h("span", { text: `To ${m.email}` })),
    !ok && h("div.group", {}, h("div.row.plain.info.confirm-row", {}, h("span.tx", {}, h("b", { text: "Confirm your email" }), h("small", { text: "Emails from the apps start once you have." })), send)),
    cols([h("h4.app-k", { text: "Always sent" }),
    h("div.group", {},
      always("A sign-in from a new device", "With “This wasn’t me”, in case it wasn’t"),
      always("Password, passkey and email changes", "And a link to reset a forgotten password"),
      always("Deleting your account", "Reminders before, and a note once it’s done")),
    h("p.hint", { text: "These can’t be turned off, so you’d always know if someone else got into your account." }),
    head("inflight", "Chat", "chat"),
    h("div.group", {},
      sw("em-c-messages", "New messages", "Still unread after 10 minutes", C.emails.messages, (v) => ({ chat: { emails: { messages: v } } })),
      sw("em-c-landed", off ? "A letter lands" : "A pigeon lands", "Still unread after 10 minutes", C.emails.landed, (v) => ({ chat: { emails: { landed: v } } })),
      sw("em-c-requests", "Friend requests", "When someone asks to be friends", C.emails.requests, (v) => ({ chat: { emails: { requests: v } } })),
      !off && sw("em-c-weekly", "Your week in flight", "Sunday evening: miles, pigeons, badges", C.emails.weekly, (v) => ({ chat: { emails: { weekly: v } } }))),
    h("p.hint", { text: "At most one email every half hour, and none during Quiet Hours." })],
    [head("weather", "Weather", "weather"),
    h("div.group", {},
      sw("em-w-warn", "Official warnings", warned.length ? `For ${and2(warned)}, as they’re issued` : "Turn warnings on for a place to get these", W.email.warn, (v) => ({ weather: { email: { warn: v } } })),
      sw("em-w-brief", "Morning briefing", W.brief ? `${W.briefAt} · ${W.brief.name}` : "Turn the briefing on in Weather’s notifications", W.email.brief, (v) => ({ weather: { email: { brief: v } } }))),
    head("account", "Account", "account"),
    h("div.group", {}, sw("em-a-fixed", "A problem you reported is fixed", "With a link to where it stands", NT.account?.fixed !== false, (v) => ({ account: { fixed: v } }))),
    h("h4.app-k", { text: "Phone only" }),
    h("div.group", {}, phoneOnly("today", "Today"), phoneOnly("fitness", "Fitness"), NT.markets && phoneOnly("markets", "Markets"), NT.mail && phoneOnly("mail", "Mail")),
    h("p.hint", { text: "These only notify your phone. What they tell you is in each app’s Notifications." })]),
    ok && h("button.btn.quiet.all-off", { type: "button", onclick: (e) => ntChange(e.currentTarget, flip(!anyOn)) }, anyOn ? "Turn Off All of These" : "Turn All of These Back On"),
    h("p.hint.center", { text: "Every email also has a link at the bottom to turn its kind off." })] };
}
// InFlite Today: its morning notification, on or off, and when (for every device it's on); what's in it is chosen in
// Today itself, with a look at how it will read (functions/_todayapp.js)
function todayNotifyView() {
  const back = ntBack("today"), w = ntWait("Today", back); if (w) return w;
  const T = NT.today || { on: false, at: 420, devices: 0 }, at = T.at ?? 420;
  const when = h("select", { "aria-label": "At", id: "nt-t-at", name: "at" }, QUARTERS.map((t, i) => h("option", { value: String(i * 15), selected: i * 15 === at - (at % 15), text: t })));
  when.onchange = () => ntChange(when, { today: { at: Number(when.value) } });
  return { title: "Today", quiet: true, left: back, body: [
    ...ntHead("today", "Today", T.devices),
    h("div.group", {},
      switchRow({ icon: "sun", tint: "amber", title: "Morning Notification", sub: "Your day from every app, in one", input: ntSwitch("nt-t-on", T.on, (v) => ({ today: { on: v, tz: tzHere() } })) }),
      T.on && pickRow("At", when, hhmm(at)),
      h("a.row.plain", { href: siteUrl(APPS.today.sub) + "#morning", "data-k": "today-lines" }, h("span.tx", {}, h("b", { text: "Choose What’s in It" })), h("span.chev", {}, icon("chev", 16, 2.4)))),
    T.on && !T.devices && h("p.hint", { text: "Not on any of your devices yet: turn it on in Today, on each phone you want it on." }),
    h("p.hint", { text: "While it’s on, it comes instead of Weather’s morning briefing and Fitness’s morning reminder. It comes at its time, whatever your Quiet Hours." })] };
}
// Chat: which messages, pigeons and friends' doings tell you, how they read on the lock screen, and its emails (with
// pigeons off: messages, and letters that land, then friends)
function chatNotifyView() {
  const back = ntBack("inflight"), w = ntWait("Chat", back); if (w) return w;
  const c = NT.chat, off = c.pigeons === false, kind = ([k, t, sub]) => switchRow({ title: t, sub, input: ntSwitch(`nt-c-${k}`, c.kinds[k], (v) => ({ chat: { [k]: v } })) });
  const only = (ks) => ks.map((k) => IF_NOTIFY.find(([x]) => x === k));
  const test = h("button.row.plain.act", { type: "button", onclick: async (e) => {
    try { const r = await busy(e.currentTarget, "Sending…", () => call("notify/test", { method: "POST", body: {} })); toast(r.sent ? `Sent to ${r.sent === 1 ? "1 device" : `${r.sent} devices`}.` : "No device took it. Turn notifications on in Chat."); }
    catch (err) { toast(err.message, true); }
  } }, h("span.tx", {}, h("b", { text: "Send a Test Notification" })));
  return { title: "Chat", quiet: true, left: back, body: [
    ...ntHead("inflight", "Chat", c.on),
    ...(off ? [
      h("h4.app-k", { text: "Messages" }), h("div.group", {}, [...only(["messages"]), ["landed", "A pigeon lands", "Letters friends send by pigeon"]].map(kind)),
      h("h4.app-k", { text: "Friends" }), h("div.group", {}, only(["requests", "accepted", "reactions"]).map(kind))] : [
      h("h4.app-k", { text: "Messages" }), h("div.group", {}, only(["messages"]).map(kind)),
      h("h4.app-k", { text: "Pigeons" }), h("div.group", {}, IF_NOTIFY.filter(([k]) => CHAT_PIGEONS.includes(k)).map(kind)),
      h("h4.app-k", { text: "Friends" }), h("div.group", {}, IF_NOTIFY.filter(([k]) => k !== "messages" && !CHAT_PIGEONS.includes(k)).map(kind))]),
    h("h4.app-k", { text: "How they look" }),
    h("div.group", {}, switchRow({ title: "Names on the Lock Screen", sub: c.names ? "Who sent it, never what it says" : off ? "Just “Sent you a message”" : "Just “Sent you a message” or “A pigeon has landed”",
      input: ntSwitch("nt-c-names", c.names, (v) => ({ chat: { names: v } })) })),
    h("h4.app-k", { text: "Emails" }),
    h("div.group", {}, row({ icon: "mail", tint: "blue", title: "Emails", value: emailsSaid("chat"), onclick: () => pushSheet(emailsView) })),
    c.on > 0 && h("div.group", {}, test)] };
}
// Weather: each place's warnings and rain, the morning briefing, the sun on your panels, and its emails
function weatherNotifyView() {
  const back = ntBack("weather"), w = ntWait("Weather", back); if (w) return w;
  const W = NT.weather, said = (p) => [p.warn && "Warnings", p.rain && "Rain"].filter(Boolean).join(", ") || "Off";
  return { title: "Weather", quiet: true, left: back, body: [
    ...ntHead("weather", "Weather", W.on),
    h("h4.app-k", { text: "Places" }),
    W.places.length ? h("div.group", {}, W.places.map((p) => h("button.row.plain", { type: "button", "data-k": p.name, onclick: () => { ntPlace = p; pushSheet(wxPlaceView); } },
      h("span.tx", {}, h("b", { text: p.name })), h("span.val", { text: said(p) }), h("span.chev", {}, icon("chev", 16, 2.4)))))
      : h("div.group", {}, h("div.row.plain.info", {}, h("span.tx", {}, h("small", { text: "Save a place in Weather, and it’s here to choose what it tells you." })))),
    h("p.hint", { text: "Warnings: official ones, as they’re issued. Rain: a heads-up before it starts." }),
    h("h4.app-k", { text: "Every day" }),
    h("div.group", {},
      row({ icon: "sun", tint: "amber", title: "Morning Briefing", value: W.brief ? `${W.briefAt} · ${W.brief.name}` : "Off", onclick: () => pushSheet(wxBriefView) }),
      W.solar && switchRow({ icon: "sun", tint: "amber", title: "Your Panels", sub: "When the sun comes out on them", input: ntSwitch("nt-w-solar", W.solar.alert, (v) => ({ weather: { solar: v } })) })),
    todayInstead() && h("p.hint", { text: "Today’s morning notification comes instead of this on your devices; the briefing email still comes, if it’s on." }),
    h("h4.app-k", { text: "Emails" }),
    h("div.group", {}, row({ icon: "mail", tint: "blue", title: "Emails", value: emailsSaid("weather"), onclick: () => pushSheet(emailsView) }))] };
}
// (one place: its warnings, its rain)
function wxPlaceView() {
  const w = ntWait(ntPlace?.name || "Place"); if (w) return w;
  const p = NT.weather.places.find((x) => Math.abs(x.lat - ntPlace.lat) < 0.006 && Math.abs(x.lon - ntPlace.lon) < 0.006) || ntPlace;
  const at = { name: p.name, lat: p.lat, lon: p.lon };
  return { title: p.name, body: [h("div.group", {},
    switchRow({ icon: "alert", tint: "red", title: "Warnings", sub: "Official ones, as they’re issued", input: ntSwitch("nt-p-warn", p.warn, (v) => ({ weather: { place: { ...at, warn: v } } })) }),
    switchRow({ icon: "bell", tint: "blue", title: "Rain", sub: "A heads-up before it starts", input: ntSwitch("nt-p-rain", p.rain, (v) => ({ weather: { place: { ...at, rain: v } } })) }))] };
}
// (the morning briefing: on or off, for which place, and when)
function wxBriefView() {
  const w = ntWait("Morning Briefing"); if (w) return w;
  const W = NT.weather, places = W.places, spot = (p) => ({ name: p.name, lat: p.lat, lon: p.lon });
  const where = h("select", { "aria-label": "For", id: "nt-b-place", name: "place" }, places.map((p, i) => h("option", { value: String(i), selected: !!W.brief && Math.abs(p.lat - W.brief.lat) < 0.006 && Math.abs(p.lon - W.brief.lon) < 0.006, text: p.name })));
  where.onchange = () => ntChange(where, { weather: { brief: spot(places[Number(where.value)]) } });
  const when = h("select", { "aria-label": "At", id: "nt-b-at", name: "at" }, QUARTERS.map((t) => h("option", { value: t, selected: t === W.briefAt, text: t })));
  when.onchange = () => ntChange(when, { weather: { briefAt: when.value } });
  return { title: "Morning Briefing", body: [
    h("div.group", {},
      switchRow({ icon: "sun", tint: "amber", title: "Morning Briefing", sub: "The day ahead, each morning", input: ntSwitch("nt-b-on", !!W.brief, (v) => ({ weather: { brief: v ? spot(places[0]) : null } }), !places.length) }),
      W.brief && places.length && pickRow("For", where, W.brief.name), W.brief && pickRow("At", when, W.briefAt)),
    !places.length && h("p.hint", { text: "Save a place in Weather first." })] };
}
// Fitness: the morning reminder, on every phone it's on
function fitnessNotifyView() {
  const back = ntBack("fitness"), w = ntWait("Fitness", back); if (w) return w;
  const F = NT.fitness, at = F.at ?? 7 * 60;
  const when = h("select", { "aria-label": "At", id: "nt-f-at", name: "at" }, QUARTERS.map((t, i) => h("option", { value: String(i * 15), selected: i * 15 === at - (at % 15), text: t })));
  when.onchange = () => ntChange(when, { fitness: { at: Number(when.value) } });
  return { title: "Fitness", quiet: true, left: back, body: [
    ...ntHead("fitness", "Fitness", F.on),
    h("div.group", {},
      switchRow({ icon: "sun", tint: "amber", title: "Morning Reminder", sub: "Today’s session, or a rest day", input: ntSwitch("nt-f-on", F.morning, (v) => ({ fitness: { morning: v } })) }),
      F.morning && pickRow("At", when, hhmm(at))),
    todayInstead() && h("p.hint", { text: "Today’s morning notification comes instead, while it’s on." }),
    h("p.hint", { text: "Its words come from your plan in Fitness, so it needs Rhythm on there." })] };
}
// Markets: its price alerts, all on or off; and each holding's, set on its page there (here, only turned off)
function marketsNotifyView() {
  const back = ntBack("markets"), w = ntWait("Markets", back); if (w) return w;
  const M = NT.markets || { on: 0, off: false, alerts: [] };
  return { title: "Markets", quiet: true, left: back, body: [
    ...ntHead("markets", "Markets", M.on),
    h("div.group", {},
      switchRow({ icon: "bell", tint: "green", title: "Price Alerts", sub: "When something you hold moves a lot in a day", input: ntSwitch("nt-m-on", !M.off, (v) => ({ markets: { alerts: v } })) }),
      switchRow({ icon: "sun", tint: "amber", title: "Evening Wrap", sub: "How your day went, once your markets close", input: ntSwitch("nt-m-wrap", M.wrap !== false, (v) => ({ markets: { wrap: v } })) })),
    !M.off && M.alerts.length > 0 && h("h4.app-k", { text: "Alerts" }),
    !M.off && M.alerts.length > 0 && h("div.group", {}, M.alerts.map((a) => switchRow({ title: a.name, sub: `A move of ${a.pct}% or more in a day`, input: ntSwitch(`nt-m-${a.symbol.replace(/[^A-Za-z0-9]/g, "")}`, true, () => ({ markets: { off: a.symbol } })) }))),
    h("p.hint", { text: M.alerts.length ? "Turn an alert on from its page in Markets: Alert Me." : "Turn an alert on from a holding’s page in Markets: Alert Me." })] };
}
// Mail (the admin's): each address's new mail on or off, as Mail keeps them (asked of Mail itself, with this sign-in)
function mailNotifyView() {
  const back = ntBack("mail"), base = siteUrl(APPS.mail.sub).replace(/\/$/, "");
  const ask = (init) => fetch(`${base}/api/notify`, { credentials: "include", signal: AbortSignal.timeout(15000), ...init, headers: { "X-Inflite": "1", ...(init?.body ? { "Content-Type": "application/json" } : {}) } })
    .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Mail didn’t answer."); return j; });
  if (!MAILN) { MAILN = { wait: true }; ask().then((r) => { MAILN = r; if (Sheet.stack.at(-1) === mailNotifyView) redraw(); }, (e) => { MAILN = { error: e.message }; if (Sheet.stack.at(-1) === mailNotifyView) redraw(); }); }
  if (MAILN.wait) return { title: "Mail", left: back, body: [h("div.empty", { "aria-busy": "true" }, h("span.spin"))] };
  if (MAILN.error) return { title: "Mail", left: back, body: [...ntHead("mail", "Mail", 0).slice(0, 1), h("div.group", {}, h("div.empty", { text: `${MAILN.error} Open Mail, then come back.` })), h("a.pill.open-in", { href: siteUrl(APPS.mail.sub) }, "Open Mail", icon("open", 15, 2.6))] };
  const sw = (a) => {
    const el = h("input.switch", { type: "checkbox", role: "switch", id: `nt-m-${a.email}`, name: a.email, checked: a.notify });
    el.onchange = async () => { const letGo = hold(el); try { MAILN = await ask({ method: "PATCH", body: JSON.stringify({ email: a.email, notify: el.checked }) }); } catch (e) { el.checked = !el.checked; toast(e.message, true); } finally { redraw(); letGo(); } };
    return el;
  };
  return { title: "Mail", quiet: true, left: back, body: [
    ...ntHead("mail", "Mail", MAILN.on),
    h("h4.app-k", { text: "New mail to" }),
    h("div.group", {}, MAILN.addresses.map((a) => switchRow({ title: a.email, sub: a.name || null, input: sw(a) }))),
    h("p.hint", { text: "From people, not updates, unless an address is set to Updates in Mail." })] };
}
// ---- Chat's settings that are the account's (functions/api/account inflight): which notifications, how they read
// on the lock screen, quiet hours and email; who sees what; and who's blocked. Its own Settings opens them here
// (open=inflight), with the way back to it; a push on or off, its lock and haptics are each phone's, and stay in the app ----
// (ifFor: whose they are; ifSeq, ifBusy: what's been asked for, and the changes on their way; ifStale: a fetch dropped
// for one of those)
let IF = null, ifAt = 0, ifFor = null, ifSeq = 0, ifBusy = 0, ifStale = false;
// (a fetch dropped for a change: the sheet drawn again once the last change is back, from what that gave back, so the
// rows it didn't touch don't stay as they were cached; and, if one couldn't be kept, fetched again as it's drawn)
// (on any of its pages: the sheet's own, its notifications, who sees what, and who's blocked)
const onIf = () => [inflightView, ifPrivacyView, ifBlockedView].includes(Sheet.stack.at(-1));
const ifCaughtUp = () => { if (ifBusy || !ifStale) return; ifStale = false; if (onIf()) redraw(); };
const IF_NOTIFY = [["messages", "Messages", "When a friend sends you one"], ["landed", "A pigeon lands"], ["takeoff", "Takes off", "When a friend sends you one"], ["rerouted", "Changes course", "When a friend moves while yours is flying"],
  ["lost", "Is lost", "When Pigeon Death takes one of yours"], ["delays", "Weather delays", "When one flies into weather that makes it late"], ["requests", "Friend requests"],
  ["accepted", "Request accepted"], ["reactions", "Reactions", "When someone reacts to your message"], ["moments", "Mid-air moments", "Near misses, cheers, ships, and friends’ pigeons flying over you"],
  ["streaks", "Flight streaks", "A few hours before a streak with a friend runs out"], ["weekly", "Your week in flight", "Sunday evening: miles flown and badges earned"]];
const IF_PRIVACY = [["showOnline", "Show when I’m online"], ["showTyping", "Show when I’m typing", "Friends see dots while you write. Never the words, and never kept"], ["receipts", "Read receipts"], ["shareNews", "Share my news", "Ranks, streaks, new countries"],
  ["approxLocation", "Approximate location", "About 10 km, not exact"], ["shareTracker", "Live tracker", "On the public map, no names"]];
const hh = (n) => `${String(n).padStart(2, "0")}:00`;
// Chat's settings, fetched (what was last fetched, at once, and fetched again behind it; the sheet drawn again as it
// comes. Another account's, signed in here since, never shown; and what comes dropped if a change was made since it was
// asked for, or is still being made, as what that change gave back is newer) → the parts its pages are drawn with, or
// what to show while there are none
function ifParts(title) {
  if (ifFor !== S.me.id) { IF = null; ifAt = 0; ifFor = S.me.id; }
  if (!IF || Date.now() - ifAt > 5000) {
    ifAt = Date.now();
    const s = ++ifSeq, who = S.me.id;
    call("inflight").then((r) => {
      if (who !== S.me?.id) return;
      if (s === ifSeq && !ifBusy) { IF = r; if (onIf()) redraw(); } else { ifStale = true; ifCaughtUp(); }
    }, (e) => { if (who === S.me?.id && !IF) { IF = { error: e.message }; redraw(); } });
  }
  const back = title === "Chat" && HANDOFF?.open === "inflight" && fromApp() === "inflight"
    ? h("button.link.back.toapp", { type: "button", onclick: backToApp }, icon("back", 22, 2.4), "Chat") : null;
  if (!IF) return { wait: { title, left: back, body: [h("div.empty", { "aria-busy": "true" }, h("span.spin"))] } };
  if (IF.error) return { wait: { title, left: back, body: [failed(IF.error, () => { IF = null; })] } };
  const said = h("p.said", { role: "alert" });
  // a change, as it's made: kept, and what's kept shown (the switch put back, or the hour drawn again as it's kept, and
  // why, if it can't be). (input null: a choice of two, which holds nothing, drawn again if it can't be kept)
  const change = async (input, patch, after) => {
    const letGo = input ? hold(input) : () => {}; ifSeq++; ifBusy++;
    try { IF = await call("inflight", { method: "PATCH", body: patch }); after?.(); }
    catch (e) { ifAt = 0; if (input?.type === "checkbox") input.checked = !input.checked; else if (onIf()) redraw(); toast(e.message, true); }
    finally { ifBusy--; ifCaughtUp(); letGo(); }
  };
  const input = (key, on, patch, { after, disabled } = {}) => {
    const el = h("input.switch", { type: "checkbox", role: "switch", id: `if-${key}`, name: key, checked: !!on, disabled: !!disabled });
    el.onchange = () => change(el, patch(el.checked), after);
    return el;
  };
  const sw = (key, title, sub, on, patch, opts) => switchRow({ title, sub, input: input(key, on, patch, opts) });
  return { back, said, change, input, sw };
}
const hhRange = (n) => `${hh(n.quietFrom)}–${hh(n.quietTo)}`;
function inflightView() {
  const P = ifParts("Chat");
  if (P.wait) return P.wait;
  const n = IF.notify, ks = chatKinds(IF.pigeons), on = ks.filter(([k]) => n[k]).length, shared = IF_PRIVACY.filter(([k]) => k === "approxLocation" ? !IF.privacy[k] : IF.privacy[k]).length;
  return { title: "Chat", quiet: true, left: P.back, body: [
    setHead("inflight", "Chat"),
    // Pigeons, on or off (the sheet drawn again, as how new chats start is a choice only with them on; and the
    // notifications kept here dropped, and anything still coming for them, as Chat's folder there follows them), and how new chats start
    h("div.group", {},
      P.sw("pigeons", "Pigeons", "Letters that take real time to fly, with the map, birds and streaks", IF.pigeons, (v) => ({ pigeons: v }), { after: () => { NT = null; ntAt = 0; ntSeq++; if (onIf()) redraw(); } }),
      IF.pigeons && choiceRow({ icon: "bubble", tint: "amber", title: "New chats start as", opts: [["instant", "Instant"], ["pigeon", "By Pigeon"]], value: IF.newChats, w: 172,
        onpick: (v) => P.change(null, { newChats: v }) })),
    h("div.group", {},
      row({ icon: "bell", tint: "red", title: "Notifications", sub: n.quiet ? `Quiet ${hhRange(n)}` : null, value: `${on} of ${ks.length}`, onclick: () => pushSheet(chatNotifyView) })),
    h("h4.app-k", { text: "Privacy" }),
    h("div.group", {},
      row({ icon: "eye", tint: "teal", title: "Who sees what", value: shared === IF_PRIVACY.length ? "All shared" : shared ? `${shared} of ${IF_PRIVACY.length}` : "Nothing", onclick: () => pushSheet(ifPrivacyView) }),
      row({ icon: "block", tint: "grey", title: "Blocked", value: IF.blocked.length ? String(IF.blocked.length) : "No one", onclick: () => pushSheet(ifBlockedView) })),
    P.said,
    ...openIn("inflight", "Chat", "For Lock Chat and haptics, on each phone")] };
}
// who sees what (each works both ways)
function ifPrivacyView() {
  const P = ifParts("Who sees what");
  if (P.wait) return P.wait;
  return { title: "Who sees what", body: [
    h("div.group", {}, IF_PRIVACY.map(([k, t, sub]) => P.sw(k, t, sub, IF.privacy[k], (v) => ({ privacy: { [k]: v } })))),
    h("p.hint", { text: "Online, typing, read receipts and news work both ways: turn one off and you won’t see other people’s either. With online hidden, ticks still show, but not exactly when." }),
    P.said] };
}
// who's blocked, each to be unblocked
function ifBlockedView() {
  const P = ifParts("Blocked");
  if (P.wait) return P.wait;
  const rows = IF.blocked.length ? IF.blocked.map((b) => h("div.row.plain", { "data-id": b.id },
    h("span.ic.grey.initial", { text: String(b.name || b.handle).trim().charAt(0).toUpperCase() }),
    h("span.tx", {}, h("b", { text: b.name }), h("small", { text: `@${b.handle}` })),
    twice("Unblock", "Unblock?", async (btn) => {
      ifSeq++;
      try { IF = await busy(btn, "", () => call("inflight/block", { method: "DELETE", body: { id: b.id } })); redraw(); toast(`${b.name} is unblocked.`); }
      catch (e) { say(P.said, e.message); }
    }))) : [h("div.row.plain.info", {}, h("span.tx", {}, h("small", { text: "No one. Block someone from their chat in Chat." })))];
  return { title: "Blocked", body: [h("div.group", {}, rows), P.said] };
}

// ---- an app's settings sheet: its head, its rows, and the way into the app ----
const setHead = (id, name) => h("div.app-head.set", {}, h("img", { src: identityAsset(`/apps/${id}.png`), alt: "", width: 64, height: 64 }), h("b", { text: name }),
  h("span", { text: "Kept with your account, on every device" }));
// (what's set in the app itself, on each device: the way in, and what's there)
const openIn = (id, name, what) => [h("a.pill.open-in", { href: siteUrl(APPS[id].sub) }, `Open ${name}`, icon("open", 15, 2.6)), h("p.hint", { text: what })];
// a row that ends in a switch, or a choice of two (w: the choice's width)
const switchRow = ({ icon: ic, tint, title, sub, input }) => h("label.row.plain.info", {}, ic && h(`span.ic.${tint}`, {}, icon(ic, 19)),
  h("span.tx", {}, h("b", { text: title }), sub && h("small", { text: sub })), input);
function choiceRow({ icon: ic, tint, title, sub, opts, value, onpick, w }) {
  const el = seg(title, opts, value, onpick);
  el.classList.add("mini"); if (w) el.style.setProperty("--w", `${w}px`);
  return h("div.row.plain.info", {}, ic && h(`span.ic.${tint}`, {}, icon(ic, 19)), h("span.tx", {}, h("b", { text: title }), sub && h("small", { text: sub })), el);
}

// ---- Weather's settings that are the account's (functions/api/account weather), signed in and kept with it: its units
// (the page's own Units), its commute and whether its forecast is tuned for where you are. Its own Settings opens them
// here (open=weather), with the way back to it; its notifications (each device's), best times, look and the order of its
// page are set in Weather ----
let WXS = null, wxFor = null, wxAt = 0;
function weatherSetView() {
  if (wxFor !== S.me.id) { WXS = null; wxAt = 0; wxFor = S.me.id; }
  if (!WXS || Date.now() - wxAt > 5000) {
    wxAt = Date.now();
    const who = S.me.id;
    call("weather").then((r) => { if (who === S.me?.id) { WXS = r; if (Sheet.stack.at(-1) === weatherSetView) redraw(); } },
      (e) => { if (who === S.me?.id && !WXS) { WXS = { error: e.message }; redraw(); } });
  }
  const back = HANDOFF?.open === "weather" && fromApp() === "weather"
    ? h("button.link.back.toapp", { type: "button", onclick: backToApp }, icon("back", 22, 2.4), "Weather") : null;
  if (!WXS) return { title: "Weather", left: back, body: [h("div.empty", { "aria-busy": "true" }, h("span.spin"))] };
  if (WXS.error) return { title: "Weather", left: back, body: [failed(WXS.error, () => { WXS = null; })] };
  // a change, kept as it's made (put back, and why, if it can't be)
  const change = async (input, patch) => {
    const letGo = hold(input);
    try { WXS = await call("weather", { method: "PATCH", body: patch }); }
    catch (e) { if (input.type === "checkbox") input.checked = !input.checked; toast(e.message, true); }
    finally { if (Sheet.stack.at(-1) === weatherSetView) redraw(); letGo(); }
  };
  const sw = (id, on, patch) => {
    const input = h("input.switch", { type: "checkbox", role: "switch", id, name: id, checked: !!on });
    input.onchange = () => change(input, patch(input.checked));
    return input;
  };
  // (a time, each quarter of an hour)
  const at = (k, title) => {
    const times = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`), v = WXS.commute[k];
    if (!times.includes(v)) times.push(v), times.sort();
    const sel = h("select", { "aria-label": title, id: `wx-${k}`, name: k }, times.map((t) => h("option", { value: t, selected: t === v, text: t })));
    const val = h("span.val", { text: v });
    sel.onchange = () => { val.textContent = sel.value; change(sel, { commute: { [k]: sel.value } }); };
    return h("label.row.plain.info.pick", {}, h("span.tx", {}, h("b", { text: title })), val, icon("chev", 16, 2.4), sel);
  };
  const c = WXS.commute, u = { ...unitsHere(), ...(S.me.prefs.units || {}) };
  return { title: "Weather", quiet: true, left: back, body: [
    setHead("weather", "Weather"),
    h("div.group", {},
      row({ icon: "ruler", tint: "blue", title: "Units", value: unitsSaid(u), onclick: () => pushSheet(unitsView) }),
      switchRow({ icon: "chart", tint: "indigo", title: "Tune the forecast", sub: "For how it’s been here lately", input: sw("wx-tune", WXS.tune, (v) => ({ tune: v })) }),
      switchRow({ icon: "car", tint: "amber", title: "Commute", sub: "Weekdays, in Highlights", input: sw("wx-commute", c.on, (v) => ({ commute: { on: v } })) }),
      c.on && at("am", "Leave"), c.on && at("pm", "Return")),
    h("div.group", {}, row({ icon: "bell", tint: "red", title: "Notifications", onclick: () => pushSheet(weatherNotifyView) })),
    ...openIn("weather", "Weather", "For best times, its look and your page")] };
}

// ---- Fitness's settings that are the account's (functions/api/account fitness): kilometres or miles, and whether it
// asks how you are each morning; and everything it keeps, as files, in one zip. Its own Settings opens them here
// (open=fitness), with the way back to it; its look and its morning reminder are each phone's, and stay in the app ----
let FX = null, fxFor = null, fxAt = 0;
function fitnessSetView() {
  if (fxFor !== S.me.id) { FX = null; fxAt = 0; fxFor = S.me.id; }
  if (!FX || Date.now() - fxAt > 5000) {
    fxAt = Date.now();
    const who = S.me.id;
    call("fitness").then((r) => { if (who === S.me?.id) { FX = r; if (Sheet.stack.at(-1) === fitnessSetView) redraw(); } },
      (e) => { if (who === S.me?.id && !FX) { FX = { error: e.message }; redraw(); } });
  }
  const back = HANDOFF?.open === "fitness" && fromApp() === "fitness"
    ? h("button.link.back.toapp", { type: "button", onclick: backToApp }, icon("back", 22, 2.4), "Fitness") : null;
  if (!FX) return { title: "Fitness", left: back, body: [h("div.empty", { "aria-busy": "true" }, h("span.spin"))] };
  if (FX.error) return { title: "Fitness", left: back, body: [failed(FX.error, () => { FX = null; })] };
  const said = h("p.said", { role: "alert" });
  // a change, kept as it's made (put back, and why, if it can't be)
  const change = async (patch, undo) => {
    say(said, "");
    try { FX = await call("fitness", { method: "PATCH", body: patch }); }
    catch (e) { undo?.(); toast(e.message, true); }
  };
  // (none chosen yet: the app goes by the phone's region, as it says)
  const here = /-(US|LR|MM)\b/i.test(navigator.language || "") ? "imperial" : "metric";
  const ask = h("input.switch", { type: "checkbox", role: "switch", id: "fx-ask", name: "ask", checked: FX.ask });
  ask.onchange = async () => { const letGo = hold(ask); await change({ ask: ask.checked }, () => { ask.checked = !ask.checked; }); letGo(); };
  const fx = (k) => FX[k] || {};
  return { title: "Fitness", quiet: true, left: back, body: [
    setHead("fitness", "Fitness"),
    h("h4.app-k", { text: "Sources" }),
    h("div.group", {},
      row({ icon: "watch", tint: "garmin", title: "Garmin Connect", sub: fxSaid(fx("garmin"), "Your rides and nights, in by themselves"), onclick: () => pushSheet(fxGarminView) }),
      fx("strava").ready !== false && row({ icon: "wave", tint: "strava", title: "Strava", sub: fxSaid(fx("strava"), "What you record on Strava, in by itself"), onclick: () => pushSheet(fxStravaView) }),
      row({ icon: "heart", tint: "health", title: "Apple Health", sub: fx("health").on ? (fx("health").last ? `Last sent ${ago(fx("health").last)}` : "Waiting for the Shortcut’s first morning") : "Your nights from your Apple Watch, by a Shortcut", onclick: () => pushSheet(fxHealthView) }),
      (FX.devices || []).length > 0 && row({ icon: "watch", tint: "grey", title: "Devices", value: String(FX.devices.length), onclick: () => pushSheet(fxDevicesView) })),
    h("h4.app-k", { text: "Preferences" }),
    h("div.group", {},
      // (none chosen yet: the app goes by the phone's region, as it says)
      choiceRow({ icon: "ruler", tint: "blue", title: "Distances", sub: FX.units ? null : "From your phone’s region", opts: [["metric", "km"], ["imperial", "mi"]], value: FX.units || here, onpick: (v) => change({ units: v }, () => redraw()), w: 104 }),
      choiceRow({ icon: "map", tint: "teal", title: "Ride maps", sub: "From OpenFreeMap, which sees where", opts: [["tap", "On tap"], ["always", "Always"]], value: FX.maps || "tap", onpick: (v) => change({ maps: v }, () => redraw()), w: 150 }),
      switchRow({ icon: "sun", tint: "amber", title: "Ask how I am", sub: "Each morning, on Today", input: ask })),
    h("div.group", {}, h("button.row", { type: "button", onclick: (e) => exportFitness(e.currentTarget, said) },
      h("span.ic.green", {}, icon("download", 19)), h("span.tx", {}, h("b", { text: "Export everything" }), h("small", { text: "Every file and workout, in one zip" })),
      h("span.get", {}, icon("download", 20, 2.2)))),
    h("div.group", {}, row({ icon: "bell", tint: "red", title: "Notifications", onclick: () => pushSheet(fitnessNotifyView) })),
    said,
    ...openIn("fitness", "Fitness", "For uploading files, on each phone")] };
}
// (a connection, said: whose, and when it last looked)
function fxSaid(c, off) {
  if (!c.on) return c.n ? `Not connected · ${c.n === 1 ? "1 activity" : `${c.n} activities`} from before` : off;
  if (!c.ok) return c.said === "revoked" || c.said === "expired" ? "Stopped letting Fitness in: connect again" : "Connected, but not answering";
  return `${c.name ? `${c.name} · ` : "Connected · "}${c.last ? `checked ${ago(c.last)}` : "connected"}`;
}
// Disconnecting, or clearing up after: what it brought in kept, or removed (not yours, say)
function fxLeave(kind, label) {
  const c = FX[kind] || {}, n = c.n || 0;
  if (!c.on && !n) return null;
  const go = async (b, acts) => {
    try { const r = await busy(b, acts ? "Removing…" : "Disconnecting…", () => call(`fitness/${kind}${acts ? "?acts=1" : ""}`, { method: "DELETE" })); FX = r;
      stepBack(); toast([c.on && `Disconnected from ${label}`, acts && `${r.gone === 1 ? "1 activity" : `${r.gone || 0} activities`} removed`].filter(Boolean).join("; ")); }
    catch (e) { if (!e.quiet) toast(e.message, true); }
  };
  const sure = h("div.group", { hidden: true },
    c.on && h("button.row.plain.act", { type: "button", onclick: (e) => go(e.currentTarget, false) }, h("span.tx", {}, h("b", { text: n ? `Disconnect, and keep its ${n === 1 ? "activity" : `${n} activities`}` : "Disconnect" }))),
    n > 0 && h("button.row.plain.act.danger", { type: "button", onclick: (e) => go(e.currentTarget, true) }, h("span.tx", {}, h("b", { text: `${c.on ? "Disconnect, and remove" : "Remove"} ${n === 1 ? "the activity" : `all ${n} activities`} from ${label}` }))));
  const first = h("button.row.plain.act.danger", { type: "button", onclick: (e) => { e.currentTarget.closest(".group").hidden = true; sure.hidden = false; } }, h("span.tx", {}, h("b", { text: c.on ? "Disconnect" : `Remove what ${label} brought in` })));
  return [h("h4.app-k", { text: c.on ? "Disconnecting" : `From ${label} before` }), h("div.group", {}, first), sure,
    h("p.hint", { text: c.on ? "New activities stop coming in. You choose whether the ones it brought in stay." : `${n === 1 ? "1 activity" : `${n} activities`} in Fitness came from ${label}. If they’re not yours, remove them.` })];
}
const fxStat = (k, v) => h("div.row.plain", {}, h("span.tx", {}, h("b", { text: k })), h("span.val", { text: v }));
// Garmin Connect: your Personal API key, pasted (locked with your account, never shown again)
function fxGarminView() {
  const c = FX.garmin || {};
  if (!c.on) {
    const key = h("input", { type: "password", id: "fx-garmin-key", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Personal API key" });
    const btn = h("button.btn", { type: "button", onclick: async () => {
      if (!key.value.trim()) return key.focus();
      try { FX = await busy(btn, "Connecting…", () => call("fitness/garmin", { method: "POST", body: { key: key.value } })); key.value = ""; redraw(); toast("Connected: your rides come in as you open Fitness"); }
      catch (e) { if (!e.quiet) toast(e.message, true); }
    } }, "Connect");
    return { title: "Garmin Connect", body: [
      h("p", { text: "Your rides, runs and swims, and your nights, in Fitness by themselves." }),
      h("ol.steps-list", {}, h("li", { text: "In Garmin Connect: Settings › Personal API Key › Create" }), h("li", { text: "Copy it, and paste it here: Garmin shows it only once" })),
      field("Personal API key", key), btn,
      h("p.hint", { text: "Kept locked with your account and never shown again. Garmin’s personal keys only read: Fitness brings in the last six months, then each new one." }),
      ...(fxLeave("garmin", "Garmin") || [])] };
  }
  const all = h("button.btn.quiet", { type: "button", onclick: async () => {
    try { FX = await busy(all, "Starting…", () => call("fitness/garmin/all", { method: "POST" })); redraw(); toast("All your rides are coming in: open Fitness to see them"); }
    catch (e) { if (!e.quiet) toast(e.message, true); }
  } }, c.back ? "Carry on bringing them in" : "Bring in all your rides");
  return { title: "Garmin Connect", body: [
    h("div.group", {}, fxStat("Status", fxSaid(c, "")), fxStat("Activities from it", String(c.n || 0))),
    all, h("p.hint", { text: c.back ? "Part way through all your history: it carries on by itself." : "Everything on Garmin Connect, not just the last six months, oldest first. Carries on by itself." }),
    ...(fxLeave("garmin", "Garmin") || [])] };
}
// Strava: its own page to say yes on, which sends you back to Fitness, the rides coming in
function fxStravaView() {
  const c = FX.strava || {};
  const go = h("button.btn.strava", { type: "button", onclick: async () => {
    try { const { url } = await busy(go, "Opening Strava…", () => call("fitness/strava", { method: "POST" })); location.assign(url); }
    catch (e) { if (!e.quiet) toast(e.message, true); }
  } }, c.on ? "Connect with Strava again" : "Connect with Strava");
  if (!c.on) return { title: "Strava", body: [
    h("p", { text: "Your rides, runs and swims from Strava, in Fitness by themselves: the last six months, then each new one." }),
    go, h("p.hint", { text: "Strava shows its own page, so you see whose Strava it is; then you’re back in Fitness, the rides coming in. Fitness only reads: it never posts to Strava." }),
    ...(fxLeave("strava", "Strava") || []), h("p.hint.powered", { text: "Powered by Strava" })] };
  const all = h("button.btn.quiet", { type: "button", onclick: async () => {
    try { FX = await busy(all, "Starting…", () => call("fitness/strava/all", { method: "POST" })); redraw(); toast("All your rides are coming in: open Fitness to see them"); }
    catch (e) { if (!e.quiet) toast(e.message, true); }
  } }, c.back ? "Carry on bringing them in" : "Bring in all your rides");
  return { title: "Strava", body: [
    h("div.group", {}, fxStat("Status", fxSaid(c, "")), fxStat("Activities from it", String(c.n || 0))),
    !c.ok && go, c.ok && all,
    h("p.hint", { text: "Strava tells Fitness as each new activity’s saved, so it’s there a minute or two after." }),
    ...(fxLeave("strava", "Strava") || []), h("p.hint.powered", { text: "Powered by Strava" })] };
}
// Apple Health: a key for a Shortcut that sends last night each morning. Its address is shown as it's made, and till the
// Shortcut's first morning comes, with the six steps to make the Shortcut, which can be seen again any time without it (a
// new key's address breaks the one in your Shortcut)
let fxKey = null;
// (the key, as it's made: kept on this device till then, so going to Shortcuts to make it, and the page opened afresh on
// the way back, doesn't lose its address; a week at most, and never another account's)
const fxKeep = (k) => { fxKey = k; try { if (k) localStorage.setItem("acct:hk", JSON.stringify(k)); else localStorage.removeItem("acct:hk"); } catch (_) {} };
function fxHeldKey() {
  const c = FX.health || {};
  if (!fxKey) try { fxKey = JSON.parse(localStorage.getItem("acct:hk") || "null"); } catch (_) {}
  if (fxKey?.id === S.me.id && c.on && !c.last && Date.now() - fxKey.at < 7 * 864e5) return fxKey.address;
  if (fxKey) fxKeep(null);
  return null;
}
const fxSteps = () => [
  h("h4.app-k", { text: "Make the Shortcut" }),
  h("ol.steps-list", {},
    h("li", { text: "Shortcuts › Automation › New Automation: Time of Day, 07:30, Daily, Run Immediately; then New Blank Automation." }),
    h("li", { text: "Find Health Samples: Heart Rate Variability, Start Date in the last 12 hours." }),
    h("li", { text: "Find Health Samples: Resting Heart Rate, in the last 1 day (if it says Filter, tap Health Samples and Clear it)." }),
    h("li", { text: "Find Health Samples: Sleep, in the last 16 hours, Value not In Bed, not Awake; then Get Details of Health Samples: Duration." }),
    h("li", { text: "Get Contents of URL: paste your address. Method POST, Request Body JSON." }),
    h("li", { text: "Three fields: hrv, step 2’s Health Samples; rhr, step 3’s; sleep, step 4’s Duration (each a blue variable chip). Then tap Run once." }))];
function fxHealthView() {
  const c = FX.health || {}, key = fxHeldKey();
  const make = async (b) => {
    try { const r = await busy(b, "Making your key…", () => call("fitness/health", { method: "POST" })); FX = r; fxKeep({ id: S.me.id, address: r.address, at: Date.now() }); redraw(); }
    catch (e) { if (!e.quiet) toast(e.message, true); }
  };
  // (making a key leaves the focus on Copy, where the button pressed was: data-k, as the sheet's drawn again)
  const copy = (text) => h("button.btn.quiet", { type: "button", "data-k": "hk", onclick: () => navigator.clipboard?.writeText(text).then(() => toast("Address copied"), () => toast("Couldn’t copy: press and hold to select it", true)) }, "Copy the address");
  const act = (text, onclick, k) => h("button.row.plain.act", { type: "button", onclick, "data-k": k }, h("span.tx", {}, h("b", { text })));
  const off = c.on && h("button.row.plain.act.danger", { type: "button", onclick: async (e) => {
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = "1"; b.querySelector("b").textContent = "Turn off: the key stops, its nights forgotten"; return; }
    try { FX = await call("fitness/health", { method: "DELETE" }); fxKeep(null); stepBack(); toast("Apple Health off"); } catch (er) { toast(er.message, true); }
  } }, h("span.tx", {}, h("b", { text: "Turn off" })));
  return { title: "Apple Health", body: [
    c.on ? h("div.group", {}, fxStat("Last sent", c.last ? ago(c.last) : "Not yet"), fxStat("Nights", String(c.nights || 0)))
      : h("p", { text: "Apple keeps Health on your iPhone, with no way for a website to ask for it. So a Shortcut sends it: each morning, last night’s HRV, resting heart rate and sleep, with a key of your own. Rhythm eases the day when your night says you need it." }),
    ...(key ? [h("h4.app-k", { text: "Your address" }), h("p.fx-addr", { text: key }), copy(key),
      h("p.hint", { text: "Yours alone, and shown till the Shortcut’s first morning: copy it now. It can only send your nights to Fitness." }), ...fxSteps()] : []),
    !c.on && h("button.btn", { type: "button", "data-k": "hk", onclick: (e) => make(e.currentTarget) }, "Make my key"),
    // (the steps again, without a new key: the address in your Shortcut keeps working)
    ...(c.on && !key ? [h("div.group", {}, act("See the steps again", () => pushSheet(() => ({ title: "The Shortcut", body: fxSteps() }))), act("Make a new key", (e) => make(e.currentTarget), "hk")),
      h("p.hint", { text: "A new key’s address replaces the one in your Shortcut: paste it into step 5 again." })] : []),
    off && h("div.group", {}, off)] };
}
function fxDevicesView() {
  return { title: "Devices", body: [h("p", { text: "What your activities were recorded on, from their files." }),
    h("div.group", {}, (FX.devices || []).map(([d, n]) => fxStat(d, n === 1 ? "1 file" : `${n} files`)))] };
}
// Everything, as files: each activity as it came, and your workouts as FIT (and ZWO, for a ride), drawn with the app's
// own code (formats.js, shared with it). (A whole history's files, a few at a time; one that won't come, tried again,
// then left out and said, not the lot given up for it. Offline, or signed out, it stops.)
async function exportFitness(btn, said) {
  let missed = 0;
  say(said, "");
  try {
    const file = await busy(btn, "Gathering…", async () => {
      const [x, F] = await Promise.all([call("fitness/export"), import("./formats.js")]), files = [], seen = new Set(), got = [], lost = new Set();
      const unzip = async (u8) => (u8.length > 18 && u8[0] === 0x1f && u8[1] === 0x8b ? new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()) : u8);
      const one = async (a) => {
        for (let tries = 1; ; tries++) {
          let r = null;
          try { r = await fetch(`${API}/fitness/file?id=${encodeURIComponent(a.id)}`, { credentials: "same-origin", signal: AbortSignal.timeout(30000) }); }
          catch (_) { if (!navigator.onLine) throw Object.assign(new Error("You’re offline. Try again when you’re back online."), { offline: true }); }
          if (r?.ok) { try { return await unzip(new Uint8Array(await r.arrayBuffer())); } catch (_) { r = null; } }
          if (r?.status === 401) throw new Error((await r.json().catch(() => ({}))).error || "Sign in again to export.");
          // (gone since the list was made, or twice not come: left out)
          if (r?.status === 404 || tries === 2) return null;
          await new Promise((ok) => setTimeout(ok, 1000));
        }
      };
      let next = 0, done = 0;
      const lbl = btn.querySelector("span:not(.spin)");
      await Promise.all(Array.from({ length: Math.min(4, x.acts.length) }, async () => {
        try { while (next < x.acts.length) { const i = next++; got[i] = await one(x.acts[i]); if (lbl) lbl.textContent = `Gathering ${++done} of ${x.acts.length}…`; } }
        catch (e) { next = x.acts.length; throw e; }
      }));
      for (const [i, a] of x.acts.entries()) {
        const bytes = got[i]; got[i] = null;
        if (!bytes) { lost.add(a.file || a.id); continue; }
        // (a file of several parts, kept once)
        if (seen.has(a.file + bytes.length)) continue;
        seen.add(a.file + bytes.length); seen.add(a.file);
        files.push({ name: `activities/${F.fileName(`${new Date(a.start).toISOString().slice(0, 10)} ${a.name}`, a.type || "fit")}`, blob: new Blob([bytes]), crc: F.crc32(bytes), size: bytes.length });
      }
      // (a part that didn't come, of a file that did through another part, isn't missing)
      missed = [...lost].filter((f) => !seen.has(f)).length;
      if (x.acts.length && !files.length) throw new Error("Your files couldn’t be fetched. Try again in a moment.");
      for (const w of x.workouts) {
        files.push({ name: `workouts/${F.fileName(w.name, "fit")}`, data: F.fitFromWorkout(w, { pace: w.sport === "run" ? x.pace.run : w.sport === "swim" ? x.pace.swim : 4 }) });
        if (w.sport === "ride") files.push({ name: `workouts/${F.fileName(w.name, "zwo")}`, data: F.zwoFromWorkout(w) });
      }
      // (each activity's file handed to the browser as it came, and the zip made of them where they are, not copied whole)
      return files.length ? F.zipBlob(files.splice(0)) : null;
    });
    if (!file) return toast("Nothing to export yet: add an activity in Fitness first.");
    const a = h("a", { href: URL.createObjectURL(file), download: "Fitness export.zip" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    toast("Your Fitness files are downloading.");
    if (missed) say(said, `${missed === 1 ? "One file" : `${missed} files`} couldn’t be fetched, so ${missed === 1 ? "it isn’t" : "they aren’t"} in it. Export again to try for ${missed === 1 ? "it" : "them"}.`);
  } catch (e) { if (!e.quiet) say(said, e.message); }
}

// ---- your data, as a file ----
function exportView() {
  const said = h("p.said", { role: "alert" });
  // (as a PDF to read and keep, written here from what the export gives: datapdf.js)
  const get = async (e) => {
    const b = e.currentTarget; say(said, "");
    try {
      const file = await freshly(() => busy(b, "Making your PDF…", async () => {
        const data = await post("export");
        const { dataPdf } = await import("./datapdf.js");
        return dataPdf(data, { did: (x) => (DID[x.kind] || (() => x.kind))(x), units: (u) => unitsSaid({ ...unitsHere(), ...u }) });
      }));
      const a = h("a", { href: URL.createObjectURL(file), download: `inflite-account-${S.me.handle}.pdf` });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      toast("Your data is downloading.");
    } catch (err) { if (!err.quiet) say(sheetEl.querySelector(".said"), err.message); }
  };
  const getJSON=async e=>{const owner=S.me?.id,button=e.currentTarget;try{const file=await freshly(()=>busy(button,'Preparing archive…',async()=>{const data=await post('export');if(S.me?.id!==owner)throw Error('Your account changed. Reopen Your Data.');const m=await import('./exportfile410.js');return m.archiveFile(data,owner)}));if(S.me?.id!==owner)return;const url=URL.createObjectURL(file),link=h('a',{href:url,download:file.name});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Your archive is downloading.')}catch(error){if(S.me?.id===owner&&!error.quiet)say(said,error.message)}};
  const archiveRow=()=>h('div.group',{},h('button.row',{type:'button',onclick:getJSON},h('span.ic.blue',{},icon('download',19)),h('span.tx',{},h('b',{text:'Download full archive (JSON)'}),h('small',{text:'Notes, events, contacts, reminders, settings and file metadata. File contents download separately.'})),h('span.get',{},icon('download',20,2.2))));
  // (on a computer: what each app keeps of yours, in a table, beside the copy and deleting)
  if (pane()) {
    const ap = S.me.apps || {}, f = ap.inflight || {}, w = ap.weather || {}, fx = ap.fitness || {}, mk = ap.markets || {}, td = ap.today || {};
    const n = (x, one, many) => (x ? `${x.toLocaleString("en-GB")} ${x === 1 ? one : many}` : null);
    const kept = [["inflight", "Chat", "Messages, letters, friends and places", [n(f.friends, "friend", "friends"), n(f.sent, "sent", "sent"), n(f.places, "place", "places")].filter(Boolean).join(" · ") || "Nothing yet"],
      ["fitness", "Fitness", "Activities, your plan, routes and links", n(fx.activities, "activity", "activities") || "Nothing yet"],
      ["weather", "Weather", "Places, alerts and the briefing", n(w.places, "place", "places") || "Nothing yet"],
      ["markets", "Markets", "Holdings, buys and alerts", n(mk.holdings, "holding", "holdings") || "Nothing yet"],
      ["today", "Today", "Its rules, Edit’s order, the morning", td.morning?.on ? `Morning at ${hhmm(td.morning.at ?? 420)}` : "Its settings"]];
    return { title: "Your Data", body: [
      h("h4.app-k", { text: "What each app keeps" }),
      h("div.group.dtable", {}, h("div.dt-row.dt-head", {}, h("span", { text: "App" }), h("span", { text: "What" }), h("span", { text: "How much" })),
        kept.map(([id, name, what, much]) => h("div.dt-row", {}, h("span.dt-app", {}, h("img.ic-img", { src: appImg(id), alt: "" }), h("b", { text: name })), h("span", { text: what }), h("span.dt-n", { text: much })))),
      cols([h("h4.app-k", { text: "A copy of everything" }),
        h("div.group", {}, h("button.row", { type: "button", onclick: get }, h("span.ic.blue", {}, icon("doc", 19)), h("span.tx", {}, h("b", { text: "Download as PDF" }), h("small", { text: "A readable account summary" })), h("span.get", {}, icon("download", 20, 2.2)))),
        archiveRow(),said],
      [h("h4.app-k", { text: "Delete your account" }),
        h("div.group", {}, h("div.row.plain.info", {}, h("span.tx", {}, h("b", { text: "Everything, in every app" }), h("small", { text: "Deleted after 7 days. Sign in, or use the email’s link, to keep it." }))),
          h("button.row.action.danger", { type: "button", onclick: () => pushSheet(deleteView) }, "Delete account…"))])] };
  }
  // (a list, as Settings has it: the download, then deleting the account apart, asked again in its own sheet)
  return { title: "Your Data", body: [
    h("div.group", {}, h("button.row", { type: "button", onclick: get },
      h("span.ic.blue", {}, icon("doc", 19)), h("span.tx", {}, h("b", { text: "Download as PDF" })), h("span.get", {}, icon("download", 20, 2.2)))),
    archiveRow(),said,
    h("div.group.apart", {}, h("button.row.action.danger", { type: "button", onclick: () => pushSheet(deleteView) }, "Delete account…"))] };
}

// ---- deleting the account: in 7 days, unless you keep it ----
function deleteView() {
  const m = S.me, said = h("p.said", { role: "alert" });
  const sure = h("input", { type: "text", autocomplete: "off", autocapitalize: "none", spellcheck: "false", placeholder: m.handle, "aria-label": `Type ${m.handle} to confirm` });
  const go = h("button.btn.danger", { type: "submit", disabled: true }, "Delete account");
  sure.addEventListener("input", () => { go.disabled = sure.value.trim().replace(/^@/, "").toLowerCase() !== m.handle; });
  return { title: "Delete account", body: [
    h("p", { text: "This deletes your account and everything kept with it, in every app on the site:" }),
    h("ul.gone", {}, h("li", { text: "Chat: your letters, friends and keys" }), h("li", { text: "Weather: your saved places and notifications" }),
      h("li", { text: "Fitness: your activities and their files, your plan and your workouts" }),
      h("li", { text: "Markets: what you own and follow, your buys and sales, and your alerts" }),
      h("li", { text: "Your profile, password and passkeys" })),
    h("p", { text: "It’s signed out everywhere now and deleted in 7 days. Until then you can keep it: sign in here, or use the link we’ll email you." }),
    h("form.form", { onsubmit: async (e) => {
      e.preventDefault(); say(said, "");
      const confirm = sure.value.trim();
      try {
        const r = await freshly(() => busy(go, "Deleting…", () => post("delete", { confirm })));
        // (said on the page it leaves, gonePage, not just in a word that's gone in a moment)
        S.gone = { at: r.deleteAt, email: m.emailOk ? m.email : null };
        S.me = { signedIn: false }; forget();
        anew(() => { S.settled = false; render(); scrollTo(0, 0); });
        toast(`Your account will be deleted on ${new Date(r.deleteAt).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.`, false, 6000);
      } catch (err) { if (!err.quiet) say(sheetEl.querySelector(".said"), err.message); }
    } }, field(`Type ${m.handle} to confirm`, h("div.at", {}, "@", sure)), go),
    said] };
}

// ---- keeping up with changes made elsewhere: looked at again on coming back to the page, and now and then ----
let refreshing = null;
function refresh() {
  if (refreshing) return refreshing;
  refreshing = refreshAccount().finally(() => { refreshing = null; });
  return refreshing;
}
async function refreshAccount() {
  if (document.hidden || !S.me || Date.now() - S.pulled < 15000) return;
  S.pulled = Date.now();
  const ownerBefore = S.me.id, signedInBefore = S.me.signedIn;
  const appearanceBefore = globalThis.InFliteAppearance?.snapshot();
  let m;
  try { m = await call("me"); } catch (_) { return; }
  if (S.me?.id !== ownerBefore || S.me?.signedIn !== signedInBefore) return;
  if (!SIGNIN_PAGE && Sheet.privateView && !Sheet.privateView.matches(m)) closeSheet();
  if (embeddedAccount && !matchesSettingsOwner(m)) return;
  if (!embeddedAccount && signedInBefore && (!m.signedIn || m.id !== ownerBefore)) {
    // Discard private sheets, cached admin data and in-flight editor callbacks together.
    location.reload();
    return;
  }
  const was = S.me, same = (x) => JSON.stringify({ ...x, fresh: 0, devices: x.devices?.map((d) => ({ ...d, seenAt: 0 })) });
  // A /me request begun before a local choice may arrive after that choice was
  // saved. Keep the last acknowledged preferences, and leave the live preview
  // alone, while still accepting the response's other account information.
  const appearanceNow = globalThis.InFliteAppearance?.snapshot();
  const appearanceMoved = appearanceSaving || appearanceGlassPending || appearanceGlassDraft ||
    appearanceBefore && appearanceNow && ["appearance", "palette", "glass", "glassStrength", "id"].some((key) => appearanceBefore[key] !== appearanceNow[key]);
  if (m.signedIn && was.signedIn && m.id === was.id && m.prefs && was.prefs && appearanceMoved) {
    m.prefs = { ...m.prefs, appearance: was.prefs.appearance, palette: was.prefs.palette, ...glassSettings(was.prefs) };
  }
  if (!!was.signedIn !== !!m.signedIn || !!was.deleting !== !!m.deleting) {
    S.me = m;
    anew(() => { S.settled = false; render(); });
    if (was.signedIn && !m.signedIn) toast("You were signed out.", true);
    return;
  }
  if (m.signedIn && same(was) !== same(m)) {
    S.me = m;
    if (m.prefs && (m.id !== was.id || m.prefs.appearance !== was.prefs?.appearance || m.prefs.palette !== was.prefs?.palette || m.prefs.glass !== was.prefs?.glass || m.prefs.glassStrength !== was.prefs?.glassStrength)) theme(m.prefs.appearance, true);
    patch();
  }
}
listen(document, "visibilitychange", refresh);
listen(window, "focus", refresh);
// (back online: what a sheet couldn't fetch let go, and the sheet that's up drawn again, asking for it afresh, if it's
// the one that said so: any other's left as it is, as drawing it again would lose what's being typed in it)
function unfail() {
  if (SIGNIN_PAGE) return;           // (the account's sheets, which the sign-in page hasn't)
  const top = Sheet.stack.at(-1);
  let here = false;
  if (NT?.error) { NT = null; here ||= onNt(); }
  if (IF?.error) { IF = null; here ||= onIf(); }
  if (WXS?.error) { WXS = null; here ||= top === weatherSetView; }
  if (FX?.error) { FX = null; here ||= top === fitnessSetView; }
  if (MAILN?.error) { MAILN = null; here ||= top === mailNotifyView; }
  if (here) redraw();
}
listen(window, "online", unfail);
const refreshTimer = setInterval(refresh, 5 * 60000);      // (and on coming back to the page: a look every minute redid the account's figures for nothing)

// ---- glass behind the status bar, once the page has scrolled under it ----
// (how far, on the bar itself: on the page's root, every part of the page was styled anew at each frame of a scroll)
const statusEl = $(".status");
let ticking = false;
function scrolled() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const t = Math.min(1, Math.max(0, scrollY / 24));
    statusEl.style.setProperty("--bar", t.toFixed(3));
    // (your card's photo: a little slower than the page as it scrolls away, and stretched as it's pulled down at the
    // top; held still for Reduce Motion)
    const pc = $("main .poster-card");
    if (pc && !still.matches) {
      pc.style.setProperty("--drift", Math.min(36, Math.max(0, scrollY) * 0.22).toFixed(1));
      pc.style.setProperty("--pull", (1 + Math.max(0, -scrollY) / 280).toFixed(3));
    }
  });
}
if (!host) addEventListener("scroll", scrolled, { passive: true });

if (!host && !SIGNIN_PAGE) IFL.built("account", BUILD, NEWS);
// (a new version put in by itself, the same in every app: never with a sheet up or something saving; how far down you
// were, kept for it. Not on the sign-in page, there only for as long as a sign-in takes, where a reload would lose what
// you'd typed)
if (!host && !SIGNIN_PAGE && !AUTH?.here) IFL.updates({ app: "account", build: BUILD, busy: () => sheetEl.open || !!document.querySelector(".working"), save: () => (S.me?.signedIn ? { y: Math.round(scrollY) } : null) });
function loadComponent() {
  host.signal.addEventListener("abort", () => {
    clearInterval(refreshTimer); clearTimeout(S.patchT); clearTimeout(toastT);
    shellSheet?.now(); stopScan(); forgetPhoto();
  }, {once:true});
  return call("me").then(me => {
    if (!matchesSettingsOwner(me)) return;
    S.me = me; S.pulled = Date.now(); S.settled = true;
    if (host.action) {
      const views = new Map([
        ["email", emailView], ["passkeys", passkeysView], ["password", passwordView],
        ["password-check", checkView], ["computer", scanView],
        ["confirm", () => confirmView(closeSheet, closeSheet, {checkBreaches:false})]
      ]);
      const view = views.get(host.action);
      if (!view || me.deleting) return false;
      openSheet(view);
      return true;
    }
    render();
    if (host.part && accountSections.has(host.part)) openPart(host.part);
  });
}
const ready = host && !SIGNIN_PAGE ? loadComponent() : load().then(() => { const was = SIGNIN_PAGE ? null : IFL.here("account"); if (was?.y) setTimeout(() => scrollTo(0, was.y), 400); });
return ready;
}

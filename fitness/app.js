import {createExperimentalControl,experimentalLogo} from "./rhythm2-view.js";
// Fitness: training for riding first, and running, swimming and strength alongside. Six screens on a tab bar:
//
// - Today: today's session (or rest), the best time for it from Weather, your fitness, fatigue and form, the week so
//   far, and how you feel (which can swap a hard day for an easy one).
// - Training: the plan you're on, its phases and weeks, this week's days and next; another plan from the library.
//   Workouts: the library by sport and kind, your own (built here, or imported), each to read, ride and send.
// - Activities: every ride, run and swim, from the files your devices record, each with its route, figures, charts,
//   zones and best efforts, and out again as FIT, GPX or TCX.
//
// Files come in from anywhere on the page (Import, or dropped on it): FIT from a Garmin or a Wahoo, GPX, TCX, ZWO, ERG,
// MRC, or a zip of them. Workouts go out as each device and app takes them (formats.js). Files are read and made on this
// device.
//
// Signed in only: with your georgefarrowgreen.com account, the one every app on the site uses, signed in on the
// account's own page (account.js). Your rides (each file as you imported it, and its figures), your plan, your numbers
// and your workouts are kept with the account, so they're the same on every phone and computer you sign in on; a change
// here goes to it a moment later, put together with any another device made meanwhile (account.js merge).

import { athletePanel, astraActivity, astraPicture, forgetListMaps } from "./activity-overview.js";
import { astraForMac, rideButton, FITNESS_TABS, mainDestination, h, inYou, youTabs, svg as svgOf, icon, sportIcon, U, dur, hm, clock, stepLen, dist, distNum, height, speed, pace, paceOf, weight, dayLong, dayShort, dayName, dayLetter, dateShort, timeOf, plural, pct } from "./ui.js";
import { WORKOUTS, PLANS, SPORTS, ZONES, HR_ZONES, zoneOf, flatten, measure, layOut, workoutById, DAY, startOfDay, addDays, mondayOf } from "./workouts.js";
import { summarise, fitness, formSaid, perSecond, rescale, tssOf } from "./load.js";
import { demo, samples, rng } from "./sample.js";
import * as F from "./formats.js";
import * as C from "./charts.js";
import * as A from "./account.js";
import * as R from "./rhythm.js";
import * as G from "./progress.js";
import * as M from "./map.js";
import * as BT from "./besttime.js";
import * as E from "./efforts.js";
import { askToday, lookAt, stepDay, todayView, FEEL, setFeel } from "./today.js";
// Fitness Max (12): the new screens, the navigation and what they share
import { MAX_TABS, maxDestination, forgetAnalysis } from "./max-shell.js";
import { maxToday } from "./max-today.js";
import { maxTrain } from "./max-train.js";
import { maxYou, openDive } from "./max-you.js";
import { rideScreen } from "./max-ride.js";
import { clubScreen } from "./max-club.js";
import { setHost, sync as syncMax, hosted } from "./max-host.js";
import { dayStamp, download as sendWorkout, openDay, openWorkout, planView, rhythmSaid, rhythmSetup, workoutsView } from "./plan.js";
import { activitiesView, figuresOf, openAct, routes, stepAct, uploadFilesView } from "./activities.js";
import { todaySwaps, openOffer } from "./invites.js";
// (this module's own exports, as the screens' modules are handed them: invites.js openOffer)
import * as X from "./app.js";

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
// At InFlite's hub (inflite.ai/fitness/, one window with Today, Chats and every app: IFL.hub.on, known by the marker the
// hub's server puts on the page, never the address): Back where your photo goes (back where you came from in the window,
// else Apps: IFL.hub.back), Fitness's own few under its settings button; signing in through Chats (account.js);
// a session sent through Chats' sheet over this page (IFL.hub.send); and notifications InFlite's own, set in You: Fitness
// never asks for them there, nor lets a subscription go. Off the hub, all as it ever was.
// (a page whose files didn't all come from one version, an app.js newer than the account.js beside it, say: the files
// fetched afresh together and the page opened again, once, rather than stopping where the two disagree)
function mixed(app) {
  try { if (sessionStorage.getItem(app + ":mixed")) return false; sessionStorage.setItem(app + ":mixed", "1"); } catch (_) { return false; }
  const c = navigator.serviceWorker?.controller, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  (c ? Promise.race([new Promise((ok) => { const ch = new MessageChannel(); ch.port1.onmessage = ok; c.postMessage({ ifl: "renew" }, [ch.port2]); }), wait(8000)]) : Promise.resolve())
    .then(() => location.reload());
  return true;
}
const HUB = IFL.hub;
if (typeof A.atHub !== "function") mixed("fitness");
A.atHub?.(HUB);
// (opened from the account's Notifications page to turn them on here: #notify, asked once you're in; never at the hub)
let ASK_NOTIFY = !HUB.on && IFL.wantsAllow();

const $ = (s, r = document) => r.querySelector(s);
const main = $("#main"), sheetEl = $("#sheet"), toastEl = $("#toast"), tabsEl = $("#tabs"), dropEl = $("#drop"), filesEl = $("#files");
const still = matchMedia("(prefers-reduced-motion: reduce)");

// ---- kept in this browser ----
const store = {
  get(k, d) { try { const v = localStorage.getItem("fitness:" + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem("fitness:" + k, JSON.stringify(v)); } catch (_) {} },
};
// each activity's file as this device last fetched it (IndexedDB), so a ride opened again doesn't come over the network
// again: by account and activity, the last few used (keepFile), and cleared on signing out
const idb = (() => {
  let p = null;
  const open = () => {
    if (p) return p;
    const mine = (p = new Promise((res, rej) => {
      const r = indexedDB.open("fitness", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("files");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    // A thrown open or a failed request must allow the next draft read to retry.
    mine.catch(() => { if (p === mine) p = null; });
    return mine;
  };
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => { const t = db.transaction("files", mode), q = fn(t.objectStore("files")); t.oncomplete = () => res(q.result); t.onabort = t.onerror = () => rej(t.error || new Error("Fitness storage closed.")); });
  };
  return { get: (k) => run("readonly", (s) => s.get(k)), put: (k, v, {commit = false} = {}) => run("readwrite", (s) => {
      const request = s.put(v, k);
      if (commit) s.transaction.commit?.();
      return request;
    }), del: (k) => run("readwrite", (s) => s.delete(k)), clear: () => run("readwrite", (s) => s.clear()),
    keys: () => run("readonly", (s) => s.getAllKeys()) };
})();
// Only the 50 files last used are kept here, the one longest unused let go as another comes, so a long history brought
// in doesn't fill the phone (each is the account's too, and fetched again should it be opened). Which were used last is
// kept beside them (fitness:files); a file used, and with bytes, kept: keepFile.
const FILES = 50, filesUsed = () => store.get("files", null) || [];
function keepFile(k, bytes = null) {
  const list = filesUsed().filter((x) => x !== k).concat(k), gone = list.splice(0, Math.max(0, list.length - FILES));
  store.set("files", list);
  if (bytes) idb.put(k, bytes).catch(() => {});
  for (const x of gone) idb.del(x).catch(() => {});
}
// (an activity deleted, or removed with what brought it in: its file let go here at once, and taken off the list)
function dropFile(k) {
  store.set("files", filesUsed().filter((x) => x !== k));
  idb.del(k).catch(() => {});
}
// (and once a session, what's here squared with that: files kept before there was a limit, or not in the list, counted
// the longest unused)
async function tidyFiles() {
  const lease = privateLease();
  if (!privateLive(lease)) return;
  const keys = (await idb.keys().catch(() => [])).filter((k) => typeof k === "string" && k !== "me:last"), have = new Set(keys), list = filesUsed();
  if (!privateLive(lease)) return;
  const all = [...keys.filter((k) => !list.includes(k)), ...list.filter((k) => have.has(k))], gone = all.splice(0, Math.max(0, all.length - FILES));
  store.set("files", all);
  for (const k of gone) idb.del(k).catch(() => {});
}

// (today: moved on as a new day comes, the app left open past midnight or brought back the next morning: newDay)
let TODAY = startOfDay(Date.now());
const D = demo(Date.now());
// Your record (kept with the account: adopt), your own activities (S.own, their rows from the account), and the example
// rides, shown only if you turn them on (You › Example rides). The plan's the one you chose (and when it starts), or with
// the examples on and none chosen, theirs.
// Your numbers before Fitness knows them: middling ones, each marked not set (so worked out from your rides as they
// come in, and asked in Rhythm's setup), never someone else's
const START = { ftp: 200, weight: 75, lthr: 160, maxHr: 182, restHr: 55, runPace: 330, css: 120 };
// What everything worked out from your rides is kept against: a count that moves whenever the rides, their figures or
// what's kept with the account change (so Rhythm's plan, your fitness, the days' rides and Progress's figures are worked
// out once a change, not each time a screen asks)
let dataV = 0;
const changed = () => { dataV++; };
class Watched extends Map { set(k, v) { dataV++; return super.set(k, v); } delete(k) { dataV++; return super.delete(k); } clear() { dataV++; return super.clear(); } }
// a value worked out once a change (and a day: a new day, worked out afresh)
// (a declaration, so the screens' modules can make theirs as they load, before this one has run)
function once(f) { let at = null, v; return () => { const k = `${dataV}@${TODAY}`; if (k !== at) { v = f(); at = k; } return v; }; }
// your own rides with their figures, for Progress and for a ride's bests on Today
const progActs = once(() => S.own.map((a) => { const s = sumOf(a) || a.sum; return { id: a.id, name: a.name, start: a.start, sport: a.sport, sum: s && { ...s, zones: s.zones || a.sum?.zones, hrZones: s.hrZones || a.sum?.hrZones } }; }).filter((a) => a.sum));
const S = {
  tab: "today", me: null, ver: 0, dirty: new Set(), inStepWorkouts: [], pulledAt: 0,
  profile: { ...START, set: [] }, examples: false, chosen: null, rhythm: null, swaps: {}, feel: {}, mine: [],
  sport: "ride", actSport: "all", formDays: 42,
  own: [], acts: [], garmin: { on: false },
  sums: new Watched(), summed: false,
  // (plans made in Chat, as the account has them: waiting to be added here, or added: invites.js)
  offers: [],
  // (the rides' times of day, today's and the next 7 days': Ride At, and Today's: GET me's times, { day, start, stop, source })
  times: [],
};
// Private asynchronous work belongs to one signed-in lifetime, including signing back in as the same account.
let privateEpoch = 0;
const privateLease = () => ({ owner: S.me?.id, epoch: privateEpoch });
const privateLive = (lease) => !!lease.owner && lease.epoch === privateEpoch && lease.owner === S.me?.id;
function privateCheck(lease) {
  if (!privateLive(lease)) throw Object.assign(new Error("The signed-in account changed."), { name: "AbortError" });
}
let recorder = null, openingRecorder = false;
export async function recordRide(entry) {
  if (recorder || openingRecorder) return;
  const lease = privateLease(), current = () => privateLive(lease);
  if (!current()) return;
  openingRecorder = true;
  try {
    const { recordWithLibrary } = await import("./ride-recorder.js");
    recorder = await recordWithLibrary({
      loadWorld: () => import("./alpine.js"),
      astra: entry==="astra", app: { S, P, coach, load, isSet, setNumber, idb, U, plannedOn, wkById, TODAY, summarise, saveFile, needF: () => F, upload, toast },
      owner: lease.owner, current, open: openAct, done: () => { recorder = null; }
    });
  } catch (e) {
    if (current()) { console.error(e); toast("Couldn’t open the recorder. Try again."); }
  } finally { openingRecorder = false; }
}
function endPrivateWork() {
  recorder?.destroy();
  privateEpoch++;
  athlete?.destroy(); athlete = null;
  socialView?.controller?.destroy();
  M.forgetPictures(); forgetListMaps();
  socialView = null;
  S.socialRequest = null;
  S.actQ = ""; S.actSel = null; S.actShow = 0;
  routeView?.planner?.destroy();
  routeView?.forget?.();
  routeView = null;
  healthView.key = null;
  held.clear();
}
// Your record, as kept with the account, taken up here (null: none yet, so the app's own defaults)
function adopt(d) {
  changed();
  const ok = (o) => o && typeof o === "object" && !Array.isArray(o), was = numbers();
  // (a record from before numbers were marked set or worked out: all of them taken to be yours)
  const kept = ok(d?.profile) ? d.profile : null;
  S.profile = { ...START, ...(kept || {}), set: kept ? (Array.isArray(kept.set) ? kept.set : Object.keys(START).concat("heightCm").filter((k) => k in kept)) : [] };
  S.chosen = ok(d?.plan) && PLANS.some((p) => p.id === d.plan.id) && Number.isFinite(d.plan.start) ? d.plan : null;
  S.rhythm = ok(d?.rhythm) && Array.isArray(d.rhythm.days) ? d.rhythm : null;
  if(S.rhythm?.engine===2&&S.me)coach.load().catch(()=>{});
  S.swaps = ok(d?.swaps) ? d.swaps : {}; S.feel = ok(d?.feel) ? d.feel : {};
  S.mine = Array.isArray(d?.workouts) ? d.workouts : [];
  // (units as you chose them; till then, your phone's region's: miles in the US, kilometres elsewhere)
  S.unitsSet = d?.prefs?.units === "metric" || d?.prefs?.units === "imperial";
  U.metric = S.unitsSet ? d.prefs.units !== "imperial" : !/-(US|LR|MM)\b/i.test(navigator.language || "");
  S.ask = d?.prefs?.ask !== false;
  S.nightsFrom = ["apple", "garmin"].includes(d?.prefs?.nights) ? d.prefs.nights : "auto";
  S.onboarded = d?.prefs?.onboarded === true;
  // (ride maps: on a real map always, unless you've chosen them on tap)
  S.maps = d?.prefs?.maps === "tap" ? "tap" : "always";
  // (the Lab's goal: an FTP or W/kg to reach, by a day or open-ended)
  S.goal = ok(d?.prefs?.goal) && ["ftp", "wkg"].includes(d.prefs.goal.kind) && Number.isFinite(d.prefs.goal.value) ? d.prefs.goal : null;
  S.examples = false;   // (the example rides are gone: your own alone)
  setActs();
  // (new numbers, from another device: every ride's stress worked out again for them)
  if (numbers() !== was) resum();
}
const numbers = () => [P().ftp, P().lthr, P().runPace, P().css].join("/");
// what's kept with the account, as this device has it now
const record = () => ({ profile: (({ name, ...p }) => p)(S.profile), plan: S.chosen, rhythm: S.rhythm, swaps: S.swaps, feel: S.feel, workouts: S.mine,
  prefs: { ...(S.unitsSet ? { units: U.metric ? "metric" : "imperial" } : {}), examples: S.examples, ...(S.ask === false ? { ask: false } : {}), ...(S.nightsFrom && S.nightsFrom !== "auto" ? { nights: S.nightsFrom } : {}), maps: S.maps, ...(S.onboarded ? { onboarded: true } : {}), ...(S.goal ? { goal: S.goal } : {}) } });
// Your numbers from your rides, for those you haven't set: FTP from your best 20 minutes of the last 90 days (95% of
// it), max heart rate the highest in any of them (and threshold heart rate 90% of that, unless you've set it)
const isSet = (k) => (P().set || []).includes(k);
function estimates() {
  const since = addDays(TODAY, -90), rides = S.own.filter((a) => a.start >= since && a.sport === "ride");
  const b20 = Math.max(0, ...rides.map((a) => sumOf(a)?.curve?.[1200] || 0)), hr = Math.max(0, ...S.own.map((a) => sumOf(a)?.maxHr || 0));
  return { ftp: b20 >= 60 ? Math.round(b20 * 0.95) : null, maxHr: hr >= 120 && hr <= 230 ? Math.round(hr) : null, rides: rides.filter((a) => sumOf(a)?.curve?.[1200]).length };
}
function estimate() {
  const e = estimates(), ch = {};
  if (S.rhythm?.engine !== 2 && e.ftp && !isSet("ftp") && Math.abs(e.ftp - P().ftp) >= 3) ch.ftp = e.ftp;
  if (e.maxHr && !isSet("maxHr") && e.maxHr !== P().maxHr) { ch.maxHr = e.maxHr; if (!isSet("lthr")) ch.lthr = Math.round(e.maxHr * 0.9); }
  if (!Object.keys(ch).length) return;
  S.profile = { ...P(), ...ch, ...(ch.ftp ? { ftpLog: logFtp(ch.ftp, 0) } : {}) }; keep("profile"); resum(); redraw();
}
// FTP as it changes, a day at a time (a change the same day replaces that day's), for Progress
function logFtp(v, set) {
  const log = (P().ftpLog || []).filter((x) => x[0] !== TODAY);
  return [...log, [TODAY, Math.round(v), set ? 1 : 0]].slice(-120);
}
// one of your numbers set by you: kept as it is from now on
function setNumber(k, v) {
  S.profile = { ...P(), [k]: v, set: [...new Set([...(P().set || []), k])], ...(k === "ftp" ? { ftpLog: logFtp(v, 1) } : {}) };
  // (threshold heart rate follows your max, till you set it too)
  if (k === "maxHr" && !isSet("lthr")) S.profile.lthr = Math.round(v * 0.9);
  keep("profile");
}
// A change to your record: kept with your account a moment later (a few changes go as one), from the version this
// device had. Where another device has changed it meanwhile, the two are put together (each part this device changed
// its own, the days and workouts joined) and sent again.
let saveT = null;
// (not saved yet: offline, or the account slow to answer, said as which, account.js)
const notSaved = (e) => (e?.slow ? "Fitness is slow to answer: your changes will be saved in a moment" : "You’re offline: your changes will be saved when you’re back");
function keep(...parts) { changed(); if (!S.me) return; for (const x of parts) S.dirty.add(x); outbox.write(); inStep.said = false; clearTimeout(saveT); saveT = setTimeout(inStep, 700); morningRefresh(); todayRefresh(); }
// Local first: what's changed and not yet saved, kept on this device as it's changed (account.js outboxEntry), so it
// isn't lost to a closed app or a phone offline for days; put back as the app opens (arrive) and sent; let go once saved.
// (written a moment after the last change, a few changes as one; and at once as the app's put away)
const outbox = {
  t: null,
  write() { clearTimeout(this.t); this.t = setTimeout(() => this.now(), 150); },
  now() {
    clearTimeout(this.t); this.t = null;
    const me = S.me?.id, box = me && A.outboxEntry(me, S.dirty, record(), S.inStepWorkouts);
    (box ? idb.put("me:outbox", JSON.stringify(box)) : idb.del("me:outbox")).catch(() => {});
  },
  // (sent: let go, unless more has changed meanwhile, which is written instead)
  sent() { if (S.dirty.size) this.write(); else { clearTimeout(this.t); this.t = null; idb.del("me:outbox").catch(() => {}); } },
  // → this account's, as kept here, or null
  read: async (id) => A.outboxFor(await idb.get("me:outbox").catch(() => null), id),
};
addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && outbox.t) outbox.now(); });
addEventListener("pagehide", () => { if (outbox.t) outbox.now(); });
async function inStep() {
  if (!S.me || !S.dirty.size || inStep.busy) return;
  // (nothing kept till the account's said who's signed in: the copy on the screen may be another's; opened offline from
  // it, said so, once a change)
  if (!background.done) {
    if (S.offline && !inStep.said) { inStep.said = true; toast(notSaved(S.offline), true); }
    clearTimeout(saveT); saveT = setTimeout(inStep, 700); return;
  }
  inStep.busy = true;
  const dirty = new Set(S.dirty); S.dirty.clear();
  let again = 700;
  try {
    let mine = record(), r = await A.save(S.ver, mine), merged = false;
    for (let i = 0; r.conflict && i < 3; i++) {
      mine = A.merge(r.data, mine, dirty, S.inStepWorkouts); S.inStepWorkouts = A.workoutIds(r.data);
      adopt(mine); merged = true; r = await A.save(r.ver, mine);
    }
    if (r.conflict) throw new Error("Your changes didn’t save. Try again.");
    S.ver = r.ver; S.inStepWorkouts = A.workoutIds(r.data || mine);
    outbox.sent();
    if (merged) redraw();
  } catch (e) {
    for (const x of dirty) S.dirty.add(x);
    if (e.status === 401) { inStep.busy = false; return signedOutHere(true); }
    toast(e.offline ? notSaved(e) : e.message, true);
    again = e.offline ? 15000 : 30000;
  } finally { inStep.busy = false; }
  // (changes made while that was on its way, or that didn't go: next)
  if (S.dirty.size) { clearTimeout(saveT); saveT = setTimeout(inStep, again); }
}
function setActs() {
  changed();
  S.acts = [...(S.examples ? D.history.map((x) => ({ ...x, sample: true })) : []), ...S.own].sort((a, b) => b.start - a.start);
}
const P = () => S.profile;
const signed = (v) => (Math.round(v) > 0 ? "+" : Math.round(v) < 0 ? "−" : "") + Math.abs(Math.round(v));
const runSpeed = () => 1000 / P().runPace, swimSpeed = () => 100 / P().css;
const paceFor = (sport) => (sport === "run" ? runSpeed() : sport === "swim" ? swimSpeed() : 4);
const wkById = (id) => coach.workout(id) || S.mine.find((w) => w.id === id) || R.workoutOf(id, rh()?.targets);

// ---- Rhythm: the plan that never ends (rhythm.js), unless you've chosen an event's plan ----
const rhythmOn = () => !!S.rhythm && !S.chosen;
// (what it goes on that comes in behind the scenes, not through keep: the weather where you ride, for the wet days ahead,
// and your nights, from Garmin or Apple Health)
const rhFrom = () => [S.wx, S.garmin, S.health];
const coach=A.createCoach({owner:()=>S.me?.id,create:()=>import("./rhythm2-standalone.js").then(m=>m.makeCoach())});

let rhCache = null;
function rh() {
  if (!rhythmOn()) return null;
  // (worked out again only when something it goes on has changed: the count covers the rides and their figures, and
  // your week, check-ins and swaps, all changed through keep or adopt; the weather where you ride, for the wet days
  // ahead, and your nights, from Garmin or Apple Health, each a new answer when it changes. Asked for many times a
  // page, so it's known without working anything out.)
  const key = `${dataV}@${TODAY}|${P().ftp}|${P().runPace}|${P().css}`, from = rhFrom();
  if (rhCache?.key !== key || rhCache.from.some((x, i) => x !== from[i])) {
    const acts = S.own.map((a) => ({ start: a.start, sport: a.sport, indoor: !!a.indoor, sum: sumOf(a) }));
    rhCache = { key, from, v: S.rhythm.engine===2&&coach.ready()?coach.plan():R.plan({ prefs: S.rhythm, acts, feel: S.feel, swaps: S.swaps, today: TODAY, ftp: P().ftp, paces: { run: runSpeed(), swim: swimSpeed() }, wet: wetAhead(), well: wellByDay() }) };
  }
  return rhCache.v;
}
// the wet days ahead (fitness/besttime.js), as the days' starts here: { day: true }
function wetAhead() {
  const w = BT.wetDays(S.wx?.d), out = {};
  for (const k of Object.keys(w)) { const [y, m, d] = k.split("-").map(Number); out[startOfDay(new Date(y, m - 1, d, 12).getTime())] = true; }
  return out;
}
// your nights, by the day they ended: { day: { hrv, hrv_lo, hrv_hi, rhr, sleep, score } }, from Garmin (functions/_garmin.js)
// or Apple Health (functions/_health.js), whichever has more of this month's; never the two mixed, their HRVs being
// measured differently (Garmin's RMSSD, the Watch's SDNN), each read against its own usual range
// (or the one you chose: S.nightsFrom, "apple" or "garmin"; "auto" till you do)
function wellSource() { return nightsFrom() === "apple" ? S.health?.well || [] : S.garmin?.well || []; }
function nightsFrom() {
  const month = new Date(TODAY - 30 * DAY).toISOString().slice(0, 10), n = (xs) => (xs || []).filter((r) => r.day >= month).length;
  const a = n(S.health?.well), g = n(S.garmin?.well);
  if (S.nightsFrom === "apple" && S.health?.on) return "apple";
  if (S.nightsFrom === "garmin" && S.garmin?.on) return "garmin";
  return a > g ? "apple" : g ? "garmin" : a ? "apple" : null;
}
// your nights for the charts, the last `days`: [{ day, hrv, lo, hi, trend, rhr, sleep, score }], oldest first (a night
// with nothing, nulls), each with its usual range and its week's HRV as Rhythm reads them (rhythm.js nightOf)
function nightsSeries(days = 60) {
  const w = wellByDay(), out = [];
  for (let d = addDays(TODAY, -(days - 1)); d <= TODAY; d = addDays(d, 1)) { const n = R.nightOf(w, d); out.push({ day: d, hrv: n?.hrv ?? null, lo: n?.lo ?? null, hi: n?.hi ?? null, trend: n?.trend ?? null, rhr: n?.rhr ?? null, sleep: n?.sleep ?? null, score: n?.score ?? null }); }
  return out;
}
function wellByDay() {
  const out = {};
  for (const r of wellSource()) { const [y, m, d] = r.day.split("-").map(Number); out[startOfDay(new Date(y, m - 1, d, 12).getTime())] = r; }
  return out;
}
const rhDay = (d) => rh()?.days.find((x) => x.date === d) || null;

// ---- the plan, as days ----
const myPlan = () => S.chosen || (S.examples && !S.rhythm ? { id: "sportive", start: D.start } : null);
const plan = () => (myPlan() ? PLANS.find((p) => p.id === myPlan().id) : null);
const planStart = () => myPlan()?.start ?? Infinity;
let weeksCache = null;
function weeks() {
  const c = myPlan();
  if (!c) return [];
  const key = c.id + c.start;
  if (weeksCache?.key !== key) weeksCache = { key, v: layOut(plan(), c.start) };
  return weeksCache.v;
}
// (a plan's chosen on a day: the days before it, in a plan that starts partway, aren't missed, as you weren't on it)
function choosePlan(c) { S.chosen = { ...c, at: TODAY }; S.swaps = {}; keep("plan", "swaps"); }
const missed = (day, wk) => (rhythmOn() ? !!rhDay(day)?.missed : wk && day < TODAY && day >= (myPlan()?.at ?? -Infinity) && !actsOn(day).length);
// what's planned on a day (a swap you've made, or the plan's): a workout id, "event", or null for rest
function plannedOn(day) {
  if (S.swaps[day] !== undefined) return S.swaps[day];
  if (rhythmOn()) { const r = rhDay(day); return r ? r.id : undefined; }
  for (const w of weeks()) for (const d of w.days) if (d.date === day) return d.id;
  return undefined;
}
const weekIndex = (day) => (myPlan() ? Math.floor((mondayOf(day) - mondayOf(planStart())) / (7 * DAY) + 0.01) : -1);
// each day's activities, by day (made once a change)
const byDay = once(() => { const m = new Map(); for (const a of S.acts) { const d = startOfDay(a.start); if (!m.has(d)) m.set(d, []); m.get(d).push(a); } return m; });
const actsOn = (day) => byDay().get(day) || [];
const eventDay = () => weeks().at(-1)?.days.at(-1).date ?? null;

// ---- each ride's figures: worked out a few at a time once the page is up, newest first, and kept for next time ----
const sumKey = () => `${P().ftp}/${P().lthr}`;
const sumOf = (a) => S.sums.get(a.id);
// A ride's samples, the last few kept: a sample ride's made up afresh each time it's needed; one of yours read from its
// file (load), which comes from this device's copy of it, or the account's
const held = new Map();
const remember = (id, x) => { held.delete(id); held.set(id, x); if (held.size > 6) held.delete(held.keys().next().value); return x; };
function full(a) {
  if (held.has(a.id)) return held.get(a.id);
  return a.sample ? remember(a.id, samples(a, P())) : null;
}
const fileKey = (a) => `${S.me?.id}:${a.id}`;
// A file read off the page's thread (reader.js), each activity with its figures worked out there (as `pre`); where a
// worker can't be had, or fails, read here instead. → as formats.js readAny
let readerW = null, readerN = 0;
const readerWait = new Map();
function readOff(name, bytes) {
  if (!readerW && readerW !== false) {
    try {
      readerW = new Worker(new URL("./reader.js", import.meta.url), { type: "module" });
      readerW.onmessage = ({ data }) => { const w = readerWait.get(data.id); if (!w) return; readerWait.delete(data.id); data.error ? w.no(Object.assign(new Error(data.error), { read: true })) : w.ok(data.r); };
      readerW.onerror = () => { readerW = false; for (const [, w] of readerWait) w.no(Object.assign(new Error("worker"), { worker: true })); readerWait.clear(); };
    } catch (_) { readerW = false; }
  }
  if (!readerW) return F.readAny(name, bytes);
  const id = ++readerN, u8 = new Uint8Array(bytes).slice();
  return new Promise((ok, no) => { readerWait.set(id, { ok, no }); readerW.postMessage({ id, name, bytes: u8, profile: P() }, [u8.buffer]); })
    .catch((e) => (e.worker ? F.readAny(name, bytes) : Promise.reject(e)));
}
// (keep: false, read only for what's worked out from it, as activities.js routes reads old ones a few at a time: not
// kept here, nor counted as used)
async function load(a, keep = true) {
  const lease = privateLease(), key = fileKey(a);
  privateCheck(lease);
  if (full(a)) return full(a);
  const here = await idb.get(key).catch(() => null);
  privateCheck(lease);
  const bytes = here || await A.fileOf(a.id,lease.owner);
  privateCheck(lease);
  if (keep) keepFile(key, here ? null : bytes);
  const r = await readOff(a.file || `activity.${a.type}`, bytes);
  privateCheck(lease);
  // (a file of several parts, a triathlon's: the part that's this one, by when it started)
  const x = r.activities.find((y) => Math.abs(y.start - a.start) < 2000) || r.activities[0];
  if (!x) throw new Error("That file has no activity in it any more.");
  Object.assign(x, { id: a.id, name: a.name });
  return remember(a.id, x);
}
function sumUp() {
  const cached = store.get("sums", null);
  if (cached?.key === sumKey() + "@" + TODAY) for (const [id, s] of Object.entries(cached.v)) S.sums.set(id, s);
  const todo = S.acts.filter((a) => a.sample && !S.sums.has(a.id));
  S.summed = !todo.length;
  if (S.summed) return;
  let i = 0;
  const step = () => {
    const until = performance.now() + 40;
    while (i < todo.length && performance.now() < until) { const a = todo[i++]; S.sums.set(a.id, summarise(full(a), P())); }
    if (i < todo.length) return setTimeout(step, 0);
    S.summed = true;
    store.set("sums", { key: sumKey() + "@" + TODAY, v: Object.fromEntries([...S.sums].filter(([id]) => id.startsWith("x"))) });
    redraw();
  };
  setTimeout(step, 30);
}
// (your numbers changed: the example rides' figures worked out again, and yours from what they were worked out with)
function resum() {
  for (const id of [...S.sums.keys()]) if (id.startsWith("x")) S.sums.delete(id);
  for (const a of S.own) S.sums.set(a.id, rescale(a.sum, P(), a.sport));
  store.set("sums", null); sumUp();
}

// fitness, day by day, from every ride's stress
const fitnessSeries = once(() => fitnessSeriesNow());
function fitnessSeriesNow() {
  const daily = {};
  for (const a of S.acts) { const t = tssOf(sumOf(a), a.sport); if (t) daily[startOfDay(a.start)] = (daily[startOfDay(a.start)] || 0) + t; }
  const first = Math.min(...S.acts.map((a) => a.start), TODAY - 120 * DAY);
  return fitness(daily, first, TODAY);
}

// ---- the page ----
const TABS = MAX_TABS;
// Per-tab code: Progress's page (progressview.js) is fetched when it's first wanted, not with the app (a failed fetch
// let go, so the next try fetches it again)
function progressMod(quiet = false) {
  return progressMod.p ||= import("./progressview.js").then((m) => (progressMod.view = m.progressView), (e) => { progressMod.p = null; if (!quiet) toast("Progress couldn’t load. Try again.", true); throw e; });
}
// (the Lab, likewise: fetched as it's first opened, and once Today's drawn)
function labMod(quiet = false) {
  return labMod.p ||= import("./max-lab.js").then((m) => (labMod.view = m.labView), (e) => { labMod.p = null; if (!quiet) toast("The Lab couldn’t load. Try again.", true); throw e; });
}
const primaryTab = () => maxDestination(S.tab);
function drawTabs() {
  // InFlite's glass capsule on a phone, its sidebar on a computer; You (your rides, numbers and records) lives behind your face
  const focused = tabsEl.contains(document.activeElement) && document.activeElement.matches(".tab:not(.side-only)");
  const at = TABS.findIndex(([id]) => id === primaryTab());
  tabsEl.replaceChildren(
    h("div.side-brand.side-only", {}, h("img", { src: "icon.svg", alt: "", width: 30, height: 30 }), h("span.tl", { text: "Fitness" })),
    ...TABS.map(([id, name, ic], i) => h("button.tab", { type: "button", title: name, "aria-keyshortcuts": String(i + 1), "aria-current": primaryTab() === id ? "page" : null, onclick: () => go(id) }, icon(ic, 24, 1.9), h("span.tl", { text: name }), h("kbd", { text: String(i + 1), "aria-hidden": "true" }))),
    h("button.tab.side-only", { type: "button", title: "Upload files", "aria-keyshortcuts": "U", onclick: () => openSheet(uploadFilesView) }, icon("upload", 22, 1.9), h("span.tl", { text: "Upload files" }), h("kbd", { text: "U", "aria-hidden": "true" })),
    h("button.side-me.side-only", { type: "button", title: "You", "aria-current": primaryTab() === "you" ? "page" : null, onclick: () => go("you") }, h("span.round.me", {}, face()), h("span.tl", {}, h("b", { text: S.me?.name?.split(" ")[0] || "You" }), h("small", { text: "Rides, numbers and records" }))));
  tabsEl.style.setProperty("--tab", Math.max(0, at));
  tabsEl.classList.toggle("mx-none", at < 0);
  if (focused) tabsEl.querySelector("[aria-current]")?.focus({ preventScroll: true });
}
// ---- on a computer: wider than a phone, the sidebar; wider still (1100px), each screen laid out across it ----
const wideQ = matchMedia("(min-width: 1100px)"), sideQ = matchMedia("(min-width: 760px)");
const wide = () => wideQ.matches;
// (the page's width without its scroll bar, less the sidebar; the content as wide as that, up to 1560px, less its margins)
const sideW = () => (wideQ.matches ? 252 : sideQ.matches ? 100 : 0);
const mainW = () => Math.min(document.documentElement.clientWidth - sideW(), 1560) - 64;
// (a part of the content's width: two-thirds of it, half, a twelfth-column grid's span, less the gap)
const partW = (part) => Math.round((mainW() + 20) * part - 20);
for (const q of [wideQ, sideQ]) q.addEventListener("change", () => { if (S.me) { drawTabs(); redraw(true); } });
// (the charts drawn to the width they're shown at: drawn again once the window's done changing size)
let sizeT = null;
addEventListener("resize", () => { clearTimeout(sizeT); sizeT = setTimeout(() => { if (S.me && wide()) redraw(); }, 250); });
// Keys, as a computer's apps have them: 1 to 5 for the tabs, U to upload, ← and → through the days on Today, ↑ and
// ↓ (or J and K) through the activities beside the one that's open, and ⌘K or / to find one
addEventListener("keydown", (e) => {
  if (recorder || e.isComposing || e.composedPath().some(el => el.matches?.("dialog[open]"))) return;
  if (e.defaultPrevented || sheetEl.open || socialView?.controller?.inSheet() || !S.me || document.body.classList.contains("out")) return;
  const field = e.composedPath().find(el => el.matches?.("input, textarea, select, [contenteditable]"));
  if (field) { if (e.key === "Escape") field.blur(); return; }
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if ((e.metaKey || e.ctrlKey) && k === "k") { e.preventDefault(); return findAct(); }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^[1-5]$/.test(k)) return go(TABS[Number(k) - 1][0]);
  if (k === "u") return openSheet(uploadFilesView);
  if (k === "/") { e.preventDefault(); return findAct(); }
  if (S.tab === "today" && (k === "ArrowLeft" || k === "ArrowRight")) { e.preventDefault(); return stepDay(k === "ArrowLeft" ? -1 : 1); }
  if (S.tab === "activities" && wide() && (k === "ArrowUp" || k === "ArrowDown" || k === "j" || k === "k")) { e.preventDefault(); return stepAct(k === "ArrowUp" || k === "k" ? -1 : 1); }
});
function findAct() {
  if (S.tab !== "activities") go("activities");
  requestAnimationFrame(() => main.querySelector("#act-find, .fa-find input")?.focus());
}
// A change shown as iOS shows it: what moves glides to where it goes, the rest dissolving (View Transitions, where the
// browser has them, and not with Reduce Motion: else simply done)
const canMorph = () => !!document.startViewTransition && !still.matches;
function morph(kind, fn) {
  if (!canMorph()) return fn();
  document.documentElement.dataset.vt = kind;
  const t = document.startViewTransition(fn);
  // (cut short, say by the window resized mid-way: let go quietly, the change itself already made)
  t.ready.catch(() => {});
  t.finished.catch(() => {}).finally(() => { if (document.documentElement.dataset.vt === kind) delete document.documentElement.dataset.vt; });
}
function go(tab) {
  if (tab === "progress") tab = "lab";
  if (tab === "activities" || tab === "gallery" || tab === "more") tab = "you";
  if (tab === S.tab) {
    // (Today, tapped again while looking at another day: back to today)
    if (tab === "today" && (S.dayAt != null || S.agenda)) { S.dayAt = null; S.agenda = false; render(true); }
    return scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" });
  }
  S.tab = tab; S.actShow = 0;
  tabsEl.classList.remove("moving"); void tabsEl.offsetWidth; tabsEl.classList.add("moving");
  drawTabs();
  render(true);
  scrollTo(0, 0);
  try { history.replaceState(null, "", "#" + tab); } catch (_) {}
}
let routeView = null;
// Routes has disabled controls while the rider is choosing pins. Its save reports busy explicitly.
const busyControl = () => !!recorder || openingRecorder || !!socialView?.busy || !!routeView?.busy || !!document.querySelector(".btn[disabled]:not(.fr-routes *)");
function renderStandaloneRoutes() {
  if (!routeView) {
    const lease = privateLease(), host = h("section.mx-host", { "aria-label": "Cycling routes" });
    hostMax();
    const screen = h("div.screen.mx-screen.t-routes.m-fitness", {}, rideScreen({ record: recordRide, host, openRide: openDive }));
    routeView = { lease, host, screen };
  }
  const view = routeView;
  if (!view.screen.isConnected) {
    main.replaceChildren(view.screen);
    view.planner?.resume();
  }
  if (view.planner || view.loading) return;
  view.loading = true;
  const current = () => routeView === view && privateLive(view.lease);
  view.host.replaceChildren(h("p", { role: "status", text: "Loading routes…" }));
  import("./routes-standalone.js").then(async ({ mount, forgetRoutePlans }) => {
    if (!current() || !view.screen.isConnected) return;
    view.forget = forgetRoutePlans;
    view.planner = await mount(view.host, { owner: view.lease.owner, current, core: X, state: S,
      onBusy: on => { view.busy = on; }, onSocial: () => openSocial({ saved:true }) });
    view.planner?.draw();
    if (view.requested && current() && view.screen.isConnected) {
      view.planner?.open(view.requested.route, view.requested);
      view.requested = null;
    }
  }).catch(() => {
    if (!current() || !view.screen.isConnected) return;
    view.planner?.destroy();
    view.planner = null;
    view.host.replaceChildren(h("p", { role: "status", text: "Routes couldn’t load." }),
      h("button.pill", { type: "button", text: "Try again", onclick: renderStandaloneRoutes }));
  }).finally(() => { view.loading = false; });
}
let socialView = null, athlete = null;
function openSocial(request) {
  S.socialRequest = request;
  if (S.tab === "feed") socialView?.controller?.resume();
  else go("feed");
}
function renderSocial() {
  if (!socialView) {
    hostMax();
    const lease = privateLease(), host = h("div.mx-host"), screen = h("div.screen.mx-screen.t-social", {}, clubScreen({ host }));
    socialView = { lease, screen, host };
  }
  const v = socialView;
  const current = () => v === socialView && privateLive(v.lease);
  if (!v.screen.isConnected) main.replaceChildren(v.screen);
  if (v.controller) return v.controller.resume();
  if (v.loading) return;
  v.loading = true;
  v.host.replaceChildren(h("p.foot", { role:"status",text:"Loading Fitness +…" }));
  import("./social.js").then(({mountSocial}) => {
    if (!current() || !v.screen.isConnected) return;
    v.controller = mountSocial(v.host, { owner:v.lease.owner, current,
      busy:on=>{ v.busy=on; }, metric:U.metric!==false, go, state:S, account:S,
      openActivity:id=>{
        const activity = S.acts.find(a => a.id === id);
        if (activity) openAct(activity);
        else openTo("#act=" + id);
      }, upload:()=>openSheet(uploadFilesView), rideMap:rideMapPicture, noStreak:true, noTitle:true });
    v.controller.draw();
  }).catch(() => {
    if(current()) v.host.replaceChildren(h("button.mx-btn.mx-quiet", { type:"button",text:"Retry loading Fitness +",onclick:renderSocial }));
  }).finally(() => {v.loading=false;});
}
// A ride of yours on its map, as a picture for Fitness +'s feed (social.js rideMap): Astra's land for an Astra ride,
// the map's own for one outdoors (its file read, as its page does); none where maps are on tap, or there's no route
async function rideMapPicture(id, { light = lightNow() } = {}) {
  const a = S.acts.find((x) => x.id === id), me = S.me?.id;
  if (!a || a.sample || !me || S.maps === "tap") return null;
  if (astraActivity(a)) return astraPicture(a.sum || sumOf(a));
  if (!M.able()) return null;
  const x = await load(a);
  if (S.me?.id !== me || !x?.s?.lat?.some((v) => v != null)) return null;
  return M.routePicture(`${me}:${a.id}`, routeOf(x.s).coords, { light });
}
function render(fresh = false) {
  if (!inYou(S.tab) || !athlete?.matches(S.tab, S, wide())) {
    athlete?.destroy();
    athlete = null;
  }
  S.groups = S.tab === "groups";
  if(!S.groups && S.tab!=="feed" && socialView?.screen.isConnected) socialView.controller?.hide();
  if (S.tab === "routes") {
    renderStandaloneRoutes();
    document.title = "Ride · Fitness";
    main.removeAttribute("aria-busy");
    return;
  }
  if (routeView?.screen.isConnected) routeView.planner?.hide();
  if (S.tab === "feed" || S.groups) { renderSocial(); document.title = "Club · Fitness"; main.removeAttribute("aria-busy"); return; }
  // Fitness Max: Today, Train, Lab and You are its own screens
  if (["today", "training", "plan", "lab", "you"].includes(S.tab) || inYou(S.tab)) return renderMax(fresh);
  // (Progress, the one page only its tab needs, comes with it: fetched as it's first opened, and once Today's drawn)
  if (S.tab === "progress" && !progressMod.view) { main.setAttribute("aria-busy", "true"); progressMod().then(() => S.tab === "progress" && render(fresh), () => main.removeAttribute("aria-busy")); return; }
  const views = { today: todayView, training: planView, plan: planView, activities: activitiesView, progress: () => progressMod.view(), gallery:()=>[], more:()=>[] };
  const screen = h("div.screen.t-" + S.tab + (fresh ? ".in" : ""), {}, views[S.tab]());
  if (inYou(S.tab) && !athlete) athlete = athletePanel(S.tab, {state:S,read:sumOf,go,social:openSocial,
    photo:A.photoUrl,desktopList:wide(),accountChanged:signedOutHere,activity:id=>openTo("#act="+id),
    settings:()=>openSheet(settingsView),edit:()=>openAccount(),account:el=>youMenu(el)});
  const personal = athlete?.panel || youTabs(S.tab, go), title = screen.querySelector(".fhead");
  if (athlete && !HUB.on) {
    // The athlete identity takes the place of the standalone page header.
    const actions = title?.querySelector(".ifh-acts");
    if (actions?.children.length && !athlete.panel.querySelector(".fa-tools")) {
      const tools = h("div.fa-tools", {}, [...actions.children]);
      athlete.panel.querySelector(".fa-identity").append(tools);
    }
    title?.remove();
    screen.prepend(personal);
    if (personal.querySelector(".fa-find input")?.value.trim()) screen.classList.add("fa-searching");
  }
  else if (title) title.after(personal);
  else screen.prepend(personal);
  main.replaceChildren(screen);
  if (S.tab === "today" && S.me?.id) {
    const lease = privateLease(), current = () => privateLive(lease) && screen.isConnected;
    import("./route-plan.js").then(({renderRoutePlan}) => {
      if (!current()) return;
      return renderRoutePlan(screen, { owner:lease.owner, metric:U.metric !== false, current,
        onOpen(plan) {
          if (!current()) return;
          go("routes");
          if (routeView?.planner) routeView.planner.open(plan.route, plan);
          else if (routeView) routeView.requested = plan;
        } });
    }).catch(() => { /* The workout is available offline without its route. */ });
  }
  main.removeAttribute("aria-busy");
  requestAnimationFrame(() => IFL.settle(window));
  document.title = { activities: "Activities · Fitness", progress: "Progress · Fitness",gallery:"Gallery · Fitness",more:"More · Fitness" }[S.tab] || "Fitness";
}
// The new screens' host (max-host.js): this app's state, sheets and openers under the names they use; set once, read
// again (today's date) before each draw.
function hostMax() {
  if (hosted()) return syncMax();
  setHost({
    S, P, get TODAY() { return TODAY; }, U, WORKOUTS, h, icon, face, sportIcon, flatten, zoneOf, paceFor, measure, progActs, fitnessSeries,
    rh, rhDay, rhythmOn, rhythmSaid, plannedOn, wkById, addDays, mondayOf, startOfDay, actsOn, sumOf, load, perSecond,
    nightsSeries, dayShort, dayLetter, dayName, dist, store, redraw, keep, toast, wide, sheetW, openSheet, FEEL, setFeel,
    go, recordRide, openWorkout, openDay, rhythmSetup, openAct,
    openWorkouts: () => openSheet(workoutsView), download: (w, day) => sendWorkout(w, day), upload: () => openSheet(uploadFilesView), youMenu, numbers: () => openSheet(numbersView),
  });
}
function renderMax(fresh) {
  hostMax();
  athlete?.destroy(); athlete = null;
  const tab = maxDestination(S.tab);
  if (tab === "lab" && !labMod.view) { main.setAttribute("aria-busy", "true"); labMod().then(() => S.tab === "lab" && render(fresh), () => main.removeAttribute("aria-busy")); return; }
  const views = { today: maxToday, training: maxTrain, lab: () => labMod.view(), you: maxYou };
  let kids;
  try { kids = views[tab](); }
  catch (e) { console.error(e); kids = [h("section.mx-empty", {}, h("h2", { text: "This screen couldn’t be drawn" }), h("p", { text: String(e?.message || e) }))]; }
  main.replaceChildren(h("div.screen.mx-screen.t-" + tab + (fresh ? ".in" : ""), {}, kids));
  main.removeAttribute("aria-busy");
  requestAnimationFrame(() => IFL.settle(window));
  document.title = { training: "Train · Fitness", lab: "Lab · Fitness", you: "You · Fitness" }[tab] || "Fitness";
}
// drawn again in place (what changed behind the scenes), keeping where you'd scrolled to; a sheet that's up stays as it
// is unless it's asked for too (what's in it is drawn afresh, charts and all)
function redraw(sheetToo = false) {
  todayWatch();
  // (not while a session's being dragged to another day: the drag would end; drawn once it's dropped, today.js)
  if (document.body.classList.contains("day-drag")) { redraw.later = true; return; }
  const y = scrollY, f = focusOf(main); render(false); scrollTo(0, y); refocus(main, f); if (sheetToo && sheetEl.open && Sheet.redraw) Sheet.redraw(); }
// Where the focus was, as a redraw puts new controls where the old ones were: found again in what's drawn (by its id, or
// its kind, label and words, and which of those it was), so a keyboard or VoiceOver carries on from the button that was
// pressed rather than starting again at the top
const focusSig = (el) => el.getAttribute("aria-label") || el.textContent.trim();
function focusOf(root) {
  const a = document.activeElement;
  if (!a || a === root || a === document.body || !root.contains(a)) return null;
  const s = focusSig(a);
  return { id: a.id || null, tag: a.tagName, s, i: [...root.querySelectorAll(a.tagName)].filter((el) => focusSig(el) === s).indexOf(a) };
}
function refocus(root, f) {
  const now = document.activeElement;
  if (!f || (now && now !== root && now !== document.body && root.contains(now))) return;
  const el = (f.id && document.getElementById(f.id)) || [...root.querySelectorAll(f.tag)].filter((x) => focusSig(x) === f.s)[f.i];
  if (el && root.contains(el)) el.focus({ preventScroll: true });
}
// (InFlite's header, the same in every app: your photo, the screen's name with its line under it, its buttons in one
// capsule; compact as it's scrolled)
function head(title, sub, ...right) {
  const hd = IFL.header({ title, me: meFace(), onMe: youMenu, cls: "fhead" });
  hd.querySelector(".ifh-line").textContent = sub || "";
  const acts = hd.querySelector(".ifh-acts");
  // (at the hub: Back in your photo's place, and Fitness's own few, its menu, from a button of their own)
  if (HUB.on) {
    hd.querySelector(".ifh-me")?.replaceWith(hubBack());
    right.push(h("button.hub-more", { type: "button", "aria-label": "Fitness Settings", title: "Fitness Settings", onclick: (e) => youMenu(e.currentTarget) }, icon("sliders", 20, 2)));
  }
  for (const b of right.filter(Boolean)) { b.classList.add("ifh-act"); acts.append(b); }
  return hd;
}
const hubBack = () => h("button.ifl-back", { type: "button", onclick: () => HUB.back() }, icon("back", 20, 2.4), h("span", { text: "Back" }));
const meFace = () => { const f = face(); return typeof f === "string" ? document.createTextNode(f) : f; };
// ---- you, your apps and Fitness's own few: InFlite's menu, the same in every app, from your photo at the top left ----
// (Fitness's version: up by 0.01 with each change to it that goes out; and what's new in it, said once it's in)
const BUILD = "12.1.3";
const NEWS = "Every screen now has one job. Today is today’s session and whether you’re ready for it. Train is the week ahead and your workouts. The Lab holds all the analysis. Ride gets you out of the door or plans a route. Club is your club’s standings and the feed. You has your totals, streak, rides and numbers. InFlite’s Fitness draws the same screens. Train shows the week ahead a tile a day, each session’s shape on one scale; a ride done today shows its time in each zone; You has your photo and one span’s totals at a time; a ride’s sheet lays out what you can do with it as even tiles; and the Lab’s power curve shows your bests over the durations you have, with the model, the 90 days before and your critical power marked, and the offer to take the model’s FTP sits with the figures.";
function youMenu(at) {
  IFL.menu(at, {
    app: "fitness", build: BUILD,
    me: { name: S.me?.name || "You", line: S.me?.handle ? `@${S.me.handle}` : "", photo: h("span.round.me", {}, face()) },
    rows: [
      // (what Fitness tells you is set in your account, its Notifications page, every app's: here, whether this phone's on)
      HUB.on ? { key: "notify", icon: "bell", color: "red", label: "Notifications", value: "In You", open: toYou }
        : { key: "notify", icon: "bell", color: "red", label: "Notifications", value: morningOf() ? "On" : "Off here", warn: !morningOf(), open: () => openAccount("notify-fitness") },
      { icon: "ruler", color: "blue", label: "Distances", value: U.metric ? "km" : "miles", open: () => openAccount("fitness") },
      // (where your rides come from: the first that's on, and how many more; set up on the account's page)
      { icon: "watch", color: "teal", label: "Devices", value: devicesSaid(), warn: !!stopped(), open: () => openAccount("fitness") },
      { icon: "upload", color: "indigo", label: "Upload Files", open: () => openSheet(uploadFilesView) },
      "-",
      { icon: "sliders", color: "grey", label: "Settings", open: openPreferences },
    ].filter(Boolean),
    // (at the hub, no Sign Out of Fitness's own: signing out is You's, for the whole of InFlite)
    account: openAccount, signOut: HUB.on ? null : () => signOutHere(),
  });
}
// (at the hub: You, InFlite's own, where its notifications are set)
const toYou = () => { const to = HUB.href("today", "you"); if (to) location.assign(to); };
const devicesSaid = () => { if (stopped()) return `${stopped()}: reconnect`; const on = [S.garmin?.on && "Garmin", S.strava?.on && "Strava", S.health?.on && "Apple Health"].filter(Boolean); return on.length ? on[0] + (on.length > 1 ? ` +${on.length - 1}` : "") : "None"; };
// (one that's stopped bringing your rides in: Garmin's key expired or deleted, or Strava's let Fitness go)
const stopped = () => (S.garmin?.on && !S.garmin.ok ? "Garmin" : S.strava?.on && !S.strava.ok ? "Strava" : null);
// you, as the account has you: your photo, or your initial
const face = () => (S.me?.photoAt ? h("img", { src: A.photoUrl(S.me.photoAt), alt: "", width: 44, height: 44 }) : (S.me?.name || "Y").trim().slice(0, 1).toUpperCase());
const section = (title, ...kids) => h("section.section", {}, title && h("h3", {}, title), ...kids);
const card = (cls, title, ...kids) => h("div.card.glass" + (cls ? "." + cls : ""), {}, title && h("h3", {}, ...[].concat(title)), ...kids);
function row({ icon: ic, tint, tile, title, sub, value, onclick, chev = true, cls = "", extra = null, href = null }) {
  const tag = href ? "a.row" : onclick ? "button.row" : "div.row";
  return h(tag + (cls ? "." + cls : ""), { type: onclick && !href ? "button" : null, onclick, href, target: href ? "_blank" : null, rel: href ? "noopener" : null },
    tile || (ic && h("span.ic." + (tint || "grey"), {}, icon(ic, 18, 2.1))),
    h("span.tx", {}, h("b", { text: title }), sub && h("small", { text: sub })),
    extra, value != null && h("span.val", {}, ...[].concat(value)), (onclick || href) && chev && h("span.chev", {}, icon(href ? "open" : "chev", 17, 2.4)));
}
const sportTile = (sport, small = false) => h("span.tile.s-" + sport + (small ? ".small" : ""), {}, sportIcon(sport, small ? 17 : 20));
const stat = (label, v, unit) => h("div.stat", {}, h("small", { text: label }), h("b", {}, v ?? "–", unit && v != null ? h("u", { text: unit }) : null));
const wait = (hgt) => h("div.wait", { vars: { "min-height": hgt + "px" } });
// how wide a chart is drawn, in a card on the page or in a sheet (so its labels come out at their own size); on a
// computer, in a card that's a part of the page's width (by default, Today's first column, beside its 360px one)
const cardW = (hero = false, part = null) => (wide() ? (part != null ? partW(part) : mainW() - 380) : innerWidth >= 1000 ? 500 : Math.min(innerWidth, 680) - 32) - (hero ? 40 : 36);
const sheetW = () => Math.round(Math.min(innerWidth - 16, 600) - 32 - 36);

// ---- the map under a route (map.js): the points along it (a few thousand at most), each its stretch's colour ----
const lightNow = () => (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "light" : !matchMedia("(prefers-color-scheme: dark)").matches);
function routeOf(s, zoneAt) {
  const idx = []; for (let i = 0; i < s.t.length; i++) if (s.lat[i] != null && s.lon[i] != null) idx.push(i);
  const step = Math.max(1, Math.ceil(idx.length / 3000)), use = idx.filter((_, j) => j % step === 0 || j === idx.length - 1);
  const css = getComputedStyle(document.documentElement), col = {};
  const colourOf = (z) => (col[z] ??= css.getPropertyValue("--" + z).trim() || "#0a84ff");
  return { coords: use.map((i) => [s.lon[i], s.lat[i]]), colours: zoneAt ? use.map((i) => colourOf(zoneAt(i))) : null };
}
// the map's credits, as Weather has them: a © in the corner, that opens out into them when tapped (and folds again)
function mapCredit() {
  const b = h("button.map-credit.folded", { type: "button", "aria-label": "Map data © OpenStreetMap, OpenFreeMap", "aria-expanded": "false",
    onclick: (e) => { e.stopPropagation(); const open = b.classList.toggle("folded"); b.setAttribute("aria-expanded", String(!open)); } },
  h("span.mc-c", { "aria-hidden": "true", text: "©" }), h("span.mc-t", { "aria-hidden": "true", text: " OpenStreetMap, OpenFreeMap" }));
  b.addEventListener("keydown", (e) => e.stopPropagation());
  return b;
}
// Maps (OpenFreeMap's tiles, fetched by the phone: it sees where they're shown): by default only when you tap for one,
// each route otherwise Fitness's own drawing, which asks nothing of anyone; or always, chosen in You. (This phone's.)
const mapsAlways = () => S.maps === "always";
// the route's map, the whole sheet, to move and zoom
function bigMapView(name, route) {
  const holder = h("div.map-gl.big", {}, mapCredit());
  setTimeout(() => M.routeMap(holder, { ...route, light: lightNow(), explore: true }).catch(() => {}), 350);
  return { title: name, body: [holder] };
}

// ---- you, and settings ----
function openPreferences() {
    return openSheet(settingsView);
  }
function astraSettings() {
  return { title: "Astra", body: [astraForMac(async()=>{
    const id=S.me?.id;
    try{
      const mod=await import("./astra-club.js");
      if(id&&id===S.me?.id)mod.openCompanion(id,()=>S.me?.id===id,U.metric);
    }catch{toast("Couldn’t load Companion. Reconnect and try again.");}
  })] };
}
function settingsView() {
  const experimental=createExperimentalControl({coach,state:()=>({rhythm:S.rhythm,swaps:S.swaps}),owner:()=>S.me?.id,today:()=>TODAY,save:patch=>{if(patch.rhythm)S.rhythm=patch.rhythm;if(patch.swaps)S.swaps=patch.swaps;keep(...Object.keys(patch));changed();redraw();todayRefresh();},refresh:()=>Sheet.redraw?.(),notify:toast});
  const p = P(), wkg = (p.ftp / p.weight).toFixed(2);
  return {
    title: "Settings",
    body: [
      // (opening on the app, as every app's Settings does)
      h("div.ifs-hero", {}, h("img", { src: "icon.svg", alt: "", width: 64, height: 64 }), h("b", { text: "Fitness" }), h("span", { text: "Training, using AI" })),
      // (your account's card: its page, opened signed in as you, for your photo, name and the rest)
      h("button.card.glass.acct", { type: "button", onclick: openAccount, "aria-label": "Your account" },
        h("div.wx", {}, h("div.round.me", { "aria-hidden": "true" }, face()), h("div", {}, h("b", { text: S.me?.name || "You" }), h("span", { text: `@${S.me?.handle}` })),
          h("span.chev", {}, icon("chev", 17, 2.4)))),
      section("Your numbers", h("div.group", {},
        row({ icon: "bolt", tint: "coral", title: "FTP", value: [`${p.ftp} W`, h("small", { text: `${wkg} W/kg` })], onclick: () => pushSheet(numbersView) }),
        row({ icon: "scale", tint: "indigo", title: "Weight", value: weight(p.weight), onclick: () => pushSheet(numbersView) }),
        row({ icon: "heart", tint: "red", title: "Heart rate", value: [`${p.lthr} bpm`, h("small", { text: `${p.maxHr} max` })], onclick: () => pushSheet(numbersView) }),
        row({ icon: "run", tint: "green", title: "Threshold pace", value: pace(paceOf(p.runPace)), onclick: () => pushSheet(numbersView) }),
        row({ icon: "swim", tint: "teal", title: "Swim (CSS)", value: pace(p.css, "/100 m"), onclick: () => pushSheet(numbersView) })),
        h("p.foot", { text: "Every zone, target and training stress follows these." })),
      section("Power zones", h("div.group", {}, ZONES.map((z, i) => h("div.row.plain", {}, h("span.zone-chip.bg-" + z.c, { text: `Z${z.n}` }), h("span.tx", {}, h("b", { text: z.name })),
        h("span.val", { text: `${i ? Math.round(ZONES[i - 1].top * p.ftp) : 0}${z.top < 9 ? `–${Math.round(z.top * p.ftp) - 1}` : "+"} W` }))))),
      section("Preferences", h("div.group", {},
        // (where your rides come from, the devices, maps, units, the morning check-in and exporting everything: your
        // account's, on its page, for every device; Fitness looks as that page does)
        row({ icon: "sliders", tint: "indigo", title: "Fitness settings", sub: `${U.metric ? "Kilometres" : "Miles"} · Garmin, Strava, Apple Health, devices and maps`, onclick: () => openAccount("fitness") }),
        row({ icon:"mountain", tint:"teal", title:"Astra", sub:"Download for Mac", onclick:()=>pushSheet(astraSettings) }),
        row({tile:experimentalLogo(),title:"Experimental",chev:false,extra:experimental.control}))),
      section("Your data", h("div.group", {},
        row({ icon: "inbox", tint: "blue", title: "Upload files", sub: "FIT, GPX or TCX, or a zip of them", onclick: () => pushSheet(uploadFilesView) }))),
      !HUB.on && section(null, h("div.group", {}, h("button.row.action.danger", { type: "button", onclick: () => signOutHere() }, "Sign Out"))),
    ],
  };
}
// Your account's page, opened signed in as you (a code good once, for a minute), with the way back here (asks=1: its
// Notifications folder, with them off here, whose Turn On comes back to #notify, which asks)
async function openAccount(open) {
  if (HUB.on && open === "notify-fitness") return toYou();
  const page = A.accountPage();
  if (!page) return toast("Your account is at account.inflite.ai");
  const asks = open === "notify-fitness" && !morningOf() ? { asks: "1" } : {};
  try { const { code } = await A.accountLink(); location.assign(`${page}#${new URLSearchParams({ handoff: code, from: "fitness", ...(typeof open === "string" ? { open } : {}), ...asks })}`); }
  catch (e) { if (e.status === 401) return signedOutHere(); toast(e.message, true); }
}
// (a number's note: worked out from your rides, or a starting guess, until you set it yourself)
function numberSaid(k) {
  if (isSet(k)) return null;
  const e = estimates();
  if (k === "ftp") return e.ftp ? `Estimated from ${plural(e.rides, "ride")}` : "A starting guess";
  if (k === "maxHr" || k === "lthr") return e.maxHr ? "From your rides" : "A starting guess";
  return "A starting guess";
}
// a number, a step at a time: set by you from then on
function stepper(label, key, show, by, lo, hi, after) {
  const value = () => key === "heightCm" ? P()[key] ?? 175 : P()[key];
  const change = (d) => { setNumber(key, Math.max(lo, Math.min(hi, Math.round((value() + d) * 10) / 10))); Sheet.redraw(); clearTimeout(stepper.t); stepper.t = setTimeout(() => { resum(); redraw(); after?.(); }, 600); };
  const said = numberSaid(key);
  return h("div.row.plain", {}, h("span.tx", {}, h("b", { text: label }), said && h("small.est", { text: said })),
    h("span.stepper", { role: "group", "aria-label": label },
      h("button", { type: "button", "aria-label": `Less ${label}`, onclick: () => change(-by) }, icon("minus", 16, 2.4)),
      h("output", { text: show(value()) }),
      h("button", { type: "button", "aria-label": `More ${label}`, onclick: () => change(by) }, icon("plus", 16, 2.4))));
}
function numbersView() {
  const p = P(), field = (label, key, show, by, lo, hi) => stepper(label, key, show, by, lo, hi);
  // (your best 20 minutes of the last six weeks, offered only as a rise on an FTP you set: easy weeks never talk it down)
  const since = addDays(TODAY, -42), best20 = Math.max(0, ...S.acts.filter((a) => a.start >= since).map((a) => sumOf(a)?.curve?.[1200] || 0)), est = Math.round(best20 * 0.95);
  return {
    title: "Your numbers",
    body: [
      h("div.group", {}, field("FTP", "ftp", (v) => `${v} W`, 5, 80, 500), field("Weight", "weight", (v) => weight(v), 0.5, 25, 250),
        field("Height", "heightCm", v => U.metric ? v+" cm" : (v/2.54).toFixed(1)+" in", 1, 100, 235),
        field("Threshold heart rate", "lthr", (v) => `${v} bpm`, 1, 100, 210), field("Max heart rate", "maxHr", (v) => `${v} bpm`, 1, 120, 230),
        field("Threshold pace", "runPace", (v) => pace(paceOf(v)), 5, 150, 600), field("CSS", "css", (v) => pace(v, "/100 m"), 1, 50, 240)),
      isSet("ftp") && est >= p.ftp + 5 && card(null, "From your rides", h("p.line-said", { text: `Your best 20 minutes in the last six weeks: ${best20} W, an FTP of about ${est} W.` }),
        h("button.pill.small.primary", { type: "button", onclick: () => { setNumber("ftp", est); Sheet.redraw(); resum(); redraw(); toast(`FTP raised to ${est} W`); } }, `Raise FTP to ${est} W`)),
      h("p", { text: isSet("ftp") ? "FTP is the power you could hold for about an hour. Ride harder than it says for 20 minutes and Fitness will offer a rise; it never talks it down. Think it’s too high? A 20-minute test will tell you." : "FTP is the power you could hold for about an hour. Until you set it, Fitness works it out from your hardest rides, and it rises by itself when you ride harder." }),
    ],
  };
}
// The look, as the account has it (its page's Appearance, for every app on the site): Automatic, Light or Dark, kept on
// this phone too, so theme.js has it for the first frame next time
function lookOf(v) {
  v = v === "light" || v === "dark" ? v : "auto";
  if (v === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v;
  try { localStorage.setItem("fitness:appearance", v); } catch (_) {}
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", v === "dark" ? "#101210" : v === "light" ? "#f8f9f6" : m.media.includes("dark") ? "#101210" : "#f8f9f6");
}

// the example rides on or off (and with them, the example plan, where you haven't chosen one)
function setExamples(on) {
  S.examples = on; keep("prefs"); setActs(); if (on) sumUp();
  if (!on && S.tab === "today") scrollTo(0, 0);
  toast(on ? "Example rides on" : "Only your rides now");
  redraw();
}

// ---- files ----
// Inside claude.ai's viewer, a page can't start a download itself: it offers the file through the viewer's own save,
// which takes only some kinds of file, so a FIT (or any) file goes in a zip. Anywhere else, the browser's own download.
const inViewer = () => typeof window.claude?.use === "function";
// A picture to share (share.js): drawn, shown, then handed to the phone's share sheet (Messages, Instagram, Photos),
// or saved where there's none. Drawn first and shared on its own tap, as a phone shares only on a tap.
// → a sheet's view (pushSheet, openSheet)
function shareView(make, { name, title, activity }) {
  const owner = S.me?.id;
  const social = activity && !activity.sample && ["ride", "run"].includes(activity.sport) ? [
    h("button.btn.quiet", { type: "button", "data-k": "share-social", onclick: async () => {
      await closeSheet();
      if (!owner || owner !== S.me?.id) return;
      openSocial({ activity: activity.id });
    } }, icon("person", 18), "Share in Fitness +"),
    h("p.foot.social-audience", { text: "Preview your activity and choose who can see it. The picture stays separate." })
  ] : [];
  const can = (() => { try { return !!navigator.canShare?.({ files: [new File([""], "x.png", { type: "image/png" })] }); } catch (_) { return false; } })();
  let blob = null;
  const img = h("img.share-img", { alt: title }), said = h("p.foot.share-said", { text: "Drawing it…" });
  const go = h("button.btn", { type: "button", disabled: true, onclick: async () => {
    if (!blob) return;
    const file = new File([blob], name, { type: "image/png" });
    if (can) { try { await navigator.share({ files: [file], title }); } catch (e) { if (e?.name !== "AbortError") toast("That couldn’t be shared", true); } }
    else saveFile(name, new Uint8Array(await blob.arrayBuffer()));
  } }, icon("upload", 18, 2.2), can ? "Share" : "Save the picture");
  make().then((b) => { blob = b; img.src = URL.createObjectURL(b); img.classList.add("in"); go.disabled = false; said.textContent = can ? "To Messages, Instagram, Photos or anywhere else." : "Saved as a picture, to share from there."; })
    .catch((e) => { said.textContent = e.message || "The picture couldn’t be made."; });
  return () => ({ title: "Share", body: [...social, h("div.share-frame", {}, img), go, said] });
}
async function saveFile(name, data) {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  if (inViewer()) {
    let dl = null;
    try { dl = await window.claude.use("downloads"); } catch (_) {}
    if (!dl) return toast("Saving files isn’t available in this preview", true);
    const zipped = name.endsWith(".zip") ? bytes : F.zip([{ name, data: bytes }]);
    try { await dl.save({ filename: name.endsWith(".zip") ? name : name.replace(/\.[^.]+$/, "") + ".zip", data: zipped }); toast(`Saved ${name}`); }
    catch (e) { if (e?.code !== "declined") toast("That file couldn’t be saved here", true); }
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  const a = h("a", { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast(`Saved ${name}`);
}
function weekZip(wk) {
  const files = [];
  for (const d of wk.days) {
    const id = S.swaps[d.date] !== undefined ? S.swaps[d.date] : d.id, w = id && id !== "event" ? wkById(id) : null;
    if (w && w.sport !== "strength") files.push({ name: F.fileName(`${new Date(d.date).toISOString().slice(0, 10)} ${w.name}`, "fit"), data: F.fitFromWorkout(w, { pace: paceFor(w.sport) }) });
  }
  saveFile(F.fileName(`Fitness week ${wk.week}`, "zip"), F.zip(files));
}
// a week or two as calendar events (iCalendar), each workout at 7:00 for its length, its steps in the notes
function calendar(wks) {
  const z = (n) => String(n).padStart(2, "0"), stamp = (t) => { const d = new Date(t); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}T${z(d.getHours())}${z(d.getMinutes())}00`; };
  const fold = (s) => s.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const ev = [];
  for (const wk of wks) for (const d of wk.days) {
    const id = S.swaps[d.date] !== undefined ? S.swaps[d.date] : d.id, w = id && id !== "event" ? wkById(id) : null;
    if (!w) continue;
    const m = measure(w, paceFor(w.sport)), start = d.date + 7 * 3600e3;
    const notes = `${w.about}\n\n` + flatten(w, paceFor(w.sport)).map((s) => `${stepLen(s)} ${s.name || s.kind}${w.sport === "ride" && s.kind !== "free" ? ` at ${pct(s.from)}${s.to !== s.from ? `–${pct(s.to)}` : ""}` : ""}`).join("\n");
    ev.push(["BEGIN:VEVENT", `UID:${w.id}-${d.date}@fitness.inflite.ai`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(start + m.secs * 1000)}`,
      `SUMMARY:${fold(`${w.name} (${SPORTS[w.sport].name})`)}`, `DESCRIPTION:${fold(notes)}`, "END:VEVENT"].join("\r\n"));
  }
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//inflite.ai//Fitness//EN", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR", ""].join("\r\n");
  // (iCalendar files aren't among the kinds claude.ai's viewer hands over: there, it goes in a zip like the rest)
  saveFile(F.fileName(`Fitness week ${wks[0].week}`, "ics"), ics);
}
// Importing: chosen, or dropped anywhere on the page
function chooseFiles() { filesEl.value = ""; filesEl.click(); }
filesEl.addEventListener("change", () => { if (filesEl.files.length) importFiles([...filesEl.files]); });
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
addEventListener("dragenter", (e) => { if (!hasFiles(e) || !S.me) return; e.preventDefault(); dragDepth++; dropEl.classList.add("on"); });
addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; dropEl.classList.remove("on"); } });
addEventListener("drop", (e) => { if (!hasFiles(e) || !S.me) return; e.preventDefault(); dragDepth = 0; dropEl.classList.remove("on"); importFiles([...e.dataTransfer.files]); });
dropEl.append(h("div", {}, icon("inbox", 40, 1.8), h("b", { text: "Drop to import" }), h("span", { text: "Rides and runs as FIT, GPX or TCX (from a Garmin, a Wahoo, Strava…), workouts as FIT, ZWO, ERG or MRC" })));

async function importFiles(files) {
  if (!S.me) return;
  // read first, here: each activity in the files (a zip's, a triathlon's three), and any workouts
  const got = { acts: [], workouts: [], skipped: [], dupes: 0 };
  toast(`Reading ${plural(files.length, "file")}…`, false, 60000);
  for (const f of files) {
    try {
      const r = await readOff(f.name, await f.arrayBuffer());
      for (const a of r.activities) {
        a.parts = r.activities.filter((y) => y.raw?.bytes === a.raw?.bytes).length;
        if (S.own.some((x) => Math.abs(x.start - a.start) < 60e3) || got.acts.some((x) => x.start === a.start)) { got.dupes++; continue; }
        got.acts.push(a);
      }
      if (r.workouts.length) got.skipped.push(`${f.name}: a workout, not an activity. Fitness takes the rides, runs and swims your devices record.`);
      got.skipped.push(...(r.skipped || []));
    } catch (e) { got.skipped.push(`${f.name}: ${e.message}`); }
  }
  toastEl.classList.remove("on");
  got.acts.sort((a, b) => b.start - a.start);
  openSheet(() => uploadView(got), { tall: got.acts.length > 2 });
}
const SPORT_NAMES = [["ride", "Ride"], ["run", "Run"], ["swim", "Swim"], ["walk", "Walk"], ["row", "Row"], ["strength", "Strength"], ["other", "Other"]];
// What's in the files, before it's saved: each activity with what it was (as its file says, or worked out from how it
// went, and a tap to change), then Upload
function uploadView(got) {
  const n = got.acts.length, nw = got.workouts.length;
  if (!n && !nw) return { title: "Upload", body: [h("div.sheet-top", {}, h("h1", { text: "Nothing to upload" }), h("div.sub", { text: got.dupes ? `${plural(got.dupes, "activity is", "activities are")} here already` : "" })),
    got.skipped.length > 0 && section("Not read", h("div.group", {}, got.skipped.map((t) => h("div.row.plain", {}, h("span.tx", {}, h("small", { text: t })))))),
    h("button.btn.quiet", { type: "button", onclick: () => { closeSheet(); chooseFiles(); } }, "Choose other files")] };
  const rows = got.acts.map((a) => {
    const sum = a.pre || summarise(a, P()), tile = h("span.tile.s-" + a.sport, {}, sportIcon(a.sport, 20)), name = h("b", { text: a.name });
    // (said only where it matters: a sport worked out, to check; or one you chose)
    const said = h("small.said", { text: "Fitness worked this out: check it" }); said.hidden = !a.guessed;
    const pick = h("select.sport-pick", { "aria-label": `What ${a.name} was`, onchange: () => {
      const was = defaultFor(a), old = a.sport, now = pick.value; a.sport = now; a.guessed = false; delete a.pre;   // (its figures, worked out again for its sport)
      // (named for its sport and time of day, as Fitness names one: its sport's word changed, whatever clock named it)
      const word = (sp) => F.defaultName(sp, a.start, false).replace(/^\S+ /, ""), named = new RegExp(`^(Morning|Afternoon|Evening|Night) ${word(old)}$`).exec(a.name);
      if (a.name === was || named) { a.name = named ? `${named[1]} ${word(now)}` : defaultFor(a); name.textContent = a.name; }
      tile.className = "tile s-" + now; tile.replaceChildren(sportIcon(now, 20)); said.textContent = "Chosen by you"; said.hidden = false;
    } }, SPORT_NAMES.map(([v, l]) => h("option", { value: v, selected: a.sport === v, text: l })));
    // (a file that jumps on more than a day partway (a device's clock gone wrong): what came after, left out, and said)
    const cut = a.cut ? h("small.said", { text: "Its file jumps on more than a day partway: what came after was left out" }) : null;
    return h("div.row.up" + (a.guessed ? ".guess" : ""), {}, tile,
      h("span.tx", {}, name, h("small", { text: [`${dayShort(a.start)}, ${timeOf(a.start)}`, sum.dist > 100 ? dist(sum.dist) : null, hm(sum.moving)].filter(Boolean).join(" · ") }), said, cut),
      h("label.pick", {}, pick, icon("chev", 14, 2.6)));
  });
  const go = h("button.btn", { type: "button", onclick: () => upload(got, go) }, icon("upload", 19, 2.2), n ? `Upload ${plural(n, "activity", "activities")}` : `Save ${plural(nw, "workout")}`);
  return { title: "Upload", right: h("button.link.done.r", { type: "button", onclick: closeSheet }, "Cancel"), body: [
    h("div.sheet-top", {}, h("h1", { text: n ? (n === 1 ? "One activity" : `${n} activities`) : plural(nw, "workout") }),
      h("div.sub", { text: n ? "Check what each one was, then upload." : "To your workouts." })),
    n > 0 && h("div.group", {}, rows),
    nw > 0 && section("Workouts", h("div.group", {}, got.workouts.map((w) => h("div.row.plain", {}, h("span.mini", {}, C.profile(w, { mini: true, pace: paceFor(w.sport) })),
      h("span.tx", {}, h("b", { text: w.name }), h("small", { text: `${dur(measure(w, paceFor(w.sport)).secs)} · ${SPORTS[w.sport]?.name || w.sport}` })))))),
    (got.dupes || got.skipped.length) > 0 && section("Left out", h("div.group", {},
      got.dupes > 0 && h("div.row.plain", {}, h("span.tx", {}, h("small", { text: `${plural(got.dupes, "activity is", "activities are")} here already` }))),
      got.skipped.map((t) => h("div.row.plain", {}, h("span.tx", {}, h("small", { text: t })))))),
    go,
  ] };
}
const defaultFor = (a) => F.defaultName(a.sport, a.start, a.indoor);
// What's kept of an activity's file: a FIT file of one activity as it came; a GPX or TCX, or one part of a multisport
// file, written as FIT (every sample kept, in a fraction of the space, and each part on its own, not the whole file
// for each). Gzipped as it's sent (account.js).
function keptFile(a, sum, parts = 1) {
  if (a.raw.type === "fit" && parts <= 1) return { bytes: a.raw.bytes, name: a.raw.name, type: "fit" };
  const stem = String(a.raw.name || "activity").replace(/\.[A-Za-z0-9]{2,4}$/, "");
  return { bytes: F.fitFromActivity(a, sum), name: `${stem}${parts > 1 ? `-${Math.round(a.start / 1000)}` : ""}.fit`, type: "fit" };
}
// The ones kept before that, made smaller: a few at a time, as the app opens, each read from its file and sent again
// (written as FIT, gzipped); the figures stay as they are
async function squash() {
  if (squash.busy || !A.canGzip() || !S.me) return;
  squash.busy = true;
  try {
    const lease = privateLease(), todo = S.own.filter((a) => !a.gz && !squash.tried.has(a.id)).slice(0, 25);
    for (const a of todo) {
      if (!privateLive(lease) || busyControl()) break;
      squash.tried.add(a.id);
      try {
        const key = fileKey(a), here = await idb.get(key).catch(() => null);
        if (!privateLive(lease)) break;
        const bytes = here || await A.fileOf(a.id,lease.owner);
        if (!privateLive(lease)) break;
        const r = await readOff(a.file || `activity.${a.type}`, bytes), parts = r.activities;
        if (!privateLive(lease)) break;
        const x = parts.find((y) => Math.abs(y.start - a.start) < 2000) || (parts.length === 1 ? parts[0] : null);
        if (!x) continue;
        // (only where it's smaller: the server takes nothing bigger than the file it replaces)
        const k = keptFile(x, a.sum, parts.length), gz = await A.gzip(k.bytes);
        if (!privateLive(lease)) break;
        if (a.size && gz.length >= a.size) continue;
        const got = await A.replaceFile(a.id, { type: k.type, file: k.name }, k.name, gz);
        if (!privateLive(lease)) break;
        Object.assign(a, { gz: true, type: k.type, file: k.name, size: got.size });
        // (this phone's copy, where it had one, as the account has it now; none kept that wasn't)
        if (here) idb.put(key, k.bytes).catch(() => {});
      } catch (e) { if (e.status === 401 || e.offline) break; }
    }
  } finally { squash.busy = false; }
}
squash.tried = new Set();
// One you have already, by when it started (within a minute): kept, or on its way to the account now (from Garmin,
// Strava or an upload, which can all be at it at once: each start's claimed before it's sent, so the same ride from two
// of them is kept once)
const upping = new Set();
const near = (start) => S.own.some((x) => Math.abs(x.start - start) < 60e3) || [...upping].some((t) => Math.abs(t - start) < 60e3);
// Each activity kept with your account (its file as it came, and its figures as worked out here), one at a time, the
// sheet saying how far it's got
async function upload(got, btn, then = null) {
  const lease = privateLease();
  if (!privateLive(lease)) return;
  btn.disabled = true;
  const done = [], failed = [];
  for (const [i, a] of got.acts.entries()) {
    if (!privateLive(lease)) return;
    btn.lastChild.textContent = got.acts.length > 1 ? `Uploading ${i + 1} of ${got.acts.length}…` : "Uploading…";
    // (come in meanwhile, from Garmin or Strava: here already)
    if (near(a.start)) continue;
    let sum, k, meta;
    upping.add(a.start);
    try {
      sum = figuresOf(a); k = keptFile(a, sum, a.parts || 1);
      meta = { id: `i${a.start}`, start: a.start, sport: a.sport, indoor: a.indoor, name: a.name, device: a.device, file: k.name, type: k.type, sum };
      const gz = await A.gzip(k.bytes);
      if (!privateLive(lease)) return;
      const r = await A.upload(meta, k.name, gz, got.owner);
      if (!privateLive(lease)) return;
      if (r.already) continue;
      if (got.owner && r.kept !== true) throw Error("Couldn’t confirm the ride was saved.");
    } catch (e) {
      if (!privateLive(lease)) return;
      if (e.status === 401) return signedOutHere();
      failed.push({ a, said: `${a.name}: ${e.message}` }); continue;
    } finally { upping.delete(a.start); }
    const entry = { ...meta, gz: A.canGzip(), sample: false };
    S.own.push(entry); S.sums.set(entry.id, sum); done.push(entry);
    remember(entry.id, Object.assign(a, { id: entry.id }));
    keepFile(fileKey(entry), k.bytes);
  }
  if (got.workouts.length) { S.mine.unshift(...got.workouts); keep("workouts"); }
  setActs(); estimate();
  if (then) { redraw(); then({ done, failed }); return; }
  // (Try again: only those that didn't go, themselves, not every one that shares a name with one)
  if (failed.length) { btn.disabled = false; btn.lastChild.textContent = "Try again"; got.acts = failed.map((f) => f.a); toast(failed[0].said, true, 6000); redraw(); return; }
  await closeSheet();
  if (done.length) { S.tab !== "activities" && go("activities"); S.actSport = "all"; }
  redraw();
  // (none new after all: here already, from Garmin or Strava, or kept on another device meanwhile)
  const added = [done.length && plural(done.length, "activity", "activities"), got.workouts.length && plural(got.workouts.length, "workout")].filter(Boolean).join(" and ");
  toast(added ? `${added} added` : "Here already");
  if (done.length === 1 && !got.workouts.length) openAct(done[0]);
}

// ---- Garmin Connect: your activities, in by themselves (functions/_garmin.js). The server asks Garmin what's new, as
// you open the app and every 15 minutes, and keeps each new one's file waiting; here each is read as an upload is, its
// figures worked out, and kept (a ride you've uploaded already isn't kept twice) ----
function garminNow(g) {
  if (!g?.on) { S.garmin = g || { on: false }; return; }
  S.garmin = g;
  // (all your history part way in: carried on, as you open the app)
  if (g.back && g.ok) { bringIn({ all: true }); return; }
  fromGarmin().then(() => (Date.now() - (S.garmin.last || 0) > 2 * 60e3 ? A.garminFetch().then((n) => { S.garmin = n; todayWatch(); return fromGarmin(); }) : null)).catch(() => {});
}
// (where they come from: Garmin's files as Garmin keeps them, zips of FIT; Strava's written as TCX, gzipped, by the
// server, with its name, sport, whether it was indoors and the device, as Strava had them)
const SRC = {
  garmin: { label: "Garmin", prefix: "g", state: () => S.garmin, set: (g) => { S.garmin = g; }, file: (id) => A.garminFile(id), done: (id) => A.garminDone(id), fetch: (all) => A.garminFetch(true, all),
    read: async (w, bytes) => (await readOff(`garmin-${w.id}.zip`, bytes)).activities },
  strava: { label: "Strava", prefix: "s", state: () => S.strava, set: (g) => { S.strava = g; }, file: (id) => A.stravaFile(id), done: (id) => A.stravaDone(id), fetch: () => A.stravaFetch(true),
    read: async (w, bytes) => (await readOff(`strava-${w.id}.tcx`, await A.gunzip(bytes))).activities.map((a) => Object.assign(a, { ...(w.sport && w.sport !== "other" ? { sport: w.sport } : {}), indoor: !!w.indoor || a.indoor, device: w.device || "Strava" })) },
};
const fromGarmin = (o) => fromSource("garmin", o);
// (Garmin's files are zips, and Strava's gzipped: unpacked by the browser, which Safari before 16.4 can't do)
const canUnpack = () => { try { new DecompressionStream("deflate-raw"); return true; } catch (_) { return false; } };
async function fromSource(src, { quiet = false } = {}) {
  const lease = privateLease(), c = SRC[src], waiting = c.state()?.waiting || [];
  if (!privateLive(lease)) return 0;
  if (!waiting.length || fromSource[src]) return 0;
  // (a browser that can't unpack them leaves them waiting, for a phone or computer that can, rather than taking each for
  // a file with nothing in it)
  if (!canUnpack()) {
    if (!fromSource.told) { fromSource.told = true; toast(`Your activities from ${c.label} are waiting: this browser can’t open them. Update it (iOS 16.4 or later), or open Fitness on another device.`, true, 8000); }
    return 0;
  }
  fromSource[src] = true;
  const added = [], left = [];
  try {
    for (const w of waiting) {
      if (!privateLive(lease)) return 0;
      let acts;
      try { const bytes = await c.file(w.id); if (!privateLive(lease)) return 0; acts = await c.read(w, bytes); if (!privateLive(lease)) return 0; }
      catch (e) { if (!privateLive(lease)) return 0; if (e.status === 401) return signedOutHere(true); if (e.offline || e.status >= 500) break; acts = []; }
      let kept = 0;
      for (const [k, a] of acts.entries()) {
        // (one you have already, or on its way: the same ride, uploaded, or from the other)
        if (near(a.start)) continue;
        if (w.name && acts.length === 1) a.name = w.name;
        let sum, f, meta, r;
        upping.add(a.start);
        try {
          sum = figuresOf(a); f = keptFile(a, sum, acts.length);
          meta = { id: k ? `${c.prefix}${w.id}-${k + 1}` : `${c.prefix}${w.id}`, start: a.start, sport: a.sport, indoor: a.indoor, name: a.name, device: a.device, file: f.name, type: f.type, sum };
          const gz = await A.gzip(f.bytes);
          if (!privateLive(lease)) return 0;
          r = await A.upload(meta, f.name, gz);
          if (!privateLive(lease)) return 0;
        } catch (e) {
          if (!privateLive(lease)) return 0;
          if (e.status === 401) return signedOutHere(true);
          // (one the account won't take as it is (its date can't be right, say), or that couldn't be worked out here: left
          // out, and said, so it doesn't hold up every one after it; anything else (offline, the server busy, your space
          // used up) and it waits for next time)
          if (e.status === 400 || (!e.status && !e.offline)) { left.push(`${a.name}, from ${c.label}: ${e.message}`); continue; }
          kept = -1; break;
        } finally { upping.delete(a.start); }
        // (the account has it already: the same ride, from the other, kept on another device meanwhile)
        if (r.already) continue;
        const entry = { ...meta, gz: A.canGzip(), sample: false };
        S.own.push(entry); S.sums.set(entry.id, sum); added.push(entry); kept++;
        remember(entry.id, Object.assign(a, { id: entry.id }));
        // (not while your history's brought in, a batch at a time: hundreds of files, each fetched again if it's opened)
        if (!S.bringing) keepFile(fileKey(entry), f.bytes);
      }
      if (kept < 0) break;
      // (nothing in it to keep: one you have already, or one with nothing Fitness can read)
      if (!kept) await c.done(w.id).catch(() => {});
      if (!privateLive(lease)) return 0;
      c.state().waiting = c.state().waiting.filter((x) => x.id !== w.id);
    }
  } finally { fromSource[src] = false; }
  if (added.length) { setActs(); estimate(); redraw(); if (!quiet) toast(added.length === 1 ? `${added[0].name}, from ${c.label}` : `${plural(added.length, "activity", "activities")} from ${c.label}`); }
  else if (left.length) toast(left[0], true, 6000);
  return added.length;
}
const R_ALL = Date.UTC(2000, 0, 2);
const ago = (t) => { const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : dayShort(t); };
function garminSaid() {
  const g = S.garmin;
  if (!g?.on) return "Bring your activities in by themselves";
  if (!g.ok) return "Your key has stopped working: add a new one";
  return g.last ? `Connected · checked ${ago(g.last)}` : "Connected";
}
// Garmin's six months, a batch at a time, each read and kept as it comes (Activities shows them coming in); then your
// numbers worked out from them
// (all: your whole history, a batch at a time while there's more, Activities saying how far back it's got)
// (src: Garmin's, or Strava's, as SRC has them)
async function bringIn({ all = false, src = "garmin" } = {}) {
  const c = SRC[src];
  if (bringIn.busy) return 0;
  bringIn.busy = true;
  S.bringing = { n: 0, all, src, at: c.state()?.backAt || null }; redraw();
  const more = async () => { const k = await fromSource(src, { quiet: true }); S.bringing.n += k; S.bringing.at = c.state()?.backAt || S.bringing.at; redraw(); return k; };
  let n;
  try {
    // (Strava's asked first: nothing's fetched as it's connected, as Garmin's is)
    if (src === "strava" && !all) { try { c.set(await c.fetch(all)); } catch (_) {} }
    n = await more();
    for (let i = 0; i < (all ? 400 : 16) && (c.state().more || (all && c.state().back)); i++) {
      const was = c.state().backAt;
      try { c.set(await c.fetch(all)); } catch (_) { break; }
      const k = await more(); n += k;
      // (no further than an answer that says why not (busy, didn't answer, your space used up), or one that moved nothing
      // on: asked again now, it would only ask Garmin or Strava over and over. The server carries on by itself)
      const g = c.state();
      if (g.said || !g.ok || !canUnpack() || (!k && !g.more && g.backAt === was)) break;
    }
  } finally { bringIn.busy = false; }
  S.bringing = null; redraw(); estimate();
  const going = all && c.state()?.back;
  toast(all ? (going ? `${n ? `${plural(n, "activity", "activities")} from your ${c.label} history so far. ` : ""}The rest come in by themselves` : n ? `${plural(n, "activity", "activities")} from your ${c.label} history` : `Your ${c.label} history is all here`) : n ? `Connected: ${plural(n, "activity", "activities")} from the last six months` : `Connected to ${src === "garmin" ? "Garmin Connect" : "Strava"}`);
  return n;
}
// ---- the first use: a welcome, the whole screen, over the sky (once for an account, on whichever phone) ----
// welcome → your rides → your week (and how much you've been riding, where there's little to go by) → what you're
// riding for → your mornings → your first week, then Today. Every step but the week and the goal can be skipped; where
// it's got to's kept on this phone, so it opens there again (and back from Strava's page, on your week, the rides coming).
const ONB = "onb";
function onboarding(at = null) {
  const V = rhythmSetup({ onboard: { extras, done: finish, coming } });
  const mark = (k) => store.set(ONB, k);
  const first = (S.me?.name || "").trim().split(/\s+/)[0];
  function finish() {
    S.onboarded = true; keep("prefs"); store.set(ONB, null); store.set("welcomed", true);
    closeSheet(); if (S.tab !== "today") go("today"); else redraw();
    toast(S.own.length ? "Your plan’s ready" : "Your plan’s ready: it learns from every ride you add");
    if (onboarding.upload) { onboarding.upload = false; setTimeout(() => { go("activities"); chooseFiles(); }, 700); }
  }
  // (skipped from the welcome: Rhythm's own week, to change any time)
  const skip = () => { if (!S.rhythm) { S.rhythm = { ...R.DEFAULTS, days: [...R.DEFAULTS.days], start: mondayOf(TODAY), at: TODAY }; keep("rhythm"); } finish(); };
  const skipTo = (view, k) => h("button.link.r", { type: "button", onclick: () => { if (k) mark(k); pushSheet(view); } }, "Skip");
  const point = (ic, tint, title, sub) => h("li", {}, h("span.ic." + tint, {}, icon(ic, 16, 2.2)), h("span.tx", {}, h("b", { text: title }), h("small", { text: sub })));
  const welcome = () => ({ title: "", right: h("button.link.r", { type: "button", onclick: skip }, "Skip"), body: [
    h("div.onb-hero", {}, h("span.onb-logo", { "aria-hidden": "true" }, icon("ride", 28, 2.2)), h("h1.onb-title", { text: first ? `Hi ${first}. Training that fits your week.` : "Training that fits your week." })),
    svgOf('<svg viewBox="0 0 300 110" preserveAspectRatio="none" class="onb-course" aria-hidden="true"><path class="road" d="M-10 92 C 40 92, 62 36, 112 46 S 176 104, 220 70 S 268 18, 310 26"/><path class="ridden" d="M-10 92 C 40 92, 62 36, 112 46 S 176 104, 220 70 S 268 18, 310 26"/></svg>'),
    h("ul.onb-points", {}, point("plan", "blue", "A plan around your days", "Your sessions set to the time you have."), point("wave", "indigo", "It adapts as you go", "To what you ride, how you slept and how you feel."),
      point("download", "coral", "Straight to your bike computer", "Every workout ready for Garmin, Wahoo or Zwift.")),
    h("button.btn.rh-next", { type: "button", onclick: () => { mark("rides"); pushSheet(rides); } }, "Get started")] });
  const choice = (cls, tile, title, sub, onclick, tag) => h("button.onb-choice" + cls, { type: "button", onclick }, tile,
    h("span.tx", {}, h("b", {}, title, tag && h("span.onb-tag", { text: tag })), h("small", { text: sub })), h("span.chev", {}, icon("chev", 16, 2.4)));
  const rides = () => ({ title: "", right: skipTo(V.days, "days"), body: [V.dots("rides"),
    h("div.sheet-top", {}, h("h1", { text: "Bring your rides in" }), h("div.sub", { text: "Six months of them tell Fitness how fit you are, so your plan starts in the right place." })),
    h("div.onb-choices", {},
      S.strava?.ready !== false && choice(".best", h("span.ic.brand.strava", {}, icon("wave", 16, 2.2)), "Strava", HUB.on ? "Strava opens on its own; come back here when it says you’re connected" : "Say yes on Strava’s page, and they come in", (e) => { mark("days"); stravaGo(e.currentTarget); }, "Quickest"),
      choice("", h("span.ic.brand.garmin", {}, icon("device", 16, 2)), "Garmin Connect", "Paste a key from Garmin, and your nights come too", () => pushSheet(garminStep)),
      choice("", h("span.ic.coral", {}, icon("upload", 16, 2.2)), "Upload files", "FIT, GPX or TCX, from Wahoo, Zwift or anything: right after this", () => { onboarding.upload = true; mark("days"); pushSheet(V.days); }),
      choice("", h("span.ic.grey", {}, icon("plus", 16, 2.4)), "I’m just starting out", "No rides yet: a question about your riding instead", () => { mark("days"); pushSheet(V.days); })),
    h("p.foot.onb-small", { text: "Fitness only reads. Nothing’s posted anywhere." })] });
  const garminStep = () => {
    const field = h("input.field", { type: "password", id: "garmin-key", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Personal API key", "aria-label": "Your Garmin Personal API key" });
    const btn = h("button.btn.rh-next", { type: "button", onclick: () => connect() }, "Connect");
    const connect = async () => {
      if (!field.value.trim()) return field.focus();
      btn.disabled = true; btn.textContent = "Connecting…";
      try { S.garmin = await A.garminConnect(field.value); field.value = ""; }
      catch (e) { btn.disabled = false; btn.textContent = "Connect"; if (e.status === 401) return signedOutHere(); return toast(e.message, true, 6000); }
      bringIn();   // (coming in meanwhile, as you set your week)
      mark("days"); pushSheet(V.days);
    };
    field.onkeydown = (e) => { if (e.key === "Enter") connect(); };
    return { title: "", body: [V.dots("rides"), h("div.sheet-top", {}, h("h1", { text: "Garmin Connect" }), h("div.sub", { text: "Every ride comes in by itself after this, and your nights with them." })),
      h("div.card.first-garmin", {}, h("ol.first-steps", {}, h("li", { text: "In Garmin Connect: Settings › Personal API Key › Create" }), h("li", { text: "Copy it, and paste it here" })), field),
      btn] };
  };
  // (as you set your week: the rides coming in, counted)
  function coming() {
    if (!S.bringing && !S.garmin?.on && !S.strava?.on) return null;
    const t = h("span"), el = h("div.onb-coming", { role: "status" }, h("i"), t);
    const say = () => { if (el.dataset.drawn && !el.isConnected) return clearInterval(tick); el.dataset.drawn = "1";
      const n = S.bringing?.n || 0, src = S.bringing?.src === "strava" ? "Strava" : "Garmin";
      t.textContent = S.bringing ? (n ? `${plural(n, "activity", "activities")} in from ${src} so far` : `Bringing your rides in from ${src}…`) : `${plural(S.own.length, "activity", "activities")} in`; };
    const tick = setInterval(say, 800); say();
    return el;
  }
  // your mornings: your nights (Apple Watch's; Garmin's come with it), and the morning reminder, each a tap
  function extras() {
    const m = morningOf(), at = m?.at ?? 7 * 60;
    const time = h("input.field.onb-time", { type: "time", value: clockOf(at), "aria-label": "Its time", onchange: async () => { const [hh, mm] = time.value.split(":").map(Number); if (morningOf() && Number.isFinite(hh)) { try { await morningOn(hh * 60 + mm); } catch (e) { toast(e.message, true); } } } });
    const sw = h("button.onb-switch" + (m ? ".on" : ""), { type: "button", role: "switch", "aria-checked": String(!!m), "aria-label": "Morning reminder", onclick: async () => {
      sw.disabled = true;
      try { if (morningOf()) await morningOffHere(); else { const [hh, mm] = time.value.split(":").map(Number); await morningOn(hh * 60 + mm); } } catch (e) { toast(e.message, true); }
      Sheet.redraw(); } });
    return { title: "", right: skipTo(V.preview), body: [V.dots("extras"),
      h("div.sheet-top", {}, h("h1", { text: "Your mornings" }), h("div.sub", { text: "Two extras that make each day’s plan fit you better. Both optional, both easy to add later from your photo." })),
      S.garmin?.on ? h("div.card.onb-note", {}, h("b", { text: "Your nights: already on" }), h("small", { text: "Your Garmin’s HRV, resting heart rate and sleep come in with your rides, so a poor night eases your day." }))
        : h("div.group", {}, row({ tile: h("span.ic.brand.health", {}, icon("heart", 18, 2.2)), title: "Your nights", sub: S.health?.on ? "On, from your Apple Watch" : "HRV, resting heart rate and sleep from your Apple Watch, so a poor night eases your day", onclick: () => { healthView.key = null; pushSheet(healthView); } })),
      canPush() && h("div.group", {}, h("div.row.plain", {}, h("span.ic.blue", {}, icon("today", 16, 2.2)), h("span.tx", {}, h("b", { text: "Morning reminder" }), h("small", { text: "Today’s session, or a rest day, as a notification" })), sw),
        h("div.row.plain", {}, h("span.tx", {}, h("b", { text: "At" })), time)),
      h("button.btn.rh-next", { type: "button", onclick: () => pushSheet(V.preview) }, "Next")] };
  }
  const stack = at === "days" ? [welcome, rides, V.days] : at === "rides" ? [welcome, rides] : [welcome];
  openSheet(stack[0], { tall: true, full: true });
  if (stack.length > 1) { Sheet.stack.push(...stack.slice(1)); drawSheet(); }
}
function garminView() {
  const g = S.garmin, field = h("input.field", { type: "password", id: "garmin-key", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Personal API key", "aria-label": "Your Garmin Personal API key" });
  const add = async (btn) => {
    if (!field.value.trim()) return field.focus();
    btn.disabled = true; btn.textContent = "Connecting…";
    try { S.garmin = await A.garminConnect(field.value); field.value = ""; }
    catch (e) { btn.disabled = false; btn.textContent = g?.on ? "Add the new key" : "Connect"; if (e.status === 401) return signedOutHere(); return toast(e.message, true, 6000); }
    // (six months of them, coming in on Activities)
    await closeSheet(); go("activities");
    bringIn();
  };
  const keyForm = (label) => { const btn = h("button.btn", { type: "button", onclick: () => add(btn) }, label); field.addEventListener("keydown", (e) => { if (e.key === "Enter") add(btn); }); return [field, btn]; };
  if (!g?.on) return { title: "Garmin Connect", body: [
    h("div.sheet-top", {}, h("h1", { text: "Garmin Connect" }), h("div.sub", { text: "Your rides, runs and swims, in Fitness by themselves." })),
    section("How", h("div.group", {},
      h("div.row.plain", {}, h("span.ic.blue", {}, h("b", { text: "1" })), h("span.tx", {}, h("b", { text: "Make a key in Garmin Connect" }), h("small", { text: "Settings, then Personal API Key, then Create" }))),
      h("div.row.plain", {}, h("span.ic.blue", {}, h("b", { text: "2" })), h("span.tx", {}, h("b", { text: "Copy it, and paste it here" }), h("small", { text: "Garmin shows it only once" }))))),
    h("div.garmin-key", {}, ...keyForm("Connect")),
    section(null, h("p.foot", { text: "The key is kept locked with your account and never shown again. Garmin’s personal keys only read: Fitness brings in your activities from the last six months, then each new one. Workouts still go to your device by Download." })),
    leaving("garmin", false),
  ] };

  const check = async (btn) => {
    btn.disabled = true; btn.textContent = "Checking…";
    try { S.garmin = await A.garminFetch(true); } catch (e) { btn.disabled = false; btn.textContent = "Check now"; return toast(e.message, true); }
    const n = await fromGarmin({ quiet: true });
    Sheet.redraw(); toast(n ? `${plural(n, "activity", "activities")} from Garmin` : S.garmin.ok ? "Nothing new" : garminSaid(), !S.garmin.ok);
  };
  const checkBtn = h("button.btn.quiet", { type: "button", onclick: () => check(checkBtn) }, "Check now");
  // (all your history: asked for, then brought in on Activities, a batch at a time)
  const all = async (btn) => {
    btn.disabled = true; btn.textContent = "Starting…";
    try { S.garmin = await A.garminAll(); } catch (e) { btn.disabled = false; btn.textContent = "Bring in all your rides"; if (e.status === 401) return signedOutHere(); return toast(e.message, true); }
    await closeSheet(); go("activities");
    bringIn({ all: true });
  };
  const allBtn = h("button.btn", { type: "button", onclick: () => all(allBtn) }, g.back ? "Carry on bringing them in" : "Bring in all your rides");
  const backTo = g.back && g.backAt > R_ALL ? new Date(g.backAt).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : null;
  return { title: "Garmin Connect", body: [
    h("div.sheet-top", {}, h("h1", { text: "Garmin Connect" }), h("div.sub", { text: g.ok ? (g.said === "unreachable" ? "Connected, but Garmin didn’t answer last time" : g.said === "full" ? "Connected, but your activities have used all the space there is (2 GB)" : "Connected") : "Your key has expired, or was deleted" })),
    h("div.group", {},
      row({ icon: "today", tint: "blue", title: "Last checked", value: g.last ? ago(g.last) : "Not yet", chev: false }),
      row({ icon: "calendar", tint: "green", title: "Connected", value: dayShort(g.since), chev: false })),
    !g.ok && section("A new key", h("div.garmin-key", {}, ...keyForm("Add the new key"))),
    g.ok && checkBtn,
    section(null, h("p.foot", { text: "Fitness looks for new activities every 15 minutes, and as you open it: a ride shows up a minute or two after your watch syncs with Garmin Connect." })),
    g.ok && section("All your rides", bringIn.busy ? h("p.foot", { text: "Coming in now: Activities shows how far back it’s got." }) : allBtn,
      h("p.foot", { text: g.back ? `Part way${backTo ? `: up to ${backTo}` : ""}. It carries on by itself every 15 minutes; this brings the rest in now.` : "Everything on Garmin Connect, not just the last six months: oldest first, skipping what’s here already. Carries on by itself if you close Fitness." })),
    leaving("garmin", true),
  ] };
}

// ---- Apple Health, by a Shortcut (functions/_health.js): Health stays on the phone, so a personal automation in
// Shortcuts sends last night's HRV, resting heart rate and sleep here each morning, with a key of your own. Rhythm reads
// them as it reads Garmin's (rhythm.js nightOf). The key's in the address the Shortcut sends to, so that's all there is
// to copy; shown as it's made, and till the Shortcut's first morning comes, with the six steps to make the Shortcut (which
// can be seen again any time without it); made again, the old one stops working ----
const healthUrl = (key) => `${location.origin}/api/fitness/health/${key}`;
// ---- Strava (functions/_strava.js): connected on Strava's own page, then as Garmin's, each new activity coming in by
// itself (Strava says when there's one); its files written for Fitness from Strava's figures ----
// Disconnecting (connected), or clearing up after (not): a second tap to be sure; and the choice to remove what it
// brought in too (activities that aren't yours, say: another's Garmin or Strava, connected here by mistake)
function leaving(src, on) {
  const c = SRC[src], re = new RegExp(`^${c.prefix}\\d`), n = S.own.filter((a) => re.test(a.id)).length;
  if (!on && !n) return null;
  const sure = h("div.group", { hidden: true });
  const go = async (b, acts) => {
    b.disabled = true;
    let r;
    try { r = await (src === "garmin" ? A.garminDisconnect(acts) : A.stravaDisconnect(acts)); } catch (e) { b.disabled = false; return toast(e.message, true); }
    if (on) c.set({ ...r, gone: undefined });
    if (acts) { for (const a of S.own) if (re.test(a.id)) dropFile(fileKey(a)); S.own = S.own.filter((a) => !re.test(a.id)); for (const k of [...S.sums.keys()]) if (re.test(k)) S.sums.delete(k); setActs(); estimate(); }
    sheetBack(); redraw();
    toast([on && `Disconnected from ${c.label}`, acts && `${plural(r.gone || 0, "activity", "activities")} removed`].filter(Boolean).join("; "));
  };
  const keep = on && h("button.row.action", { type: "button", onclick: (e) => go(e.currentTarget, false) }, n ? `Disconnect, and keep its ${plural(n, "activity", "activities")}` : "Disconnect");
  const drop = n && h("button.row.action.danger", { type: "button", onclick: (e) => go(e.currentTarget, true) }, `${on ? "Disconnect, and remove" : "Remove"} ${n === 1 ? "the activity" : `all ${n} activities`} from ${c.label}`);
  sure.append(...[keep, drop].filter(Boolean));
  const first = h("button.row.action.danger", { type: "button", onclick: (e) => { e.currentTarget.closest(".group").hidden = true; sure.hidden = false; } }, on ? "Disconnect" : `Remove what ${c.label} brought in`);
  return section(on ? null : `From ${c.label} before`, h("div.group", {}, first), sure,
    h("p.foot", { text: on ? "New activities stop coming in. You choose whether the ones it brought in stay." : `${plural(n, "activity", "activities")} here came from ${c.label}. If they’re not yours, remove them.` }));
}
function stravaNow(g) {
  S.strava = g || { on: false };
  if (!g?.on) return;
  if (g.back && g.ok) { if (!bringIn.busy) bringIn({ all: true, src: "strava" }); return; }
  fromSource("strava").then(() => (Date.now() - (S.strava.last || 0) > 15 * 60e3 ? A.stravaFetch().then((n) => { S.strava = n; return fromSource("strava"); }) : null)).catch(() => {});
}
async function stravaGo(btn) {
  btn.disabled = true;
  try { const { url } = await A.stravaConnect(); location.href = url; }
  catch (e) { btn.disabled = false; if (e.status === 401) return signedOutHere(); toast(e.message, true); }
}
function stravaView() {
  const g = S.strava;
  const connectBtn = h("button.btn.strava", { type: "button", onclick: () => stravaGo(connectBtn) }, g?.on ? "Connect with Strava again" : "Connect with Strava");
  if (!g?.on) return { title: "Strava", body: [
    h("div.sheet-top", {}, h("h1", { text: "Strava" }), h("div.sub", { text: "Your rides, runs and swims from Strava, in Fitness by themselves." })),
    section("How", h("div.group", {},
      h("div.row.plain", {}, h("span.ic.strava", {}, h("b", { text: "1" })), h("span.tx", {}, h("b", { text: "Say yes on Strava’s page" }), h("small", { text: "Fitness asks to read your activities, the private ones too, and to send Strava the ones you choose" }))),
      h("div.row.plain", {}, h("span.ic.strava", {}, h("b", { text: "2" })), h("span.tx", {}, h("b", { text: "Back here, they come in" }), h("small", { text: "The last six months, then each new one" }))))),
    connectBtn,
    // (at InFlite's hub, Strava's page is a window of its own, which ends on Fitness's own address: spec §3.2)
    HUB.on && h("p.foot.hub-strava", { text: "Strava opens on its own; come back here when it says you’re connected." }),
    section(null, h("p.foot", { text: "Fitness only sends Strava the rides you choose, with Send to Strava on each one, and never changes anything else there. Strava has no files to hand over, so each activity’s written for Fitness from its figures, second by second. Disconnect here or on Strava at any time; what’s already in Fitness stays." })),
    leaving("strava", false),
  ] };

  const check = async (btn) => {
    btn.disabled = true; btn.textContent = "Checking…";
    try { S.strava = await A.stravaFetch(true); } catch (e) { btn.disabled = false; btn.textContent = "Check now"; return toast(e.message, true); }
    const n = await fromSource("strava", { quiet: true });
    Sheet.redraw(); toast(n ? `${plural(n, "activity", "activities")} from Strava` : S.strava.ok && !S.strava.said ? "Nothing new" : stravaWhy(), !S.strava.ok);
  };
  const checkBtn = h("button.btn.quiet", { type: "button", onclick: () => check(checkBtn) }, "Check now");
  const all = async (btn) => {
    btn.disabled = true; btn.textContent = "Starting…";
    try { S.strava = await A.stravaAll(); } catch (e) { btn.disabled = false; btn.textContent = "Bring in all your rides"; if (e.status === 401) return signedOutHere(); return toast(e.message, true); }
    await closeSheet(); go("activities");
    bringIn({ all: true, src: "strava" });
  };
  const allBtn = h("button.btn", { type: "button", onclick: () => all(allBtn) }, g.back ? "Carry on bringing them in" : "Bring in all your rides");
  const backTo = g.back && g.backAt ? new Date(g.backAt).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : null;
  return { title: "Strava", body: [
    h("div.sheet-top", {}, h("h1", { text: "Strava" }), h("div.sub", { text: g.ok ? (g.said ? stravaWhy() : g.name ? `Connected as ${g.name}` : "Connected") : "Strava’s stopped letting Fitness in" })),
    h("div.group", {},
      row({ icon: "today", tint: "blue", title: "Last checked", value: g.last ? ago(g.last) : "Not yet", chev: false }),
      row({ icon: "calendar", tint: "green", title: "Connected", value: dayShort(g.since), chev: false })),
    g.ok ? checkBtn : connectBtn,
    !g.ok && HUB.on && h("p.foot.hub-strava", { text: "Strava opens on its own; come back here when it says you’re connected." }),
    section(null, h("p.foot", { text: "Strava tells Fitness as each new activity’s saved, so it shows up a minute or two after it’s on Strava." })),
    // (connected before Fitness asked to send, or with Upload your activities unticked: once more, to send rides too)
    g.ok && !g.up && section("Sending rides to Strava", h("p.foot", { text: "To send your rides to Strava, connect again and leave Upload your activities ticked. What’s in Fitness stays as it is." }), connectBtn),
    g.ok && section("All your rides", bringIn.busy ? h("p.foot", { text: "Coming in now: Activities shows how far back it’s got." }) : allBtn,
      h("p.foot", { text: g.back ? `Part way${backTo ? `: back to ${backTo}` : ""}. It carries on by itself; this brings the rest in now.` : "Everything on Strava, not just the last six months, skipping what’s here already (from Garmin, or uploaded). Carries on by itself if you close Fitness." })),
    leaving("strava", true),
    h("p.foot.powered", { text: "Powered by Strava" }),
  ] };
}
const stravaWhy = () => ({ busy: "Strava’s busy: Fitness will ask again shortly", full: "Your activities have used all the space there is (2 GB)", unreachable: "Strava didn’t answer last time", revoked: "Strava’s stopped letting Fitness in: connect again" })[S.strava?.said] || "Connected";
// (what the Shortcut sent, in words)
const nightSaid = (n) => [n.hrv != null && `HRV ${n.hrv} ms`, n.rhr != null && `resting heart rate ${n.rhr}`, n.sleep != null && `${Math.floor(n.sleep / 3600)} h ${Math.round((n.sleep % 3600) / 60)} min asleep`].filter(Boolean).join(", ");
// (the key, as it's made: kept on this phone till the Shortcut's first morning comes, so going to Shortcuts to make it,
// and Fitness opened afresh on the way back, doesn't lose its address; a week at most, and never another account's)
// (not known yet, drawn from the copy kept here before the account's answered, or offline: left as it is)
function heldKey() {
  const k = store.get("hk", null);
  if (!k || !S.health) return null;
  if (k.id === S.me?.id && S.health.on && !S.health.last && Date.now() - k.at < 7 * 86400e3) return k.key;
  store.set("hk", null);
  return null;
}
function healthView() {
  const lease = privateLease(), x = S.health, key = healthView.key || heldKey();
  const copy = (text, what) => h("button.pill.small", { type: "button", onclick: () => navigator.clipboard?.writeText(text).then(() => toast(`${what} copied`), () => toast("Couldn’t copy: press and hold to select it", true)) }, "Copy");
  const make = async (btn) => {
    if (!privateLive(lease)) return;
    btn.disabled = true; btn.textContent = "Making Your Key…";
    try { const r = await A.healthKey(); if (!privateLive(lease)) return; healthView.key = r.key; S.health = { ...r, key: undefined }; store.set("hk", { id: lease.owner, key: r.key, at: Date.now() }); }
    catch (e) { if (!privateLive(lease)) return; btn.disabled = false; btn.textContent = "Try Again"; if (e.status === 401) return signedOutHere(); return toast(e.message, true); }
    Sheet.redraw();
  };
  const step = (n, title, sub) => h("div.row.plain", {}, h("span.ic.blue", {}, h("b", { text: String(n) })), h("span.tx", {}, h("b", { text: title }), sub && h("small", { text: sub })));
  // (the steps, to see again any time; the address only while it's to hand)
  const steps = () => [
    key && section("Your address", h("div.hk-box", {}, h("code.hk-key", { text: healthUrl(key) }), copy(healthUrl(key), "Address")),
      h("p.foot", { text: "Yours alone, and shown till the Shortcut’s first morning: copy it now. It can only send your nights to Fitness, nothing more. Lost it? Make a new one here." })),
    section("Make the Shortcut", h("div.group", {},
      step(1, "Shortcuts, then Automation, then New Automation", "Time of Day, 07:30, Daily, Run Immediately. Then New Blank Automation."),
      step(2, "Find Health Samples: Heart Rate Variability", "Start Date is in the last 12 hours."),
      step(3, "Find Health Samples: Resting Heart Rate", "Start Date is in the last 1 day. If Shortcuts makes it Filter Health Samples, tap the blue Health Samples after Filter and choose Clear: it’s Find again."),
      step(4, "Find Health Samples: Sleep, then Get Details: Duration", "Start Date is in the last 16 hours, Value is not In Bed, Value is not Awake (Clear it to Find, as in step 3). Then Get Details of Health Samples, Duration."),
      step(5, "Get Contents of URL", "Paste your address. Method POST. Request Body JSON."),
      step(6, "Add three fields to the body", "For each, type its name in Key, then tap the value and Select Variable: hrv, step 2’s Health Samples; rhr, step 3’s; sleep, step 4’s Duration. Each value shows as a blue chip, not typed text."))),
    section(null, h("p.foot", { text: "Then tap Run once: Fitness answers with what it got, and this page shows it." })),
  ];
  if (!x?.on && !key) return { title: "Apple Health", body: [
    h("div.sheet-top", {}, h("h1", { text: "Apple Health" }), h("div.sub", { text: "Your nights from your Apple Watch: HRV, resting heart rate and sleep, each morning." })),
    section(null, h("p.line-said", { text: "Apple keeps Health on your iPhone, with no way for a website to ask for it. So a Shortcut sends it: each morning, it finds last night in Health and sends it here, with a key of your own. Rhythm then eases the day when your night says you need it." })),
    (() => { const b = h("button.btn", { type: "button", onclick: () => make(b) }, "Make My Key"); return b; })(),
    section(null, h("p.foot", { text: "Only those three numbers are sent, once a morning, and only from your phone. Turning it off forgets the key and every night it sent." })),
  ] };
  const sure = h("p.foot", { text: "The key stops working, and the nights it sent are forgotten." });
  sure.hidden = true;
  const off = async (e) => {
    if (!privateLive(lease)) return;
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Turn Off Apple Health"; sure.hidden = false; return; }
    try { const r = await A.healthOff(); if (!privateLive(lease)) return; S.health = r; healthView.key = null; store.set("hk", null); } catch (e) { if (!privateLive(lease)) return; return toast(e.message, true); }
    sheetBack(); redraw(); toast("Apple Health off");
  };
  const check = async (btn) => {
    if (!privateLive(lease)) return;
    btn.disabled = true; btn.textContent = "Checking…";
    try { const r = await A.health(); if (!privateLive(lease)) return; S.health = r; } catch (e) { if (!privateLive(lease)) return; return toast(e.message, true); } finally { btn.disabled = false; btn.textContent = "Check Again"; }
    Sheet.redraw(); redraw();
  };
  const again = h("button.btn.quiet", { type: "button", onclick: () => check(again) }, "Check Again");
  const last = x?.said && !x.said.none ? nightSaid(x.said) : null;
  return { title: "Apple Health", body: [
    h("div.sheet-top", {}, h("h1", { text: "Apple Health" }), h("div.sub", { text: x?.last ? (last ? `Last morning: ${last}` : "The Shortcut sent nothing Fitness could read: check step 6") : "Waiting for the Shortcut’s first morning" })),
    x?.on && h("div.group", {},
      row({ icon: "today", tint: "blue", title: "Last sent", value: x.last ? ago(x.last) : "Not yet", chev: false }),
      row({ icon: "calendar", tint: "green", title: "Nights", value: String(x.well?.length || 0), chev: false })),
    key ? steps() : null,
    x?.on && again,
    // (the steps again, without a new key: the address in your Shortcut keeps working)
    !key && section(null, h("div.group", {}, h("button.row.action", { type: "button", onclick: () => pushSheet(() => ({ title: "The Shortcut", body: steps() })) }, "See the Steps Again"),
      h("button.row.action", { type: "button", onclick: (e) => make(e.currentTarget) }, "Make a New Key")),
      h("p.foot", { text: "A new key’s address replaces the one in your Shortcut: paste it into step 5 again." })),
    section(null, h("p.foot", { text: "Your Apple Watch measures HRV its own way (SDNN, where Garmin’s is RMSSD), so Rhythm reads it against its own usual range, and never mixes it with Garmin’s. With both, it goes by whichever has more of this month’s nights." })),
    section(null, h("div.group", {}, h("button.row.action.danger", { type: "button", onclick: off }, "Turn Off")), sure),
  ] };
}

// ---- the morning notification (functions/_fitpush.js): today's session, or a rest day, at the time you chose, on this
// phone. Its words for the next week are written here, from Rhythm, and sent again as things change; the server only
// sends the day's when your time comes ----
const canPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
function pushWhy() {
  if (HUB.on) return "Notifications at InFlite are set in You: Fitness’s come in Today’s morning.";
  if (canPush()) return Notification.permission === "denied" ? "Notifications are blocked for Fitness in this browser’s settings." : null;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  return ios && !standalone ? "Add Fitness to your Home Screen first (Share, then Add to Home Screen), and turn this on there." : "This browser can’t show notifications.";
}
const morningOf = () => store.get("morning", null);
const clockOf = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
// (each day's as the plan you're on has it, Rhythm's or an event's: a day it has nothing for, nothing said)
function morningDays() {
  const out = {};
  for (let i = 0; i < 8; i++) {
    const d = addDays(TODAY, i), id = plannedOn(d);
    if (id === undefined) continue;
    // (Rhythm's reason, where the day's its; one you changed says nothing more)
    const r = rhDay(d), swapped = S.swaps[d] !== undefined, w = id && id !== "event" ? wkById(id) : null, why = swapped ? "" : r?.why || "";
    out[dayStamp(d)] = id === "event" ? { title: "Event day", body: `${plan()?.name || "Your event"}. Enjoy it.` }
      : w ? { title: `Today: ${w.name}`, body: `${dur(measure(w, paceFor(w.sport)).secs)}, ${!swapped && r?.hard ? "a hard day" : w.kind.toLowerCase()}. ${why}`.trim() }
      : { title: "Rest day", body: `Rest. ${why}`.trim() };
  }
  return out;
}
const b64uBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function morningSub(make) {
  // (never at the hub: the one subscription there is InFlite's own, the root worker's)
  if (HUB.on) return null;
  const reg = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub && make) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBytes((await A.pushKey()).key) });
  return sub;
}
const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
// Notifications on this phone, in one tap (from the account's Notifications page, #notify): its morning reminder, at the
// account's time (functions/_fitpush.js), with the week's words written here
function askNotify() {
  const why = pushWhy();
  if (why) return toast(why, true, 6000);
  if (morningOf()) return toast("Notifications are already on on this phone.");
  IFL.allow("fitness", "Fitness tells you today’s session, or a rest day, each morning. What it tells you is set in your account.", async () => {
    try { await morningOn(7 * 60); redraw(); return true; } catch (e) { toast(e.message, true, 6000); return false; }
  });
}
async function morningOn(at) {
  if (HUB.on) throw new Error(pushWhy());
  if (Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") throw new Error("Notifications weren’t allowed. Turn them on for Fitness in this browser’s settings.");
  const sub = await morningSub(true);
  await A.morning({ sub: sub.toJSON(), at, tz: tz(), days: morningDays() });
  store.set("morning", { at, endpoint: sub.endpoint });
}
async function morningOffHere() {
  const m = morningOf();
  store.set("morning", null);
  // (at the hub, nothing asked or let go: the one subscription there is InFlite's, which You's settings decide)
  if (HUB.on) return;
  try { await A.morningOff(m?.endpoint); (await morningSub(false))?.unsubscribe(); } catch (_) {}
}
// (the week's words sent again, a moment after anything that changes them: another plan chosen too, so the last one's
// words don't go on being sent)
function morningRefresh() {
  if (!background.done) return;   // (as inStep: not for a copy that may be another's)
  const m = morningOf();
  if (!m || !S.me || !canPush() || HUB.on) return;
  clearTimeout(morningRefresh.t);
  morningRefresh.t = setTimeout(async () => {
    try { const sub = await morningSub(false); if (!sub) return store.set("morning", null); await A.morning({ sub: sub.toJSON(), at: m.at, tz: tz(), days: morningDays() }); } catch (_) {}
  }, 3000);
}
// InFlite Today's Fitness card (functions/_fittoday.js): today and the next 7 days as the plan you're on has them,
// Rhythm's or an event's, each by this phone's own day: a session (its name, length, load, why, and its steps' outline), a
// rest day, the event, or nothing planned. null where anything in it can't be worked out: then nothing's sent, and
// Fitness goes on as it was
function todaySnap() {
  if(S.rhythm?.engine===2&&!coach.ready())return null;
  try {
    const days = {};
    for (let i = 0; i < 8; i++) {
      const d = addDays(TODAY, i), id = plannedOn(d), key = dayStamp(d);
      if (id === undefined) { days[key] = { state: "none" }; continue; }
      // (Rhythm's reason, where the day's its; one you changed says nothing more)
      const r = rhDay(d), swapped = S.swaps[d] !== undefined, why = swapped ? "" : r?.why || "", w = id && id !== "event" ? wkById(id) : null;
      if (id === "event") { days[key] = { state: "event", name: plan()?.name || "Your event" }; continue; }
      if (!w) { days[key] = { state: "rest", why }; continue; }
      // (each step's length and intensity, as numbers whatever the step has: one without them can't stop the rest)
      const m = measure(w, paceFor(w.sport)), two = (v) => Math.round((Number(v) || 0) * 100) / 100;
      days[key] = { state: "session", id, sport: w.sport, name: w.name, kind: w.kind, secs: Math.round(m.secs), tss: Math.round(m.tss), hard: !swapped && !!r?.hard, why,
        steps: m.steps.slice(0, 80).map((st) => [Math.round(Number(st.secs) || 0), two(st.from), two(st.to ?? st.from)]) };
    }
    return { tz: tz(), units: U.metric ? "metric" : "imperial", days };
  } catch (e) { console.warn("Fitness: the coming days for Today couldn’t be worked out", e); return null; }
}
// (sent a moment after Fitness opens, and after anything that changes them; only where they've changed since they were
// last sent from here, or it's a new day, so opening it again and again sends nothing more. No notifications needed)
const sigOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return `${(h >>> 0).toString(36)}.${s.length}`; };
function todayRefresh() {
  if (!background.done || !S.me) return;   // (as inStep: not for a copy that may be another's)
  todayRefresh.from = rhFrom();
  clearTimeout(todayRefresh.t);
  todayRefresh.t = setTimeout(async () => {
    const snap = S.me ? todaySnap() : null;
    if (!snap) return;
    const day = dayStamp(TODAY), sig = sigOf(`${S.me.id}|${JSON.stringify(snap)}`), was = store.get("today-sent", null);
    if (was?.day === day && was.sig === sig) return;
    try { await A.today(snap); store.set("today-sent", { day, sig }); } catch (_) {}
  }, 3000);
}
// (and again where what Rhythm goes on has come in behind the scenes since they were last looked at, as none of it goes
// through keep: the forecast, asked for as Today's drawn (today.js), or your nights, from Garmin or Apple Health. Looked
// at as the screen's drawn again, as Garmin answers, and each minute; sent, as ever, only where the days have changed)
function todayWatch() {
  const was = todayRefresh.from;
  if (was && rhythmOn() && rhFrom().some((x, i) => x !== was[i])) todayRefresh();
}

// ---- sheets: up from below, the page stepping back; inside one, on and back slide like pages ----
const Sheet = { stack: [], tall: false, redraw: null };
// (full: the whole screen, over the sky, as the first-use welcome has it: no handle, no dragging it away)
function openSheet(view, { tall = false, full = false } = {}) {
  if (sheetEl.open) { Sheet.stack = []; }
  Sheet.stack.push(view); Sheet.tall = tall;
  sheetEl.classList.toggle("full", full);
  drawSheet();
  if (!sheetEl.open) {
    document.body.style.setProperty("--sy", `${scrollY + innerHeight / 2}px`);
    sheetEl.classList.remove("closing");
    // (fresh, for a moment: what's in it comes up in turn as it opens, and not again as it's redrawn)
    sheetEl.classList.add("fresh"); clearTimeout(openSheet.t); openSheet.t = setTimeout(() => sheetEl.classList.remove("fresh"), 1200);
    sheetEl.showModal();
    // (the sheet itself takes the focus, as the account page's does, not its first button: so Done isn't ringed as it opens)
    sheetEl.focus({ preventScroll: true });
    document.body.classList.add("sheet-up");
  }
}
function pushSheet(view) { Sheet.stack.push(view); drawSheet("on"); }
function sheetBack() { if (Sheet.stack.length > 1) { Sheet.stack.pop(); drawSheet("back"); } else closeSheet(); }
function drawSheet(dir = null) {
  const v = Sheet.stack.at(-1)();
  sheetEl.classList.toggle("tall", Sheet.tall);
  const bodyEl = h("div.sheet-body" + (dir ? ".swap" + (dir === "back" ? ".back" : "") : ""), {}, v.body);
  const headEl = h("div.sheet-head", {},
    // (InFlite's Settings sheet, the same in every app: a round ‹ back on a page inside, a round ✕ to close)
    Sheet.stack.length > 1 ? h("button.ifs-btn.back.l", { type: "button", onclick: sheetBack, "aria-label": "Back" }, icon("back", 18, 2.4)) : h("span.l"),
    h("h2", { id: "sheet-title", text: v.title || "" }),
    v.right || h("button.ifs-btn.done.r", { type: "button", onclick: closeSheet, "aria-label": "Close" }, icon("x", 18, 2.4)));
  sheetEl.replaceChildren(h("div.grab", { "aria-hidden": "true" }), headEl, bodyEl);
  // (named by its bar's title; a page with none there, the first use's, by its own heading, so it isn't read out unnamed)
  const named = v.title ? null : bodyEl.querySelector("h1");
  if (named) named.id = "sheet-name";
  sheetEl.setAttribute("aria-labelledby", named ? "sheet-name" : "sheet-title");
  drag(headEl);
  // (as iOS's large titles: where the sheet's own title says what its bar does, the bar's comes in only as that one
  // scrolls away; and once anything has gone under the bar, an edge, the content fading under it)
  const big = bodyEl.querySelector(".sheet-top h1"), lt = !!big && big.textContent.trim() === (v.title || "").trim();
  const edges = () => { sheetEl.classList.toggle("edge", bodyEl.scrollTop > 2); if (lt && big.offsetHeight) sheetEl.classList.toggle("past", big.getBoundingClientRect().bottom < bodyEl.getBoundingClientRect().top + 10); };
  // (measured once it's open: it's drawn just before)
  sheetEl.classList.toggle("lt", lt); sheetEl.classList.remove("past", "edge"); requestAnimationFrame(edges);
  bodyEl.addEventListener("scroll", edges, { passive: true });
  Sheet.redraw = () => { const top = bodyEl.scrollTop, f = focusOf(sheetEl); drawSheet(); sheetEl.querySelector(".sheet-body").scrollTop = top; refocus(sheetEl, f); };
  // (a page on, or back: the focus to its title, so a screen reader reads where it's got to, not the top of the sheet)
  const title = bodyEl.querySelector(".sheet-top h1") || headEl.querySelector("h2");
  title.tabIndex = -1;
  if (dir && sheetEl.open) title.focus({ preventScroll: true });
}
async function closeSheet() {
  if (!sheetEl.open || sheetEl.classList.contains("closing")) return;
  sheetEl.style.setProperty("--from-tf", getComputedStyle(sheetEl).transform === "none" ? "none" : getComputedStyle(sheetEl).transform);
  sheetEl.classList.add("closing");
  document.body.classList.remove("sheet-up");
  await new Promise((r) => setTimeout(r, still.matches ? 200 : 340));
  sheetEl.close(); sheetEl.classList.remove("closing", "full"); sheetEl.style.removeProperty("transform"); sheetEl.style.removeProperty("--from-tf");
  Sheet.stack = []; Sheet.redraw = null;
  // (what was in it let go, a map in it with its WebGL context)
  sheetEl.querySelector(".sheet-body")?.replaceChildren();
  M.sweep();
}
sheetEl.addEventListener("cancel", (e) => { e.preventDefault(); if (!sheetEl.classList.contains("full")) closeSheet(); });
sheetEl.addEventListener("click", (e) => { if (e.target === sheetEl) closeSheet(); });   // (a tap on the dim outside it)
// dragged down by its top, it follows the finger; let go far enough (or quickly), it goes
function drag(handle) {
  handle.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button") || sheetEl.classList.contains("full")) return;
    const y0 = e.clientY, t0 = performance.now();
    let dy = 0;
    sheetEl.classList.add("dragging");
    const move = (ev) => { dy = Math.max(0, ev.clientY - y0); sheetEl.style.transform = `translateY(${dy}px)`; };
    const up = () => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      sheetEl.classList.remove("dragging");
      if (dy > 120 || (dy > 30 && dy / (performance.now() - t0) > 0.6)) closeSheet();
      else { sheetEl.style.transition = "transform 0.4s var(--ease-spring)"; sheetEl.style.transform = ""; setTimeout(() => sheetEl.style.removeProperty("transition"), 400); }
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  });
}

// ---- toasts ----
let toastT = null;
function toast(text, bad = false, ms = 2600) {
  toastEl.replaceChildren(icon(bad ? "info" : "check", 18, 2.4), h("span", { text }));
  toastEl.classList.toggle("bad", bad);
  // (over everything, an open sheet too: shown again in the top layer, so it's above the sheet)
  if (toastEl.popover) { try { if (toastEl.matches(":popover-open")) toastEl.hidePopover(); toastEl.showPopover(); } catch (_) {} }
  requestAnimationFrame(() => toastEl.classList.add("on"));
  clearTimeout(toastT); toastT = setTimeout(() => { toastEl.classList.remove("on"); setTimeout(() => { if (!toastEl.classList.contains("on") && toastEl.matches?.(":popover-open")) toastEl.hidePopover(); }, 400); }, ms);
}

// ---- drawn again for a new width (the charts are drawn to it) ----
let lastW = innerWidth, resizeT = null;
addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (Math.abs(innerWidth - lastW) > 40) { lastW = innerWidth; redraw(true); } }, 250); });


// ---- the status bar's glass, once the page is under it ----
addEventListener("scroll", () => document.documentElement.style.setProperty("--bar", scrollY > 8 ? 1 : 0), { passive: true });

// ---- signing in, and out ----
// Fitness is used signed in, and only signed in: signed out, this, and Sign in, which is on the account's own page
// (account.<site>, beside fitness.<site>), where every app on the site signs in: there with a word for the sign-in (kept
// on this device for half an hour, or until it's used), and back with a code for it (signedBack)
// Signed out: Fitness's own morning sky, and a course across the foot of it, hills behind hills, its route drawing
// itself along the ridge in the zones' colours and you, a dot of light, riding it; the mark coming up out of the haze,
// its name a letter at a time, and Sign in, warm, pulsing as a heart does. (Chat's welcome, in Fitness's world.)
// again: shown before in this visit (after signing out): no slow start, the rest as it was
function welcome(note = null, { again = !!welcome.shown } = {}) {
  welcome.shown = true;
  coach.reset();
  endPrivateWork();
  S.me = null;
  tabsEl.replaceChildren();
  document.body.classList.add("out");
  IFL.warm();                    // (Sign in's connection to the sign-in page made ahead, while it's on the screen)
  const page = A.accountPage();
  main.replaceChildren(h("div.welcome.dawn.ifl-in" + (again ? ".again" : ""), {},
    courseScene(),
    // (at the hub, Back to where you came from, over the morning)
    HUB.on && h("div.w-back", {}, hubBack()),
    // (where each part sits is InFlite's way in, shared by every app: .tools/inflite/signin.css)
    h("div.w-top.ifl-top", {}, h("div.wlogo.ifl-logo", {}, h("img.mark", { src: "icon.svg", alt: "", width: 96, height: 96 })),
      h("h1.wtitle.ifl-title", { "aria-label": "Fitness" }, [..."Fitness"].map((c) => h("span", { "aria-hidden": "true", text: c }))),
      h("p.tagline.ifl-tagline", { text: "Training that fits your week" })),
    // (Sign in at the foot of the page, as on the site's other apps)
    h("div.w-cta.ifl-cta", {}, note && h("p.small.said", { role: "status", text: note }),
      // (InFlite, whose one account signs you in to every app: its mark and name, over Sign in)
      page && h("p.wbrand.ifl-brand", {}, h("img", { src: "inflite.svg", alt: "", width: 22, height: 22 }), "Powered by InFlite"),
      h("button.btn.wbeat.ifl-go", { type: "button", id: "sign-in", disabled: !page, onclick: toAccountSignIn }, "Sign in"),
      !page && h("p.small", { text: "Signing in is at fitness.inflite.ai." }),
      page && h("p.new-here.ifl-new", {}, h("button.link", { type: "button", onclick: (e) => toAccountSignIn(e, "join") }, "Create an account")))));
  main.removeAttribute("aria-busy");
  document.title = "Fitness";
}
// The course: three ridges, far to near, each an elevation profile; the nearest with its route drawn in the zones'
// colours, and a rider (a dot and its glow) going along it, round and round (still, for anyone who asks for less motion)
function courseScene() {
  const W = 1200, H = 520, ridge = (base, amps, seed) => (x) => base - amps.reduce((y, a, i) => y + a * Math.sin(x / [180, 71, 33][i] + seed * (i + 1)), 0);
  const line = (f) => Array.from({ length: 61 }, (_, i) => { const x = (i / 60) * W; return `${i ? "L" : "M"}${x.toFixed(1)} ${f(x).toFixed(1)}`; }).join("");
  const hill = (f, cls) => `<path class="${cls}" d="${line(f)}L${W} ${H}L0 ${H}Z"/>`;
  const far = ridge(250, [46, 18, 8], 0.6), mid = ridge(318, [52, 22, 10], 2.1), near = ridge(392, [58, 26, 12], 4.2), route = line(near);
  const el = svgOf(`<svg class="course" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="c-route" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#4aa3ff"/><stop offset=".35" stop-color="#3fd08f"/><stop offset=".6" stop-color="#ffd23f"/><stop offset=".82" stop-color="#ff9440"/><stop offset="1" stop-color="#ff5a5a"/></linearGradient>
    <radialGradient id="c-glow"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="#ffb37a" stop-opacity=".55"/><stop offset="1" stop-color="#ff7a59" stop-opacity="0"/></radialGradient></defs>
    ${hill(far, "c-far")}${hill(mid, "c-mid")}${hill(near, "c-near")}
    <path class="c-route" pathLength="1" d="${route}"/>
    <g class="c-rider"><circle class="c-halo" r="26" fill="url(#c-glow)"/><circle class="c-dot" r="7"/></g></svg>`);
  // (the rider along the route, across as much of it as the screen shows (the course is wider than a phone), nine
  // seconds a crossing, then round again from the left: moved here, frame by frame, while the welcome's up; for
  // anyone who asks for less motion, at rest a third of the way along)
  const path = el.querySelector(".c-route"), rider = el.querySelector(".c-rider"), t0 = performance.now() + 2400;
  // (the length along the route at a point across it: the route only ever goes on across, so halving finds it)
  const lenAt = (x) => { let lo = 0, hi = path.getTotalLength(); for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (path.getPointAtLength(m).x < x) lo = m; else hi = m; } return lo; };
  let span = null;
  const shown = () => { const m = el.getScreenCTM(); if (!m || !m.a) return null; const x0 = (16 - m.e) / m.a, x1 = (innerWidth - 16 - m.e) / m.a; return [lenAt(Math.max(0, x0)), lenAt(Math.min(W, x1))]; };
  const at = (u) => { span = span || shown(); if (!span) return; const p = path.getPointAtLength(span[0] + (span[1] - span[0]) * (((u % 1) + 1) % 1)); rider.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`); };
  addEventListener("resize", () => { span = null; }, { passive: true });
  requestAnimationFrame(() => { try { at(0.33); } catch (_) {} });
  if (!STILL.matches) {
    const frame = (now) => { if (!el.isConnected && now > t0) return; try { at(Math.max(0, now - t0) / 9000); } catch (_) {} requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  }
  return el;
}
// (a sign-in started here and never finished: its word not kept past a couple of hours)
try { const k = JSON.parse(localStorage.getItem("fitness:signin") || "null"); if (k && !(Date.now() - k.at < 2 * 3600e3)) localStorage.removeItem("fitness:signin"); } catch (_) {}
async function toAccountSignIn(e, mode = "signin") {
  // (at the hub, through Chats, and back here: InFlite's one sign-in)
  if (A.hubSignIn()) return;
  const page = A.authPage() || A.accountPage(), b = mode === "signin" ? e?.currentTarget : null;
  if (!page) return;
  if (b) { b.disabled = true; b.textContent = "Signing in…"; }
  try {
    const { word, ask } = await A.signInWord();
    localStorage.setItem("fitness:signin", JSON.stringify({ word, at: Date.now() }));
    // (the account page's sky coming in over this one first, so going there is one sky, not a jump)
    await handOff();
    // (in a browser's tab, the sign-in's shared: straight back, nothing to swap (jar=shared); a Home Screen app, a code)
    // (Sign in by the sign-in page's /go: signed in to the site already, the server sends you straight back, with no page)
    const q = new URLSearchParams({ [mode]: "fitness", ask, back: `${location.origin}/`, ...((() => { try { return navigator.standalone === true || matchMedia("(display-mode: standalone)").matches; } catch (_) { return false; } })() ? {} : { jar: "shared" }) });
    location.assign(mode === "signin" && A.authPage() ? `${A.authPage()}go?${q}` : `${page}#${q}`);
  } catch (_) { if (b) { b.disabled = false; b.textContent = "Sign in"; } toast("This browser can’t sign in here. Try Safari or Chrome.", true); }
}

// ---- signing in and out, in motion, as Chat does it: going, the account page's sky comes in over Fitness; coming
// back, that sky and you are there from the first frame (theme.js), then the sky clears, your picture flies up into
// your own button, and the page comes in a part at a time; signing out, the page goes, a part at a time, and the
// morning comes back in ----
const STILL = matchMedia("(prefers-reduced-motion: reduce)");
const play = (el, frames, o) => { try { return el?.animate(frames, o) || null; } catch (_) { return null; } };
const played = (a, ms) => new Promise((done) => { const t = setTimeout(done, ms); a?.finished.then(() => { clearTimeout(t); done(); }, () => { clearTimeout(t); done(); }); });
const SPRING = () => getComputedStyle(document.documentElement).getPropertyValue("--ease-spring").trim() || "cubic-bezier(.2,1.1,.4,1)";
const EASE_OUT = "cubic-bezier(.22,1,.36,1)", EASE_IN = "cubic-bezier(.5,0,.75,0)";
function handOff() {
  const still = STILL.matches, el = h("div.handoff", { "aria-hidden": "true" }, h("i.hsky"));
  document.body.append(el);
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", matchMedia("(prefers-color-scheme: dark)").matches ? "#0a0f26" : "#f3f0fb");
  setTimeout(() => el.remove(), 15000);   // (and if the page never goes, the sky doesn't stay)
  return played(play(el.firstChild, [{ opacity: 0 }, { opacity: 1 }], { duration: still ? 150 : 480, easing: "ease", fill: "forwards" }), 700);
}
// the parts of the page as they're drawn: its title, the strip, each card (in order, those on screen)
function partsOnScreen() {
  const vh = innerHeight;
  return [...main.querySelectorAll(".screen > :not(.cols), .screen > .cols > div > *")].filter((el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < vh; });
}
// Back from the account's page: its sky and you over Fitness, till Fitness is in (in), or isn't after all (away)
function arriving() {
  const root = document.documentElement, still = STILL.matches, timers = [], box = h("div.arrival", { "aria-hidden": "true" }, h("div.arv-sky"));
  const f = (getComputedStyle(root).getPropertyValue("--arv-i") || "").trim().replace(/^"|"$/g, "");
  let face = null, over = false;
  if (root.classList.contains("arv-face")) { face = h("div.arv-me", {}, f); if (window.arvPhoto) face.append(h("img", { src: window.arvPhoto, alt: "" })); box.append(face); }
  document.body.append(box);
  root.classList.remove("arriving", "arv-face");
  const at = (ms, fn) => timers.push(setTimeout(() => { if (!over) try { fn(); } catch (_) {} }, ms));
  const end = () => { over = true; timers.forEach(clearTimeout); box.remove(); };
  const late = setTimeout(() => a.away(), 12000);
  const a = {
    in() {
      if (over) return;
      clearTimeout(late);
      // (the page under the sky, held back, then a part at a time, top first, as the sky clears)
      main.querySelector(".screen")?.classList.remove("in");
      const parts = partsOnScreen();
      for (const el of parts) el.style.opacity = "0";
      play(box.firstChild, [{ opacity: 1 }, { opacity: 0 }], { duration: still ? 250 : 420, easing: "ease", fill: "forwards" });
      at(still ? 0 : 140, () => parts.forEach((el, i) => { el.style.opacity = ""; play(el, still ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(14px) scale(.985)" }, { opacity: 1, transform: "none" }], { duration: still ? 250 : 480, delay: still ? 0 : Math.min(i, 8) * 55, easing: EASE_OUT, fill: "backwards" }); }));
      // your picture: up into your own button, top right, landing with a spring, which gives a little
      at(still ? 100 : 240, () => {
        const to = main.querySelector(".ifh .ifh-me");
        if (!face) return;
        if (!to || still) { play(face, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" }); return; }
        flyTo(face, to, 720);
        at(460, () => { play(face, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: "forwards" }); play(to, [{ transform: "scale(1.25)" }, { transform: "none" }], { duration: 560, easing: SPRING() }); });
      });
      at(still ? 900 : 1500, end);
    },
    away() { if (over) return; clearTimeout(late); over = true; timers.forEach(clearTimeout); played(play(box, [{ opacity: 1 }, { opacity: 0 }], { duration: still ? 150 : 300, fill: "forwards" }), 400).then(() => box.remove()); },
  };
  return a;
}
// A curve from where `el` is onto the middle of `to`, shrinking to its size, out past that side first, then onto it
function flyTo(el, to, ms) {
  const a = el.getBoundingClientRect(), b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  const cx = x1 + Math.sign(x1 - x0 || 1) * Math.max(36, Math.abs(x1 - x0) * 0.5), cy = y0 + (y1 - y0) * 0.2, s1 = Math.max(0.15, b.width / a.width), frames = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, m = 1 - u, x = m * m * x0 + 2 * m * u * cx + u * u * x1, y = m * m * y0 + 2 * m * u * cy + u * u * y1;
    frames.push({ transform: `translate(${(x - x0).toFixed(1)}px,${(y - y0).toFixed(1)}px) scale(${(1 + (s1 - 1) * u).toFixed(3)})` });
  }
  return play(el, frames, { duration: ms, easing: SPRING(), fill: "forwards" });
}
// Signing out: the page's parts go, the last first, and the morning comes in over it all; the welcome's drawn under it,
// and it clears to that. → { dark: a promise for when it's covered, done(): the welcome's there }
function dusk() {
  const still = STILL.matches, box = h("div.dusk", { "aria-hidden": "true" }, h("div.dusk-sky")), parts = [...partsOnScreen(), document.querySelector(".tabbar")].filter(Boolean).reverse();
  document.body.append(box);
  parts.forEach((el, i) => play(el, still ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(14px) scale(.985)" }], { duration: still ? 200 : 280, delay: still ? 0 : Math.min(i, 10) * 35, easing: still ? "ease" : EASE_IN, fill: "forwards" }));
  const dark = played(play(box.firstChild, [{ opacity: 0 }, { opacity: 1 }], { duration: still ? 250 : 380, delay: still ? 100 : 260, easing: "ease", fill: "forwards" }), 1200);
  return { dark, done() { for (const el of parts) el.getAnimations?.().forEach((x) => x.cancel()); played(play(box, [{ opacity: 1 }, { opacity: 0 }], { duration: still ? 250 : 520, easing: "ease", fill: "forwards" }), 900).then(() => box.remove()); } };
}
// Back from the account's page with a code for the sign-in made there: swapped, with the word kept for it, for the sign-in
// (the site's: Fitness keeps none of its own). A code from anywhere else, or one that's run out, is used up and goes no
// further. → the account, as me() has it, or null
async function signedBack(code) {
  let k = null;
  try { k = JSON.parse(localStorage.getItem("fitness:signin") || "null"); localStorage.removeItem("fitness:signin"); } catch (_) {}
  // (back in this tab, which shares the sign-in just made: the account, as GET me gives it)
  if (code === "shared") {
    try { const m = await A.me(); if (!m?.signedIn) throw new Error("That sign-in didn’t reach Fitness. Sign in again here."); toast(`Signed in as ${String(m.name).trim().split(/\s+/)[0]}`); return m; }
    catch (e) { toast(e.message, true); return null; }
  }
  if (!k || Date.now() - k.at > 30 * 60e3) { A.handback(code, "").catch(() => {}); toast("That sign-in was started somewhere else. Sign in again here.", true); return null; }
  try { const m = await A.handback(code, k.word); toast(`Signed in as ${String(m.name).trim().split(/\s+/)[0]}`); return m; }
  catch (e) { toast(e.message, true); return null; }
}
// The older activities, where only the newest came (a phone new to the account: those are drawn at once), brought in a
// page at a time behind, then the screen drawn again with them all. → a promise, kept till it's done (one already
// bringing them in: that one), so a ride asked for by the address can wait for it (openTo)
function older() {
  if (older.p) return older.p;
  if (!S.me?.more) return Promise.resolve();
  const p = olderIn(S.me.id);
  older.p = p;
  p.finally(() => { if (older.p === p) older.p = null; });
  return p;
}
async function olderIn(me) {
  try {
    for (;;) {
      const last = S.own.reduce((o, a) => (!o || a.start < o.start || (a.start === o.start && a.id < o.id) ? a : o), null);
      if (!last) break;
      const got = await A.older(last.start, last.id);
      if (S.me?.id !== me) return;
      const have = new Set(S.own.map((a) => a.id)), add = got.acts.filter((a) => !have.has(a.id));
      for (const a of add) { S.own.push({ ...a, sample: false }); S.sums.set(a.id, rescale(a.sum, P(), a.sport)); }
      if (meBase?.id === me) lastMe.put({ ...meBase, acts: [...(meBase.acts || []), ...add], more: got.more });
      if (!got.more || !add.length) break;
    }
    S.me.more = false;
    if (meBase?.id === me) lastMe.put({ ...meBase, more: false });
    S.own.sort((a, b) => b.start - a.start); setActs(); redraw();
  } catch (_) {}
}
// Signed in: your record and your activities, from the account
// The account as last fetched, kept on this phone: the app's drawn from it at once as it opens, while what's changed
// since is fetched (and gone with the rest of this phone's copies on signing out: idb.clear)
let meBase = null;
// (kept as one string: read back as one, and parsed, it's far quicker than thousands of objects copied out one by one)
const lastMe = {
  get: async () => { try { const t = await idb.get("me:last"); return typeof t === "string" ? JSON.parse(t) : null; } catch (_) { return null; } },
  // (and its time, where theme.js can read it at once: what's changed since is asked for as the page is read)
  put: (m) => { meBase = m; idb.put("me:last", JSON.stringify(m)).then(() => store.set("meAt", { at: m.at }), () => {}); },
};
// the account now: what's changed since the copy here (its activities put together with those it has, and those gone
// left out), or all of it where there's no copy, or it's another account's
async function fetchMe(base = meBase) {
  const epoch = privateEpoch;
  let m = await A.me(base?.id && base.at ? base.at : null);
  if (m.signedIn && m.ids) {
    if (base?.id !== m.id) m = await A.me();
    else {
      const still = new Set(m.ids), byId = new Map((base.acts || []).filter((a) => still.has(a.id)).map((a) => [a.id, a]));
      for (const a of m.acts || []) byId.set(a.id, a);
      // (still bringing the older ones in, or some the account has that aren't here: more to come, behind)
      m = { ...m, acts: [...byId.values()].sort((a, b) => b.start - a.start), ids: undefined, more: !!base.more || m.ids.length > byId.size };
    }
  }
  if (epoch !== privateEpoch) throw Object.assign(new Error("The signed-in account changed."), { name: "AbortError" });
  if (m.signedIn) lastMe.put(m);
  return m;
}
// (kept: the copy kept on this phone, drawn at once; it may be another account's, the site having been signed into as
// someone else since, so nothing's done for it, nothing fetched or kept, till the account says it's the same one)
function arrive(m, kept = false) {
  if (S.me?.id && S.me.id !== m.id) endPrivateWork();
  if (!kept) globalThis.InFliteAppearance?.fromApp(m);
  if (!kept && m.appearance) lookOf(m.appearance);
  S.me = m; S.ver = m.ver || 0; S.pulledAt = Date.now(); S.inStepWorkouts = A.workoutIds(m.data);
  // (plans from Chat only from the account's own answer, never the copy kept here: one said no to on another device
  // mustn't show, ready to tap, till then)
  S.offers = !kept && Array.isArray(m.offers) ? m.offers : [];
  // (and whether they're read whole, Today's own and those undone among them: only then are Today's swaps changed by them)
  S.offersToday = !kept && m.offersToday === true;
  S.times = Array.isArray(m.times) ? m.times : [];
  S.own = (m.acts || []).map((x) => ({ ...x, sample: false }));
  S.sums.clear();
  adopt(m.data);
  for (const a of S.own) S.sums.set(a.id, rescale(a.sum, P(), a.sport));
  unsent(m);
  document.body.classList.remove("out");
  drawTabs();
  // (the figures first, so the screen's drawn once, not drawn and then drawn again)
  sumUp();
  render(true);
  if (kept) return;
  estimate();
  background(m);
}
// The outbox kept here (keep, outbox), this account's: put back over the record just drawn, and sent once the account's
// answered. Read after the copy's drawn, never holding it up; a change made in between wins over the outbox's.
function unsent(m) {
  const id = m.id;
  outbox.read(id).then((box) => {
    if (!box || S.me?.id !== id) return;
    const mine = S.dirty.size ? record() : null, dirty = new Set(S.dirty);
    let d = A.withOutbox(record(), box);
    if (mine) d = A.merge(d, mine, dirty, A.workoutIds(mine));
    adopt(d);
    for (const k of box.parts) S.dirty.add(k);
    resum(); redraw();
    clearTimeout(saveT); saveT = setTimeout(inStep, 700);
  });
}
function background(m) {
  background.done = true;
  if (ASK_NOTIFY) { ASK_NOTIFY = false; setTimeout(askNotify, 600); }
  // (someone new: Garmin, your numbers and your week, in one go; else the day's check-in)
  // (someone new to Fitness, on any phone: the welcome; part way through it, on this one: where it got to. Anyone with
  // a plan already, or rides of their own, is set up)
  const onb = !S.onboarded && !S.rhythm && (store.get(ONB, null) || (!S.own.length && !m.garmin?.on && !m.strava?.on && !store.get("welcomed", false)));
  if (onb) { garminNow(m.garmin); stravaNow(m.strava); S.health = m.health || { on: false }; setTimeout(() => onboarding(store.get(ONB, null)), 400); }
  else { askToday(); garminNow(m.garmin); stravaNow(m.strava); S.health = m.health || { on: false }; }
  older();
  setTimeout(squash, 4000);
  setTimeout(routes, 6000);
  setTimeout(tidyFiles, 8000);
  setTimeout(() => progressMod(true).catch(() => {}), 5000);
  morningRefresh();
  todayRefresh();
  todayRides();
  // (an old Home Screen icon of Fitness's own, off the hub: once, the card saying InFlite is one app now, its Turn Off
  // Notifications Here this phone's morning reminder off: InFlite's menu, IFL.hub.moved)
  HUB.moved("fitness", { off: () => morningOffHere() });
}
// InFlite Today's own rides (invites.js todaySwaps): each agreed one put in its day as a swap, once, as Fitness opens; one
// undone (on Today, or here) taken out again while its day still holds its workout. Only from the account's own answer
// (S.offers), read whole (S.offersToday: GET me?today=1's, which didn't fail), never the copy kept here; what's been put
// in remembered on this device, for this account
function todayRides() {
  if (!S.me || S.examples || !S.offersToday) return;
  const k = store.get("today-swaps", null), was = k?.id === S.me.id && k.applied && typeof k.applied === "object" ? k.applied : {};
  const r = todaySwaps(S.offers, S.swaps, was, TODAY);
  store.set("today-swaps", { id: S.me.id, applied: r.applied });
  if (!r.set.length && !r.drop.length) return;
  for (const [day, wid] of r.set) S.swaps[day] = wid;
  for (const day of r.drop) delete S.swaps[day];
  keep("swaps");
  redraw();
}
// What another device changed meanwhile, taken up as you come back to the app (this device's changes not yet kept
// winning, as when they're sent)
// the account as fetched, taken up over what's on the screen (this device's changes not yet kept winning)
function takeUp(m) {
  document.body.dataset.fresh = "1";
  globalThis.InFliteAppearance?.fromApp(m);
  if (m.appearance) lookOf(m.appearance);
  S.me = { ...S.me, name: m.name, handle: m.handle, photoAt: m.photoAt, garmin: m.garmin }; S.ver = m.ver; S.pulledAt = Date.now();
  adopt(S.dirty.size ? A.merge(m.data, record(), S.dirty, S.inStepWorkouts) : m.data); S.inStepWorkouts = A.workoutIds(m.data);
  S.own = (m.acts || []).map((x) => ({ ...x, sample: false }));
  for (const a of S.own) S.sums.set(a.id, rescale(a.sum, P(), a.sport));
  S.health = m.health || { on: false };
  S.offers = Array.isArray(m.offers) ? m.offers : [];
  S.offersToday = m.offersToday === true;
  S.times = Array.isArray(m.times) ? m.times : [];
  S.me.more = m.more;
  todayRides();
  setActs(); redraw(); estimate();
  if (!background.done) background(m); else { garminNow(m.garmin); stravaNow(m.strava); older(); }
}
async function pull() {
  if (!S.me || pull.busy) return;
  pull.busy = true;
  try {
    const m = await fetchMe();
    // (the copy kept here, opened offline, found to be another account's: opened afresh, as it would have been online)
    if (m.signedIn && m.id !== S.me.id && !background.done) return location.reload();
    if (!m.signedIn || m.id !== S.me.id) return signedOutHere(true);
    takeUp(m);
  } catch (_) {} finally { pull.busy = false; }
}
// A new day: the app left open past midnight, or brought back the next morning (a Home Screen app is brought back, not
// opened again), so today moves on, and everything that goes by it is worked out afresh (once(), Rhythm), the screen
// drawn again, and the morning's words sent again for the days from it. → whether it was
function newDay() {
  const t = startOfDay(Date.now());
  if (t === TODAY) return false;
  TODAY = t; changed(); S.dayAt = null;
  if (S.me) { redraw(); morningRefresh(); todayRefresh(); }
  return true;
}
// (on the screen at midnight: looked at each minute; and Today's copy of the coming days, todayWatch)
setInterval(() => { if (document.visibilityState === "visible") { newDay(); todayWatch(); } }, 60e3);
addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  newDay();
  if (S.me && Date.now() - S.pulledAt > 60e3) pull();
  if (S.me) askToday();
});
addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
// (nothing copied or dragged out of the app, but what you type: a field's own text; Apple Health's address, made to be
// pasted elsewhere (.hk-key, held to select it where Copy can't reach the clipboard); and Today's sessions, dragged from
// day to day)
const inField = (t) => t instanceof Element && !!t.closest("input, textarea, select, .hk-key");
// (a copy's target being the page, as often as not, where what's selected isn't a field: where the selection starts, too)
const selectedIn = () => { const n = getSelection()?.anchorNode; return n?.nodeType === 1 ? n : n?.parentElement; };
const copyable = (e) => inField(e.target) || (e.type !== "dragstart" && inField(selectedIn()));
for (const ev of ["copy", "cut", "dragstart"]) addEventListener(ev, (e) => { if (!copyable(e) && !(ev === "dragstart" && e.target.closest?.(".gday[draggable]"))) e.preventDefault(); });
addEventListener("contextmenu", (e) => { if (!inField(e.target)) e.preventDefault(); });

// ---- always the latest version: put in by itself, the same in every app (InFlite's menu: IFL.updates), never with a
// sheet up or mid-upload; the tab you were on, and how far down, kept for it (back there: start). The service worker
// holds the app's files, so it opens at once, and with no network (sw.js) ----
if ("serviceWorker" in navigator) {
  const keep = () => navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  if (document.readyState === "complete") keep(); else addEventListener("load", keep);
}
IFL.updates({ app: "fitness", build: BUILD, busy: () => sheetEl.open || busyControl(), save: () => (S.me ? { tab: S.tab, y: Math.round(scrollY) } : null) });
// (and its version, kept for your account's page, and said once if it's new since last time, with what's new)
IFL.built("fitness", BUILD, NEWS);
IFL.watch(window);
// Signing out, here (everywhere on the site, in this browser), or found to be signed out (elsewhere): this device's
// copies of your files go too
async function signOutHere(already = false) {
  // (at InFlite's hub, signing out is You's, for the whole of InFlite: its device, Chats' keys and Today's copies go with
  // it, spec §11.5; Fitness's own would sign the site out and leave the window. Found signed out there, just this page's)
  if (already !== true && HUB.on) return toYou();
  endPrivateWork();
  // (this phone's morning reminder goes with the sign-in: found signed out, here only, the account's server forgetting it
  // with the sign-in, functions/_fitpush.js)
  if (already !== true && morningOf()) await morningOffHere();
  else if (morningOf()) { store.set("morning", null); if (!HUB.on) morningSub(false).then((s) => s?.unsubscribe()).catch(() => {}); }
  store.set("hk", null); store.set("today-sent", null); store.set("today-swaps", null);
  if (already !== true) { try { await A.signOut(); } catch (e) { if (e.status !== 401) return toast(e.message, true); } }
  if (sheetEl.open) await closeSheet();
  // (signing out yourself: the page goes and the morning comes back; found out, it's just the welcome)
  const d = already !== true && S.me ? dusk() : null;
  if (d) await d.dark;
  held.clear(); S.own = []; S.sums.clear(); S.dirty.clear(); setActs();
  const cleared = forgetCopies();
  welcome(already === true ? "You’re signed out. Sign in again to carry on." : "Signed out.", { again: true });
  d?.done();
  // (on to the sign-in page once this phone's copies of your files are gone, not before: leaving would stop that)
  if (already !== true) { await cleared; A.outVia("fitness"); }
}

// (the sign-in gone, found out mid-way: signed out here too, and said so)
const signedOutHere = () => signOutHere(true);
// (this phone's copies of your files, all of them: the account as last fetched, the activities' files, and what's kept
// for them; → when they're gone)
function forgetCopies() {
  endPrivateWork(); meBase = null;
  for (const k of ["meAt", "files", "hk", "today-sent", "today-swaps"]) store.set(k, null);
  return idb.clear().catch(() => {});
}
// (another account's activities' files, and what's kept for them, found here: let go)
function forgetFiles() {
  endPrivateWork();
  for (const k of filesUsed()) idb.del(k).catch(() => {});
  for (const k of ["files", "hk", "today-sent"]) store.set(k, null);
}
// At InFlite's hub: whether InFlite's own sign-in, as Today keeps it in this browser (today:session, { id }: kept as
// Today finds you signed in, gone as you sign out in You or Today finds you signed out), is the account given. Read only,
// never written (rule 6: nothing of Fitness's under today:*); missing or unreadable, no (as Markets does)
function hubKeptIs(id) {
  try { const k = JSON.parse(localStorage.getItem("today:session") || "null"); return id != null && k?.id === id; } catch (_) { return false; }
}

// ---- sections, by the address: #feed, #routes, #you and its pages, #act=<id> (one ride), #day=YYYY-MM-DD (a day)
// and #offer=<id> (a plan waiting, or one of Today's rides). Read as Fitness opens and whenever the hash changes (an open
// page told again: InFlite's links, or a notification tapped while it's open at the hub), then the address left saying
// the tab you're on, so the way back to this page (Back, Chats' back=) comes back to it, and the same link again is told
// again ----
const SECTION = /^#(feed|feed=profile-[a-f0-9]{32}|groups|gallery|more|you|you=(?:today|training|activities|progress|gallery|more)|today|training|lab|activities|social|routes|progress|plan|act=([A-Za-z0-9_-]{1,40})|day=(\d{4}-\d\d-\d\d)|offer=([0-9a-fA-F-]{36}))$/;
// (the tab a section's on: before anything's drawn, as Fitness opens)
function tabOf(hash) {
  const m = SECTION.exec(hash || "");
  if (!m) return null;
  if (m[1] === "you") return "you";
  if (m[1].startsWith("you=")) return m[1].slice(4);
  if (m[1] === "social" || m[1].startsWith("feed=")) return "feed";
  return m[2] ? "activities" : m[3] || m[4] || m[1] === "plan" ? "today" : m[1];
}
// (a day's key as a day here: its start on this phone's calendar)
const dayOfKey = (k) => { const [y, mo, d] = k.split("-").map(Number), t = new Date(y, mo - 1, d).getTime(); return Number.isFinite(t) && dayStamp(t) === k ? startOfDay(t) : null; };
// → whether it was a section Fitness knows
function openTo(hash) {
  if (hash === "#settings" && S.me) { openSheet(settingsView); return true; }
  const m = SECTION.exec(hash || "");
  if (!m || !S.me) return false;
  if(m[1].startsWith("feed=profile-")) {
    openSocial({profile:m[1].slice(13)});
    return true;
  }
  const tab = tabOf(hash), shut = () => { if (sheetEl.open) closeSheet(); };
  if (tab !== S.tab) go(tab); else try { history.replaceState(null, "", location.pathname + location.search + "#" + tab); } catch (_) {}
  // (one ride, or a plan waiting: its sheet, in place of any that's up; a day Today shows, looked at there, and one
  // further off, its own sheet; a tab, just that)
  // (one not among those here yet, a phone new to the account bringing the older ones in behind: looked for again once
  // they're in, and only then said not to be here)
  if (m[2]) {
    const find = () => S.acts.find((x) => x.id === m[2]), a = find();
    if (a) openAct(a);
    else if (older.p || S.me.more) older().then(() => { const b = find(); if (b) openAct(b); else toast("That activity isn’t here.", true); });
    else toast("That activity isn’t here.", true);
  }
  else if (m[3]) {
    const d = dayOfKey(m[3]), lo = addDays(mondayOf(TODAY), -7), hi = addDays(mondayOf(TODAY), 13);
    if (d == null) return true;
    if (d >= lo && d <= hi) { shut(); lookAt(d); } else openDay(d);
  } else if (m[4]) { if (!openOffer(X, m[4])) toast("That plan isn’t there any more.", true); }
  else shut();
  return true;
}
addEventListener("hashchange", () => { if (S.me) openTo(location.hash); });

// ---- starting ----
(async () => {
  // back from signing in on the account's page, with the code it handed back (taken out of the address at once)
  const code = /^#signin=([A-Za-z0-9_-]{20,64}|shared)(?:&|$)/.exec(location.hash)?.[1];
  if (code) history.replaceState(null, "", location.pathname + location.search);
  // (its sky and you, over Fitness till you're in: theme.js put them up for the first frame, this carries them on)
  const arv = code || document.documentElement.classList.contains("arriving") ? arriving() : null;
  // (back from Strava's page: how it went, taken out of the address at once)
  const fromStrava = /^#strava=(on|no|error|taken)$/.exec(location.hash)?.[1];
  if (fromStrava) history.replaceState(null, "", location.pathname + location.search);
  // (back from it part way through the welcome, not connected: back to choosing how your rides come in)
  if (fromStrava && fromStrava !== "on" && store.get(ONB, null) === "days") store.set(ONB, "rides");
  const want = location.hash, wantTab = tabOf(want), was = IFL.here("fitness");
  if (wantTab) S.tab = wantTab;
  // (just updated: the tab you were on, and how far down)
  else if (was && tabOf("#" + was.tab)) { S.tab = tabOf("#" + was.tab); if (was.y) setTimeout(() => scrollTo(0, was.y), 700); }
  let m = null, early = null, kept = null;
  try {
    if (code) { m = await signedBack(code); if (m) lastMe.put(m); }
    if (!m) {
      // (the copy kept here, drawn at once; then what's changed since, taken up. At InFlite's hub, drawn only while
      // InFlite's own sign-in, as Today keeps it here, is the same account's: signing out in You leaves Fitness's copy,
      // which mustn't be drawn for whoever opens Fitness next; then it waits for the account's answer)
      kept = await lastMe.get();
      // (what's changed asked for at once, while the copy's drawn, not after)
      const now = fetchMe(kept);
      if (kept?.signedIn && Array.isArray(kept.acts) && (!HUB.on || hubKeptIs(kept.id))) { early = kept; meBase = kept; arrive(kept, true); }
      m = await now;
    }
  } catch (e) {
    arv?.away();
    // (offline: what was here last stays, said so; and once the network's back (or a moment later, should the phone not
    // say), what's changed since is taken up as if it had opened then, and your changes meanwhile saved: pull)
    if (early) {
      S.offline = e.offline ? e : null;
      if (S.offline) toast(notSaved(e), true, 5000);
      const again = () => { if (!background.done && document.visibilityState === "visible") pull(); };
      addEventListener("online", again);
      const t = setInterval(() => (background.done ? clearInterval(t) : again()), 30e3);
      return;
    }
    // (offline: it opens by itself once the network's back, rather than waiting to be closed and opened again; the
    // account only slow to answer, not offline: tried again a little later, or as it's brought back)
    if (e.slow) { const again = () => { if (document.visibilityState === "visible") location.reload(); }; setTimeout(again, 30e3); document.addEventListener("visibilitychange", again); }
    else if (e.offline) addEventListener("online", () => location.reload(), { once: true });
    return welcome(e.slow ? "Fitness is taking too long to answer. It’ll try again in a moment." : e.offline ? "You’re offline. Fitness will be here when you’re back online." : e.message);
  }
  // (a copy not drawn, at the hub, found to be nobody's now: let go; another's: its files let go, the account as fetched
  // having taken its place)
  if (!early && kept?.signedIn && !m.signedIn) forgetCopies();
  else if (!early && kept?.signedIn && kept.id !== m.id) forgetFiles();
  if (!m.signedIn) { arv?.away(); return early ? signOutHere(true) : welcome(); }
  if (early && m.id !== early.id) return location.reload();
  if (early) takeUp(m); else { arrive(m); document.body.dataset.fresh = "1"; }
  arv?.in();
  // (the section the address asked for: one ride, a day, a plan; the tab's already drawn)
  if ((wantTab || want === "#settings") && !fromStrava) openTo(want);
  if (fromStrava === "on") { if (!store.get(ONB, null)) go("activities"); bringIn({ src: "strava" }); }
  else if (fromStrava === "taken") toast("That Strava account is connected to another Fitness account. On Strava’s page, sign in as yourself, or disconnect it from the other account first.", true, 9000);
  else if (fromStrava) toast(fromStrava === "no" ? "Strava wasn’t connected: Fitness needs to see your activities. Try again, and leave the activities box ticked on Strava’s page." : "Strava didn’t connect. Try again in a moment.", true, 7000);
})();

// (what the screens, each its own module, take from here)
export { rideMapPicture, progActs, coach, changed, todayRefresh, wellByDay, setNumber, resum, nightsFrom, nightsSeries, shareView };
export { mapsAlways, wide, mainW, partW };
// (the sheets your connections are set up on, as the welcome uses them; and for the tests, to open them by themselves)
export { stravaView, healthView, stopped };
// (and signing out, which at the hub is You's: for the tests, to try it there)
export { signOutHere, youMenu, openAccount, numbersView, openPreferences, renderSocial, openSocial, BUILD };
export { IFL, HUB, todayRides };
export { A, BT, C, DAY, E, F, G, HR_ZONES, M, P, PLANS, R, S, SPORTS, Sheet, TODAY, U, WORKOUTS, ZONES, actsOn, addDays, bigMapView, calendar, canMorph, card, cardW, chooseFiles, choosePlan, clock, closeSheet, dateShort, dayLetter, dayLong, dayName, dayShort, dist, distNum, drawSheet, dropFile, dur, eventDay, face, fileKey, fitness, fitnessSeries, flatten, formSaid, full, garminView, go, h, head, height, held, hm, icon, idb, isSet, keep, layOut, lightNow, load, mapCredit, measure, missed, mondayOf, morph, myPlan, numbers, once, openSheet, pace, paceFor, pct, perSecond, plan, planStart, plannedOn, plural, pushSheet, record, redraw, rh, rhDay, rhythmOn, rng, routeOf, row, runSpeed, saveFile, section, setActs, setExamples, settingsView, sheetBack, sheetEl, sheetW, signed, signedOutHere, speed, sportIcon, sportTile, startOfDay, stat, stepLen, stepper, store, sumOf, summarise, svgOf, swimSpeed, timeOf, toast, upload, wait, weekIndex, weekZip, weeks, weight, wkById, workoutById, zoneOf };

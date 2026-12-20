// One roof's paths for the unit tests (frozen by B0). MAIN, IFL and ROOF are file: URL objects ending in "/", not
// strings: use new URL('x', IFL) or readFileSync(new URL(…)), never path.join(IFL, …); MAIN_DIR, IFL_DIR and ROOF_DIR
// are the same as plain directory strings ending in "/" (null where the URL is null), for path.join and friends.
//   MAIN: this repository's root. IFL: the inflite repo beside it (../inflite), or null where it isn't there.
//   ROOF: IFL's today/public/roof/. roofSkip: false when that inflite has the framework (today/public/roof/router.js),
//   else the reason a roof case skips (a string, for node:test's skip).
// ROOF_IFL=<path> points IFL somewhere else (a missing path shows every roof case skipping cleanly). Every MAIN unit case
// that needs the roof in the IFL beside skips with roofSkip and keeps its milestone-1 assertion for the other state
// (spec §9.3).
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MAIN = new URL('../../../../', import.meta.url);
const beside = process.env.ROOF_IFL ? pathToFileURL(process.env.ROOF_IFL.replace(/\/?$/, '/')) : new URL('../inflite/', MAIN);
export const IFL = existsSync(new URL('today/public/', beside)) ? beside : null;
export const ROOF = IFL && new URL('today/public/roof/', IFL);
export const roofSkip = !IFL ? 'the inflite repo isn’t beside this one'
  : !existsSync(new URL('router.js', ROOF)) ? 'the inflite repo beside has no roof yet (today/public/roof/router.js): its live branch, while this repo goes live first'
  : false;
const dir = (u) => u && fileURLToPath(u);
export const MAIN_DIR = dir(MAIN), IFL_DIR = dir(IFL), ROOF_DIR = dir(ROOF);

// Stages 2–4 (roof/s24-contracts.md §13). MAIL_ROOF: IFL's email/public/roof/ (Mail's module files, served at
// /mail/roof/ by the root Worker), or null. mailSkip: false when that inflite has Mail's module (email/public/roof/mail.js),
// else the reason a Mail module case skips. appsSkip: false when IFL's router.js has stages 2–4's REGISTRY (the per-app
// switch, j0), else the reason a case of the per-app switch skips (the IFL beside predates j0).
export const MAIL_ROOF = IFL && new URL('email/public/roof/', IFL);
export const mailSkip = roofSkip || (!existsSync(new URL('mail.js', MAIL_ROOF)) && 'the inflite repo beside has no Mail module yet (email/public/roof/mail.js): stage 4’s B0-b');
export const appsSkip = roofSkip || (!/\bmarkets: fz\(\{|\bmarkets: Object\.freeze\(\{/.test(readFileSync(new URL('router.js', ROOF), 'utf8')) && 'the inflite repo beside has no per-app REGISTRY yet (router.js before stages 2–4’s j0)');
// (where a REGISTRY app's module files are: MAIN's <app>/roof/ for Weather, Markets and Fitness; IFL's email/public/roof/
// for Mail; MAIN's pigeon/ for Chats (stage 3: /chats/x is the hub's copy of Chat's /pigeon/x, S3-D1). A published path
// /<app>/x → the file it is on disk, or null for an app with no files here)
export const LEGACY_HIVE_APP = 'atlas';
export const MODULE_HOME = Object.freeze({ weather: new URL('weather/', MAIN), markets: new URL('markets/', MAIN), fitness: new URL('fitness/', MAIN), chats: new URL('pigeon/', MAIN), ...(IFL ? { hive:new URL('today/public/hive/',IFL),[LEGACY_HIVE_APP]:new URL(`today/public/${LEGACY_HIVE_APP}/`,IFL),calendar:new URL('today/public/calendar/',IFL),notes:new URL('today/public/notes/',IFL),people:new URL('today/public/people/',IFL),organise:new URL('today/public/organise/',IFL),roof:new URL('today/public/roof/',IFL),mail: new URL('email/public/', IFL) } : {}) });
export const fileOf = (path) => { const m = /^\/(\w+)\/(.+)$/.exec(path || ''); return m && MODULE_HOME[m[1]] ? new URL(m[2], MODULE_HOME[m[1]]) : null; };

// Native Hive is a rolling paired release: its cases apply once REGISTRY names
// it. Keep its reviewed public code graph explicit, separate from private APIs.
const hiveEntry = fileOf('/hive/roof/module.js');
const hiveBuild = hiveEntry && existsSync(hiveEntry) && /export const BUILD\s*=\s*"(\d+\.\d+\.\d+)"/.exec(readFileSync(hiveEntry,'utf8'));
const [hiveMajor,hiveFeature,hivePatch] = hiveBuild ? hiveBuild[1].split('.').map(Number) : [0,0,0];
export const hasRoutines = hiveMajor >= 7;
export const hasRideWatch = hiveMajor > 2 || hiveMajor === 2 && (hiveFeature > 7 || hiveFeature === 7 && hivePatch >= 1);
export const hasFollowThrough = hiveMajor > 2 || hiveMajor === 2 && hiveFeature >= 8;
export const hasUnifiedHive = hiveMajor > 2 || hiveMajor === 2 && hiveFeature >= 9;
// (Hive 8 runs on its device model alone: repository sources went with the hosted coding tasks)
const hasRepositoryDiscovery = (hiveMajor > 2 || hiveMajor === 2 && hiveFeature >= 10) && hiveMajor < 8;
const hasLocalAppReads = hiveMajor > 4 || hiveMajor === 4 && hiveFeature >= 2;
export const hasDayInsights = hiveMajor > 4 || hiveMajor === 4 && hiveFeature >= 3;
const hasLocalActions = hiveMajor > 4 || hiveMajor === 4 && hiveFeature >= 5;
const hasLocalRecovery = hiveMajor > 4 || hiveMajor === 4 && (hiveFeature > 4 || hiveFeature === 4 && hivePatch >= 1);
// (Hive 8.1 keeps the iPhone GPU and storage checks in local-device.js, which local-storage.js imports)
const hasLocalDevice = hiveMajor > 8 || hiveMajor === 8 && hiveFeature >= 1;
const localDependencies = ['/hive/roof/local-model.js', '/hive/roof/local-router.js',
  ...(hasLocalRecovery ? ['/hive/roof/local-recovery.js'] : []), '/hive/roof/local-storage.js',
  ...(hasLocalDevice ? ['/hive/roof/local-device.js'] : [])];
export const HIVE_FILES = Object.freeze(['/hive/roof/connector.js', '/hive/roof/module.js', '/hive/roof/template.js', '/hive/roof/native.js', '/hive/assets/app.js', '/hive/assets/style.css', '/hive/roof/workspace.css', ...(hasUnifiedHive ? ['/hive/roof/intent.js'] : []), ...(hasLocalAppReads ? ['/hive/roof/weather-intent.js', '/hive/roof/local-data.js', ...(hasLocalActions ? ['/hive/roof/local-actions.js'] : []), ...(hiveMajor>=5 ? ['/hive/roof/local-intelligence.js'] : []), ...(hiveMajor>=7 ? ['/hive/roof/local-capabilities.js'] : []), ...localDependencies] : []), ...(hasRepositoryDiscovery ? ['/hive/roof/repository-context.js'] : [])]);
// Only the editor and its static dependencies belong in the app cache.
// The two admin-only workers and optional model data stay outside it.
export const HIVE_LAZY = Object.freeze([
  '/hive/roof/activity.js', '/hive/roof/handoffs.js',
  ...(hasRideWatch ? ['/hive/roof/ride-watch.js','/hive/roof/ride-watch-entries.js'] : []),
  ...(hasFollowThrough ? ['/hive/roof/follow-through.js'] : []),
  ...(hasLocalAppReads ? ['/hive/roof/local-answers.js', '/hive/roof/local-tool.js']
    : hiveMajor >= 4 ? ['/hive/roof/local-tool.js', ...localDependencies] : []),
  ...(hasDayInsights ? ['/hive/roof/day-insights.js'] : []),
  ...(hiveMajor>=5 ? ['/hive/roof/local-private.js'] : []),
  ...(hiveMajor>=6 ? ['/hive/roof/local-goals.js','/hive/roof/local-cards.js'] : []),
  ...(hiveMajor>=7 ? ['/hive/roof/local-planner.js','/hive/roof/local-assistant.js'] : []),
]);
export const HIVE_RIDE_PRIVATE = Object.freeze(['', '/preview','/confirm','/stop','/keep','/review'].map(suffix => '/hive/api/ride-watch' + suffix));

// Stage 3 (Chats; roof/s3/spec.md §5, §10.1). CHATS_ROOF: MAIN's pigeon/roof/ (served at /chats/roof/ through the hub).
// chatsSkip: false when the IFL beside has stage 3's REGISTRY.chats (router.js, B0), else the reason a Chats case that
// needs it skips (the IFL beside predates stage 3's B0: its live branch, or stages 2–4's). chatsStub(file): true while
// pigeon/roof/<file> is still B0's stub (exports STUB), so a behaviour case can skip with "still B0's stub".
export const CHATS_ROOF = new URL('pigeon/roof/', MAIN);
export const chatsSkip = roofSkip || (!/\bchats: fz\(\{/.test(readFileSync(new URL('router.js', ROOF), 'utf8')) && 'the inflite repo beside has no REGISTRY.chats yet (router.js before stage 3’s B0)');
export const chatsStub = (file) => existsSync(new URL(file, CHATS_ROOF)) && /^\s*export\s+const\s+STUB\s*=\s*true\s*;/m.test(readFileSync(new URL(file, CHATS_ROOF), 'utf8'));


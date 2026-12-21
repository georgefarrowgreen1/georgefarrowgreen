// The new screens' (max-*.js) way in to Fitness. Two hosts fill it: the standalone app (app.js) and InFlite's Fitness
// module (roof/maxhost.js), each with its own state and sheets under the same names, and with its own openers for the
// things only it does (a workout's sheet, a ride's classic view, the file picker, settings). The screens import from
// here and nowhere else of the app's, so they run the same in both. TODAY moves at midnight: sync() reads it again (the
// hosts call it before each draw).
export let S, P, TODAY, U, WORKOUTS, h, icon, face, sportIcon, flatten, zoneOf, paceFor, measure, progActs, fitnessSeries,
  rh, rhDay, rhythmOn, rhythmSaid, plannedOn, wkById, addDays, mondayOf, startOfDay, actsOn, sumOf, load, perSecond,
  nightsSeries, dayShort, dayLetter, dayName, dist, store, redraw, keep, toast, wide, sheetW, openSheet, FEEL, setFeel, feelNow,
  go, recordRide, openWorkout, openDay, rhythmSetup, openWorkouts, openAct, upload, youMenu, numbers, download;
let src = null;
export const hosted = () => !!src;
export function sync() {
  if (!src) return;
  ({ S, P, TODAY, U, WORKOUTS, h, icon, face, sportIcon, flatten, zoneOf, paceFor, measure, progActs, fitnessSeries,
    rh, rhDay, rhythmOn, rhythmSaid, plannedOn, wkById, addDays, mondayOf, startOfDay, actsOn, sumOf, load, perSecond,
    nightsSeries, dayShort, dayLetter, dayName, dist, store, redraw, keep, toast, wide, sheetW, openSheet, FEEL, setFeel, feelNow,
    go, recordRide, openWorkout, openDay, rhythmSetup, openWorkouts, openAct, upload, youMenu, numbers, download } = src);
}
export function setHost(o) { src = o; sync(); }

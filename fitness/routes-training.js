// Use the rider's scheduled workout and recent outdoor pace in both Fitness layouts.
import { bestsOf, criticalPower } from "./rhythm.js";
import { measure } from "./workouts.js";

export function routeTraining(core, state) {
  const id = core.plannedOn(core.TODAY);
  const session = id && id !== "event" ? core.wkById(id) : null;
  const workout = session?.sport === "ride" ? {
    name: session.name,
    minutes: Math.round(measure(session, core.paceFor(session.sport)).secs / 60),
    effort: /recovery/i.test(session.name) ? "recovery" : "endurance"
  } : null;
  const speeds = state.acts.filter(activity => activity.sport === "ride" && !activity.indoor)
    .slice(-15).map(activity => {
      const s = core.sumOf(activity);
      return s?.moving > 900 && s.dist > 1000 ? s.dist / s.moving * 3.6 : 0;
    }).filter(speed => speed >= 10 && speed <= 40).sort((a, b) => a - b);
  const pacingProfile = () => {
    const profile = state.profile;
    // Starter profile values are placeholders until the rider sets them or Fitness records an FTP estimate.
    const now = Date.now();
    const own = (state.own || []).filter(a => !a.sample && a.sport === "ride" && a.start >= now - 84 * 86400000 && a.start <= now);
    const fit = criticalPower(bestsOf(own.map(a => ({ ...a, sum: core.sumOf(a) })), now - 84 * 86400000, now), profile?.ftp);
    return {
      ...(fit?.sure ? { capacity: { cp: fit.cp, joules: fit.w } } : {}),
      ftp: profile?.set?.includes("ftp") || profile?.ftpLog?.length ? profile.ftp : null,
      recordings:()=>(state.own||[]).filter(a=>a.sport==="ride"&&!a.sample&&!a.indoor).map(a=>({...a,sum:core.sumOf(a)||a.sum})),
      loadRecording:a=>core.load(a,false),
      massKg: profile?.set?.includes("weight") ? profile.weight : null
    };
  };
  return { workout, speed: speeds.length ? speeds[Math.floor(speeds.length / 2)] : 22, speedFromHistory: !!speeds.length, pacingProfile };
}

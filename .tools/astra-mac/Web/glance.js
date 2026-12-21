import {challenge,stages} from "../../../fitness/astra-expeditions.js";
import {titleOf,distanceOf} from "../../../fitness/astra-deck.js";

// What the native Home shows beside the hero: this rider's local Astra
// passport as totals, calendar days and public catalogue names. Never a
// route, a time of day, a power figure or anything from a personal GPS road.
// Each field is sent only when the passport holds it, so an empty passport
// adds nothing and an earlier host ignores what it does not know.
export function glance(book,imperial,now=new Date()){
  const out={};
  if(!book||typeof book!=="object")return out;
  const whole=x=>Number.isSafeInteger(x)&&x>=0&&x<1000000000?x:0;
  const far=metres=>whole(Math.round(metres/(imperial?1609.344:1000)));
  const high=metres=>whole(Math.round(imperial?metres*3.28084:metres));
  if(book.gain>0)out.gain=high(book.gain);
  const years=book.years;
  if(years&&typeof years==="object"){
    const y=now.getFullYear(),log=years[y];
    // The same six figures as "Your riding year" in Progress.
    // Then the days ridden in each month, for the bars under them.
    if(log){
      const list=Array.isArray(log.days)?log.days.filter(d=>Number.isInteger(d)&&d>=1&&d<384&&(d&31)>0):[];
      const months=Array(12).fill(0);
      for(const d of list)months[d>>5]++;
      out.year=[y,whole(log.rides),far(log.metres),high(log.ascent),Math.min(366,list.length),
        whole(Math.round(log.seconds/60)),far(log.longest),...months.map(n=>Math.min(31,n))];
    }
    // Days ridden in the last five weeks, as yyyymmdd. The host works out
    // which fall in the week it is drawing, so the strip stays right overnight.
    const since=new Date(y,now.getMonth(),now.getDate()-34),days=[];
    for(const year of [y-1,y]){
      for(const d of Array.isArray(years[year]?.days)?years[year].days:[]){
        if(!Number.isInteger(d)||d<1||d>=384)continue;
        const date=new Date(year,d>>5,d&31);
        if(date>=since&&date<=now&&date.getMonth()===d>>5)days.push(year*10000+((d>>5)+1)*100+(d&31));
      }
    }
    if(days.length)out.days=days.slice(-35);
  }
  // This week's community challenge and whether its medal is already won.
  if(book.weeks&&typeof book.weeks==="object"){
    const week=challenge(now.getTime()),title=titleOf(week.key);
    if(title){
      out.weekly=String(title).slice(0,48);
      out.weeklyDistance=far(distanceOf(week.key));
      out.weeklyWon=!!book.weeks[week.week];
    }
  }
  // Grand Tour: stages saved so far, and the public name of the next one.
  if(Array.isArray(book.tour)){
    const done=Math.min(book.tour.length,stages.length),next=stages[done];
    out.tour=[done,stages.length];
    if(next){
      out.tourStage=String(titleOf(next[0])||"").slice(0,48);
      out.tourKind=String(next[1]).slice(0,48);
    }
  }
  return out;
}

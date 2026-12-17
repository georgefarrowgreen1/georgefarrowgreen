import {itinerary} from "../../../fitness/astra-journeys.js";

// Destinations only navigate the existing ride setup. The recorder owns its
// recovery flow, starting a ride and every change to trainer resistance.
export function openDestination(dialog,destination,offline){
  if(!dialog?.querySelector(".ax-deck"))return;
  let target;
  if(destination==="crossing")target=dialog.querySelector('button[data-expedition="grand"]');
  if(destination==="explore")target=dialog.querySelector("button.as-explore-earth");
  if(destination==="garage")target=dialog.querySelector('.as-nav button[aria-controls="as-Garage"]');
  const deck=destination==="race"?"Grand Tour":destination==="progress"?"Passport":
    destination==="clubhouse"&&!offline?"Events":null;
  if(deck)target=[...dialog.querySelectorAll(".ax-deck .ax-links button")].find(b=>
    (b.dataset.astraDeck||b.textContent.trim())===deck);
  if(!target||target.disabled)return;
  if(target.getAttribute("aria-expanded")!=="true")target.click();
  if(!target.isConnected)return;
  const focus=destination==="explore"?dialog.querySelector(".ae-region select")||target:target;
  focus.focus({preventScroll:true});
  focus.scrollIntoView({block:"nearest"});
}

export function passport(book,imperial){
  const valid=x=>Number.isSafeInteger(x)&&x>=0&&x<1000000000?x:0;
  const stats={
    rides:valid(book?.rides),
    distance:valid(Math.round(book?.distance/(imperial?1609.344:1000))),
    peaks:valid(book?.peaks?.length),
    imperial:!!imperial
  };
  // Only aggregate counts cross the home bridge. Resolve catalogue IDs
  // with the same stage order and clamping used by the expedition desk.
  if(book?.journeys?.grand){
    const trip=itinerary(book,"grand");
    const n=trip.stages.length;
    const percent=trip.index===n?100:Math.min(99,valid(Math.floor(trip.covered/trip.total*100)));
    stats.crossing=[trip.index,n,percent];
  }
  return stats;
}

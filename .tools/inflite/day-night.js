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

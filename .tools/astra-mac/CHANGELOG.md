# Astra for Mac

User-facing notes for the Mac build. The release workflow copies the section whose heading is the version in `release.json`. Older installers remain on the GitHub releases page.

Support: [geo@inflite.ai](mailto:geo@inflite.ai) or the [contact form](https://georgefarrowgreen.com/contact/).

## 12.12.1

- Home fills the window: a full-height sidebar with your favourite routes and sensors, a larger hero, and cards for Grand Crossing, Grand Tour, your last 7 days and your year.
- The ride screen, ride setup and Garage grow with large displays, and the route map in setup fills its column.
- Friends keep seeing you while the Astra window is hidden or covered, and a ride that drops out of a group after a silence rejoins by itself.
- A sensor that never answers gives up after 15 seconds instead of holding the ride, a sensor reconnecting in the background no longer blocks Start or Resume, and pairing lists a sensor another app is already using.
- One ride Fitness refuses no longer holds up the rides queued behind it, and Home says why it was refused.
- If the ride view closes unexpectedly Astra says so and how to recover your ride; if it keeps closing it stops reloading.
- Pause records to the instant you press it, laps add up to the ride, and a controller's pause button can resume.
- Lakes reflect the mountains again, resolution no longer hunts up and down, sheep graze beside the road, and the mini map no longer hitches.
- The second-display mirror keeps its skyline after the window has been covered or moved to another display.
- The ride is Astra 12.5.1.

## 12.11.1

- Live numbers roll to each new value, on the web ride bar and in the Mac ride displays.
- Pausing slows the road to a stop and brings up a Paused card with the time, distance and power, and Resume.
- In a narrow window, ride controls and riders open as a sheet from the bottom that you can drag.
- Ride setup keeps the route in view while you scroll the options, and choices slide between options.
- Race standings slide as riders overtake, races finish on a podium, and Astra live has a TV mode for the big screen.
- Every screen now moves with one shared set of springs.
- The ride is Astra 12.4.1.

## 12.10.1

- Every window, sheet and popover moves on springs, with Liquid Glass on macOS 26 and a softer press on every button.
- End ride is a proper sheet on the ride window; ⌘W asks before it ends a ride.
- Bluetooth tells you when it is off, not allowed or still starting, and pairing no longer blocks the app: the picker is a sheet that gives up after a minute.
- Quitting during a ride waits for the ride to be saved.
- Your InFlite sign-in is kept in its own store, out of reach of the ride page, and stays signed in across launches.
- The ride keeps full speed when the window is behind others, and a ride that can't be read is kept aside and can be exported.
- Many smaller fixes from a full audit: trainer reconnects, display choice, diagnostics and update checks.
- The ride is Astra 12.3.1.

## 12.9.1

- Roads bend like real ones: bends ease in and out, hairpins bank into the turn and are wider on the inside, and every junction kerb is rounded.
- Zwift Click, Play and Ride buttons pick the road at a junction, change the camera, mark a lap, pause or U-turn. Set what each does in ride settings.
- At a junction, the road that fits today's workout is marked Plan, with the reason.
- World updates are now signed by GitHub's own workflow identity through Sigstore and checked by the app, with no signing key to keep.
- The ride is Astra 12.2.1.

## 12.8.1

- The 3D ride draws with WebGPU on Metal where macOS supports it, and switches to WebGL by itself if it can’t.
- On WebGPU the whole peloton is drawn in a handful of draws.
- Choose the renderer in Graphics & display; the frame rate shows which one is drawing.
- The ride is Astra 11.28.1.

## 12.7.1

- A new ride screen: a Liquid Glass instrument bar with power at its centre, cadence and heart-rate bands, and the time to go.
- Insights float in above the ride and fade away on their own.
- The bar's elevation strip shows the last kilometre and the next three, with the climb to come.
- The ride is Astra 11.24.1.

## 12.6.2

- Automatic gears are steadier: a climb is never easier than the flat, they no longer hunt on rolling roads or shift when you sprint, and resistance never fades away.
- Trainer recovery gives up after four failed tries and respects Release.
- The ride is Astra 11.23.2.

## 12.6.1

- Astra rides on through a trainer dropout: it reconnects in the background and eases resistance back in, without pausing.
- Leaving the window no longer pauses the ride.
- If the 3D view is lost, it rebuilds itself while you ride.
- The ride is Astra 11.23.1.

## 12.5.2

- Automatic gears respond faster and no longer overcorrect: they shift as the slope arrives, make one sized shift, then wait for the trainer to answer.
- A single missed Bluetooth reply from the trainer no longer pauses the ride.
- The ride is Astra 11.22.2.

## 12.5.1

- Gears are automatic: Astra shifts for you to keep your cadence between 80 and 95 rpm, on climbs and descents.
- Astra follows the terrain as soon as a supporting trainer is connected.
- The ride is Astra 11.22.1.

## 12.4.2

- The painted edge line sweeps smoothly round each curved junction corner.
- The ride is Astra 11.21.2.

## 12.4.1

- Roads look more like real ones: bends are banked, with the outside edge raised through switchbacks, and junction corners sweep round on a curve with the kerb line following them.
- The ride is Astra 11.21.

## 12.3.1

- Riders are rebuilt from a real riding position: the back slopes forward from the hips to the shoulders, the arms reach long to the hoods, and the ankles keep a natural angle through the pedal stroke.
- Garage adds Quick builds, three new wheelsets, three new jersey designs, and choices for logos, tyre walls and bar tape. Rims and spokes look more like the real thing.
- The ride is Astra 11.20, with a clearer Cloud setup panel and natural skin tones.

## 12.2.1

- Pair two Zwift controllers: a Zwift Play set, or a Click for each hand. Either one shifts, and if one drops the other keeps working.
- The ride is Astra 11.13, with the new Fitness look, and the app tells Astra which trainer commands it supports before the ride takes control.

## 12.1.1

- A new home: a sidebar with Ride, Explore, Race, the Clubhouse, Grand Crossing, your Garage and progress, and your devices at its foot. Press ⌘R to ride.
- The ride is Astra 11.8: a cleaner look; a finish screen with power, time in zone, personal bests and an elevation replay; and live sensor readings in setup.

## 12.0.2

- A Zwift Click, Play or Ride controller changes the virtual gear by one step. The Cog stays on one sprocket. The gear number sits on the right of the watts.

## 12.0.1

- Astra for Mac is now version 12.0.1. This is the first release that is not a beta.
- Intel and Apple silicon are both compiled with optimisation. The disk is still the universal one, and it is still ad hoc signed, so macOS can say Apple has not verified it.

## 12.0.0

- Astra for Mac is now version 12.0.0. The ride is the 11.5.1 one: friends, the Monte Fiamma circuit, and pinch zoom on a phone.
- A crash is filed with InFlite and can be looked up on the status page. The report is a short line only: no ride, account or location.

## 11.5.1

- Ride with friends: see who is out, join a rolling start, take the optional ten-second roll-in, and regroup when you want to.
- A ride saved to Fitness keeps its Astra route, including on your private Today card.
- The Monte Fiamma volcano circuit is in this ride: twin bridges, lava falls and the crater tunnel, with reverse-direction guidance.
- On a phone, pinch to zoom the live course map and the setup atlas.

## 11.0.0

- Plan a ride around the time you have. Choose a route to see it on the terrain map, then look at the profile, climbs and junctions.
- Plan by time on a Lago Alba circuit. Set the time you have and a steady power. The return estimate updates as you ride.
- New signs at junctions, and a way to see where you can rejoin friends after taking different roads.
- A wider setup on a desktop, a preview of your bike with your kit, and race controls beside the road.
- Terrain resistance changes more gradually on approaches and crests.

## 10.3.2

- A U-turn keeps your speed through the change of direction.
- Pair a smart trainer once. Astra notices its built-in power meter. Choose Change if you want a separate meter.
- Astra retries a trainer or power meter during the ride. A controlled trainer disconnecting pauses the ride so you can check resistance before you resume.

## 10.3.0

- A rider home, guided setup, Quick Ride and phone sign-in.
- InFlite riders can sign in without a licence key. Keep a recovery code private.
- Check the trainer and sensors before the start. The phone Companion can show directions while the Mac keeps Bluetooth.

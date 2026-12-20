# Astra for Mac

**Original product proposal | Fitness 6.0.0**

For the implemented developer beta, see the [Mac build and validation guide](../.tools/astra-mac/README.md). The proposal below describes the longer-term target. The beta uses first-party WebKit sign-in, a seven-day offline grant, local FIT export and a bundled WebGL renderer with optional Metal texture generation.

A downloadable cycling app for people with an InFlite account. Install Astra on the Mac by the turbo trainer, sign in once and go straight to a ride or a friend's broadcast. The first release would target Apple silicon on macOS 14 or later.

## The first ride

1. Open the signed disk image and drag Astra to Applications. Sign in with InFlite through the system browser. Show the signed-in athlete and a prominent switch-account control on shared Macs.
2. The home screen offers **Ride**, **Watch** and **Garage**. Show the last setup, a planned workout and mutual friends broadcasting now. Give a recovered recording priority over starting a second one.
3. Choose an Astra road, a GPX file or a past ride. Show the profile and entry points. Choose solo, a pace group or friends, then check trainer control, power, cadence and heart rate on a single pairing screen.
4. Ride full screen or on an external display. Keep a third-person camera, keyboard controls and visible pause and trainer release actions. Offer a low-distraction view and respect reduced motion.
5. Review the effort, replay highlights, export a FIT file or save privately to Fitness. Only share a ride or a card when the athlete asks.

## What ships in the download

| Area | Mac implementation |
| --- | --- |
| World and physics | Bundle the same version of Astra's road network, terrain, weather, rider animation, drafting, equipment and race simulation as the web release. Run deterministic course and physics tests on both clients. |
| Mac shell | Use SwiftUI for the window, sign-in, file picker, device controls and menus. Start with a bundled WKWebView for the shared renderer and ride UI. Prototype worker and graphics support on the oldest supported Mac before committing to the rendering backend. |
| Sensors and trainers | Use Core Bluetooth for cycling power, speed and cadence, heart rate and FTMS smart trainers. Make resistance control explicit. Return the trainer to free mode on pause, disconnect, sleep or quit. Evaluate ANT+ separately with a compatible USB receiver and driver. |
| Live rides | Use the existing InFlite services for friends, membership and time-limited presence. Offer chase, wide, aerial and map views, distance comparisons, estimated gaps and optional spoken commentary. Spectators never publish a rider. |
| Private routes | Process GPX geometry locally. Match live participants using the course fingerprint. Explain when weather will use the approximate starting location. Keep the garage and recovery data separate for each account. |
| Sync | Use InFlite for profiles, previous rides, weather, live features and saving results. If the connection drops mid-ride, continue locally, end presence and retry the private save once the same account reconnects. |

## Sign-in and distribution

- Require a valid InFlite session to enter Astra. Use a system sign-in sheet and a short-lived, single-use authorisation code bound to the requesting Mac app with PKCE. Add a native client registration and callback to InFlite.
- Keep refresh credentials in Keychain. The signed app should broker only the account operations the bundled ride code needs. Sign-out should end live sharing, disconnect hardware and remove local access to that account's private files.
- Publish a Developer ID signed, notarised and stapled DMG through InFlite. Verify signed updates, defer them during a ride and retain a working previous build. Ride-engine (World) patches are already signed keylessly with Sigstore by a GitHub Actions workflow, so no signing key has to be kept; see "World patches" in the build guide.

## Release gates

1. **Device trial** on an M1 MacBook Air and a newer Mac with a high-refresh display. Pair a real trainer and sensors. Compare slopes, splits and activity exports with the same web ride. Measure frame time, input latency, temperature and memory on a full summit descent.
2. **Private beta** with two independent accounts. Test simultaneous rides, revoked viewing, a changed account, sleep and wake, dropped Bluetooth and a network outage during save. A recovered ride must upload once and only to its owner.
3. **Public download** after the feature matrix matches Astra in Fitness, the signed installer opens on a clean Mac and upgrade and rollback pass. Publish tested device, operating system and display limits alongside the download.

The source beta and a manual macOS build workflow are now available. Distribution still requires a native build, testing on physical devices, signing and notarisation.

## Support

Write to [geo@inflite.ai](mailto:geo@inflite.ai) or use the [contact form](https://georgefarrowgreen.com/contact/). In the Mac app, choose Astra → Contact support, or Settings → Contact support. Save diagnostics first if you want to attach the local log. A crash is filed with InFlite and can be looked up on the [status page](https://status.inflite.ai/). The fuller log stays on the Mac until you attach it. 12.0.1 is the first release with `"beta": false` in `.tools/astra-mac/release.json`. 12.0.2 keeps that and adds virtual gears from a Zwift Click, Play or Ride controller; 12.9.1 brings the new home and ride screens, with the gear number beside the watts. The GitHub release is not a prerelease. The app is still ad hoc signed, so the Fitness download keeps the warning that Apple has not verified it. Signing and notarisation are still separate.

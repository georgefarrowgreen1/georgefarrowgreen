# Astra for Mac · 6.1.0 beta

This developer kit targets Apple silicon and macOS 14 or later. It contains a SwiftUI host and a bundled version of the Astra 3D cycling engine. A Mac with Xcode is required to compile a disk image. The beta uses ad hoc signing only and has no Apple notarisation. Real trainer and sensor compatibility still needs testing.

## Build

1. Install Xcode 15.3 or newer and select its command-line tools. The unsigned build uses the macOS SDK and has no updater dependency.
2. From the extracted source kit, run `./build.sh`. The kit includes the prebuilt engine in `World/`.
3. For a repository build, use Node 24 and run `npm ci --prefix .tools/tests` from the root, then `.tools/astra-mac/build.sh`. In the absence of a local World directory, the script compiles the engine from the shared Fitness sources.
4. The output is `dist/Astra-6.1.0-arm64.dmg` inside the kit or the repository’s `.tools/astra-mac` directory. An unconfigured build uses an ad hoc signature for local development. The manual **Astra Mac beta** workflow can build the same artifact on a macOS runner.

## First ride

Sign in with InFlite in the app. The first-party sign-in window uses the Fitness site and its existing account session. The bundled game uses a separate WebKit view. Its host forwards only the permitted ride operations. To leave sign-in use Shift–Command–W.

Choose **Ride**, set your weight and height, select a course and pair sensors. Choose a smart trainer explicitly to control resistance. ANT+ requires a separate Bluetooth bridge. The macOS window supports full screen. Use **Ride → Ride on …** for an external monitor or Command–Period to pause and release the trainer.

The ride engine uses WebGL 2 through WKWebView. **World & display → Generate in Metal** uses a native Metal compute kernel to generate an optional 2K surface atlas. **Open 2K surface pack** loads a 2048 × 2048 RGBA8 file with the .astraworld extension. In a checkout, `node .tools/astra-mac/surfaces.mjs Astra-Ultra.astraworld` creates one. Frame settings are targets, subject to the hardware and display.

### Companion

Turn on **Companion** in the online ride setup. On the phone, open **Fitness → Settings → Astra → Open Companion** with the same InFlite account. The next turn, route profile, speed and sensor readings appear once the ride starts. Tap a road to change a free ride at the next junction. Lap, pause and reactions return to the Mac. Private route previews use relative offsets. The Mac keeps Bluetooth and FTMS control.

### Sensors and racing

Choose **Remember and reconnect sensors on this Mac** to reconnect by device identifier. Disable it to clear remembered devices. A controlled trainer loss pauses the ride and releases control. Pair again and explicitly select control before resuming. Trainers advertising FTMS spin-down and machine status can calibrate in setup. The trainer must confirm success.

**Grand Tour** runs five stages against six other virtual teams. Each stage counts after completing the full course and saving the ride. Team times use each team's two fastest riders. The individual time trial disables drafting. Jerseys, team colours, race rating, unlocked parts and lifetime totals are local to the signed-in rider on this device.

## Privacy and recovery

- After a successful sign-in, Keychain holds a seven-day offline grant for that account. Choose **Ride offline** to start a solo ride. Save exports a FIT file on the Mac. **Sync saved rides when I sign back in** also queues a copy for Fitness. Untick it before starting to keep the ride on the Mac. The queue retries when signed into the same account and retains conflicting files for export.
- On a shared Mac, use **Sign out** before handing over the Mac. This removes the grant and clears this app’s WebKit website data. Each account has a separate folder for local drafts, rider measurements, kit, remembered sensor identifiers, unsynced rides and passport in Application Support/Astra. Sign-out retains these files so the same rider can recover them.
- A ride saved online goes to the rider’s Fitness account. Event entries, live position, audio, broadcasting and shared ghost splits have separate controls. Live services require a connection and the corresponding InFlite server release. Direct voice is limited to consenting nearby mutual friends and can fail across networks that require a relay.
- The trainer controls use standard Core Bluetooth services and FTMS. Pairing and the operating system’s permission prompts require the real hardware. Use the trainer’s own stop control if the connection drops.

## Release build

Set `DEVELOPER_ID` to a Developer ID Application identity installed on the build Mac. Set `NOTARY_PROFILE` to a configured Apple notarytool Keychain profile when intentionally submitting the disk image for notarisation. The script signs nested frameworks, verifies the app, creates the image and staples the ticket after Apple accepts the submission.

For signed updates, allow Swift Package Manager to fetch Sparkle and configure `ASTRA_UPDATE_FEED` with an HTTPS appcast and `ASTRA_UPDATE_PUBLIC_KEY` with the corresponding EdDSA public key. Both values are required to activate update checking. Increment `ASTRA_BUILD` for each release and publish signed entries using Sparkle’s generate_appcast tooling. No live update service is configured in this kit.

## Mac validation before release

- Build and launch on a clean Apple silicon Mac. Verify online and offline launches, the seven-day expiry, account switching and a cancelled file export.
- Ride a full climb and descent on a base M1 and a newer Mac with a high-refresh external display. Measure frame pacing, memory, heat and input latency at each graphics setting.
- Check heart rate, power, cadence and trainer control with real devices. Test pairing cancellation, unplugging, sleep, wake, pause, quit and loss of control during an interval.
- Verify recovery under the original account, private online saves, FIT round trips, two riders, live revocation, camera changes, direct voice consent and a failed upload. Validate the Developer ID signature, Gatekeeper, notarisation and a signed update on a clean device.

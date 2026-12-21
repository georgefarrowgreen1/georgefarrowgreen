# Astra for Mac · 12.12.1

This kit targets Intel and Apple silicon Macs on macOS 14 or later. `"beta": false` in `release.json` is the stable label: the About window does not say beta, and the GitHub release is not a prerelease. That does not sign or notarise the app. Support is [geo@inflite.ai](mailto:geo@inflite.ai). The Universal 2 disk image includes native x86_64 and arm64 executables in one app. It contains a SwiftUI host and a bundled version of the Astra 3D cycling engine. A Mac with Xcode is required to compile a disk image. The build uses ad hoc signing only and has no Apple notarisation. Real trainer and sensor compatibility still needs testing.

## Build

1. Use Xcode 26.3 for native Liquid Glass on macOS 26. Select its command-line tools before building. Older toolchains from Xcode 15.3 use the translucent material fallback. The unsigned build uses the macOS SDK and has no updater dependency.
2. From the extracted source kit, run `./build.sh`. The kit includes the prebuilt engine in `World/`.
3. For a repository build, use Node 24 and run `npm ci --prefix .tools/tests` from the root, then `.tools/astra-mac/build.sh`. In the absence of a local World directory, the script compiles the engine from the shared Fitness sources.
4. The output is `dist/Astra-12.12.1-universal.dmg` inside the kit or the repository’s `.tools/astra-mac` directory. An unconfigured build uses an ad hoc signature for local development. The **Astra Mac** workflow builds the same artifact on a macOS runner and publishes it from `release/astra-mac-12.9.1` after the Intel launch passes.

## First ride

**Sign in with InFlite** works for all existing and new InFlite accounts. No licence key is required. The sign-in sheet closes on return and the Mac checks the account over HTTPS. Use Shift–Command–W to close the sheet.

If you use an Astra account, choose **Sign in to Astra** and enter your username and password. New riders without InFlite can choose **Create with a licence key**. Paste your invitation or key, check the key, then choose your username and password. Checking the key leaves it available until account creation succeeds.

**Sign in with phone** shows a QR code for three minutes. Scan it on your phone, sign in to Astra with your password or passkey, then enter the six digits from your Mac. Check your Astra username before confirming on the Mac. This sign-in lasts for the current session.

**Remember me on this Mac** is optional for password sign-in and new accounts. It saves a rotating device credential in this Mac’s Keychain for up to 30 days. Use this only with a private macOS login. Anyone using that login can select a remembered rider. **Switch rider** leaves the saved sign-in available. **Sign out** removes it. You can also forget a rider on the welcome screen. **Account settings in browser** opens the Astra website to manage passkeys, sessions and passwords. Sign in there separately.

Save your recovery code in a password manager before continuing. Astra shows it once. **Copy code** puts it on the Mac clipboard and clears that copy after one minute if Astra is still open and the clipboard is unchanged. If you already have an Astra account, use your account menu → **Recovery code** and confirm your current password to generate or replace a code.

Use **Forgot password?** on the Astra sign-in screen to enter your username, recovery code and new password. A successful reset signs out other sessions and replaces the code. Save the new code before you continue.

Connect to the internet to sign in, open a session, start or resume. You can still save an interrupted ride as a FIT file locally.

Astra accounts have their own private **Garage → Cloud setup → Save to Astra** and **Load from Astra** controls. The Mac pairs with sensors and trainers as usual. **Save FIT on Mac** exports your ride locally. In **Devices**, turn on **Phone Companion** and open Companion at astra.inflite.ai on your phone with the same Astra account. Standalone Companion offers directions and readings. Fitness syncing, live friends, Clubhouse and broadcasts require an InFlite account.

Use **Guided setup** for your first ride. **Quick Ride** recalls your last setup. A recent solo ride may start when a paired power source reports fresh pedalling. Other rides wait for **Start ride**. **Ride options** opens favourite routes, the pre-ride check and route handoff from your phone. Handoff needs confirmation before loading a route. The speaker control on the welcome screen plays optional mountain wind. It starts muted and stops when you sign in.

The InFlite home screen opens seven sections. **Grand Crossing** opens your next stage. **Ride** opens the route and workout picker. **Explore** offers Earth routes and GPX files. **Race** opens Grand Tour. **Clubhouse** opens online events. **Garage** opens bike and rider settings. **Progress** shows your passport. An unfinished ride takes priority over shortcuts. The counters on the home screen show this rider’s saved Astra totals on this Mac.

Pair sensors under **Devices**, switch on **Phone Companion** if needed, then choose **Ride**. Click the route name to switch courses. Choose **Route options** to change direction or your start point. For a free ride, leave **Workout** set to **None** and click **Start ride**. Find saved rides and imports in **Routes & GPX**. Set your weight and height in **Garage → Rider setup**. Choose a smart trainer explicitly to control resistance. ANT+ requires a separate Bluetooth bridge. The macOS window supports full screen. Use **Ride → Move ride to** for an external monitor and **Show live ride data on** for a separate dashboard. The app follows changes to the attached displays and offers interface sizes from 85 to 125 percent. Command–Shift–F toggles full screen. Command–Period pauses and releases the trainer. The display stays awake while telemetry is arriving.

In **Ride → Change route**, choose **Volcano Circuit** for a 33.3 km loop with 199 m of ascent. **View island** zooms in on Monte Fiamma. Two bridges cross Lago Alba. Look for the lava falls on the island and follow the dashed line through the 1.4 km lava tunnel. Reduced motion keeps the lava still and turns off flying embers. In **Free ride**, choose **Monte Fiamma** at the Harbour or North quay approach. Update both the Mac and phone before using these turns or saving the circuit as a favourite.

The ride engine can render at adaptive resolution or target 1080p, 1440p, 4K, 5K, 6K or 8K, subject to the GPU’s buffer limits. Display refresh and GPU load affect the achievable rate. Use Adaptive on integrated Intel graphics.

Each connected display can have its own dashboard. Its next 800 m of terrain follows the selected exit, with a native Metal elevation strip and a SwiftUI fallback. **Adaptive** follows the active display up to 120 fps. After sustained misses it targets 60 fps and tries the higher rate again after 15 stable seconds.

**Ride → Show Metal 3D ride on** opens an optional second window on a Metal-capable Mac. This native SceneKit view follows you in third person with up to eleven nearby riders. It draws simplified terrain from the road and rider poses in the current ride. It runs alongside the main view, so it adds GPU load. Pause, stop or lose live readings and it clears automatically. Keep the main Astra window visible for ride controls and directions. Closing the Metal window leaves the main ride running. Closing the main Astra window during a ride asks first: **Save & close** saves the ride, releases the trainer and quits, as Quit does, and closes the ride data and Metal windows with it. **Keep riding** returns to the ride.

The ride engine uses WebGL 2 through WKWebView. **Display → Generate in Metal** uses a native Metal compute kernel to generate an optional 2K surface atlas. **Open 2K surface pack** loads a 2048 × 2048 RGBA8 file with the .astraworld extension. In a checkout, `node .tools/astra-mac/surfaces.mjs Astra-Ultra.astraworld` creates one. Frame settings are targets, subject to the hardware and display.

### Cloud setups in 10.1

Use **Garage → Cloud setup → Save to cloud** to save one private setup in InFlite. Your appearance, bike and components, bike weight, riding position, virtual tyre pressure and three kit slots travel together. Height, body weight, pairings, routes, team details and race settings stay separate.

Sign in on another device with the same account. Choose **Load from cloud** and confirm to replace that device’s setup and kit slots. If a different device has saved changes, check the latest copy before replacing it. Deleting the cloud copy keeps local kits. Offline, use **Save kit on device**.

Install the Universal 12.12.1 app for native phone sign-in, saved riders and ride options. Home has a sidebar with live devices and ⌘R to ride. One or two Zwift Click, Play or Ride controllers shift the virtual gear, and the current gear is shown beside the watts. World patches from 10.3.0 require native build 103001 or later.

### The Grand Crossing in 10.0

Open **Ride → Challenges & events → Explore** on the continent card and choose a region. Each has a shore road, a crossing, a high road, circuits, an interactive two-bay junction and longer traverses. Select **Load route**, **Load circuit** or **Load free ride**. Use **Preview ride in 3D** to inspect the grade and scenery from behind your cyclist. Drag the distance slider to sample the route. Done returns you to setup without recording or applying trainer load.

Use **Expedition** for the 850 km Grand Crossing or **High passes** for the 1,374 km tour. Each has 16 stages. Load a stage and start a ride as usual. Save a partial stage to resume from the furthest connected point you reached. Save a completed stage to open the next one. Returning over roads already covered adds to ride distance but does not advance the stage. A draft remains available on the original device until saved or discarded. The two tours have separate checkpoints. **Career** shows your local riding year, including days, distance, ascent, region stamps, routes and summits. Annual totals start with Astra 10.

In **Display**, choose both centre metrics. The native data screens retain their own preset layout. In **Garage**, set bike fit, gearing, tyre width and pressure. Equal equipment normalises racing performance. The **Riders** menu lets you join an open-road group and rotate off the front. In a race against virtual opponents, try a team time trial, points or mountain competition.

**Astra Earth** handles personal routes. Use **Ride part of this road** to select start and end distances, name the section and preview its elevation. Save up to eight roads on this Mac. Trimming makes a new local track without its GPS origin. A private route contributes totals but no geography to the public continent passport.

In a live broadcast, the replay control can revisit up to the last ten seconds. That buffer stays in memory, and clears on a roster change or exit. Recorded rides have replay chapters and slow motion. Export depends on the video formats supported on the device.

### Open roads in 8.2

In **Ride**, choose **Solo** or **Friends · live**. Open **Route options** and set **Road riders** to Quiet, Regular, Busy or Off. Regular is the default. InFlite riders can use the offline grant for solo rides. In Friends, use the same density to see the same public departures. Astra uses the server clock for virtual riders. Joining a virtual group is a personal choice and never adds a cyclist to the live friends list. Events, races, pace groups, time trials, adaptive partners and digital twins keep their own fields.

- Open **Riders** or press **R**. In Friends, expand **Virtual riders & clubs**. **Cyclists** lists individuals within 100 m travelling your way. **Ride together** pairs you with a cyclist. In Solo, that rider adjusts their pace and follows your turns when possible. In Friends, each virtual cyclist follows their own route so friends see them in the same place.
- Open **Clubs** to browse departures from Alba Café, Vela Tempo, Nova Academy, Summit CC and Dusk Chain. The groups range from four to thirty riders. **Show on map** locates a group. The coloured ring identifies its kit, the arrow shows its heading and labels estimate its speed and arrival at the next junction.
- Within 100 m of a group travelling your way, choose **Join group**. Match their pace and sit behind a wheel for shelter. Watch the **Group** marker when choosing a turn. Joining never sets your power, steering or route. You can leave at any time. A U-turn, a different exit or a gap of more than 125 m from the last wheel ends the pairing.
- In **Companion → Clubs**, choose **Best match** or a specific departure, then **Locate**. Estimates use current speeds and the road ahead. Only public group markers travel to your phone. Personal routes keep their relative trace. Group schedules require at least 320 m of road.
- Save the ride to remember encounters in this device’s Astra passport. The rider picker shows previous meetings and shared rides. Only the most recent 128 virtual cyclists are retained.

### Riding together in 8.0

Open **Devices → Pre-ride check** in ride setup. Pedal for a few seconds to check the trainer feed. The check reads existing sensor data without setting resistance. It times a small graphics workload and checks the Companion service. The phone receives data once sharing is enabled and the ride starts.

For a ride with friends, open **Race controls** and choose **Auto · Best draft** or a friend ahead. **Hold a wheel** steers for shelter while you supply the power. Auto picks once and stays with that rider. A data gap suspends steering. Steering can resume when the same rider returns on your road. Brake, steer manually or use **Release wheel** to take over.

Signal a turn, hazard or slowdown from the ride or Companion. On phones that support vibration, open Companion’s display settings to enable **Vibrate when a gap opens**. Turn alerts take priority. In a friends ride outside an event, two mutual friends can turn on voice on supported devices. Audio uses a direct connection, so some networks can prevent a call. It follows up to four nearby friends and fades with distance.

When the main 3D view falls behind, it reduces detail in reflections, distant scenery, shadows and distant riders. It restores detail gradually once timing settles. In a simulated race, watch the riders nearby for attacks, chases, lead-outs and changes of pace before a climb.

### Pausing and finishing

Pause to see the current lap, speed trace and route. **Keep for later** saves the ride on this device. Reopen Astra with the same account and reconnect your sensors before resuming.

Choose **Finish** to review the ride, edit its name and replay highlights. Power and heart rate averages appear when recorded. **Download ride card** saves an image without your route or location. **Download FIT** exports the activity. Both leave the ride open for saving.

**Ride analysis** shows available group positions, draft time, estimated mechanical work saved at your speed and up to three sustained attacks. Select an attack to replay it. Simulated efforts are labelled. Expand **Connections** for available group and trainer timing. These summaries stay in the local unfinished ride and are excluded from uploads and FIT files.

### Regional rides

Choose **Seven regions** for the 179.7 km circuit or start on one of the seven regional routes. In Free ride, use the number keys 1–4 to take a road in the order shown. The same choices appear on Companion.

### Companion

Turn on **Devices → Share directions and live readings** in the online ride setup. On the phone, open **Fitness → Settings → Astra → Open Companion** with the same InFlite account. The next turn, route profile, speed and sensor readings appear once the ride starts. Tap a road to change a free ride at the next junction. Lap, pause and reactions return to the Mac. Private route previews use relative offsets. The Mac keeps Bluetooth and FTMS control. To use the phone as a shifter, enable virtual gears and Terrain on a controllable trainer and opt into **Allow Companion to shift virtual gears** for this ride. The phone can request one step at a time while the trainer is reporting. A workout, manual gear change, pause or stale command prevents the pending change.

### Ride audio

Adjust **Ride volume** in **Display** or during a ride. Press **S** or use the speaker button to mute and restore your previous volume. Wind, tyres, drivetrain, freehub, brakes and nearby riders respond to the ride. The route adds birds, surf, waterfalls, traffic, crowds, tunnel echoes and thunder. These sounds are generated on your device and need no microphone access.

### Intervals

Choose a workout or **Custom intervals** before starting your ride. The ride view, a separate ride data display and Companion show the current target, countdown and next effort. The ride view and Companion also show a cadence range when the workout includes one. Set your functional threshold power (FTP) to see watts. Otherwise the target appears as a percentage of FTP. ERG mode requires FTP and uses the trainer’s supported power range and increments.

Adjust **Intensity** on the Mac. The phone follows the recorder clock and waits for the Mac to confirm a new interval. Changing screens or closing Companion leaves the workout running. The interval message contains only the current step and one preview. It excludes workout names, notes and the FTP setting. A regular free ride leaves the interval panel hidden.

### Sensors and racing

During a ride, Astra retries a dropped sensor after 0.2 seconds, then waits up to five seconds between attempts. The power panel shows when Astra is reconnecting and when it is waiting for fresh data. Choose **Stop retrying** in Devices to cancel recovery. A lost controlled trainer pauses the ride. Review resistance before resuming. Use **Forget** to end retries. Choose **Remember and reconnect sensors on this Mac** to reconnect by device identifier. Disable it to clear remembered devices. Astra recognises a trainer’s built-in power automatically, including power sent through a separate Cycling Power Service on the same device. Choose **Change** to use a separate power meter. Its fresh readings take priority.

If a controlled trainer reports a stop, reset or loss of control over Bluetooth, Astra pauses the ride and switches to **Ride only**. Connected sensors can keep reporting readings. Check the trainer, then use **Trainer control on resume** to choose a mode or leave it on **Ride only**. Press **Resume** when ready. If the trainer disconnected, wait for fresh readings or pair it again first. Some trainers do not report physical stops.

If the recorder stops responding for eight seconds during control, the native app requests a stop and disconnects. This cannot guarantee a physical stop if the Mac or Bluetooth radio fails. Trainers advertising FTMS spin-down and machine status can calibrate in setup. The trainer must confirm success.

**Grand Tour** runs five stages against six other virtual teams. Each stage counts after completing the full course and saving the ride. Team times use each team's two fastest riders. The individual time trial disables drafting. Jerseys, team colours, race rating, unlocked parts and lifetime totals are local to the signed-in rider on this device.

### Trainer feel and steering

In **Devices → Trainer control**, choose **Follow terrain** on a trainer that supports FTMS bike simulation. Pair any compatible physical gradient accessory with its trainer using the manufacturer's app first. Astra sends the trainer a gradual incline from −8% to +10%. The trainer decides whether to relay it to an accessory. **Gradient strength** scales the road incline independently of the virtual speed calculation.

* **Virtual gears** adds 12 steps of resistance through the trainer's simulation mode. Gear 6 is neutral, and the ride shows the current gear. Use the on-screen controls, − and +, a gamepad, or a Zwift Click, Play or Ride controller. The controller only sends the step. Leave the chain on the Cog, or in any comfortable physical gear. Measured cadence always wins over animation estimates.
* **Road surface resistance** gradually increases rolling resistance on timber, gravel and cobbles. It uses standard FTMS simulation parameters. The feel depends on the trainer's firmware.
* For **Gamepad steering**, connect a standard controller in system settings, open **Devices → Ride accessories** and enable steering. Press a button and release all controls after the ride starts. The left stick changes riding line, the D-pad selects junction exits and the shoulder buttons shift when virtual gears are on.

Structured intervals retain their own ERG or resistance targets. Release trainer control immediately if the resistance feels wrong.

### Optional Mac fan bridge

Use a dedicated Home Assistant fan that supports percentage control. The [adapter](automation/fan.py) runs locally with Python 3. It requires your own Home Assistant server and an access token permitted to control the fan. Run it from the developer kit, substituting your server and fan entity.

```sh
python3 automation/fan.py https://ha.example.org fan.trainer
```

Enter the token at the hidden prompt. The adapter accepts HTTPS or HTTP on a loopback address. Keep the adapter running, pair a power source, then select **Devices → Ride accessories → Fan bridge** for the ride. Recorded power near FTP requests 80% fan speed. When FTP is unknown, Astra uses 250 W as the reference.

The app writes only a 20–100% request to `~/Library/Application Support/Astra/Accessories/fan.json`, in five-point increments. Other local integrations can use the same file. The adapter sends a stop when active demand disappears or is five seconds old, and on Ctrl+C. An outage or terminated adapter can leave a fan running. Check the fan after each session and keep its manual control accessible.

## Privacy and recovery

- After an InFlite sign-in, Keychain holds a seven-day offline grant for that InFlite account. Choose **Ride offline** to start a solo ride. Save exports a FIT file on the Mac. **Sync saved rides when I sign back in** also queues a copy for Fitness. Untick it before starting to keep the ride on the Mac. The queue retries when signed into the same account and retains conflicting files for export.
- Standalone access tokens live only in native app memory. The optional device credential stays in Keychain until it expires or you remove it. Astra sign-in, private road and Garage backups, Companion and route handoff use a separate connection without InFlite cookies. The Mac keeps local drafts and kits separate for each account.
- InFlite sign-in has a WebKit data store of its own (a persistent `WKWebsiteDataStore(forIdentifier:)`), apart from the ride page's, so ride code never sits beside an InFlite cookie. The native client reads the account cookie from that store, which is why it persists: a rider stays signed in across launches. On the first launch of a build with the separate store, Astra moves the InFlite cookies out of the default store into it and then removes all of inflite.ai's data from the default store; the rider sees nothing and stays signed in. If the move can't be confirmed it is left until the next launch. Astra accounts keep their credential in Keychain and are not affected.
- On a shared Mac, use **Sign out** before handing over the Mac. Signing out of InFlite removes the grant and clears both WebKit stores: the sign-in store and the ride page's. Each account has a separate folder for local drafts, saved personal roads, rider measurements, kit, remembered sensor identifiers, unsynced rides and passport in Application Support/Astra. Sign-out retains these files so the same rider can recover them.
- A ride saved online goes to the rider’s Fitness account. Event entries, live position, audio, broadcasting and shared ghost splits have separate controls. Live services require a connection and the corresponding InFlite server release. Direct voice is limited to consenting nearby mutual friends and can fail across networks that require a relay.
- The trainer controls use standard Core Bluetooth services and FTMS. Pairing and the operating system’s permission prompts require the real hardware. Use the trainer’s own stop control if the connection drops.

## World patches

Build the 8.0.0 development app for visible hand signals on the Metal display. Older hosts show riders with hands on the bars. World patches update the shared ride engine only.

Enable **Download world updates in background** to check while the home screen is idle. Starting a ride cancels an unfinished check. Only verified patches are staged, and they take effect at relaunch. The default is manual.

While a ride runs, Astra holds off App Nap, timer coalescing and idle system sleep (not display sleep), and the ride view is never throttled or suspended when its window is hidden or covered (`WKPreferences.inactiveSchedulingPolicy = .none`, macOS 14). WebKit still pauses drawing for a view nobody can see. The hold ends when the ride ends, when Astra pauses it for sleep or quit, or on **Pause and release trainer**; the next ride reading takes it again.

Use **Ride updates** on the home screen or **Astra → Check for Ride Updates** while idle. The app displays release notes and the size of changed files before downloading. A patch takes effect when you quit and reopen Astra. InFlite offline riding continues with the last installed version. **Restore Bundled Ride Engine** selects the original version on the next launch, and stays chosen even if the ride view reloads on the patch before then. Patch folders the selection no longer names (a superseded, restored or failed patch, or one an older Mac build installed) are removed; the running one never is. A missing release channel means there is no published patch yet.

The native shell only accepts a complete manifest for bridge version 1 that is signed keylessly with [Sigstore](https://www.sigstore.dev/) by the **Astra World patch** workflow (`.github/workflows/astra-world.yml`) on `refs/heads/main` of this repository. There is no signing key and no secret to store or lose: the workflow's GitHub Actions OIDC token gets a ten-minute Fulcio certificate, cosign signs the manifest with it and records the signature in Rekor. A patch can replace the seven web resources in the World directory, including the bundled ride logic. Each file is checked against its signed SHA-256 hash and length. Unchanged files are reused. The install is staged under Application Support/Astra/World-v1 outside the application bundle. The previous engine is retained for the trial launch. A failed boot or an integrity failure restores a working version. Older builds are refused, including the same build after a rollback.

`world.json` is `{"payload": <manifest bytes, base64>, "bundle": <Sigstore bundle v0.3>}`. `Sources/Astra/Sigstore.swift` (Foundation and CryptoKit only) accepts it when, in this order:

1. the manifest's SHA-256 matches the bundle's digest and the certificate's ECDSA P-256 key signed its exact bytes;
2. the bundle has one Rekor v1 entry from a log in `SigstoreTrust.swift`; its signed entry timestamp verifies over the canonical `{body, integratedTime, logID, logIndex}`; its inclusion proof (RFC 9162) leads to the root hash of a checkpoint the same log signed; and its `hashedrekord` body names this digest, signature and certificate;
3. Rekor's integrated time lies within the certificate's validity and the log's, and is not in the future;
4. at that time the certificate chains to the embedded Fulcio intermediate and root (ECDSA P-384), within the authority's validity;
5. the certificate is for code signing, has no critical extension the app does not understand, and names exactly `https://github.com/georgefarrowgreen1/georgefarrowgreen/.github/workflows/astra-world.yml@refs/heads/main` (SAN URI), issuer `https://token.actions.githubusercontent.com` (Fulcio extensions 1.3.6.1.4.1.57264.1.1 and .1.8), repository `https://github.com/georgefarrowgreen1/georgefarrowgreen` (.1.12) and ref `refs/heads/main` (.1.14).

The check runs on every manifest that is downloaded and again at every launch for a staged patch. The certificate's validity is checked at Rekor's time, not the Mac's (the Mac's clock only refuses a log time in the future), so a patch stays valid after its certificate expires. Embedded certificate transparency timestamps (SCTs) are not checked; the Rekor entry is. Rekor v2 entries, which carry no signed entry timestamp, are refused, which is why the workflow asks cosign for Rekor v1.

**Trust material.** `Sources/Astra/SigstoreTrust.swift` holds the Fulcio intermediate and root and the Rekor v1 public key and log ID. It is generated from `sigstore/trusted_root.json`, an unmodified copy of Sigstore's public-good trusted root. To refresh it, for example when Sigstore announces a new Fulcio intermediate or Rekor shard key, run:

```sh
node .tools/astra-mac/trust.mjs --fetch   # downloads https://raw.githubusercontent.com/sigstore/root-signing/main/targets/trusted_root.json
node --test .tools/tests/unit/astra-mac-world-sigstore.test.mjs
```

and review the diff of both files. The root-signing repository is the TUF repository behind `tuf-repo-cdn.sigstore.dev`; compare the file there if in doubt. The unit test fails while the Swift file is stale (`node .tools/astra-mac/trust.mjs --check`). New trust material reaches riders only with the next Mac build, so ship one before Sigstore retires the keys it replaces.

**Publishing.** The workflow runs on every change to the ride on `main`: it bundles the World, numbers the patch above the current Mac build with `feed.mjs`, rides it once in a browser, writes the blobs and the unsigned `manifest.json` with `patch.mjs`, signs it with `cosign sign-blob` (pinned `sigstore/cosign-installer`), checks the bundle with `cosign verify-blob` and with `patch.mjs --seal`, which joins the manifest and the bundle into `world.json` and verifies it with `sigstore.mjs`, step for step the same as the app. It then uploads the content-addressed `.bin` files, then `manifest.json` and `manifest.json.sigstore.json`, and `world.json` last to the GitHub release tagged `astra-world-v1`. Only the job that does this has `id-token: write`. A patch cannot be signed by hand: to publish, merge the ride change to `main` or run the workflow there. Keep blobs available while older downloads are running. Anyone can check a published patch:

```sh
cosign verify-blob --bundle manifest.json.sigstore.json manifest.json \
  --certificate-identity https://github.com/georgefarrowgreen1/georgefarrowgreen/.github/workflows/astra-world.yml@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
node .tools/astra-mac/sigstore.mjs world.json
```

To prepare the files locally without signing: `node .tools/astra-mac/bundle.mjs /tmp/astra-world` then `node .tools/astra-mac/patch.mjs /tmp/astra-world /tmp/astra-feed 126201 12.8.2 "Release notes"`.

Standard Bluetooth services include cycling power, speed and cadence, heart rate, FTMS, battery and device details. The bridge can also discover standard running speed and cadence and environmental measurements for future decoders. Device availability, wireless signal and battery readings depend on the peripheral. A supported power meter offers zero offset. Only the selected device can receive the supported FTMS and power calibration commands. Proprietary protocols and changes to native code can require a new application build.

## Build numbers

`CFBundleVersion` comes from the version by one rule, in `numbers.mjs` (`node .tools/astra-mac/numbers.mjs 12.12.1` prints one; `--check` fails unless `release.json` and `Info.plist` carry it, and `build.sh` and the **Astra Mac check** workflow run it):

- Up to 12.9.1: major·10000 + feature·1000 + minor·100 (12.9.1 is 129100). Those builds are installed, so they keep their numbers, but the rule gives 12.10.1 and 13.0.1 the same 130100.
- After 12.9.1: major·1000000 + feature·10000 + minor·100 (12.9.2 is 12090200, 12.10.1 is 12100100, 13.0.1 is 13000100). Feature and minor run to 99 without a collision, and every number is above anything the old rule shipped, so installed apps take the new ones as newer.

A World patch is numbered host + 1 to host + 99 (`feed.mjs`); the next Mac version is at least 100 higher. Its `minimumHost` is worked out by `patch.mjs` from what the ride needs (`numbers.mjs`): the bridge-1 floor 103001, raised to the first Mac build of any native action it sends that is listed with a later build, and of the contract (`Contract.swift`, by SHA-256) it was built with. An app refuses a patch whose `minimumHost` is above its own build. A new native action or contract must be listed there with the build of the first Mac release that handles it; the unit test `astra-mac-numbers.test.mjs` fails until it is.

## Release build

Set `DEVELOPER_ID` to a Developer ID Application identity installed on the build Mac. Set `NOTARY_PROFILE` to a configured Apple notarytool Keychain profile when intentionally submitting the disk image for notarisation. The script signs nested frameworks, verifies the app, creates the image and staples the ticket after Apple accepts the submission.

For native app updates, allow Swift Package Manager to fetch Sparkle and configure `ASTRA_UPDATE_FEED` with an HTTPS appcast and `ASTRA_UPDATE_PUBLIC_KEY` with the corresponding EdDSA public key. Both values are required to activate update checking. `ASTRA_BUILD` overrides the build number for a local test only; publish signed entries using Sparkle’s generate_appcast tooling. No live update service is configured in this kit.

## Test interval guidance from the repository

Run these with the Playwright browsers installed. The first test connects a simulated ride and phone to a temporary database. The others exercise the built ride engine with a simulated native bridge, including offline recovery and a second display. Use native build 103001 or later for phone sign-in, saved riders and route handoff.

```sh
node --test .tools/astra-mac/Tests/Launch.test.mjs
ASTRA_COMPANION=1 ASTRA_INTERVALS=1 ALPINE_MINIFIED=1 node .tools/tests/fitness-alpine.mjs
node .tools/astra-mac/bundle.mjs /tmp/astra-world
ASTRA_INTERVALS=1 ALPINE_GPU=1 node .tools/tests/astra-mac.mjs /tmp/astra-world
LP_NUM_THREADS=4 WEBKIT=1 ASTRA_LAUNCH=1 ASTRA_INTERVALS=1 ALPINE_GPU=1 node .tools/tests/astra-mac.mjs /tmp/astra-world
```

### Native screens in the check log

The **Astra Mac check** workflow renders the native screens headlessly (the home in each sign-in state, account and settings popovers, Bluetooth notices, the sign-in bar, ride data and Metal windows, and the End ride and pairing sheets in light and dark). With `ASTRA_SHOTS=log` the client tests print each JPEG to the job log as base64. Save the raw log, then decode it:

```sh
gh run view <run id> --log > check.log
node .tools/astra-mac/shots.mjs check.log /tmp/astra-shots
```

The same JPEGs and PNGs are in the job's **Astra-home-check** artifact.

## Mac validation before release

- Build and launch on a clean Intel and Apple silicon Mac. Verify InFlite online and offline launches, the seven-day expiry, separate Astra sign-in and creation, account switching and a cancelled file export.
- Ride a full climb and descent on a base M1 and a newer Mac with a high-refresh external display. Measure frame pacing, memory, heat and input latency at each graphics setting.
- Open the Metal 3D view before and during a ride. Check bends, climbing out of the saddle, group positions and the road at junctions. Confirm that pausing, switching accounts and disconnecting the display clear the scene. Compare frame times and GPU load with the window closed.
- Check heart rate, power, cadence and trainer control with real devices. Test pairing cancellation, unplugging, sleep, wake, pause, quit and loss of control during an interval.
- Verify recovery under the original account, private online saves, FIT round trips, two riders, live revocation, camera changes, direct voice consent and a failed upload. Validate the Developer ID signature, Gatekeeper, notarisation and a signed update on a clean device.

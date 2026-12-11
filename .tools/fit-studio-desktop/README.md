# Precision Fit Studio for Windows

Install the x64 Windows build and open **Precision Fit Studio** from Start. The app uses the studio’s existing fit form, photo tools, and PDF report. Windows fits and web copies are saved under the signed-in Windows user's `%APPDATA%\Precision Fit Studio` profile. They can be opened offline.

Sign in with your Fit Studio name and password when you first open the app. The first sign-in requires a connection. An active remembered sign-in works offline for up to 30 days. Use **Fits → Manage this PC → Sign out** to lock the app on this PC. A blank fitting enters the library as soon as you add data to the form.

In **Fits**, find a rider by name, bike, or email and select a saved fit to see its last step, last save, and follow-up status. Choose **Resume fit** to pick it up. Filter to follow-ups, web copies, or Windows fits. **Manage this PC** opens sync, backups, startup, updates, and account controls.

**Bike measurements** highlights the active row and keeps the measurement headings visible on wide screens. Press Enter while editing to move down the same column. Open **Context** for staff notes and before-and-after photos alongside the form. **Staff fitting notes** are shared across every step of a fit. Older notes from individual steps appear together, and a follow-up starts with fresh notes. Rider reports, PDFs, and email omit staff notes.

## Automatic updates

Install version 1.2 or later once from **Fits → Download for Windows (x64)** in the signed-in web app. Fit Studio checks for updates while open or in the system tray and downloads them in the background. A ready update installs after the current fit saves when you quit. Choose **Restart to update** under **Manage this PC** or from the tray menu to install and reopen immediately.

## Share fits between Windows PCs

1. In version 1.4 or later, sign in on the always-on PC and choose **Fits → Manage this PC → Set up central PC**. The app enables startup at Windows sign-in and keeps the studio library on that PC.
2. Save the recovery key somewhere secure away from the central PC. On each other signed-in Windows PC, choose **Join studio** and paste the same key. Existing fits on each PC join the shared library.
3. Keep Fit Studio open or in the system tray. Each PC writes its own changes to disk and syncs them over the internet. When a connection drops, the pending fits remain on that PC and sync when it reconnects. **Saved on this PC**, **Synced to studio**, and **Backed up** show the three stages.

Fit Studio merges changes to different fields. If two staff change the same field, **Review studio fits → Conflicts** keeps both versions and lets you choose the one to use. Each published revision has an encrypted copy stored off-site. Use **Saved versions** or **Deleted fits** to recover an earlier fit.

If the central PC fails, sign in on another PC and use **Restore as central PC** with the recovery key. It will download the shared library, including photographs, saved PDFs, and staff notes. A UPS on the central PC and its network equipment can keep it available through short power cuts. Fits that were waiting to sync on an offline PC need that PC to come back online before they can be recovered from the shared library.

## Sync fit libraries with signed-in browsers

1. On the main Windows PC, open **Fits → Manage this PC → Connect web sync**.
2. In the browser, sign in to Fit Studio if prompted. Check that the pairing codes match, then choose **Connect Windows app**.
3. Back on that PC, choose **Make this the main PC** under **Web sync**. With Studio Sync connected, the main PC's web fits also appear on the other Windows PCs.
4. Open Fit Studio in each browser profile. Saved fits upload automatically and missing fits from the main PC appear in **Fits**, including fits created in Windows or uploaded from another browser. Sync resumes when the page reopens. The main PC can exchange fits while the app is in the system tray.

The browser shows **Saved in this browser**, **Waiting for main PC**, **Stored on main PC**, **Received from main PC**, and **Backup verified**. Backup verification requires a matching Studio Sync backup. Photos and saved PDFs travel with the fit. Download saved PDFs from **Report & send**. Edits to separate fields merge automatically. Use **Review sync changes** in the browser to choose between competing values. **Remove** on a shared fit hides the copy in that browser profile. Deleting a fit on the main PC stops it from appearing in fresh browsers.

Each transfer is encrypted for the receiving PC. The relay holds completed uploads while the PC is offline and clears their bytes after saving. To replace the main PC, restore Studio Sync, pair the replacement, and select it as the main PC. Open each browser again to send any changes that were still waiting. Changing the studio sign-in configuration requires pairing the app again.

## Work on a fit together

1. Update the designated main PC to Fit Studio 1.7.0 and leave the app running or in the system tray. Open a saved fit, or select it in **Fits**, then choose **Share fit**.
2. Invite a fitter by their studio sign-in name. **Can edit** can save values and review suggestions. **Can suggest** saves proposals for an editor to review. **Can view** gives read access. Share the fit link or have the fitter open **Fits → Shared with me** in their signed-in browser.
3. Each device can work on a different step. The live bar shows who is present and where changes are saved. Edits are checked against each field’s revision when they reach the main PC. Changes to different fields can merge. A competing change stays available under **Review change** alongside the current value.
4. Open **History** to name a checkpoint, restore that version, or restore values from an earlier change. A restore creates a new revision. Studio Sync backs up confirmed values, review decisions and history, including retained attachments. Pending edits stay on the device where they were written and sync when the main PC is available again.

Live editing runs on the main PC and in signed-in browsers. On another Windows PC, use **Open in browser** from a shared fit to edit it.

## Drive and backups

1. In the web app, open **Fits** and connect the studio’s Google Drive account.
2. In Google Drive for desktop, make **Pedal Revolution – Fits** available offline. In the Windows app, open **Fits → Manage this PC → Choose Drive folder** and select that folder.
3. The desktop app checks the folder every 30 seconds, including while it is in the system tray. Use the Drive folder’s **Sync now** control to check immediately.

To use a backup file, choose **Fits → Export backup** in the web app and **Import backup** in Windows. Drive imports can also copy existing report PDFs. Older Drive files with duplicate photo names are kept under **More photos**. Automatic web sync or a browser backup preserves the original photo-to-angle matching.

Fits synced via the main PC are labelled **Shared fit**. Older Drive and web archives are labelled **Web copy**. Editing an archive makes an editable Windows fit. **Delete copy** removes a local archive, and **Import backup** can restore it.

Close the window to leave the app running in the system tray. Click its tray icon to return. Use **Quit** from the tray to exit. Enable **Start at Windows sign-in** under **Manage this PC** if the app should start in the tray when you sign in.

## Build and test

Use Node.js 24 in this directory.

```sh
npm ci
npm test
npm run build:windows
```

The installer is generated in `dist/`. The app packages the maintained `fitting/` front end and its local assets from the repository root. The Windows installer is unsigned unless signed as part of release distribution.

**Publish the Fit Studio Windows installer** builds the setup on GitHub’s Windows runner. It verifies the installer’s SHA-512 in private storage before offering the release to the app and signed-in website. Bump the version in the desktop package and lockfile when shipping an update. The workflow packages and registers a separate download credential for each release.

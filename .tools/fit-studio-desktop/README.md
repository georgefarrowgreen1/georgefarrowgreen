# Precision Fit Studio for Windows

Install the x64 Windows build and open **Precision Fit Studio** from Start. The app uses the studio’s existing fit form, photo tools, and PDF report. Windows fits and web copies are saved under the signed-in Windows user's `%APPDATA%\Precision Fit Studio` profile. They can be opened offline.

## Bring fits over automatically

1. In the Windows app, open **Fits → Connect web sync**.
2. In the browser, sign in to Fit Studio if prompted. Check that the pairing codes match, then choose **Connect Windows app**.
3. Open Fit Studio in every browser profile where fits have been saved. Existing and new fits and their saved photos are sent automatically while the page is open. The Windows app receives them while it is open or in the system tray.

Each transfer is encrypted for the paired Windows app. The relay clears the queued copy after Windows saves it. Changing the studio sign-in configuration requires pairing the app again.

## Drive and backups

1. In the web app, open **Fits** and connect the studio’s Google Drive account.
2. In Google Drive for desktop, make **Pedal Revolution – Fits** available offline. In the Windows app, open **Fits → Choose Drive folder** and select that folder.
3. The desktop app checks the folder every 30 seconds, including while it is in the system tray. Use the Drive folder’s **Sync now** control to check immediately.

To use a backup file, choose **Fits → Export backup** in the web app and **Import backup** in Windows. Drive imports can also copy existing report PDFs. Older Drive files with duplicate photo names are kept under **More photos**. Automatic web sync or a browser backup preserves the original photo-to-angle matching.

Editing a web fit creates a Windows fit, while the web copy continues to receive updates. **Delete copy** removes the local web copy and stops automatic reimport of that fit. **Import backup** can restore it.

Close the window to leave the app running in the system tray. Click its tray icon to return. Use **Quit** from the tray to exit. Enable **Start at Windows sign-in** in Fits if the app should start in the tray when you sign in.

## Build and test

Use Node.js 24 in this directory.

```sh
npm ci
npm test
npm run build:windows
```

The installer is generated in `dist/`. The app packages the maintained `fitting/` front end and its local assets from the repository root. The Windows installer is unsigned unless signed as part of release distribution.

**Publish the Fit Studio Windows installer** builds the setup on GitHub’s Windows runner, verifies the private storage bucket, and reads the uploaded file back to verify its SHA-256. The current installer is offered under **Fits → Download for Windows (x64)** in the signed-in web app.

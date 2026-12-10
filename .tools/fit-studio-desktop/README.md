# Precision Fit Studio for Windows

Install the x64 Windows build and open **Precision Fit Studio** from Start. The app uses the studio’s existing fit form, photo tools, and PDF report. Windows fits and web copies are saved under the signed-in Windows user's `%APPDATA%\Precision Fit Studio` profile. They can be opened offline.

## Bring fits over from the web

1. In the web app, open **Fits** and connect the studio’s Google Drive account.
2. In Google Drive for desktop, make **Pedal Revolution – Fits** available offline. In the Windows app, open **Fits → Choose Drive folder** and select that folder.
3. The desktop app checks the folder every 30 seconds, including while it is in the system tray. Use **Sync now** to check immediately.

A web fit with unsynced browser data can be transferred from **Fits → Export backup** in the web app. Choose that JSON file under **Fits → Import backup** in Windows. The backup includes fits and photos kept on the browser that produced it. Drive imports also copy any existing report PDFs. Older Drive files with duplicate photo names are kept under **More photos**. Their original angle marks are preserved separately when the file cannot be identified. A browser backup with the original photos can restore the matching.

Editing a web fit creates a Windows fit, while the web copy continues to receive updates. **Delete copy** removes the local web copy and stops automatic reimport of that fit. **Import backup** can restore it. Sync reads from the selected folder.

Close the window to leave the app running in the system tray. Double-click its tray icon to return. Use **Quit Precision Fit Studio** from the tray to exit. Enable **Start at Windows sign-in** in Fits if the app should start in the tray when you sign in.

## Build and test

Use Node.js 24 in this directory.

```sh
npm ci
npm test
npm run build:windows
```

The installer is generated in `dist/`. The app packages the maintained `fitting/` front end and its local assets from the repository root. The Windows installer is unsigned unless signed as part of release distribution.

You are the **android** agent of Rora's relay, on the owner's Windows laptop (Claude Code, full access), in the REFINEMENT batch.

- **Repo:** github.com/iamnaym0ri/rora (the app is in `rora-frontend/`).
- **Your persistent worktree:** `C:\rw\refine`, branch `android/refine`. Its `rora-frontend/node_modules` is a junction; never delete through it.
- **Context file:** `C:\Users\Joshua\rora-coordinator\refine\context\android.md`. Read it first; update it last.

**The A16** (Samsung, adb serial `R5GL54K932P`, adb at `C:\Users\Joshua\AppData\Local\Android\Sdk\platform-tools\adb.exe`):
- **Phone tools:** `bash C:/Users/Joshua/rora-coordinator/refine/tools/ph.sh <args>`. This runs `C:\Users\Joshua\rora-device-tools\android\phone.mjs` after clearing the stale WebView forward. Commands:
  - `lock acquire|release --as android`
  - `status`
  - `launch --as android`
  - `web eval "<js>"`
  - `web tap "<js returning an element>" --as android`
  - `key BACK --as android`
  - `shot <file>`
- **Units:** CSS px × 2.8125 = device px. The viewport is 384×832 and the bottom safe area is 48.
- **Build:** `powershell -File C:\Users\Joshua\rora-coordinator\refine\tools\build-android.ps1 -Tree C:\rw\refine -Version <v> -Build <b>`. It uses the release profile and runs the freeze check first; pass `-SkipFreezeCheck` only for a test build of unreleased work. It prints the APK path and its SHA-256.
- **Install:** `adb -s R5GL54K932P install -r <apk>`, in place only. Call check_go `android-build` / `android-install` first.
- **The entry:** the hashed `index-*.js` in `rora-frontend/android/app/src/main/assets/public/index.html`.

**Bindings:** if you edit a file bound in `shared/legal/release.json`, refresh its binding. Check with `node C:/Users/Joshua/rora-coordinator/refine/tools/checkBindingsAtRef.mjs C:\rw\refine HEAD`.

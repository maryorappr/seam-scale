# Desktop development and packaging

Seam & Scale packages a portable executable for Windows x64 and disk images for Apple silicon and Intel Macs running macOS 13 Ventura or later. Electron reuses the pattern workspace with native file dialogs and application menus.

## Commands

```sh
npm ci
npm run dev
```

`dev` starts a private loopback Vite server and the Electron window, then stops the server when the app exits. It chooses an available port starting at 5174. Hot reload updates the renderer; restart after changes to Electron main/preload files.

```sh
npm run build
npm start
```

This uses bundled production assets, with no development server.

```sh
npm test
npm run lint
npm run test:desktop
npm run test:desktop:dev
npm run test:encrypted
npm run dist
```

`dist` builds a portable Windows x64 executable in `release/<version>/`. `pack` builds `release/<version>/win-unpacked/` for inspection. Versioned directories avoid overwriting an older app that is still running. Package downloads require network access on the build machine; the packaged app runs offline. The launcher clears inherited `ELECTRON_RUN_AS_NODE`, which otherwise makes Electron run as a Node process under some developer tools.

On macOS, `npm run dist:mac` builds `SeamAndScale-<version>-macOS-arm64.dmg` and `SeamAndScale-<version>-macOS-x64.dmg` in the same versioned release directory. These local builds use ad hoc signatures. See [the release workflow](RELEASING.md) for Developer ID signing and Apple notarization.

## File behavior

- Open accepts a PDF selected in the native dialog. Multipage files open a thumbnail/range selector; single-page files open directly. Only selected pages are imported. Physical-geometry restrictions apply to selected pages, so unsupported unselected instruction pages do not block the templates.
- Select independent templates or join selected pages in a grid before scaling. Grid columns, uniform edge trim, and source overlap are editable. Reopen Choose pages / assembly to change your selection.
- Save writes the tiled PDF to the native Save dialog's selected destination. Canceling either dialog preserves the current pattern.
- Ctrl+O opens a PDF. Ctrl+Shift+S exports the printable PDF.
- Files remain local. There is no upload service, telemetry, auto-updater, or project persistence yet.
- Encrypted PDFs that open without a password use a high-resolution raster fallback, retaining physical page dimensions. Large enlargements may look softer; ordinary PDFs keep their vector path. Opening-password PDFs produce a clear error and preserve the previous workspace.
- Close/reopen starts with the demo. This release saves printable output, not an editable project.
- Print the exported PDF at 100% / Actual Size. Direct printer control is not implemented.

## Security and testing

The renderer is sandboxed with context isolation and no Node integration. The preload exposes only two file operations and menu commands; the main process validates IPC origin and payloads. Native dialog selections own all filesystem destinations. External navigation/new windows and permission requests are blocked. The development server permits Vite's inline refresh preamble; packaged builds retain the stricter script policy.

The integration smoke test uses a real production renderer and native IPC/file handling. OS dialog responses are replaced with temporary fixture paths for unattended execution; this does not certify manual dialog interactions or printer behavior. `release/desktop-preview.png` is a generated renderer capture from the test and is ignored by Git.

When running Electron inside a tool sandbox, Windows AppContainer ACL restrictions may prevent the sandboxed Chromium child from loading the runtime. Run native integration/packaging checks using the normal user execution context. Do not disable Chromium's sandbox or alter global filesystem permissions as a workaround.

## Distribution limitations

The Windows executable is unsigned. Both platforms use Electron's default application icon. Get hosted binary downloads from [GitHub Releases](https://github.com/maryorappr/seam-scale/releases/latest).

The packaging toolchain currently reports moderate transitive dependency advisories in older glob/minimatch consumers. The high-severity tar dependency was updated using a tar 8 override. These are development/build dependencies; check `npm audit --omit=dev` separately for shipped production dependencies. Avoid `npm audit fix --force`, which currently proposes a builder downgrade. Revisit the override and transitive advisories when upgrading the packaging toolchain.

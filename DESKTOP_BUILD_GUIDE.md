# NuraDraw Desktop App Build Guide

NuraDraw is pre-configured for **Electron** desktop packaging (Windows `.exe`, macOS `.dmg`, Linux `.AppImage`) while staying 100% compatible with the web build.

## 1. Install Electron tools locally (one-time)
Run these on your computer (not required for the web app):

```bash
npm install
npm install --save-dev electron electron-builder
```

## 2. Test the desktop app locally
```bash
npm run build
npm run desktop:dev
```

## 3. Build installers
```bash
npm run desktop:build
```
Installers are generated in the `release/` folder:
- **Windows:** NSIS installer (`.exe`) and Portable build
- **macOS:** `.dmg`
- **Linux:** `.AppImage`

## 4. Lossless CorelDRAW (`.cdr`) Vector Import on Desktop
NuraDraw already includes a built-in pure-vector `.cdr` parser (`src/utils/cdrEngine.ts`). In desktop mode, `electron/main.cjs` automatically detects **Inkscape** or **LibreOffice (`soffice`)** if installed on the user's PC and converts `.cdr`/`.cmx` files directly into clean, editable SVG vectors (with exact page dimensions) before falling back to the built-in parser.

- Recommended: Install **Inkscape** (free, open-source) for highest-fidelity CorelDRAW vector import.
- All `.ndr`, `.svg`, `.pdf`, `.eps`, `.ai`, `.dxf`, `.dwg`, and `.doc` exports preserve vector paths, curves (`M/L/H/V/C/S/Q/T/A/Z`), and PowerClip clipping masks.

## 5. Offline Notes
- Collaboration WebSockets are skipped automatically in standalone `file://` desktop mode (no error spam). Set `NURADRAW_COLLAB_URL` or `VITE_COLLAB_WS_URL` if connecting to a live collaboration server.
- AI Vector Generation uses the user's personal Gemini API key saved in **Settings > AI & API Key**.

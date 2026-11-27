# ShareManager — SAN/NAS to SharePoint & OneDrive Studio

A clean Windows desktop GUI (Electron + React + TypeScript) built for Microsoft 365 and local systems administrators to reliably copy data from local drives, mapped network drives, or UNC SAN/NAS shares (`\\server\share`) into **SharePoint Document Libraries** or **User OneDrives**.

## Features

- **Microsoft Entra ID Admin Sign-In**:
  - Interactive Browser OAuth2 (PKCE) and Device Code Flow via `@azure/msal-node` with persistent token caching
- **Dual-Pane File Explorer & Previews**:
  - **Source (SAN/NAS/Local)**: Auto-discovers local & mapped network drives (`DisplayRoot`), supports direct UNC path entry (`\\NAS01\Share`), folder picker, multi-select, filtering, and inline previews (text, code, logs, CSV, images, metadata).
  - **Destination (SharePoint / OneDrive)**: Browse SharePoint Sites & Document Libraries or search M365 Users to open their OneDrive, create folders, preview cloud items, and jump directly to the **SharePoint / OneDrive Web View**.
- **Reliable Chunked Transfer Engine**:
  - Automatic Microsoft Graph resumable upload sessions (`createUploadSession`, 5 MiB chunks) for files >= 4 MB, with automatic retry & exponential backoff on transient `429`/`5xx` errors.
  - Real-time overall and per-file progress bars, transfer speed (MB/s), ETA, elapsed time, Pause/Resume/Cancel controls, conflict resolution (`Overwrite`, `Rename`, `Skip`), and CSV transfer report export.

## Running the App

```bash
npm install
npm start
```

For hot-reload development:

```bash
npm run dev
```

## Building the Windows `.msi` Installer & Auto-Updater

1. Update `"publish"` in [package.json](package.json) with your GitHub username and repository name (`owner` and `repo`).
2. Build the `.msi` installer:
   ```bash
   npm run dist:msi
   ```
   The installer is output to `release/`.
3. Publish the `.msi` and `latest.yml` from `release/` to a GitHub Release. Installed copies of ShareManager automatically check GitHub on boot and every hour while open.
4. `.gitignore` excludes all local config, DPAPI secrets (`*.bin`), and MSAL token caches so no credentials are ever pushed to GitHub.

## Connecting to Live Microsoft 365 (Entra ID Setup)

1. Open **Microsoft Entra Admin Center → App registrations → New registration** (choose **Accounts in this organizational directory only / Single tenant**).
2. Under **Authentication → Add Redirect URI → Mobile and desktop applications**, enter `http://localhost` (must be `http://`, not `https://`, with no port) and click **Save**.
3. Under **API permissions → Add a permission → Microsoft Graph → Delegated permissions**, add:
   - `User.Read`
   - `User.ReadBasic.All`
   - `Sites.ReadWrite.All`
   - `Files.ReadWrite.All`
4. **Optional (Recommended — Access ALL Users' OneDrives):**
   - Under **API permissions → Add a permission → Microsoft Graph → Application permissions**, add:
     - `User.Read.All`
     - `Sites.ReadWrite.All`
     - `Files.ReadWrite.All`
   - Under **Certificates & secrets → New client secret**, create a secret and copy its **Value** (not the Secret ID).
5. Click **Grant admin consent** so all permissions show green checkmarks *(Entra ID may also automatically add `openid`, `profile`, and `offline_access` Delegated scopes)*.
6. Click **Entra ID Setup** in ShareManager, paste your **Application (Client) ID**, **Directory (Tenant) ID**, and optional **Client Secret Value**, then click **Sign in via Browser**.

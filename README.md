<p align="center">
  <img src="build/icon.png" alt="ShareManager Logo" width="96" />
</p>

<h1 align="center">ShareManager</h1>

<p align="center">
  <strong>A modern Windows desktop GUI for Microsoft 365 &amp; local systems administrators to reliably migrate data between SAN/NAS shared drives and SharePoint / OneDrive.</strong>
</p>

<p align="center">
  <a href="https://github.com/jmeboypc/ShareManager/releases/latest">Download Latest .msi</a> •
  <a href="#-entra-id-setup-guide">Entra ID Setup</a> •
  <a href="#-how-to-use">Usage Guide</a> •
  <a href="LICENSE.txt">Terms &amp; Conditions</a>
</p>

---

<p align="center">
  <img src="docs/images/app-overview.png" alt="ShareManager Dual-Pane Studio" width="100%" />
</p>

---

## ✨ Key Features

- **Microsoft Entra ID Admin Sign-In:**
  - Interactive Browser (PKCE) & Device Code Flow via `@azure/msal-node`, with tokens and optional Client Secrets encrypted at rest via **Windows DPAPI** (`safeStorage`).
  - **Unified Dual-Token Access:** Sign in once as an Admin for SharePoint & your own OneDrive, and optionally add a Client Secret to unlock **all users' OneDrives** across your tenant simultaneously.
- **Dual-Pane File Explorer & Inline Previews:**
  - **Source (SAN / NAS / Local Drive):** Auto-discovers local & mapped network drives (`DisplayRoot`), supports direct UNC paths (`\\NAS01\Share`), native Windows folder picker, multi-select, and live filtering.
  - **Destination (Microsoft 365):** Browse all SharePoint Sites & Document Libraries or search across thousands of users to open their OneDrive, create folders, and jump straight to **Web View** in your default browser.
  - **Preview Inspector:** Click any local or cloud file to preview images, text, logs, CSVs, scripts, and metadata.
- **Built for 100 GB+ & High-Volume Migrations:**
  - **3-Worker Concurrent Pool** with deduplicated folder creation.
  - **10 MiB Resumable Chunked Uploads** (`createUploadSession`) with `HTTP 429`/`503` `Retry-After` backoff, automatic `401` token refresh, and 120s request timeouts.
  - Automatically skips system/Office lock junk files (`~$*`, `Thumbs.db`, `desktop.ini`, `.DS_Store`).
  - Real-time overall & per-file progress bars, 10-second rolling speed (MB/s), ETA, Pause/Resume/Cancel, conflict resolution (`Overwrite`, `Rename`, `Skip`), and CSV transfer report export.
- **Bidirectional Transfers:**
  - **Slide to Copy to Cloud** (SAN/NAS → SharePoint/OneDrive) and **Slide to Download** (SharePoint/OneDrive → Local/SAN/NAS).
- **Automatic GitHub Updates:**
  - Checks GitHub Releases on launch, every hour while open, and on demand via the **StatusMark** update pill.

---

## 📦 Installation

### Option 1: Windows `.msi` Installer (Recommended)
1. Download the latest `ShareManager x.y.z.msi` from [GitHub Releases](https://github.com/jmeboypc/ShareManager/releases/latest).
2. Run the `.msi` wizard, review and accept the **Terms & Conditions (EULA)**, and install.
3. Launch **ShareManager** from the Start Menu or Desktop shortcut.

### Option 2: Run from Source (Developers)
```bash
git clone https://github.com/jmeboypc/ShareManager.git
cd ShareManager
npm install
npm start
```

To build the Windows `.msi` installer:
```bash
npm run dist:msi
```
The `.msi` will be output to `release/`.

---

## 🔐 Entra ID Setup Guide

ShareManager requires a **Microsoft Entra ID (Azure AD) App Registration** in your tenant:

1. **Create App Registration:**
   - Open **Microsoft Entra Admin Center → App registrations → New registration**.
   - Name it `ShareManager` and choose **Accounts in this organizational directory only (Single tenant)**.
2. **Configure Redirect URI:**
   - Go to **Authentication → Add Redirect URI → Mobile and desktop applications**.
   - Enter `http://localhost` *(must be `http://`, not `https://`, with no port)* and click **Save**.
3. **Add Delegated Permissions (SharePoint & Your OneDrive):**
   - Go to **API permissions → Add a permission → Microsoft Graph → Delegated permissions** and add:
     - `User.Read`
     - `User.ReadBasic.All`
     - `Sites.ReadWrite.All`
     - `Files.ReadWrite.All`
4. **Optional (Recommended — Access ALL Users' OneDrives):**
   - Under **API permissions → Add a permission → Microsoft Graph → Application permissions**, add:
     - `User.Read.All`
     - `Sites.ReadWrite.All`
     - `Files.ReadWrite.All`
   - Go to **Certificates & secrets → New client secret**, create a secret, and copy its **Value** *(not the Secret ID)*.
5. **Grant Admin Consent:**
   - On the **API permissions** page, click **✓ Grant admin consent** so all permissions show green checkmarks *(Entra ID may also add `openid`, `profile`, and `offline_access` automatically)*.
6. **Connect in ShareManager:**
   - Open **ShareManager → Entra ID Setup**, paste your **Application (Client) ID**, **Directory (Tenant) ID**, and optional **Client Secret Value**, then click **Sign in via Browser**.

---

## 🚀 How to Use

1. **Select Source Data (Left Pane):**
   - Click any local/mapped drive pill (`C:`, `Z:`, etc.), click **Browse…**, or type a UNC path like `\\NAS01\DepartmentShares` into the address bar.
   - Check the files and/or folders you want to migrate.
2. **Select Destination (Right Pane):**
   - Choose **SharePoint** (select a Site & Document Library) or **User OneDrive** (filter or select any user).
   - Double-click folders to navigate, or click **New Folder** to create a target directory.
   - Click **Web View** at any time to open the destination in your default browser.
3. **Preview & Verify:**
   - Single-click any local or cloud file to inspect its contents and metadata in the **File Preview** panel.
4. **Transfer:**
   - Choose your conflict rule (**Overwrite**, **Keep both (Rename)**, or **Skip existing**).
   - Drag **Slide to Copy to Cloud →** (or select cloud items and drag **Slide to Download →** to pull files down to your open local folder).
   - Monitor live speed, ETA, and per-file progress, or export a **CSV** report when finished.

---

<p align="center">
  made with ❤️ by <a href="https://jruss.co.uk">jruss.co.uk</a>
</p>

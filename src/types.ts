export interface DriveInfo {
  name: string;
  path: string;
  label: string;
  type: 'local' | 'network';
  uncTarget: string | null;
}

export interface QuickAccessItem {
  name: string;
  path: string;
}

export interface LocalEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: string | null;
  extension: string;
  inaccessible?: boolean;
}

export interface LocalDirListing {
  currentPath: string;
  parentPath: string | null;
  entries: LocalEntry[];
}

export interface CloudSite {
  id: string;
  displayName: string;
  name: string;
  webUrl: string;
  description: string;
}

export interface CloudDrive {
  id: string;
  name: string;
  driveType: string;
  webUrl: string;
}

export interface CloudUser {
  id: string;
  displayName: string;
  userPrincipalName: string;
  mail: string;
  jobTitle?: string;
}

export interface CloudEntry {
  id: string;
  name: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: string | null;
  webUrl: string;
  extension: string;
}

export interface CloudDirListing {
  driveId: string;
  currentItem: {
    id: string;
    name: string;
    webUrl: string;
    parentId: string | null;
  };
  entries: CloudEntry[];
}

export interface FilePreviewData {
  source: 'local' | 'cloud';
  name: string;
  path?: string;
  webUrl?: string;
  size: number;
  modifiedAt: string | null;
  createdAt?: string | null;
  extension: string;
  isDirectory: boolean;
  kind: 'folder' | 'image' | 'text' | 'binary';
  dataUrl?: string;
  content?: string;
  truncated?: boolean;
  message?: string;
}

export interface AuthState {
  clientId: string;
  tenantId: string;
  hasClientSecret: boolean;
  signedIn: boolean;
  account: {
    name: string;
    username: string;
    tenantId: string;
  } | null;
}

export interface DeviceCodePrompt {
  userCode: string;
  verificationUri: string;
  message: string;
  expiresIn: number;
}

export interface TransferFileStatus {
  id: string;
  name: string;
  relativePath: string;
  size: number;
  transferredBytes: number;
  percent: number;
  status: 'queued' | 'uploading' | 'completed' | 'failed' | 'skipped' | 'cancelled';
  error: string | null;
  retries: number;
}

export interface TransferSnapshot {
  jobId: string;
  status: 'running' | 'paused' | 'cancelling' | 'cancelled' | 'completed' | 'completed_with_errors';
  destinationLabel: string;
  totalFiles: number;
  completedFiles: number;
  failedFiles: number;
  skippedFiles: number;
  totalBytes: number;
  transferredBytes: number;
  overallPercent: number;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  elapsedSeconds: number;
  warnings: string[];
  files: TransferFileStatus[];
}

export interface UpdaterStatus {
  version?: string;
  latestVersion?: string;
  percent?: number;
  state: 'dev' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error';
  message: string;
}

declare global {
  interface Window {
    shareManager: {
      getAppVersion: () => Promise<string>;
      getLicenseText: () => Promise<string>;
      checkForUpdates: () => Promise<void>;
      installUpdate: () => Promise<void>;
      onUpdaterStatus: (cb: (status: UpdaterStatus) => void) => () => void;

      getDrives: () => Promise<{ drives: DriveInfo[]; quickAccess: QuickAccessItem[] }>;
      listDir: (dirPath: string) => Promise<LocalDirListing>;
      previewLocalFile: (filePath: string) => Promise<Omit<FilePreviewData, 'source'>>;
      pickFolder: () => Promise<string | null>;
      openInExplorer: (targetPath: string) => Promise<void>;

      getAuthState: () => Promise<AuthState>;
      saveAuthConfig: (config: {
        clientId?: string;
        tenantId?: string;
        clientSecret?: string;
      }) => Promise<AuthState>;
      signInInteractive: () => Promise<AuthState>;
      signInDeviceCode: () => Promise<AuthState>;
      clearClientSecret: () => Promise<AuthState>;
      signOut: () => Promise<AuthState>;
      onDeviceCodePrompt: (cb: (prompt: DeviceCodePrompt) => void) => () => void;

      listSharePointSites: (search?: string) => Promise<CloudSite[]>;
      listSiteDrives: (siteId: string) => Promise<CloudDrive[]>;
      listUsers: (search?: string) => Promise<CloudUser[]>;
      getUserDrive: (userId: string) => Promise<CloudDrive>;
      listDriveChildren: (driveId: string, itemId?: string) => Promise<CloudDirListing>;
      createCloudFolder: (driveId: string, parentId: string, name: string) => Promise<unknown>;
      previewCloudFile: (driveId: string, itemId: string) => Promise<Omit<FilePreviewData, 'source'>>;
      openExternalUrl: (url: string) => Promise<void>;

      startTransfer: (job: {
        sourcePaths: string[];
        driveId: string;
        destinationParentId: string;
        destinationLabel: string;
        conflictBehavior: 'replace' | 'rename' | 'skip';
      }) => Promise<TransferSnapshot>;
      startDownload: (job: {
        driveId: string;
        items: Array<{ id: string; name: string; isDirectory: boolean; size: number }>;
        destinationLocalPath: string;
        destinationLabel: string;
        conflictBehavior: 'replace' | 'rename' | 'skip';
      }) => Promise<TransferSnapshot>;
      pauseTransfer: () => Promise<TransferSnapshot | null>;
      resumeTransfer: () => Promise<TransferSnapshot | null>;
      cancelTransfer: () => Promise<TransferSnapshot | null>;
      exportTransferLog: (records: TransferFileStatus[]) => Promise<string | null>;
      onTransferProgress: (cb: (snapshot: TransferSnapshot) => void) => () => void;
    };
  }
}

const path = require('path');
const builder = require('electron-builder');

const rootDir = path.resolve(__dirname, '..');

builder
  .build({
    targets: builder.Platform.WINDOWS.createTarget(['msi'], builder.Arch.x64),
    config: {
      msi: {
        oneClick: false,
        perMachine: false,
        createDesktopShortcut: true,
        createStartMenuShortcut: true,
        shortcutName: 'ShareManager',
        warningsAsErrors: false,
        additionalLightArgs: [
          `-dWixUILicenseRtf=${path.join(rootDir, 'build', 'license.rtf')}`,
          `-dWixUIBannerBmp=${path.join(rootDir, 'build', 'installerBanner.bmp')}`,
          `-dWixUIDialogBmp=${path.join(rootDir, 'build', 'installerDialog.bmp')}`,
        ],
      },
    },
  })
  .then((result) => {
    console.log('MSI build complete:', result);
  })
  .catch((err) => {
    console.error('MSI build failed:', err);
    process.exit(1);
  });

# Obsidian Notes

Chrome extension to browse, search, and read Markdown notes from an Obsidian vault in Chrome's built-in side panel. The vault is opened with read-only access.

## Install in Chrome

1. Unzip `obsidian-side-panel.zip` to a folder that you will keep in place.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select the unzipped `obsidian-side-panel` folder.
5. Click the extension's toolbar button. The panel opens on the right.
6. Choose **Choose vault folder** and select your Obsidian vault folder. Chrome asks you to grant read/write access to that folder.

The extension stores the selected folder handle in the browser profile. If Chrome asks again later, click the folder button in the panel and reselect the vault.

## Use

- Search note names and folder paths.
- Select a note to open it in a full-panel reading view.
- Use the back arrow or press Escape to return to the note list.
- Use the sun/moon button to switch between light and dark themes. Your choice is remembered.

The extension has no network access and sends no note content anywhere. Folder access is limited to the vault you select. Chrome extensions are not signed by the Chrome Web Store in this package; loading it unpacked requires Developer mode.

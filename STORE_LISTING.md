# Chrome Web Store listing draft

## Name

Obsidian Notes

## Short description

Browse and edit Markdown notes with shared or per-tab views in Chrome's side panel.

## Detailed description

Keep your Obsidian vault close while you browse. Obsidian Notes opens in Chrome's side panel and lets you choose a vault folder, browse it one folder at a time, and read or edit notes without leaving the current tab. Set the panel to share the same folder and note across all tabs, or keep a separate view for each tab.

Features:

- Browse vault folders with a breadcrumb path to move between levels.
- Share the current folder and note across all tabs or keep a separate panel view for each tab.
- Read notes with Markdown formatting, including headings, lists, emphasis, and code.
- Use the edit button to change Markdown, then click **Done** to save.
- Open Markdown and web links, or copy each link from the icon beside it.
- Resume at the last folder and note when you reopen the side panel.
- Switch between light and dark themes.
- Keep note content on your device. The extension does not send notes to a server.

The extension accesses only the folder you select. It writes changes only when you edit and save a note, and it does not send note contents to a server. This is an independent community project and is not affiliated with or endorsed by Obsidian.

## Single purpose

Browse, read, and edit Markdown files from a user-selected Obsidian vault folder in Chrome's side panel.

## Permission justification

- `sidePanel`: displays the vault browser and note reader in Chrome's side panel.
- `clipboardWrite`: copies a link address only when the user clicks its copy button; the extension does not read clipboard contents.
- Folder access: the user selects a folder with Chrome's folder picker; write access is needed to edit Markdown files in that selected folder.

The extension does not request host permissions and does not communicate with a server.

## Privacy policy URL

https://github.com/fadelmvi/obsidian-side-panel-chrome-extention/blob/main/PRIVACY.md

## Store assets still needed

- At least one Chrome Web Store screenshot showing the extension in use.
- The developer account's public developer name and contact details in the Chrome Web Store dashboard.

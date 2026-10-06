# Chrome Web Store listing draft

## Name

Obsidian Notes

## Short description

Browse and read Markdown notes from your Obsidian vault in Chrome's side panel.

## Detailed description

Keep your Obsidian vault close while you browse. Obsidian Notes opens in Chrome's side panel and lets you choose a vault folder, browse it one folder at a time, and read notes without leaving the current tab.

Features:

- Browse vault folders with a breadcrumb path to move between levels.
- Read notes with Markdown formatting, including headings, lists, emphasis, and code.
- Open Markdown and web links, or copy each link from the icon beside it.
- Resume at the last folder and note when you reopen the side panel.
- Switch between light and dark themes.
- Keep note content on your device. The extension does not send notes to a server.

The extension requests read access only to the folder you select. It does not modify note files. This is an independent community project and is not affiliated with or endorsed by Obsidian.

## Single purpose

Browse and read Markdown files from a user-selected Obsidian vault folder in Chrome's side panel.

## Permission justification

- `sidePanel`: displays the vault browser and note reader in Chrome's side panel.
- `clipboardWrite`: copies a link address only when the user clicks its copy button; the extension does not read clipboard contents.
- Folder access: the user selects a folder with Chrome's folder picker; the extension requests read-only access to that selected folder.

The extension does not request host permissions and does not communicate with a server.

## Privacy policy URL

https://github.com/fadelmvi/obsidian-side-panel-chrome-extention/blob/main/PRIVACY.md

## Store assets still needed

- At least one Chrome Web Store screenshot showing the extension in use.
- The developer account's public developer name and contact details in the Chrome Web Store dashboard.

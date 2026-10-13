# Obsidian Notes

An independent Chrome extension for browsing, reading, and editing Markdown notes from an Obsidian vault in Chrome's built-in side panel. Markdown formatting and links are rendered in the reader, and each link can be opened or copied individually. It is not affiliated with or endorsed by Obsidian.

## Install in Chrome

For the public release, install it from its Chrome Web Store listing. For local development, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select this project folder.

Click the extension's toolbar button, then choose **Choose vault folder** and select your Obsidian vault folder. Chrome asks for access to the folder you select. Editing a note requires write access.

The extension stores the selected folder handle in the browser profile. Closing and reopening the side panel keeps the vault, folder, and currently open note. If Chrome asks for folder access again, click **Reconnect to vault**; you only need to choose the folder again if you want to switch vaults or access cannot be restored. Use the breadcrumb path to move between folders. The trash button forgets the saved vault and clears the panel without changing your Obsidian files.

## Use

- Open folders one level at a time, then select a note to read it. The breadcrumb path returns to any parent folder.
- Use the **Panel** selector beside the breadcrumb to share the same folder and note across all tabs or keep a separate view for each tab.
- Click the pencil icon in the note header to edit its Markdown, then click **Done** to save.
- Use the back arrow or press Escape to save and close the note. The footer shows the save status.
- Use the copy icon beside a link to copy that URL or email address. Markdown links and web URLs in the rendered note can be opened.
- Use the sun/moon button to switch between light and dark themes. Your choice is remembered.

The extension does not send note content to a server. Clicking a web link opens it in a browser tab. Folder access is limited to the vault you select. See [Privacy Policy](PRIVACY.md).

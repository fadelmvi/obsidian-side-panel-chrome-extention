const DB_NAME = "obsidian-side-panel";
const STORE_NAME = "settings";
const HANDLE_KEY = "vaultHandle";
const VIEW_STATE_KEY = "obsidian-view-state";
const VIEW_MODE_KEY = "obsidian-panel-state-mode";
const TAB_VIEW_STATE_PREFIX = VIEW_STATE_KEY + ":tab:";

const $ = (id) => document.getElementById(id);
const setup = $("setup");
const workspace = $("workspace");
const vaultLabel = $("vaultLabel");
const noteList = $("noteList");
const breadcrumbs = $("breadcrumbs");
const detail = $("detail");
const noteContent = $("noteContent");
const noteEditor = $("noteEditor");
const saveStatus = $("saveStatus");
const editButton = $("editButton");
const doneButton = $("doneButton");
const panelModeSelect = $("panelModeSelect");
const errorBox = $("error");
const themeButtons = document.querySelectorAll(".theme-toggle");

let vaultHandle = null;
let savedVaultHandle = null;
let notes = [];
let folders = [];
let currentNote = null;
let currentMarkdown = "";
let isEditing = false;
let savePromise = null;
let finishOnSave = false;
let activeTabId = null;
let activeWindowId = null;
let activationSequence = 0;
let pendingTabContext = null;

let panelStateMode = "shared";
try {
  panelStateMode = localStorage.getItem(VIEW_MODE_KEY) === "per-tab" ? "per-tab" : "shared";
} catch (_) {}
let selectedNotePath = "";
let currentFolderPath = "";

function viewStateStorageKey(mode = panelStateMode, tabId = activeTabId) {
  return mode === "per-tab" && Number.isInteger(tabId)
    ? TAB_VIEW_STATE_PREFIX + tabId
    : VIEW_STATE_KEY;
}

function loadViewState() {
  let viewState = {};
  try {
    const parsed = JSON.parse(localStorage.getItem(viewStateStorageKey()) || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) viewState = parsed;
  } catch (_) {}
  selectedNotePath = typeof viewState.notePath === "string" ? viewState.notePath : "";
  currentFolderPath = typeof viewState.folderPath === "string" ? viewState.folderPath : "";
}

function saveViewState() {
  try {
    localStorage.setItem(viewStateStorageKey(), JSON.stringify({
      notePath: selectedNotePath,
      folderPath: currentFolderPath
    }));
  } catch (_) {}
}

function clearSavedViewStates() {
  try {
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index);
      if (key === VIEW_STATE_KEY || key?.startsWith(TAB_VIEW_STATE_PREFIX)) {
        localStorage.removeItem(key);
      }
    }
  } catch (_) {}
}

async function getActiveTabContext() {
  try {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const tab = tabs[0];
    return {
      tabId: Number.isInteger(tab?.id) ? tab.id : null,
      windowId: Number.isInteger(tab?.windowId) ? tab.windowId : null
    };
  } catch (_) {
    return { tabId: null, windowId: null };
  }
}

function resetNoteViewForTabChange() {
  currentNote = null;
  currentMarkdown = "";
  isEditing = false;
  noteContent.replaceChildren();
  noteEditor.value = "";
  $("noteTitle").textContent = "";
  saveStatus.textContent = "Click Edit to make changes";
  editButton.classList.remove("hidden");
  doneButton.classList.add("hidden");
  detail.classList.add("hidden");
  noteList.classList.remove("hidden");
  document.body.classList.remove("is-reading");
}

async function activateTabView(tabId, windowId, sequence = activationSequence) {
  if (sequence !== activationSequence || !Number.isInteger(tabId)) return;
  activeTabId = tabId;
  if (activeWindowId === null && Number.isInteger(windowId)) activeWindowId = windowId;
  if (panelStateMode !== "per-tab") return;

  loadViewState();
  resetNoteViewForTabChange();
  clearError();
  await refreshNotes();
}

async function handleTabActivated({ tabId, windowId }) {
  if (activeWindowId === null && Number.isInteger(windowId)) activeWindowId = windowId;
  if (windowId !== activeWindowId) return;
  const sequence = ++activationSequence;
  if (tabId === activeTabId) {
    pendingTabContext = null;
    return;
  }
  if (isEditing && !await saveEditedNote(true)) {
    pendingTabContext = { tabId, windowId, sequence };
    showError("Save the open note with Done before switching its panel to another tab.");
    return;
  }
  pendingTabContext = null;
  await activateTabView(tabId, windowId, sequence);
}

async function finishPendingTabSwitch() {
  if (!pendingTabContext) return false;
  const pending = pendingTabContext;
  pendingTabContext = null;
  await activateTabView(pending.tabId, pending.windowId, pending.sequence);
  return true;
}

function handlePanelModeChange() {
  const nextMode = panelModeSelect.value === "per-tab" ? "per-tab" : "shared";
  if (nextMode === panelStateMode) return;
  if (nextMode === "per-tab" && !Number.isInteger(activeTabId)) {
    panelModeSelect.value = panelStateMode;
    showError("Could not identify the active browser tab. Reopen the side panel and try again.");
    return;
  }

  try {
    localStorage.setItem(viewStateStorageKey(nextMode, activeTabId), JSON.stringify({
      notePath: selectedNotePath,
      folderPath: currentFolderPath
    }));
    localStorage.setItem(VIEW_MODE_KEY, nextMode);
    panelStateMode = nextMode;
    panelModeSelect.value = nextMode;
    clearError();
  } catch (error) {
    panelModeSelect.value = panelStateMode;
    showError("Could not save the panel setting: " + error.message);
  }
}

async function syncPanelStateFromStorage(event) {
  const modeChanged = event.key === VIEW_MODE_KEY;
  const viewStateChanged = event.key === viewStateStorageKey();
  if (!modeChanged && !viewStateChanged) return;
  if (isEditing && !await saveEditedNote(true)) {
    showError("Save the open note with Done before loading the panel state from another window.");
    return;
  }
  if (modeChanged) {
    panelStateMode = event.newValue === "per-tab" ? "per-tab" : "shared";
    panelModeSelect.value = panelStateMode;
  }
  loadViewState();
  resetNoteViewForTabChange();
  clearError();
  await refreshNotes();
}

function showSetupForSavedVault(hasSavedVault) {
  const button = $("chooseVault");
  $("setupDescription").textContent = hasSavedVault
    ? "Your Obsidian vault is saved. Reconnect access to continue where you left off."
    : "Choose your Obsidian vault folder. The extension reads and edits Markdown files directly in that folder.";
  $("setupHint").textContent = hasSavedVault
    ? "If access is denied, use the folder button above to choose a vault. Editing requires write access to your notes."
    : "Your vault choice and reading position are saved in this browser. Editing a note requires write access and saves changes in your vault.";
  button.textContent = hasSavedVault ? "Reconnect to vault" : "Choose vault folder";
}

function applyTheme(theme, persist = false) {
  const selectedTheme = theme === "light" ? "light" : "dark";
  const nextTheme = selectedTheme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = selectedTheme;
  for (const button of themeButtons) {
    button.title = "Switch to " + nextTheme + " mode";
    button.setAttribute("aria-label", "Switch to " + nextTheme + " mode");
  }
  if (persist) localStorage.setItem("obsidian-theme", selectedTheme);
}

let initialTheme = "dark";
try {
  initialTheme = localStorage.getItem("obsidian-theme") || "dark";
} catch (_) {}
applyTheme(initialTheme);

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function storeHandle(handle) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
  });
}

async function forgetStoredHandle() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(HANDLE_KEY);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
  });
}

async function loadHandle() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(HANDLE_KEY);
    request.onsuccess = () => { const value = request.result || null; db.close(); resolve(value); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function clearError() {
  errorBox.textContent = "";
  errorBox.classList.add("hidden");
}

function safeLinkTarget(target) {
  const value = target.trim().replace(/^<|>$/g, "");
  if (/^(https?:\/\/|mailto:|tel:)/i.test(value)) return value;
  if (/^www\./i.test(value)) return "https://" + value;
  return null;
}

async function copyLinkValue(value, button) {
  try {
    await navigator.clipboard.writeText(value);
    button.title = "Copied";
    button.setAttribute("aria-label", "Copied");
    window.setTimeout(() => {
      button.title = "Copy link";
      button.setAttribute("aria-label", "Copy link");
    }, 1200);
  } catch (error) {
    showError("Could not copy link: " + error.message);
  }
}

function createLinkCopyButton(value) {
  const button = document.createElement("button");
  button.className = "link-copy";
  button.type = "button";
  button.title = "Copy link";
  button.setAttribute("aria-label", "Copy link");
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const outline = document.createElementNS("http://www.w3.org/2000/svg", "path");
  outline.setAttribute("d", "M8 8V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-3M5 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z");
  icon.append(outline);
  button.append(icon);
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    copyLinkValue(value, button);
  });
  return button;
}

function appendInline(parent, source) {
  const tokenPattern = /!\[[^\]\n]*\]\([^)]+\)|\[[^\]\n]+\]\([^)]+\)|<https?:\/\/[^>\s]+>|<mailto:[^>\s]+>|https?:\/\/[^\s<>]+|\bwww\.[^\s<>]+|`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|_[^_\n]+_/g;
  let cursor = 0;

  for (const match of source.matchAll(tokenPattern)) {
    const token = match[0];
    parent.append(document.createTextNode(source.slice(cursor, match.index)));
    cursor = match.index + token.length;

    const imageMatch = token.match(/^!\[([^\]]*)\]\([^)]+\)$/);
    if (imageMatch) {
      parent.append(document.createTextNode(imageMatch[1]));
      continue;
    }

    const markdownLink = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    const urlToken = token.match(/^<(https?:\/\/[^>]+|mailto:[^>]+)>$/i);
    const isBareUrl = /^(https?:\/\/|www\.)/i.test(token);
    if (markdownLink || urlToken || isBareUrl) {
      const label = markdownLink ? markdownLink[1] : (urlToken ? urlToken[1] : token);
      let destination = markdownLink ? markdownLink[2] : label;
      let trailing = "";
      if (isBareUrl) {
        while (/[.,!?;:]$/.test(destination)) {
          trailing = destination.slice(-1) + trailing;
          destination = destination.slice(0, -1);
        }
      }
      const href = safeLinkTarget(destination);
      if (href) {
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.textContent = label;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        parent.append(anchor);
        const copyValue = /^mailto:/i.test(href) ? href.slice(7).split("?")[0] : href;
        parent.append(createLinkCopyButton(copyValue));
        if (trailing) parent.append(document.createTextNode(trailing));
      } else {
        parent.append(document.createTextNode(token));
      }
      continue;
    }

    if (token.startsWith("`")) {
      const code = document.createElement("code");
      code.textContent = token.slice(1, -1);
      parent.append(code);
    } else if (token.startsWith("**") || token.startsWith("__")) {
      const strong = document.createElement("strong");
      strong.textContent = token.slice(2, -2);
      parent.append(strong);
    } else if (token.startsWith("~~")) {
      const deleted = document.createElement("del");
      deleted.textContent = token.slice(2, -2);
      parent.append(deleted);
    } else {
      const emphasis = document.createElement("em");
      emphasis.textContent = token.slice(1, -1);
      parent.append(emphasis);
    }
  }

  parent.append(document.createTextNode(source.slice(cursor)));
}

function listMarker(line) {
  const match = line.match(/^\s{0,3}([-*+] |\d+[.)] )(.+)$/);
  if (!match) return null;
  return { ordered: /^\d/.test(match[1]), text: match[2] };
}

function renderMarkdown(markdown) {
  noteContent.replaceChildren();
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const startsBlock = (line) =>
    /^\s{0,3}#{1,6}\s+/.test(line) ||
    /^\s{0,3}(```+|~~~+)/.test(line) ||
    /^\s{0,3}>/.test(line) ||
    /^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line) ||
    Boolean(listMarker(line));

  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index++;
      continue;
    }

    const fence = line.match(/^\s{0,3}(```+|~~~+)/);
    if (fence) {
      const fenceText = fence[1];
      const closePattern = new RegExp("^\\s{0,3}" + fenceText[0] + "{" + fenceText.length + ",}\\s*$");
      const codeLines = [];
      index++;
      while (index < lines.length && !closePattern.test(lines[index])) codeLines.push(lines[index++]);
      if (index < lines.length) index++;
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = codeLines.join("\n");
      pre.append(code);
      noteContent.append(pre);
      continue;
    }

    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/);
    if (heading) {
      const element = document.createElement("h" + heading[1].length);
      appendInline(element, heading[2].replace(/\s+#+\s*$/, ""));
      noteContent.append(element);
      index++;
      continue;
    }

    if (/^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      noteContent.append(document.createElement("hr"));
      index++;
      continue;
    }

    if (/^\s{0,3}>/.test(line)) {
      const quote = document.createElement("blockquote");
      while (index < lines.length && /^\s{0,3}>/.test(lines[index])) {
        const paragraph = document.createElement("p");
        appendInline(paragraph, lines[index++].replace(/^\s{0,3}>\s?/, ""));
        quote.append(paragraph);
      }
      noteContent.append(quote);
      continue;
    }

    const firstMarker = listMarker(line);
    if (firstMarker) {
      const list = document.createElement(firstMarker.ordered ? "ol" : "ul");
      while (index < lines.length) {
        const marker = listMarker(lines[index]);
        if (!marker || marker.ordered !== firstMarker.ordered) break;
        const item = document.createElement("li");
        appendInline(item, marker.text);
        list.append(item);
        index++;
      }
      noteContent.append(list);
      continue;
    }

    const paragraphLines = [];
    while (index < lines.length && lines[index].trim() && !startsBlock(lines[index])) {
      paragraphLines.push(lines[index++]);
    }
    if (paragraphLines.length === 0) paragraphLines.push(lines[index++]);
    const paragraph = document.createElement("p");
    paragraphLines.forEach((paragraphLine, lineIndex) => {
      if (lineIndex) paragraph.append(document.createElement("br"));
      appendInline(paragraph, paragraphLine);
    });
    noteContent.append(paragraph);
  }
}

function updateWordCount(markdown) {
  const count = markdown.trim() ? markdown.trim().split(/\s+/).length : 0;
  $("wordCount").textContent = count + (count === 1 ? " word" : " words");
}

function finishEditing(status = "Saved") {
  isEditing = false;
  finishOnSave = false;
  noteEditor.classList.add("hidden");
  noteContent.classList.remove("hidden");
  editButton.classList.remove("hidden");
  doneButton.classList.add("hidden");
  renderMarkdown(currentMarkdown);
  updateWordCount(currentMarkdown);
  saveStatus.textContent = status;
}

async function beginEditing() {
  if (isEditing || !currentNote) return;
  clearError();
  const note = currentNote;
  try {
    const permission = await note.handle.requestPermission({ mode: "readwrite" });
    if (currentNote !== note) return;
    if (permission !== "granted") {
      saveStatus.textContent = "Edit access was not granted";
      showError("Allow edit access to this vault to change the note.");
      return;
    }

    noteEditor.value = currentMarkdown;
    isEditing = true;
    noteContent.classList.add("hidden");
    noteEditor.classList.remove("hidden");
    editButton.classList.add("hidden");
    doneButton.classList.remove("hidden");
    saveStatus.textContent = "Editing · click Done to save";
    noteEditor.focus();
    noteEditor.setSelectionRange(noteEditor.value.length, noteEditor.value.length);
  } catch (error) {
    saveStatus.textContent = "Could not start editing";
    showError("Could not edit note: " + error.message);
  }
}

async function writeNote(note, markdown) {
  const writable = await note.handle.createWritable();
  try {
    await writable.write(markdown);
    await writable.close();
  } catch (error) {
    if (typeof writable.abort === "function") await writable.abort().catch(() => {});
    throw error;
  }
}

function saveEditedNote(forceFinish = false) {
  if (!isEditing) return Promise.resolve(true);
  if (forceFinish) finishOnSave = true;
  if (savePromise) return savePromise;

  savePromise = (async () => {
    if (noteEditor.value === currentMarkdown) {
      if (finishOnSave || document.activeElement !== noteEditor) finishEditing("Saved");
      return true;
    }

    const note = currentNote;
    saveStatus.textContent = "Saving…";
    try {
      while (isEditing && note === currentNote) {
        const markdown = noteEditor.value;
        if (markdown === currentMarkdown) break;
        await writeNote(note, markdown);
        currentMarkdown = markdown;
      }

      updateWordCount(currentMarkdown);
      clearError();
      if (noteEditor.value === currentMarkdown && (finishOnSave || document.activeElement !== noteEditor)) {
        finishEditing("Saved");
      } else {
        saveStatus.textContent = noteEditor.value === currentMarkdown ? "Saved" : "Saving changes…";
      }
      return true;
    } catch (error) {
      saveStatus.textContent = "Save failed · click to retry";
      showError("Could not save note: " + error.message);
      return false;
    }
  })().finally(() => {
    savePromise = null;
  });
  return savePromise;
}

async function hasPermission(handle, request = false) {
  const options = { mode: "read" };
  if (await handle.queryPermission(options) === "granted") return true;
  return request && await handle.requestPermission(options) === "granted";
}

async function connectVault(handle, requestPermission = false) {
  clearError();
  if (!await hasPermission(handle, requestPermission)) {
    savedVaultHandle = handle;
    await storeHandle(handle);
    document.body.classList.remove("is-reading");
    setup.classList.remove("hidden");
    workspace.classList.add("hidden");
    vaultLabel.textContent = "Reconnect vault access";
    showSetupForSavedVault(true);
    $("forgetVault").classList.remove("hidden");
    return;
  }
  vaultHandle = handle;
  savedVaultHandle = handle;
  await storeHandle(handle);
  vaultLabel.textContent = handle.name;
  $("forgetVault").classList.remove("hidden");
  setup.classList.add("hidden");
  workspace.classList.remove("hidden");
  await refreshNotes();
}

async function getDirectoryAtPath(path) {
  let directory = vaultHandle;
  for (const part of path.split("/").filter(Boolean)) {
    directory = await directory.getDirectoryHandle(part);
  }
  return directory;
}

async function getFileAtPath(path) {
  const parts = path.split("/").filter(Boolean);
  const fileName = parts.pop();
  const directory = await getDirectoryAtPath(parts.join("/"));
  return directory.getFileHandle(fileName);
}

async function refreshNotes() {
  if (!vaultHandle) return;
  try {
    let directory;
    while (true) {
      try {
        directory = await getDirectoryAtPath(currentFolderPath);
        break;
      } catch (error) {
        if (error.name !== "NotFoundError" || !currentFolderPath) throw error;
        currentFolderPath = currentFolderPath.split("/").slice(0, -1).join("/");
        saveViewState();
      }
    }

    notes = [];
    folders = [];
    for await (const [name, entry] of directory.entries()) {
      if (name.startsWith(".") || name === "node_modules") continue;
      const path = currentFolderPath ? currentFolderPath + "/" + name : name;
      if (entry.kind === "directory") {
        folders.push({ name, path, handle: entry });
      } else if (entry.kind === "file" && name.toLowerCase().endsWith(".md")) {
        notes.push({ name: name.replace(/\.md$/i, ""), path, handle: entry });
      }
    }
    folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    notes.sort((a, b) => a.path.localeCompare(b.path, undefined, { sensitivity: "base" }));
    renderNotes();
    renderBreadcrumbs(currentNote?.path || null);
    if (selectedNotePath) {
      try {
        const handle = await getFileAtPath(selectedNotePath);
        const name = selectedNotePath.split("/").pop().replace(/\.md$/i, "");
        await openNote({ name, path: selectedNotePath, handle });
      } catch (error) {
        if (error.name !== "NotFoundError") throw error;
        selectedNotePath = "";
        saveViewState();
      }
    }
  } catch (error) {
    showError("Could not read vault: " + error.message);
  }
}

function renderNotes() {
  $("noteCount").textContent = folders.length + (folders.length === 1 ? " folder · " : " folders · ") + notes.length + " Markdown " + (notes.length === 1 ? "note" : "notes");
  noteList.replaceChildren();

  if (folders.length === 0 && notes.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = "No folders or Markdown notes here yet";
    noteList.append(empty);
    return;
  }

  for (const folder of folders) {
    const button = document.createElement("button");
    button.className = "note-row folder-row";
    button.type = "button";
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
    shape.setAttribute("d", "M3 6.5h7l2 2h9v9H3z");
    icon.append(shape);
    const label = document.createElement("span");
    label.className = "folder-label";
    const title = document.createElement("strong");
    title.textContent = folder.name;
    label.append(title);
    const arrow = document.createElement("span");
    arrow.className = "folder-arrow";
    arrow.textContent = "›";
    arrow.setAttribute("aria-hidden", "true");
    button.append(icon, label, arrow);
    button.addEventListener("click", () => openFolder(folder));
    noteList.append(button);
  }

  for (const note of notes) {
    const button = document.createElement("button");
    button.className = "note-row" + (currentNote?.path === note.path ? " active" : "");
    button.type = "button";
    const title = document.createElement("strong");
    title.textContent = note.name;
    button.append(title);
    button.addEventListener("click", () => openNote(note));
    noteList.append(button);
  }
}

function renderBreadcrumbs(filePath = null) {
  breadcrumbs.replaceChildren();
  const isFile = Boolean(filePath);
  const folderPath = isFile ? filePath.split("/").slice(0, -1).join("/") : currentFolderPath;
  const folderParts = folderPath.split("/").filter(Boolean);

  function appendSeparator() {
    const separator = document.createElement("span");
    separator.className = "breadcrumb-separator";
    separator.textContent = "›";
    separator.setAttribute("aria-hidden", "true");
    breadcrumbs.append(separator);
  }

  function appendCrumb(label, path, current = false) {
    const crumb = document.createElement(current ? "span" : "button");
    crumb.className = "breadcrumb-item";
    crumb.textContent = label;
    if (current) crumb.setAttribute("aria-current", "location");
    else {
      crumb.type = "button";
      crumb.addEventListener("click", () => navigateToFolder(path));
    }
    breadcrumbs.append(crumb);
  }

  appendCrumb(vaultHandle?.name || "Vault", "", !isFile && folderParts.length === 0);
  let path = "";
  folderParts.forEach((part, index) => {
    appendSeparator();
    path = path ? path + "/" + part : part;
    appendCrumb(part, path, !isFile && index === folderParts.length - 1);
  });
  if (isFile) {
    appendSeparator();
    appendCrumb(filePath.split("/").pop(), "", true);
  }
}

async function openFolder(folder) {
  currentFolderPath = folder.path;
  selectedNotePath = "";
  saveViewState();
  await refreshNotes();
}

async function navigateToFolder(path) {
  if (!await saveEditedNote(true)) return;
  if (await finishPendingTabSwitch()) return;
  currentFolderPath = path;
  selectedNotePath = "";
  currentNote = null;
  noteContent.textContent = "";
  $("noteTitle").textContent = "";
  saveViewState();
  document.body.classList.remove("is-reading");
  detail.classList.add("hidden");
  noteList.classList.remove("hidden");
  await refreshNotes();
}

async function openNote(note) {
  if (isEditing && !await saveEditedNote(true)) return;
  if (await finishPendingTabSwitch()) return;
  clearError();
  try {
    const file = await note.handle.getFile();
    const text = await file.text();
    currentNote = note;
    currentMarkdown = text;
    selectedNotePath = note.path;
    saveViewState();
    $("noteTitle").textContent = note.path;
    renderMarkdown(text);
    updateWordCount(text);
    saveStatus.textContent = "Click Edit to make changes";
    noteContent.classList.remove("hidden");
    noteEditor.classList.add("hidden");
    editButton.classList.remove("hidden");
    doneButton.classList.add("hidden");
    isEditing = false;
    noteList.classList.add("hidden");
    detail.classList.remove("hidden");
    document.body.classList.add("is-reading");
    renderBreadcrumbs(note.path);
    noteContent.scrollTop = 0;
  } catch (error) {
    showError("Could not open note: " + error.message);
  }
}

async function backToNotes() {
  if (!await saveEditedNote(true)) return;
  if (await finishPendingTabSwitch()) return;
  currentNote = null;
  currentMarkdown = "";
  selectedNotePath = "";
  saveViewState();
  noteContent.textContent = "";
  $("noteTitle").textContent = "";
  document.body.classList.remove("is-reading");
  detail.classList.add("hidden");
  noteList.classList.remove("hidden");
  renderBreadcrumbs();
  renderNotes();
}

async function reconnectOrChooseVault() {
  if (savedVaultHandle) {
    try {
      await connectVault(savedVaultHandle, true);
    } catch (error) {
      showError("Could not reconnect to vault: " + error.message);
    }
    return;
  }
  await chooseVault();
}

async function chooseVault() {
  try {
    if (!window.showDirectoryPicker) {
      throw new Error("Folder picker unavailable. Use the latest desktop version of Chrome.");
    }
    const handle = await window.showDirectoryPicker({ id: "obsidian-vault", mode: "readwrite" });
    selectedNotePath = "";
    currentNote = null;
    currentMarkdown = "";
    currentFolderPath = "";
    saveViewState();
    await connectVault(handle, true);
  } catch (error) {
    if (error.name !== "AbortError") showError(error.message);
  }
}

async function clearSavedVault() {
  if (!window.confirm("Forget the saved vault and clear the panel? Your Obsidian files will not be changed.")) return;
  try {
    await forgetStoredHandle();
    vaultHandle = null;
    savedVaultHandle = null;
    notes = [];
    folders = [];
    currentNote = null;
    selectedNotePath = "";
    currentFolderPath = "";
    noteContent.textContent = "";
    $("noteTitle").textContent = "";
    clearSavedViewStates();
    vaultLabel.textContent = "Choose a vault to get started";
    $("noteCount").textContent = "Your local notes";
    $("forgetVault").classList.add("hidden");
    clearError();
    showSetupForSavedVault(false);
    workspace.classList.add("hidden");
    setup.classList.remove("hidden");
  } catch (error) {
    showError("Could not forget the saved vault: " + error.message);
  }
}

$("chooseVault").addEventListener("click", reconnectOrChooseVault);
$("vaultButton").addEventListener("click", chooseVault);
$("forgetVault").addEventListener("click", clearSavedVault);
$("backButton").addEventListener("click", backToNotes);
panelModeSelect.addEventListener("change", handlePanelModeChange);
window.addEventListener("storage", (event) => {
  void syncPanelStateFromStorage(event);
});
chrome.tabs?.onActivated?.addListener((info) => {
  void handleTabActivated(info);
});
chrome.tabs?.onRemoved?.addListener((tabId) => {
  try {
    localStorage.removeItem(TAB_VIEW_STATE_PREFIX + tabId);
  } catch (_) {}
});
editButton.addEventListener("click", () => void beginEditing());
doneButton.addEventListener("click", async () => {
  if (!await saveEditedNote(true)) return;
  await finishPendingTabSwitch();
});
noteEditor.addEventListener("input", () => {
  saveStatus.textContent = "Unsaved changes · click Done to save";
  updateWordCount(noteEditor.value);
});
for (const button of themeButtons) {
  button.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(nextTheme, true);
  });
}
window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !document.body.classList.contains("is-reading")) return;
  event.preventDefault();
  void backToNotes();
});

(async function init() {
  try {
    const tabContext = await getActiveTabContext();
    activeTabId = tabContext.tabId;
    activeWindowId = tabContext.windowId;
    panelModeSelect.value = panelStateMode;
    loadViewState();
    const handle = await loadHandle();
    if (handle) {
      savedVaultHandle = handle;
      await connectVault(handle);
    } else {
      showSetupForSavedVault(false);
      setup.classList.remove("hidden");
    }
  } catch (error) {
    showSetupForSavedVault(Boolean(savedVaultHandle));
    setup.classList.remove("hidden");
    showError("Could not load extension: " + error.message);
  }
})();

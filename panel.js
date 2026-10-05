const DB_NAME = "obsidian-side-panel";
const STORE_NAME = "settings";
const HANDLE_KEY = "vaultHandle";

const $ = (id) => document.getElementById(id);
const setup = $("setup");
const workspace = $("workspace");
const vaultLabel = $("vaultLabel");
const noteList = $("noteList");
const toolbar = document.querySelector(".toolbar");
const detail = $("detail");
const noteContent = $("noteContent");
const errorBox = $("error");
const themeButtons = document.querySelectorAll(".theme-toggle");

let vaultHandle = null;
let notes = [];
let currentNote = null;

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

async function hasPermission(handle, request = false) {
  const options = { mode: "read" };
  if (await handle.queryPermission(options) === "granted") return true;
  return request && await handle.requestPermission(options) === "granted";
}

async function connectVault(handle, requestPermission = false) {
  clearError();
  if (!await hasPermission(handle, requestPermission)) {
    document.body.classList.remove("is-reading");
    setup.classList.remove("hidden");
    workspace.classList.add("hidden");
    vaultLabel.textContent = "Reconnect vault access";
    return;
  }
  vaultHandle = handle;
  await storeHandle(handle);
  vaultLabel.textContent = handle.name;
  setup.classList.add("hidden");
  workspace.classList.remove("hidden");
  await refreshNotes();
}

async function collectMarkdown(dir, prefix = "") {
  const found = [];
  for await (const [name, entry] of dir.entries()) {
    if (name.startsWith(".") || name === "node_modules") continue;
    const path = prefix ? prefix + "/" + name : name;
    if (entry.kind === "directory") {
      found.push(...await collectMarkdown(entry, path));
    } else if (entry.kind === "file" && name.toLowerCase().endsWith(".md")) {
      found.push({ name: name.replace(/\.md$/i, ""), path, handle: entry });
    }
  }
  return found;
}

async function refreshNotes() {
  if (!vaultHandle) return;
  try {
    notes = await collectMarkdown(vaultHandle);
    notes.sort((a, b) => a.path.localeCompare(b.path, undefined, { sensitivity: "base" }));
    renderNotes();
  } catch (error) {
    showError("Could not read vault: " + error.message);
  }
}

function renderNotes() {
  $("noteCount").textContent = notes.length + " Markdown " + (notes.length === 1 ? "note" : "notes");
  const query = $("search").value.trim().toLowerCase();
  const visible = notes.filter((note) => note.path.toLowerCase().includes(query));
  noteList.replaceChildren();

  if (visible.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = query ? "No notes found" : "No Markdown files in this vault yet";
    noteList.append(empty);
    return;
  }

  for (const note of visible) {
    const button = document.createElement("button");
    button.className = "note-row" + (currentNote?.path === note.path ? " active" : "");
    button.type = "button";
    const title = document.createElement("strong");
    title.textContent = note.name;
    const path = document.createElement("small");
    path.textContent = note.path;
    button.append(title, path);
    button.addEventListener("click", () => openNote(note));
    noteList.append(button);
  }
}

async function openNote(note) {
  clearError();
  try {
    const file = await note.handle.getFile();
    const text = await file.text();
    const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
    currentNote = note;
    $("noteTitle").textContent = note.path;
    noteContent.textContent = text;
    $("wordCount").textContent = wordCount + (wordCount === 1 ? " word" : " words");
    toolbar.classList.add("hidden");
    noteList.classList.add("hidden");
    detail.classList.remove("hidden");
    document.body.classList.add("is-reading");
    noteContent.scrollTop = 0;
  } catch (error) {
    showError("Could not open note: " + error.message);
  }
}

function backToNotes() {
  document.body.classList.remove("is-reading");
  detail.classList.add("hidden");
  toolbar.classList.remove("hidden");
  noteList.classList.remove("hidden");
}

async function chooseVault() {
  try {
    if (!window.showDirectoryPicker) {
      throw new Error("Folder picker unavailable. Use the latest desktop version of Chrome.");
    }
    const handle = await window.showDirectoryPicker({ id: "obsidian-vault", mode: "read" });
    await connectVault(handle, true);
  } catch (error) {
    if (error.name !== "AbortError") showError(error.message);
  }
}

$("chooseVault").addEventListener("click", chooseVault);
$("vaultButton").addEventListener("click", chooseVault);
$("search").addEventListener("input", renderNotes);
$("backButton").addEventListener("click", backToNotes);
for (const button of themeButtons) {
  button.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(nextTheme, true);
  });
}
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.body.classList.contains("is-reading")) backToNotes();
});

(async function init() {
  try {
    const handle = await loadHandle();
    if (handle) await connectVault(handle);
    else setup.classList.remove("hidden");
  } catch (error) {
    setup.classList.remove("hidden");
    showError("Could not load extension: " + error.message);
  }
})();

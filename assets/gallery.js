document.addEventListener("close", (event) => {
  if (!event.target.matches(".photo-viewer")) return;
  // Dialog close events do not bubble, so listen during capture.
  const initial = event.target.querySelector(".viewer-choice[checked]");
  // The checked attribute marks the opening slide; navigation changes the checked property.
  if (initial) initial.checked = true;
}, true);

document.addEventListener("keydown", (event) => {
  const dialog = event.target.closest(".photo-viewer[open]");
  if (!dialog || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

  const direction = {
    ArrowLeft: -1,
    ArrowUp: -1,
    ArrowRight: 1,
    ArrowDown: 1,
  }[event.key];
  if (!direction) return;
  const choices = [...dialog.querySelectorAll(".viewer-choice")];
  const current = choices.indexOf(dialog.querySelector(".viewer-choice:checked"));
  const next = choices[current + direction];
  event.preventDefault();
  if (next) {
    next.click();
    // Keep focus on the active radio after its panel changes.
    next.focus({ preventScroll: true });
  }
});

// Direct links: #album-KEY opens an album and #album-KEY-photo-N opens a photo viewer.
function hashId() {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
}

function setHash(id) {
  const { pathname, search } = window.location;
  window.history.replaceState(null, "", `${pathname}${search}${id ? `#${id}` : ""}`);
}

function hashIsInAlbum(album) {
  const id = hashId();
  return id === album.id || id.startsWith(`${album.id}-photo-`);
}

function slideHash(dialog) {
  const choices = [...dialog.querySelectorAll(".viewer-choice")];
  const index = choices.indexOf(dialog.querySelector(".viewer-choice:checked"));
  return `${dialog.closest(".album-card").id}-photo-${index + 1}`;
}

function openFromHash() {
  const target = document.getElementById(hashId());
  const album = target?.closest(".album-card");
  const viewer = album && target.matches(".gallery-photo") ? target.querySelector(".photo-viewer") : null;
  // Close viewers that the new fragment does not name, for example after Back.
  document.querySelectorAll(".photo-viewer[open]").forEach((dialog) => {
    if (dialog !== viewer) dialog.close();
  });
  if (!album) return;

  const filter = document.getElementById("gallery-year");
  if (filter && filter.value !== "all" && filter.value !== album.dataset.year) filter.value = "all";
  album.open = true;
  if (viewer) {
    if (!viewer.open) viewer.showModal();
  } else {
    album.scrollIntoView();
  }
}

// Toggle events do not bubble, so listen during capture.
document.addEventListener("toggle", (event) => {
  const element = event.target;
  if (element.matches(".photo-viewer")) {
    if (element.open) setHash(slideHash(element));
  } else if (element.matches(".album-card")) {
    if (element.open && !hashIsInAlbum(element)) setHash(element.id);
    if (!element.open && hashIsInAlbum(element)) setHash("");
  }
}, true);

document.addEventListener("change", (event) => {
  const dialog = event.target.closest(".photo-viewer[open]");
  if (dialog && event.target.matches(".viewer-choice")) setHash(slideHash(dialog));
});

document.addEventListener("close", (event) => {
  const dialog = event.target;
  // Ignore a queued close when a viewer is open again, and keep a newer fragment.
  if (!dialog.matches(".photo-viewer") || document.querySelector(".photo-viewer[open]")) return;
  const album = dialog.closest(".album-card");
  if (hashId().startsWith(`${album.id}-photo-`)) setHash(album.id);
}, true);

window.addEventListener("hashchange", openFromHash);
openFromHash();

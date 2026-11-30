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

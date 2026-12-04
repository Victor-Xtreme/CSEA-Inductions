export function initializeTabs(app, imagesPanel, zipPanel) {
  app.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const mode = tab.dataset.mode;
      app.querySelectorAll(".tab").forEach((button) => {
        const active = button === tab;
        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", active ? "true" : "false");
        button.tabIndex = active ? 0 : -1;
      });
      imagesPanel.hidden = mode !== "images";
      zipPanel.hidden = mode !== "zip";
    });
    tab.addEventListener("keydown", (event) => {
      const tabs = [...app.querySelectorAll(".tab")];
      const index = tabs.indexOf(tab);
      const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 :
        event.key === "ArrowRight" ? (index + 1) % tabs.length :
          event.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length : -1;
      if (next >= 0) {
        event.preventDefault();
        tabs[next].focus();
        tabs[next].click();
      }
    });
  });
}

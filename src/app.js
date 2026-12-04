import { renderAppShell } from "./app-template.js";
import { initializeImageWorkflow } from "./features/image-workflow.js";
import { initializeZipWorkflow } from "./features/zip-workflow.js";
import { initializeTabs } from "./components/tabs.js";

export function initializeApp() {
  const app = document.querySelector("#app");
  renderAppShell(app);
  const disposeImages = initializeImageWorkflow(app);
  const disposeZip = initializeZipWorkflow(app);
  initializeTabs(app, app.querySelector("#images-panel"), app.querySelector("#zip-panel"));
  return () => { disposeImages(); disposeZip(); };
}

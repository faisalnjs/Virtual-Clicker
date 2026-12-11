import * as ui from "/src/modules/ui.js";
import storage from "/src/modules/storage.js";
import * as themes from "/src/themes/themes.js";
import { insertFromIndex } from "/src/symbols/symbols.js";

try {
  document.addEventListener("keydown", async (e) => {
    if (!e.key) return;
    const anyDialogOpen = Array.from(document.querySelectorAll("dialog")).some(
      (dialog) => dialog.open,
    );
    const isTyping = document.activeElement.matches("input, textarea");
    if (e.ctrlKey) {
      if ((e.key == "Enter") && !anyDialogOpen) {
        e.preventDefault();
        document.getElementById(document.querySelector('.clicker.chain-active') ? "submit-chain" : "submit-button").click();
      }
      if ((e.key == ",") && !anyDialogOpen) {
        e.preventDefault();
        ui.view("settings");
      }
      if ((e.key == ".") && !anyDialogOpen) {
        e.preventDefault();
        ui.view("history");
      }
      if ((e.key == "/") && !anyDialogOpen) {
        e.preventDefault();
        ui.view("settings/keybinds");
      }
      if (e.key == "b") {
        e.preventDefault();
        ui.reportBugModal();
      }
      if ((e.key == "s") && !anyDialogOpen) {
        e.preventDefault();
        ui.suggestionsModal();
      }
    } else if (e.altKey) {
      if (/[1-9]/.test(e.key)) {
        e.preventDefault();
        insertFromIndex(parseInt(e.key) - 1);
      }
    } else if (e.shiftKey) {
      if ((e.key == "R") && !anyDialogOpen && !isTyping) {
        e.preventDefault();
        themes.resetTheme();
        await storage.idbReady;
        storage.idbDelete("cache").catch((e) => console.error('IDB delete failed', e));
        storage.delete("lastBulkLoad");
        location.reload();
      }
    } else if ((e.key == "Enter") && anyDialogOpen) {
      e.preventDefault();
      document.querySelector('dialog[open] .submit-button')?.click();
    }
  });
} catch (error) {
  if (storage.get("developer")) {
    alert(`Error @ keybinds.js: ${error.message}`);
  } else {
    ui.reportBugModal(null, String(error.stack));
  }
  throw error;
};

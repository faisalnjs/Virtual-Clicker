import "./ui.css";
import storage from "/src/modules/storage.js";
import * as auth from "/src/modules/auth.js";
import { openAccountSwitcher, isAddingAccount } from "./account-switcher.js";

export function alert(title, text, callback, blur) {
  return modal({
    title,
    body: new Element("p", text).element.outerHTML,
    buttons: [
      {
        text: "Close",
        close: true,
        onclick: callback,
      },
    ],
    blur,
  });
}

export function prompt(title, text, buttons, blur) {
  return modal({
    title,
    body: new Element("p", text).element.outerHTML,
    buttons,
    blur,
  });
}

export function modal(options) {
  const dialog = document.createElement("dialog");

  if (options.title) {
    const title = document.createElement("h2");
    title.innerText = options.title;
    dialog.append(title);
  }

  if (options.body) {
    dialog.innerHTML += options.body;
  }

  if (options.input) {
    if (options.input.label) {
      const label = document.createElement("label");
      label.innerHTML = options.input.label;
      dialog.appendChild(label);
    }
    const input = document.createElement((options.input.type === "select") ? "select" : ((options.input.type === "textarea") ? "textarea" : "input"));
    switch(options.input.type) {
      case 'select':
        if (options.input.multiple) input.multiple = options.input.multiple;
        if (options.input.options) {
          options.input.options.forEach(option => {
            const optionElement = document.createElement("option");
            optionElement.value = option.value;
            optionElement.textContent = option.text;
            if (option.selected) optionElement.selected = true;
            input.appendChild(optionElement);
          });
        }
        break;
      case 'textarea':
        input.rows = options.input.rows || 3;
        break;
      default:
        input.type = options.input.type || "text";
    }
    input.placeholder = options.input.placeholder || "";
    if (options.input.defaultValue !== undefined) input.value = options.input.defaultValue || "";
    if (options.input.disabled) input.disabled = true;
    input.className = `dialog-input${options.input.selectAll ? " selectAll" : ""}`;
    input.min = options.input.min || "";
    input.max = options.input.max || "";
    if (options.input.required) input.required = options.input.required;
    if (options.input.innerHTML) input.innerHTML = options.input.innerHTML;
    if (options.input.pattern) input.pattern = options.input.pattern;
    dialog.appendChild(input);
  }

  if (options.inputs) {
    options.inputs.forEach(input => {
      if (input.label) {
        const label = document.createElement("label");
        label.innerHTML = input.label;
        dialog.appendChild(label);
      }
      const inputElement = document.createElement((input.type === "select") ? "select" : ((input.type === "textarea") ? "textarea" : "input"));
      switch(input.type) {
        case 'select':
          if (input.multiple) inputElement.multiple = input.multiple;
          if (input.options) {
            input.options.forEach(option => {
              const optionElement = document.createElement("option");
              optionElement.value = option.value;
              optionElement.textContent = option.text;
              if (option.selected) optionElement.selected = true;
              inputElement.appendChild(optionElement);
            });
          }
          break;
        case 'textarea':
          inputElement.rows = input.rows || 3;
          break;
        default:
          inputElement.type = input.type || "text";
      }
      inputElement.placeholder = input.placeholder || "";
      if (input.defaultValue !== undefined) inputElement.value = input.defaultValue || "";
      if (input.disabled) inputElement.disabled = true;
      inputElement.className = `dialog-input${input.selectAll ? " selectAll" : ""}`;
      inputElement.min = input.min || "";
      inputElement.max = input.max || "";
      if (input.required) inputElement.required = input.required;
      if (input.innerHTML) inputElement.innerHTML = input.innerHTML;
      if (input.pattern) inputElement.pattern = input.pattern;
      dialog.appendChild(inputElement);
    });
  }

  document.body.append(dialog);

  if (options.input?.selectAll || options.inputs?.find(input => input.selectAll)) dialog.querySelector(".dialog-input.selectAll")?.select();

  if (options.buttonGroups && options.buttonGroups.length > 0) {
    options.buttonGroups.forEach(buttonGroup => {
      var buttonGroupsContainerElement = document.createElement("div");
      if (buttonGroup.label) {
        var buttonGroupLabelElement = document.createElement("label");
        if (buttonGroup.icon) buttonGroup.label = `<i class="bi ${buttonGroup.icon}"></i> ${buttonGroup.label}`;
        buttonGroupLabelElement.innerHTML = buttonGroup.label;
        dialog.appendChild(buttonGroupLabelElement);
      }
      var buttonGroupContainerElement = document.createElement("div");
      buttonGroupContainerElement.className = "button-grid";
      buttonGroup.buttons.forEach(button => {
        var btnElement = new Element("button", `${button.icon ? `<i class="bi ${button.icon}"></i> ` : ''}${button.text}`, {
          click: () => {
            if (button.onclick) {
              var hasEmptyRequiredInput = false;
              dialog.querySelectorAll(".dialog-input").forEach(dialogInput => {
                if (dialogInput.required && !dialogInput.value) {
                  dialogInput.classList.add("attention");
                  if (!hasEmptyRequiredInput) dialogInput.focus();
                  hasEmptyRequiredInput = true;
                } else {
                  dialogInput.classList.remove("attention");
                }
              });
              if (hasEmptyRequiredInput) return;
              const inputValue = (dialog.querySelectorAll(".dialog-input").length > 1) ? [...dialog.querySelectorAll(".dialog-input")].map(dialogInput => {
                return dialogInput.multiple ? [...dialogInput.selectedOptions].map(option => ((option.value.trim() === '') || Number.isNaN(Number(option.value))) ? option.value : Number(option.value)) : (((dialogInput.value.trim() === '') || Number.isNaN(Number(dialogInput.value))) ? dialogInput.value : Number(dialogInput.value));
              }) : (dialog.querySelector(".dialog-input") ? dialog.querySelector(".dialog-input").multiple ? [...dialog.querySelector(".dialog-input").selectedOptions].map(option => ((option.value.trim() === '') || Number.isNaN(Number(option.value))) ? option.value : Number(option.value)) : (Number.isNaN(Number(dialog.querySelector(".dialog-input").value)) ? dialog.querySelector(".dialog-input").value : Number(dialog.querySelector(".dialog-input").value)) : null);
              button.onclick(inputValue);
            }
            if (button.close) {
              closeModal();
            }
          },
        }, button.class).element;
        btnElement.style.width = "-webkit-fill-available";
        buttonGroupContainerElement.appendChild(btnElement);
      });
      buttonGroupsContainerElement.appendChild(buttonGroupContainerElement);
      dialog.appendChild(buttonGroupsContainerElement);
    });
  }

  if (options.buttons && options.buttons.length > 0) {
    var buttonsContainerElement = document.createElement("div");
    buttonsContainerElement.className = "button-grid";
    options.buttons.forEach(button => {
      var btnElement = new Element("button", `${button.icon ? `<i class="bi ${button.icon}"></i> ` : ''}${button.text}`, {
        click: () => {
          if (button.onclick) {
            var hasEmptyRequiredInput = false;
            dialog.querySelectorAll(".dialog-input").forEach(dialogInput => {
              if (dialogInput.required && !dialogInput.value) {
                dialogInput.classList.add("attention");
                if (!hasEmptyRequiredInput) dialogInput.focus();
                hasEmptyRequiredInput = true;
              } else {
                dialogInput.classList.remove("attention");
              }
            });
            if (hasEmptyRequiredInput) return;
            const inputValue = (dialog.querySelectorAll(".dialog-input").length > 1) ? [...dialog.querySelectorAll(".dialog-input")].map(dialogInput => {
              return dialogInput.multiple ? [...dialogInput.selectedOptions].map(option => ((option.value.trim() === '') || Number.isNaN(Number(option.value))) ? option.value : Number(option.value)) : (((dialogInput.value.trim() === '') || Number.isNaN(Number(dialogInput.value))) ? dialogInput.value : Number(dialogInput.value));
            }) : (dialog.querySelector(".dialog-input") ? (dialog.querySelector(".dialog-input").multiple ? [...dialog.querySelector(".dialog-input").selectedOptions].map(option => ((option.value.trim() === '') || Number.isNaN(Number(option.value))) ? option.value : Number(option.value)) : (Number.isNaN(Number(dialog.querySelector(".dialog-input").value)) ? dialog.querySelector(".dialog-input").value : Number(dialog.querySelector(".dialog-input").value))) : null);
            button.onclick(inputValue);
          }
          if (button.close) {
            closeModal();
          }
        },
      }, button.class).element;
      btnElement.style.width = "-webkit-fill-available";
      buttonsContainerElement.appendChild(btnElement);
    });
    dialog.appendChild(buttonsContainerElement);
  }

  animate(
    dialog,
    {
      scale: "0.9",
      opacity: "0",
    },
    {
      scale: "1",
      opacity: "1",
    },
    250,
  );

  dialog.showModal();

  dialog.addEventListener("close", () => {
    animate(
      dialog,
      {
        scale: "1",
        opacity: "1",
      },
      {
        scale: "0.9",
        opacity: "0",
      },
      250,
    );
    setTimeout(() => {
      dialog.remove();
    }, 250);
  });

  document.addEventListener("pointerdown", (e) => {
    if (!dialog.contains(e.target)) {
      closeModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (!e.key) return;
    if (e.key === "Escape") closeModal();
  });

  function closeModal() {
    animate(
      dialog,
      {
        scale: "1",
        opacity: "1",
      },
      {
        scale: "0.9",
        opacity: "0",
      },
      250,
    );
    setTimeout(() => {
      dialog.close();
    }, 250);
  }

  return dialog;
}

export function show(dialog, title, buttons, actions, blur, effects = true) {
  // Create modal menu bar
  const menu =
    dialog.querySelector("[data-modal-menu]") ||
    (() => {
      const div = document.createElement("div");
      div.setAttribute("data-modal-menu", "");
      // Create title element
      const titleEl = new Element("h2", title, null, null, {
        "data-modal-title": true,
      }).element;
      div.append(titleEl);
      // Add menu bar to dialog
      dialog.prepend(div);
      return div;
    })();

  // Update title
  menu.querySelector("[data-modal-title]").textContent = title;

  // Remove existing buttons
  menu.querySelector("[data-modal-buttons]")?.remove();
  // Create modal buttons
  if (buttons?.length > 0) {
    const container = document.createElement("div");
    container.setAttribute("data-modal-buttons", "");
    menu.append(container);
    // Populate buttons
    buttons.forEach((button) => {
      container.append(
        new Element(
          "button",
          button.text,
          {
            click: () => {
              button.close && close();
              button.onclick && button.onclick();
            },
          },
          button.class,
        ).element,
      );
    });
  }

  // Remove existing actions
  menu.querySelector("[data-modal-actions]")?.remove();
  // Create modal buttons
  if (actions?.length > 0) {
    const container = document.createElement("div");
    container.setAttribute("data-modal-actions", "");
    dialog.append(container);
    // Populate buttons
    actions.forEach((button) => {
      container.append(
        new Element(
          "button",
          button.text,
          {
            click: () => {
              button.close && close();
              button.onclick && button.onclick();
            },
          },
          button.class,
        ).element,
      );
    });
  }

  dialog.showModal();

  dialog.querySelector('input')?.select();

  effects &&
    animate(
      dialog,
      {
        scale: "0.9",
        opacity: "0",
      },
      {
        scale: "1",
        opacity: "1",
      },
      250,
    );
  if (effects) {
    setTimeout(() => {
      dialog.setAttribute("data-open", "");
    }, 250);
  } else {
    dialog.setAttribute("data-open", "");
  }

  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });

  dialog.addEventListener("triggerclose", close, { once: true });

  function close() {
    dialog.removeAttribute("data-open");
    if (effects) {
      animate(
        dialog,
        undefined,
        {
          scale: "0.9",
          opacity: "0",
        },
        250,
      );
      setTimeout(() => {
        dialog.close();
      }, 250);
    } else {
      dialog.close();
    }
  }

  blur && menu.querySelectorAll("[data-modal-buttons]>button").forEach((button) => button.blur());
}

export function view(path = "", skipAccountSwitcher = false) {
  path = (typeof path === "string") ? path : "";
  if ((path === 'settings/code') && !skipAccountSwitcher && !isAddingAccount() && storage.get('code') && storage.get('password')) {
    openAccountSwitcher();
    return;
  }
  if (!path) {
    const event = new Event("triggerclose");
    document.querySelector("dialog[open]")?.dispatchEvent(event);
    return;
  }
  const pages = path.split("/");
  const target = document.querySelector(`[data-modal-page="${pages[pages.length - 1]}"]`);
  if (!target) return;
  const title = target.getAttribute("data-page-title") || path;
  for (let i = 0; i < pages.length; i++) {
    const query = pages
      .slice(0, i + 1)
      .map((item) => `[data-modal-page="${item}"]`)
      .join(">");
    document
      .querySelectorAll(
        `${query}>:not([data-modal-menu], [data-modal-title], [data-modal-buttons], .tooltip)`,
      )
      .forEach((element) => {
        const page = element.getAttribute("data-modal-page");
        if (page == pages[i + 1]) {
          element.style.removeProperty("display");
        } else {
          element.style.display = "none";
        }
      });
  }
  const previous = pages.slice(0, pages.length - 1).join("/");
  const buttons = ((path === 'api-fail') || (path === 'no-course') || (path === 'maintenance-mode')) ? [] : [
    {
      text: `<i class="bi bi-x-lg"></i>`,
      class: "icon",
      close: true,
      onclick: stopLoader,
    },
  ];
  if (previous) {
    buttons.unshift({
      text: `<i class="bi bi-chevron-left"></i>`,
      class: "icon",
      close: false,
      onclick: () => {
        const dialog = document.querySelector(`[data-modal-page="${pages[0]}"]`);
        dialog.removeAttribute("data-open");
        view(previous);
      },
    });
  }
  if ((path === 'api-fail') || (path === 'no-course') || (path === 'maintenance-mode')) startLoader();
  if ((path === 'api-fail') || (path === 'no-course') || (path === 'maintenance-mode')) view();
  show(document.querySelector(`[data-modal-page="${pages[0]}"]`), title, buttons);
  if (path.includes('makeup')) {
    document.getElementById("dismiss-makeup-button").innerText = storage.get("makeUpDate") ? "Turn Off Makeup Mode" : "Continue Anyway";
    const makeupClickButton = document.getElementById("makeup-click-button");
    const newMakeupClickButton = makeupClickButton.cloneNode(true);
    makeupClickButton.parentNode.replaceChild(newMakeupClickButton, makeupClickButton);
    newMakeupClickButton.addEventListener("click", () => {
      var syncPushMakeUpDate = ((document.getElementById("date-input").value || null) !== storage.get("makeUpDate")) ? true : false;
      if (document.getElementById("date-input").value != '') {
        document.getElementById("date-input").classList.remove("attention");
        let dateParts = document.getElementById("date-input").value.split("-");
        let now = new Date();
        let hours = now.getHours();
        let ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12;
        storage.set("makeUpDate", `${dateParts[1]}/${dateParts[2]}/${dateParts[0]} ${hours}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')} ${ampm}`);
        view("");
        if (syncPushMakeUpDate) auth.syncPush("makeUpDate");
        updateTitles();
        stopLoader();
      } else {
        storage.set("makeUpDate", null);
        document.getElementById("date-input").classList.add("attention");
        document.getElementById("date-input").focus();
      }
    });
    const dismissMmakeupClickButton = document.getElementById("dismiss-makeup-button");
    const newDismissMmakeupClickButton = dismissMmakeupClickButton.cloneNode(true);
    dismissMmakeupClickButton.parentNode.replaceChild(newDismissMmakeupClickButton, dismissMmakeupClickButton);
    newDismissMmakeupClickButton.addEventListener("click", () => {
      var syncPushMakeUpDate = ((document.getElementById("date-input").value || null) !== storage.get("makeUpDate")) ? true : false;
      storage.set("makeUpDate", null);
      if (syncPushMakeUpDate) auth.syncPush("makeUpDate");
      updateTitles();
      view("");
      stopLoader();
    });
  }
  const event = new Event("view");
  target.dispatchEvent(event);
}

export function modeless(icon, message, description = null) {
  document.querySelector("div.modeless")?.remove();
  const element = document.createElement("div");
  const keyframes = [{ opacity: 0 }, { opacity: 1 }];
  element.className = "modeless";
  element.append(new Element("h2", icon).element, new Element("p", message).element);
  if (description) {
    element.append(new Element("p", description).element);
  }
  element.animate(keyframes, {
    duration: 100,
    fill: "forwards",
  });
  setTimeout(() => {
    element.animate(keyframes, {
      duration: 100,
      direction: "reverse",
      fill: "forwards",
    });
    setTimeout(() => {
      element.remove();
    }, 100);
  }, description ? 5000 : 2400);
  document.body.append(element);
}

export function addTooltip(element, text) {
  const tooltip = document.createElement("p");
  tooltip.textContent = text;
  tooltip.style.opacity = "0";
  tooltip.style.position = "absolute";
  tooltip.style.left = "0px";
  tooltip.style.top = "0px";
  tooltip.classList.add("tooltip");

  const parent = element.closest("dialog") || document.body;
  parent.append(tooltip);

  element.addEventListener("pointerenter", () => {
    tooltip.style.left = element.offsetLeft + element.offsetWidth / 2 + "px";
    tooltip.style.top = element.offsetTop + "px";
    animate(
      tooltip,
      {
        translate: "-50% -90%",
        opacity: "0",
      },
      {
        translate: "-50% calc(-100% - 0.5rem)",
        opacity: "1",
      },
      250,
    );
  });

  element.addEventListener("pointerleave", () => {
    animate(
      tooltip,
      undefined,
      {
        translate: "-50% -90%",
        opacity: "0",
      },
      250,
    );
    setTimeout(() => {
      tooltip.style.left = "0px";
      tooltip.style.top = "0px";
    }, 250);
  });
}

// From kennyhui.dev
export function animate(element, from, to, duration, assign = true) {
  const animation = element.animate([from && from, to && to], {
    duration,
    easing: "cubic-bezier(0.65, 0, 0.35, 1)",
    fill: "forwards",
  });
  setTimeout(() => {
    animation.cancel();
    assign && Object.assign(element.style, to);
  }, duration);
}

export class Element {
  constructor(tag, text, events, className, attributes) {
    this.tag = tag;
    this.text = text;
    this.events = events;
    this.className = className;
    this.attributes = attributes;
  }

  get element() {
    const element = document.createElement(this.tag);
    element.innerHTML = this.text;
    this.className && (element.className = this.className);
    this.events &&
      Object.keys(this.events).forEach((type) => {
        const listener = this.events[type];
        element.addEventListener(type, listener);
      });
    this.attributes &&
      Object.keys(this.attributes).forEach((attribute) => {
        const value = this.attributes[attribute];
        element.setAttribute(attribute, value);
      });
    return element;
  }
}

// Click outside modal
(() => {
  document.addEventListener("pointerdown", (e) => {
    const dialog = document.querySelector("dialog[open]");
    if (dialog && (dialog.getAttribute('data-modal-page') !== 'api-fail') && (dialog.getAttribute('data-modal-page') !== 'maintenance-mode') && dialog.hasAttribute("data-open") && !dialog.contains(e.target)) {
      document.addEventListener(
        "pointerup",
        () => {
          const event = new Event("triggerclose");
          dialog.dispatchEvent(event);
        },
        { once: true },
      );
    }
  });
})();

document.querySelectorAll("[data-modal-view]").forEach((element) => {
  element.addEventListener("click", () => {
    const path = element.getAttribute("data-modal-view");
    view(path);
  });
});

document.querySelectorAll("[data-color-input]").forEach((element) => {
  const name = element.getAttribute("data-color-input");
  // Create child elements
  const colorPicker = document.createElement("input");
  colorPicker.type = "color";
  colorPicker.name = name;
  colorPicker.tabIndex = "-1";
  const colorPreview = document.createElement("div");
  colorPreview.setAttribute("data-color-preview", "");
  colorPreview.tabIndex = "0";
  colorPreview.role = "button";
  const colorCode = document.createElement("input");
  colorCode.type = "text";

  colorPicker.addEventListener("input", update);
  colorCode.addEventListener("blur", validate);
  colorCode.addEventListener("keydown", (e) => {
    if (!e.key) return;
    if (e.key == "Enter") validate();
  });
  colorPreview.addEventListener("click", () => {
    colorPicker.focus();
  });
  colorPreview.addEventListener("keydown", (e) => {
    if (!e.key) return;
    if ((e.key == " ") || (e.key == "Enter")) {
      e.preventDefault();
      colorPicker.focus();
    }
  });
  colorPicker.addEventListener("update", update);

  element.append(colorPicker, colorPreview, colorCode);
  update();

  function validate() {
    const value = colorCode.value;
    const valid = /^#[0-9a-fA-F]{6}$/.test(value);
    if (valid) {
      colorPicker.value = value;
    } else {
      colorCode.value = colorPicker.value;
    }
    update();
  }

  function update() {
    colorCode.value = colorPicker.value;
    colorPreview.style.backgroundColor = colorPicker.value;
  }
});

document.querySelectorAll("[data-button-select]").forEach((element) => {
  element.querySelectorAll("button").forEach((button) => {
    if (!button.hasAttribute("aria-selected")) {
      button.setAttribute("aria-selected", false);
    }
    button.addEventListener("click", () => {
      // Deselect all selected elements
      element.querySelectorAll(`button[aria-selected="true"]`).forEach((el) => {
        el.setAttribute("aria-selected", false);
      });
      // Select target element
      button.setAttribute("aria-selected", true);
      // Dispatch event
      const value = button.getAttribute("data-value");
      const event = new CustomEvent("input", { detail: value });
      element.dispatchEvent(event);
    });
  });
});

export function getButtonSelectValue(element) {
  if (element.hasAttribute("data-button-select")) {
    return element.querySelector(`button[aria-selected="true"]`).getAttribute("data-value");
  }
}

export function setButtonSelectValue(element, value) {
  if (element.hasAttribute("data-button-select")) {
    // Deselect all selected elements
    element.querySelectorAll(`button[aria-selected="true"]`).forEach((el) => {
      el.setAttribute("aria-selected", false);
    });
    // Select target element
    element.querySelector(`button[data-value="${value}"]`).setAttribute("aria-selected", true);
  }
}

export function toast(message, duration = 3000, type = "info", icon = null) {
  const toastContainer = document.querySelector(".toast-container") || createToastContainer();
  const toastElement = new Element("div", message, null, `toast ${type}`).element;
  if (icon) {
    const iconElement = document.createElement("i");
    iconElement.className = icon;
    toastElement.prepend(iconElement);
  }
  const progressBar = document.createElement("div");
  progressBar.className = "toast-progress-bar";
  toastElement.appendChild(progressBar);
  toastContainer.appendChild(toastElement);
  animate(toastElement, { transform: "translateX(100%)", opacity: "0" }, { transform: "translateX(0)", opacity: "1" }, 250);
  progressBar.style.transition = `width ${duration}ms linear`;
  setTimeout(() => {
    progressBar.style.width = "100%";
  }, 10);
  setTimeout(() => {
    animate(toastElement, { transform: "translateX(0)", opacity: "1" }, { transform: "translateX(100%)", opacity: "0" }, 250);
    setTimeout(() => {
      toastElement.remove();
    }, 250);
  }, duration);
  function createToastContainer() {
    const container = document.createElement("div");
    container.className = "toast-container";
    document.body.appendChild(container);
    return container;
  }
}

export function startLoader() {
  const loader = document.querySelector(".loader");
  if (loader) loader.classList.add("active");
}

export function stopLoader() {
  const loader = document.querySelector(".loader");
  if (loader) loader.classList.remove("active");
}

export function updateTitles() {
  document.querySelector(".code-input").value = storage.get("code");
  document.querySelectorAll("span.code").forEach((element) => {
    element.innerHTML = storage.get("code") + (storage.get("makeUpDate") ? '*' : '');
  });
  document.title = `Virtual Clicker (${storage.get("code")}${storage.get("makeUpDate") ? '*' : ''})`;
}

document.querySelectorAll('[data-report-bug]').forEach(a => a.addEventListener('click', reportBugModal));

export function reportBugModal(event = null, report = null) {
  if (report && report.includes('Script error')) {
    view();
    modeless('<i class="bi bi-exclamation-triangle"></i>', 'Unsupported Browser', 'This browser is currently unsupported. Try a different browser or the default browser for your device.', true);
    return;
  }
  if (report) toast('A bug was detected, please report it.', 10000, 'error', 'bi bi-bug-fill');
  view();
  let submitting = false;
  modal({
    title: 'Report Bug',
    body: '<p>Report a bug with the Virtual Checker or internal APIs.</p>',
    inputs: [
      {
        type: 'select',
        label: 'Issue with',
        options: [
          { value: 'Virtual Checker', text: 'Virtual Checker' },
          { value: 'Homework Checker (API)', text: 'API' },
        ],
        required: true,
        disabled: report,
      },
      {
        type: 'textarea',
        label: 'Description',
        placeholder: 'Describe the issue you encountered...',
        required: true,
        selectAll: !report,
        disabled: report,
        defaultValue: report || '',
      }
    ],
    buttons: [
      {
        text: 'Cancel',
        icon: 'bi-x-lg',
        class: 'cancel-button',
        close: true,
      },
      {
        text: 'Submit',
        icon: 'bi-bug-fill',
        class: 'submit-button',
        onclick: async (inputValues) => {
          if (submitting) return;
          submitting = true;
          const platform = String(inputValues[0]);
          const description = String(inputValues[1] ?? '').trim();
          let saved = false;
          try {
            if (storage.get('code') && storage.get('password')) {
              await auth.suggestionRequest('/bug_reports', { platform, report: description });
              saved = true;
              window.dispatchEvent(new Event('bug-reports-updated'));
            }
            const fields = {
              "entry.470737118": storage.get("code"),
              "entry.888169052": platform,
              "entry.689497704": `${storage.get("code") || '000'}:${description}`,
            };
            const params = new URLSearchParams(fields).toString();
            const url = "https://docs.google.com/forms/d/e/1FAIpQLSdOO9-Y7IG-djY1MVFpr1qR5-vXw6asU--e61w9atFaRVOpNw/formResponse?";
            fetch(url + params, {
              method: "POST",
              mode: "no-cors",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
              },
            });
            toast(saved ? 'Bug report saved! View replies in My Bug Reports.' : 'Bug report submitted successfully. Thank you!', 5000, 'success', 'bi bi-check-circle-fill');
          } catch (e) {
            toast('Failed to submit bug report. Please try again later.', 5000, 'error', 'bi bi-x-circle-fill');
          } finally {
            submitting = false;
          }
        },
        close: true,
      },
    ],
  });
}

document.querySelectorAll('[data-suggestions]').forEach(a => a.addEventListener('click', suggestionsModal));

document.querySelectorAll('[data-suggest-theme]').forEach(a => a.addEventListener('click', () => {
  suggestionsModal(null, `I would like to suggest a theme for publication in the theme store. Theme Code:\n${a.parentElement.parentElement.querySelector('#theme-code').value}`);
}));

export function suggestionsModal(event = null, suggestion = null, type = null) {
  view();
  let submitting = false;
  const dialog = modal({
    title: 'Make Suggestion',
    body: '<p>Make a suggestion for the Virtual Clicker or internal APIs.</p>',
    inputs: [
      {
        type: 'select',
        label: 'Suggestion for',
        options: [
          { value: 'Virtual Clicker', text: 'Virtual Clicker', selected: type === 'Virtual Clicker' },
          { value: 'Homework Checker (API)', text: 'API', selected: type === 'API' },
          { value: 'Theme', text: 'New Theme', selected: suggestion || (type === 'Theme') },
          { value: 'Pet', text: 'Custom Pet', selected: type === 'Pet' },
        ],
        required: true,
        disabled: suggestion,
      },
      {
        type: 'textarea',
        label: 'Suggestion',
        placeholder: 'What feature would you like to see added or improved?',
        required: true,
        selectAll: !suggestion,
        disabled: suggestion,
        defaultValue: suggestion || '',
      },
      {
        type: 'text',
        label: 'Contact Information (Optional)',
        placeholder: 'Email address, Instagram handle, Discord username, etc.',
        required: false,
      }
    ],
    buttons: [
      {
        text: 'Cancel',
        icon: 'bi-x-lg',
        class: 'cancel-button',
        close: true,
      },
      {
        text: 'Submit',
        icon: 'bi-chat-left-quote-fill',
        class: 'submit-button',
        onclick: async () => {
          if (submitting) return;
          const inputValues = [...dialog.querySelectorAll(".dialog-input")].map(input => input.value);
          const suggestionText = String(inputValues[1] ?? "").trim();
          const contactInformation = String(inputValues[2] ?? "").trim();
          if (!suggestionText) return toast('Please enter a suggestion.', 3000, 'error');
          const file = imageInput.files[0];
          if (file && (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type) || file.size > 512 * 1024)) {
            return toast('Choose a JPEG, PNG, GIF or WebP image up to 512 KB.', 5000, 'error');
          }
          submitting = true;
          const submit = dialog.querySelector('.submit-button');
          submit.disabled = true;
          try {
            const image = file ? await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(new Error('Could not read the image.'));
              reader.readAsDataURL(file);
            }) : '';
            const result = await auth.suggestionRequest('/suggestions', {
              platform: String(inputValues[0]), suggestion: suggestionText, contactInformation, image,
            });
            const fields = {
              "entry.470737118": result.suggestion.seatCode,
              "entry.888169052": result.suggestion.platform,
              "entry.689497704": `${result.suggestion.seatCode}:${suggestionText}`,
              "entry.1640008306": `${result.suggestion.seatCode}:${contactInformation}`,
            };
            fetch("https://docs.google.com/forms/d/e/1FAIpQLSf5hoON2TQWxpzb1wMjW4EY2BbDtM-KLe-B7kUJj4FM6aExDw/formResponse?" + new URLSearchParams(fields), {
              method: "POST", mode: "no-cors",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
            }).catch(() => toast('Suggestion saved in My Suggestions, but the Google Forms copy could not be sent.', 6000, 'error'));
            dialog.close();
            toast('Suggestion saved! View replies in My Suggestions.', 5000, 'success', 'bi bi-check-circle-fill');
            window.dispatchEvent(new Event('suggestions-updated'));
          } catch (error) {
            toast(error.message || 'Failed to submit suggestion. Please try again.', 5000, 'error', 'bi bi-x-circle-fill');
          } finally {
            submitting = false;
            submit.disabled = false;
          }
        },
        close: false,
      },
    ],
  });
  const category = dialog.querySelector('select.dialog-input');
  const imageLabel = document.createElement('label');
  const imageInput = document.createElement('input');
  imageInput.type = 'file';
  imageInput.className = 'suggestion-image-input';
  imageInput.accept = 'image/jpeg,image/png,image/gif,image/webp';
  imageLabel.append(imageInput);
  dialog.querySelector('.dialog-input[type="text"]').after(imageLabel);
  function updateImageField() {
    const show = category.value === 'Theme' || category.value === 'Pet';
    imageLabel.hidden = !show;
    imageLabel.style.display = show ? '' : 'none';
    imageInput.disabled = !show;
    if (!show) imageInput.value = '';
    imageLabel.firstChild?.nodeType === Node.TEXT_NODE && imageLabel.firstChild.remove();
    imageLabel.prepend(document.createTextNode(category.value === 'Theme' ? 'Background Image (Optional)' : 'Pet Image (Optional)'));
  }
  category.addEventListener('change', updateImageField);
  updateImageField();
}

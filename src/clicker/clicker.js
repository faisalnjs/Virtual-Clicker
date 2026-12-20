/* eslint-disable no-extra-semi */
/* eslint-disable no-inner-declarations */
import * as ui from "/src/modules/ui.js";
import storage from "/src/modules/storage.js";
import * as auth from "/src/modules/auth.js";
import { isAddingAccount, submitAddedAccount } from "/src/modules/account-switcher.js";
import * as themes from "/src/themes/themes.js";
import { maybeShowWrapped } from "/src/modules/virtual-wrapped.js";
import Element from "/src/modules/element.js";

import { autocomplete } from "/src/symbols/symbols.js";
import { unixToTimeString } from "/src/modules/time.js";
import { getExtendedPeriod } from "/src/periods/periods";
import { convertLatexToAsciiMath, convertLatexToMarkup, renderMathInElement } from "mathlive";
import extendedSchedule from "/src/periods/extendedSchedule.json";
import * as draw from '/src/modules/draw.js';
import { initializeClickChain } from './click-chain.js';
``;

function safeParseJSON(str) {
  if (!str || typeof str !== 'string') return null;
  try {
    return JSON.parse(str);
  } catch (e) {
    try {
      const normalized = str.replace(/(^|[^0-9.])(-?)\.(\d+)/g, function (match, p1, p2, p3) {
        return p1 + (p2 || '') + '0.' + p3;
      });
      return JSON.parse(normalized);
    } catch (e2) {
      console.error('safeParseJSON failed for', str, e2);
      return null;
    }
  }
}

try {
  const domain = ((window.location.hostname.search('click') != -1) || (window.location.hostname.search('127') != -1)) ? `https://${(window.location.hostname.search('beta') != -1) ? 'beta.' : ''}api.check.vssfalcons.com` : `http://${document.domain}:5000`;
  const HTTPSockServerDomain = ((window.location.hostname.search('click') != -1) || (window.location.hostname.search('127') != -1)) ? `https://${(window.location.hostname.search('beta') != -1) ? 'beta.' : ''}ws.api.check.vssfalcons.com` : `http://${document.domain}:1234`;
  var period = document.getElementById("period-input").value;
  const questionInput = document.getElementById("question-input");
  const answerInput = document.getElementById("answer-input");
  const mf = document.getElementById("math-input");
  const setInput = document.getElementById("set-input");
  var setInputs = document.querySelectorAll("[data-set-input]");
  const frqInput = document.getElementById("frq-input");
  var frqParts = document.querySelectorAll(".frq-parts .part");
  var frqPartInputs = document.querySelectorAll(".frq-parts .part input");

  let currentAnswerMode;
  let currentSetType = "brackets";
  let multipleChoice = null;
  let highestDataElement = null;
  let restoredSetType = "";
  var history = [];
  let historyIndex = 0;
  var drawLoaded = false;

  if (!storage.get("makeUpDate")) storage.set("makeUpDate", null);

  // Initialization
  async function init() {
    ui.startLoader();
    // Populate seat code finder grid
    document.getElementById("seat-grid").innerHTML = "";
    for (let col = 1; col <= 5; col++) {
      for (let row = 6; row > 0; row--) {
        period = document.getElementById("period-input").value;
        const code = period + row.toString() + col.toString();
        const button = new Element("button", "", {
          click: () => {
            document.querySelector(".code-input").value = code;
            ui.view("settings/code");
          },
        }).element;
        document.getElementById("seat-grid").append(button);
        ui.addTooltip(button, code);
      }
    }
    document.getElementById("period-input").addEventListener("change", () => {
      document.getElementById("seat-grid").innerHTML = "";
      for (let col = 1; col <= 5; col++) {
        for (let row = 6; row > 0; row--) {
          period = document.getElementById("period-input").value;
          const code = period + row.toString() + col.toString();
          const button = new Element("button", "", {
            click: () => {
              document.querySelector(".code-input").value = code;
              ui.view("settings/code");
            },
          }).element;
          document.getElementById("seat-grid").append(button);
          ui.addTooltip(button, code);
        }
      }
    });
    if (document.querySelector('[data-logout]')) document.querySelector('[data-logout]').addEventListener('click', () => auth.logout(init));
    // Set default answer mode
    answerMode("input");
    ui.setButtonSelectValue(document.getElementById("answer-mode-selector"), "input");
    document.querySelector(".code-input").value = '';
    document.querySelectorAll("span.code").forEach((element) => {
      element.innerHTML = '';
    });
    document.title = 'Virtual Clicker';
    // Get URL parameters
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    // Test for valid seat code
    const regex = /^[1-9][0-9][0-9]$/;
    if (regex.test(code)) {
      // Update seat code
      storage.set("code", code);
    }
    // Show seat code modal if no saved code exists
    if (!storage.get("code")) {
      ui.view("settings/code");
      return;
    }
    await auth.sync(true, updateCode)
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ clicker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
  }

  init();

  function confirmChainedClick(title, message) {
    return new Promise(resolve => {
      let confirmed = false;
      const dialog = ui.prompt(title, message, [
        { text: 'Cancel', close: true },
        { text: 'Submit Anyway', close: true, onclick: () => { confirmed = true; } },
      ]);
      dialog.addEventListener('close', () => resolve(confirmed), { once: true });
    });
  }

  initializeClickChain({
    captureEditor() {
      return {
        mode: ui.getButtonSelectValue(document.getElementById('answer-mode-selector')),
        choice: multipleChoice,
        text: answerInput.value,
        math: mf.value,
        setType: currentSetType,
        set: [...document.querySelectorAll('[data-set-input]')].map(input => input.value),
        matrix: getMatrixValues(),
        score: frqInput.value,
        frq: [...document.querySelectorAll('.frq-parts .part input')].map(input => input.value),
      };
    },
    restoreEditor(state) {
      state ||= { mode: 'input', choice: null, text: '', math: '', setType: 'brackets', set: [''], matrix: [['', ''], ['', '']], score: '4', frq: ['', '', '', ''] };
      answerInput.value = state.text;
      mf.value = state.math;
      while (document.querySelectorAll('[data-set-input]').length < state.set.length) addSet();
      while (document.querySelectorAll('[data-set-input]').length > state.set.length) removeSet();
      document.querySelectorAll('[data-set-input]').forEach((input, index) => { input.value = state.set[index]; });
      ui.setButtonSelectValue(document.getElementById('set-type-selector'), state.setType);
      currentSetType = state.setType;
      setMatrixValues(state.matrix);
      while (document.querySelectorAll('.frq-parts .part').length < state.frq.length) addPart();
      while (document.querySelectorAll('.frq-parts .part').length > state.frq.length) removePart();
      document.querySelectorAll('.frq-parts .part input').forEach((input, index) => { input.value = state.frq[index]; });
      frqInput.value = state.score;
      document.getElementById('frq-score').textContent = state.score;
      ui.setButtonSelectValue(document.getElementById('answer-mode-selector'), state.mode);
      multipleChoice = null;
      if (state.choice) {
        document.querySelector(`[data-multiple-choice="${state.choice.slice(-1).toLowerCase()}"]`).click();
      } else {
        answerMode(state.mode);
      }
    },
    serializeEditor(state) {
      if (state.choice) return { answer: state.choice, pretty: state.choice, type: 'text' };
      if (state.mode === 'math') return { answer: state.math.trim(), pretty: state.math.trim() ? convertLatexToAsciiMath(state.math.trim()) : '', type: 'latex' };
      if (state.mode === 'set') {
        const values = state.set.map(value => value.replaceAll(',', '').trim()).filter(Boolean);
        const brackets = { brackets: ['{', '}'], vector: ['<', '>'], array: ['[', ']'], coordinate: ['(', ')'], product: ['⟨', '⟩'] };
        const [open, close] = brackets[state.setType];
        const answer = values.length ? `${open}${values.join(', ')}${close}` : '';
        return { answer, pretty: answer, type: 'array' };
      }
      if (state.mode === 'matrix') {
        const rows = state.matrix.map(row => row.map(value => value.trim()));
        const answer = rows.every(row => row.every(Boolean)) ? JSON.stringify(rows) : '';
        return { answer, pretty: answer ? answer.replaceAll('["', '[').replaceAll('","', ', ').replaceAll('"]', ']') : '', type: 'matrix' };
      }
      if (state.mode === 'frq') return { answer: state.score, pretty: state.score, type: 'frq', subparts: state.frq };
      const answer = state.text.trim();
      return { answer, pretty: answer, type: 'text' };
    },
    onActivate() {
      const selector = document.getElementById('answer-mode-selector');
      if (ui.getButtonSelectValue(selector) === 'draw') {
        draw.close();
        ui.setButtonSelectValue(selector, 'input');
        answerMode('input');
        document.getElementById('submit-button').removeAttribute('hidden');
      }
    },
    async onSubmit(parts) {
      const code = String(storage.get('code') || '');
      const password = storage.get('password');
      const makeup = storage.get('makeUpDate') || null;
      if (!code || !password) {
        ui.view('settings/code');
        return false;
      }
      const currentPeriod = getExtendedPeriod();
      const matchesCurrentPeriod = Number(code[0]) === currentPeriod + 1;
      if (((new Date()).getDay() === 0 || (new Date()).getDay() === 6 || currentPeriod === -1) && !makeup) {
        ui.view('settings/makeup');
        return false;
      }
      if (!matchesCurrentPeriod && !makeup && !(await confirmChainedClick('Mismatched seat code', `Your seat code does not match the current class period (${currentPeriod + 1}). Responses may not be recorded correctly.`))) return false;
      if (matchesCurrentPeriod && makeup && !(await confirmChainedClick('Currently in class', 'You are making up clicks for the class you are currently in. Continue submitting makeup clicks?'))) return false;
      if (String(storage.get('code') || '') !== code || storage.get('password') !== password || (storage.get('makeUpDate') || null) !== makeup) {
        throw new Error('Your account or makeup date changed. Review your parts and try again.');
      }
      const response = await fetch(`${domain}/record_clicks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usr: code, pwd: password, makeup, clicks: parts.map(({ question, answer, type }) => ({ question, answer, type })) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not submit the parts. Please try again.');
      const entries = parts.map(({ question, answer, type }) => ({ code, question, answer, type, timestamp: result.timestamp, makeup }));
      try {
        storage.set('history', [...(storage.get('history') || []), ...entries]);
      } catch (error) {
        console.error(error);
        history.push(...entries);
      }
      try {
        updateHistory();
      } catch (error) {
        console.error(error);
      }
      for (const part of parts) {
        submitClick(code, part.question, part.pretty, makeup).catch(() => {
          ui.toast('Parts were saved, but a Google Forms copy could not be sent.', 6000, 'error');
        });
      }
      ui.modeless('<i class="bi bi-check-lg"></i>', makeup ? 'Submitted Makeups!' : 'Submitted!');
      return true;
    },
  });

  // Process click
  function processClick(part = null) {
    const mode = ui.getButtonSelectValue(document.getElementById("answer-mode-selector"));
    const question = part || questionInput.value?.trim().replaceAll(' ', '');
    const [prettyAnswer, answer] =
      multipleChoice ? [multipleChoice, multipleChoice] :
        (() => {
          if (mode === "input") {
            return [answerInput.value?.trim(), answerInput.value?.trim()];
          } else if (mode === "math") {
            return [convertLatexToAsciiMath(mf.value?.trim()), convertLatexToAsciiMath(mf.value?.trim())];
          } else if (mode === "set") {
            var values = "";
            var setInputs = document.querySelectorAll('[data-set-input]');
            setInputs.forEach(a => {
              if ((a.value.length > 0) && (a.value != ' ')) values += a.value.replaceAll(',', '').trim() + ", ";
            });
            values = values.slice(0, -2);
            switch (currentSetType) {
              case "brackets":
                values = `{${values}}`;
                break;
              case "vector":
                values = `<${values}>`;
                break;
              case "array":
                values = `[${values}]`;
                break;
              case "coordinate":
                values = `(${values})`;
                break;
              case "product":
                values = `⟨${values}⟩`;
                break;
              default:
                break;
            };
            return [values, values];
          } else if (mode === "matrix") {
            var matrix = [];
            var matrixRows = document.querySelectorAll('#matrix [data-matrix-row]');
            matrixRows.forEach(row => {
              var matrixRow = [];
              row.querySelectorAll('[data-matrix-column]').forEach(input => {
                var value = input.value?.trim();
                if (value.length > 0) {
                  matrixRow.push(value);
                } else {
                  matrixRow.push("");
                }
              });
              matrix.push(matrixRow);
            });
            return [JSON.stringify(matrix).replaceAll('["', '[').replaceAll('","', ', ').replaceAll('"]', ']'), JSON.stringify(matrix)];
          } else if (mode === "frq") {
            if (part && document.querySelector(`[data-frq-part="${part}"]`)) {
              return [document.querySelector(`[data-frq-part="${part}"]`).value?.trim(), document.querySelector(`[data-frq-part="${part}"]`).value?.trim()];
            } else {
              return [frqInput.value, frqInput.value];
            };
          }
        })();
    if (storage.get("code")) {
      if (question && answer) {
        const promptSubmit = (message, callback) => {
          ui.prompt("Check question number", message, [
            {
              text: "Edit Response",
              close: true,
            },
            {
              text: "Submit Anyway",
              close: true,
              onclick: callback,
            },
          ]);
        };
        const validateQuestion = (callback) => {
          if (question.length > 2) {
            promptSubmit("Question numbers are rarely that long. Are you sure you are entering the question number correctly, and are only inputting the number in this field?", () => {
              if (/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]+/.test(question)) {
                promptSubmit("Question numbers should contain numbers (and possibly a letter) only. Remove any symbols to properly submit your click.", callback);
              } else {
                callback();
              }
            });
          } else if (/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]+/.test(question)) {
            promptSubmit("Question numbers should contain numbers (and possibly a letter) only. Remove any symbols to properly submit your click.", callback);
          } else {
            callback();
          }
        };
        validateQuestion(() => {
          const matchesCurrentPeriod = parseInt(storage.get("code").slice(0, 1)) === getExtendedPeriod() + 1;
          if (((new Date()).getDay() === 0 || (new Date()).getDay() === 6 || getExtendedPeriod() === -1) && !storage.get("makeUpDate")) {
            ui.view("settings/makeup");
          } else if (!matchesCurrentPeriod && !storage.get("makeUpDate")) {
            ui.prompt("Mismatched seat code", `Your current seat code does not match the class period you are currently in (${(getExtendedPeriod() != -1) ? (getExtendedPeriod() + 1) : 'none'}). Responses may not be recorded correctly. Are you sure you would like to continue? To make up clicks, navigate to <b>Settings > Make Up Clicks</b>.`, [
              {
                text: "Change Code",
                close: true,
                onclick: () => {
                  ui.view("settings/code");
                },
              },
              {
                text: "Submit Anyway",
                close: true,
                onclick: submit,
              },
            ]);
          } else if (matchesCurrentPeriod && storage.get("makeUpDate")) {
            ui.prompt("Currently in class", "You are making up clicks for the class you are currently in. Are you sure you want to continue making up clicks instead of returning to usual clicking?", [
              {
                text: "Do Not Make Up Clicks",
                close: true,
                onclick: () => {
                  storage.set("makeUpDate", null);
                  auth.syncPush("makeUpDate");
                  ui.updateTitles();
                  ui.view("");
                },
              },
              {
                text: "Submit Anyway",
                close: true,
                onclick: submit,
              },
            ]);
          } else {
            submit();
          }
        });
      }
      if (!answer) {
        if (mode === "input") {
          answerInput.classList.add("attention");
          answerInput.focus();
        } else if (mode === "math") {
          mf.classList.add("attention");
          mf.focus();
        } else if (mode === "set") {
          setInput.classList.add("attention");
          setInput.focus();
        } else if (mode === "matrix") {
          document.querySelector('#matrix [data-matrix-row]:first-child [data-matrix-column]').classList.add("attention");
          document.querySelector('#matrix [data-matrix-row]:first-child [data-matrix-column]').focus();
          setTimeout(() => {
            document.getElementById("submit-button").disabled = false;
          }, 3000);
        } else if (mode === "frq") {
          if (part) {
            if (document.querySelector(`[data-frq-part="${part}"]`).parentElement.nextElementSibling && (document.querySelector(`[data-frq-part="${part}"]`).parentElement.nextElementSibling.classList.contains('part'))) {
              document.querySelector(`[data-frq-part="${part}"]`).parentElement.nextElementSibling.querySelector('input').classList.add("attention");
              document.querySelector(`[data-frq-part="${part}"]`).parentElement.nextElementSibling.querySelector('input').focus();
            } else {
              document.querySelector(`[data-frq-part="${part}"]`).classList.add("attention");
              document.querySelector(`[data-frq-part="${part}"]`).focus();
            };
          } else {
            frqInput.classList.add("attention");
            frqInput.focus();
          };
        }
      }
      if (!question) {
        questionInput.classList.add("attention");
        questionInput.focus();
      }
    } else {
      ui.view("settings/code");
    }
    function submit() {
      submitClick(storage.get("code"), question, prettyAnswer);
      if ((mode === "math") && !multipleChoice) {
        storeClick(storage.get("code"), question, mf.value, "latex");
      } else if ((mode === "set") && !multipleChoice) {
        storeClick(storage.get("code"), question, answer, "array");
      } else if ((mode === "matrix") && !multipleChoice) {
        storeClick(storage.get("code"), question, answer, "matrix");
      } else if ((mode === "frq") && !multipleChoice) {
        storeClick(storage.get("code"), question, answer, "frq");
      } else {
        storeClick(storage.get("code"), question, answer, "text");
      }
      if (mode === "frq") {
        if (part) {
          if (document.querySelector(`[data-frq-part="${part}"]`).parentElement.nextElementSibling && (document.querySelector(`[data-frq-part="${part}"]`).parentElement.nextElementSibling.classList.contains('part'))) {
            document.querySelector(`[data-frq-part="${part}"]`).parentElement.nextElementSibling.querySelector('input').focus();
          } else {
            document.querySelector(`[data-frq-part="${part}"]`).focus();
          };
        } else {
          frqInput.focus();
        };
      } else {
        resetInputs();
      };
      // Show submit confirmation
      ui.modeless(`<i class="bi bi-check-lg"></i>`, storage.get("makeUpDate") ? "Submitted Makeup!" : "Submitted!");
    };
  };

  // Submit click
  document.getElementById("submit-button").addEventListener("click", () => processClick());

  // Save click
  document.querySelectorAll(".frq-parts .part button").forEach(button => button.addEventListener("click", () => processClick(button.getAttribute("data-save-part"))));

  // Remove attention ring when user types in either input
  questionInput.addEventListener("input", (e) => {
    e.target.classList.remove("attention");
  });
  answerInput.addEventListener("input", (e) => {
    e.target.classList.remove("attention");
  });
  mf.addEventListener("input", (e) => {
    e.target.classList.remove("attention");
  });

  // Prevent MathLive default behavior
  mf.addEventListener("keydown", (e) => {
    if (!e.key) return;
    if (e.ctrlKey && (e.key == "Enter")) e.preventDefault();
  });

  // Reset inputs to default state
  function resetInputs() {
    const mode = ui.getButtonSelectValue(document.getElementById("answer-mode-selector"));
    // Reset answer inputs
    questionInput.value = (ui.getButtonSelectValue(document.getElementById("answer-mode-selector")) === 'frq') ? "1" : "";
    answerInput.value = "";
    mf.value = "";
    setInputs = document.querySelectorAll('[data-set-input]');
    if (setInputs.length > 1) {
      var a = 0;
      setInputs.forEach(s => {
        if (a > 0) {
          s.remove();
        } else {
          s.value = '';
        }
        a++;
      });
    }
    document.querySelector('[data-answer-mode="set"] .button-grid:has([data-set-input])').style.flexWrap = 'nowrap';
    resetMatrix();
    frqInput.value = 4;
    // Switch input mode (exit multiple choice)
    answerMode(mode);
    multipleChoice = null;
    autocomplete.update();
    // Focus input element
    questionInput.focus();
  }

  // Cancel make up button
  document.getElementById("dismiss-makeup-button").addEventListener("click", () => {
    storage.set("makeUpDate", null);
    auth.syncPush("makeUpDate");
    ui.view("");
    ui.stopLoader();
  });

  // Submit to Google Forms
  function submitClick(code, question, answer, makeupDate = storage.get("makeUpDate")) {
    const fields = {
      "entry.1896388126": code,
      "entry.1232458460": makeupDate ? `${question} ${makeupDate}` : question,
      "entry.1065046570": answer,
    };
    const params = new URLSearchParams(fields).toString();
    const url = "https://docs.google.com/forms/d/e/1FAIpQLSfwDCxVqO2GuB4jhk9iAl7lzoA2TsRlX6hz052XkEHbLrbryg/formResponse?";
    return fetch(url + params, {
      method: "POST",
      mode: "no-cors",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
    });
  }

  // Limit seat code input to integers
  document.querySelector(".code-input").addEventListener("input", (e) => {
    e.target.value = parseInt(e.target.value) || "";
  });

  // Save seat code on enter
  document.querySelector(".code-input").addEventListener("keydown", (e) => {
    if (!e.key) return;
    if (e.key == "Enter") {
      e.preventDefault();
      setTimeout(() => {
        saveCode();
      }, 100);
    }
  });

  // Save seat code button
  document.getElementById("save-code-button").addEventListener("click", saveCode);

  // Save seat code
  async function saveCode() {
    const input = document.querySelector(".code-input").value;
    if (isAddingAccount()) {
      await submitAddedAccount(input);
      return;
    }
    // Tests for valid seat code
    const regex = /^[1-9][0-9][0-9]$/;
    if (regex.test(input)) {
      if (input.includes('0') || !/^[1-9][1-6][1-5]$/.test(input)) {
        ui.view("");
        var reservedSeatCodeModal = ui.modal({
          title: 'Reserved Seat Code',
          body: '<p>An invalid seat code was entered. Are you sure you want to use this code?</p>',
          buttons: [
            {
              text: 'Back',
              class: 'cancel-button',
              onclick: () => {
                ui.view("");
                ui.view("settings/code");
                document.querySelector(".code-input").focus();
              }
            },
            {
              text: `Use ${input}`,
              class: 'submit-button',
              onclick: async () => {
                if (storage.get("code") !== input) await auth.clearBulkLoad()
                  .catch(error => {
                    if (storage.get("developer")) {
                      alert(`Error @ clicker.js: ${error.message}`);
                    } else {
                      ui.reportBugModal(null, String(error.stack));
                    }
                  });
                if (window.__drawInstance && typeof window.__drawInstance.destroy === 'function') window.__drawInstance.destroy();
                storage.set("code", input);
                init();
                // Close all modals
                ui.view("");
                // Update URL parameters with seat code
                const params = new URLSearchParams(window.location.search);
                params.set("code", input);
              },
              close: true,
            },
          ],
        });
        reservedSeatCodeModal.querySelector('.submit-button').focus();
      } else {
        // Close all modals
        ui.view("");
        if (storage.get("code") !== input) await auth.clearBulkLoad()
          .catch(error => {
            if (storage.get("developer")) {
              alert(`Error @ clicker.js: ${error.message}`);
            } else {
              ui.reportBugModal(null, String(error.stack));
            }
          });
        if (window.__drawInstance && typeof window.__drawInstance.destroy === 'function') window.__drawInstance.destroy();
        storage.set("code", input);
        init();
        // Update URL parameters with seat code
        const params = new URLSearchParams(window.location.search);
        params.set("code", input);
      }
    } else {
      ui.view("");
      ui.alert("Error", "Seat code isn't possible");
    }
  }

  document.getElementById("link-seat-password")?.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      setTimeout(() => saveCode(), 0);
    }
  });

  // Update elements with new seat code
  async function updateCode() {
    ui.updateTitles();
    if (!auth.continueWithoutAPI) {
      try {
        if (!(await auth.bulkLoad(["course", "history"], storage.get("code"), storage.get("password")))) return;
        await storage.idbReady;
        const bulkLoad = (await storage.idbGet('cache')) || storage.get("cache") || {};
        ui.toast(`Welcome back${bulkLoad.name ? `, ${bulkLoad.name}` : ''}!`, 3000, "success", "bi bi-key");
        history = bulkLoad.history || [];
        var course = bulkLoad.course || {};
        themes.showBirthday(bulkLoad.birthday);
        maybeShowWrapped();
        if (document.querySelector('.alert')) {
          var clicker_announcement = JSON.parse(course.clicker_announcement || '{}');
          if ((clicker_announcement.image || clicker_announcement.title || clicker_announcement.content || clicker_announcement.link) && (clicker_announcement.expires ? new Date(`${clicker_announcement.expires}T${extendedSchedule[parseInt(storage.get("code").slice(0, 1))][1]}:00`) > new Date() : true)) {
            document.querySelector('.alert').removeAttribute('hidden');
            document.querySelector('.alert').classList = `alert ${clicker_announcement.layout || ''}`;
            if (clicker_announcement.image) {
              document.querySelector('.alert img').removeAttribute('hidden');
              document.querySelector('.alert img').src = clicker_announcement.image;
            } else {
              document.querySelector('.alert img').setAttribute('hidden', '');
            }
            document.querySelector('.alert h3').innerText = clicker_announcement.title || 'Announcement';
            if (clicker_announcement.content) {
              document.querySelector('.alert p').removeAttribute('hidden');
              document.querySelector('.alert p').innerText = clicker_announcement.content;
            } else {
              document.querySelector('.alert p').setAttribute('hidden', '');
            }
            if (clicker_announcement.link) {
              document.querySelector('.alert button').removeAttribute('hidden');
              document.querySelector('.alert button').innerHTML = `${clicker_announcement.linkTitle || 'Go'} <i class="bi bi-arrow-right-short"></i>`;
              document.querySelector('.alert button').addEventListener('click', () => {
                window.open(clicker_announcement.link, '_blank');
              });
            } else {
              document.querySelector('.alert button').setAttribute('hidden', '');
              document.querySelector('.alert button').removeEventListener('click', () => { });
            }
          } else {
            document.querySelector('.alert').setAttribute('hidden', '');
          }
        }
        if (bulkLoad.makeupsNeeded && bulkLoad.makeupsNeeded.length) {
          ui.toast(`You have ${bulkLoad.makeupsNeeded.length} missed day${(bulkLoad.makeupsNeeded.length === 1) ? '' : 's'}.`, 5000, "warning", "bi bi-exclamation-triangle-fill");
          document.querySelector('[data-modal-view="makeups"]').removeAttribute('hidden');
          const makeupsNeeded = document.getElementById('makeup-dates');
          if (makeupsNeeded) {
            makeupsNeeded.innerHTML = '';
            bulkLoad.makeupsNeeded.reverse().forEach(date => {
              const buttonGrid = document.createElement('div');
              buttonGrid.classList = 'button-grid';
              const dateElement = document.createElement('button');
              dateElement.classList = 'makeup-date';
              dateElement.style.width = '100%';
              var splitDate = date.split('-');
              var formattedDate = `${splitDate[1]}/${splitDate[2]}/${splitDate[0]}`;
              dateElement.innerHTML = formattedDate;
              dateElement.addEventListener('click', () => {
                if (document.querySelector('[data-modal-page="makeup"] #date-input')) document.querySelector('[data-modal-page="makeup"] #date-input').value = date;
                storage.set("makeUpDate", date);
                auth.syncPush("makeUpDate");
                ui.updateTitles();
                ui.view("");
              });
              buttonGrid.appendChild(dateElement);
              const courseRecording = JSON.parse(course.recordings).find(recording => recording.date === formattedDate);
              if (courseRecording) {
                const recordingElement = document.createElement('button');
                recordingElement.innerHTML = '<i class="bi bi-person-video3"></i>';
                recordingElement.addEventListener('click', () => {
                  window.open(courseRecording.link);
                });
                buttonGrid.appendChild(recordingElement);
              }
              makeupsNeeded.appendChild(buttonGrid);
            });
          }
        }
      } catch (error) {
        console.error(error);
      }
    } else {
      document.querySelector('#answer-mode-selector [data-value="draw"]').remove();
      document.querySelector('[data-answer-mode="draw"]').remove();
    }
    // Update history feed
    try {
      updateHistory();
    } catch (error) {
      console.error(error);
    }
    // Show clear data fix guide
    // if (storage.get("created")) {
    //   document.querySelector(`[data-modal-view="clear-data-fix"]`).remove();
    // } else {
    //   storage.set("created", Date.now());
    // }
    // Focus question input
    if (questionInput) questionInput.focus();
    // Focus answer input
    document.getElementById("answer-suggestion").addEventListener("click", () => answerInput.focus());
    document.querySelector("[data-sync]").addEventListener("click", () => auth.syncManual());
    const matchesCurrentPeriod = parseInt(storage.get("code").slice(0, 1)) === getExtendedPeriod() + 1;
    if ((new Date()).getDay() === 0 || (new Date()).getDay() === 6 || getExtendedPeriod() === -1) {
      ui.view("settings/makeup");
    } else if (!matchesCurrentPeriod) {
      ui.prompt("Mismatched seat code", `Your current seat code does not match the class period you are currently in (${(getExtendedPeriod() != -1) ? (getExtendedPeriod() + 1) : 'none'}). Responses may not be recorded correctly. Are you sure you would like to continue? To make up clicks, navigate to <b>Settings > Make Up Clicks</b>.`, [
        {
          text: "Change Code",
          close: true,
          onclick: () => {
            ui.view("settings/code");
          },
        },
        {
          text: "Continue Anyway",
          close: true,
          onclick: ui.stopLoader,
        },
      ]);
    } else if (matchesCurrentPeriod && storage.get("makeUpDate")) {
      ui.prompt("Currently in class", "You are making up clicks for the class you are currently in. Are you sure you want to continue making up clicks instead of returning to usual clicking?", [
        {
          text: "Do Not Make Up Clicks",
          close: true,
          onclick: () => {
            storage.set("makeUpDate", null);
            auth.syncPush("makeUpDate");
            ui.updateTitles();
            ui.view("");
            ui.stopLoader();
          },
        },
        {
          text: "Continue Anyway",
          close: true,
          onclick: ui.stopLoader,
        },
      ]);
    }
    // Render Theme Store
    themes.renderStore(domain)
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ clicker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
  }

  // Show multiple choice card
  document.querySelectorAll("[data-multiple-choice]").forEach((button) => {
    const descriptions = {
      "a": ["Agree", "True", "Yes"],
      "b": ["Disagree", "False", "No"],
      "c": ["Both", "Always"],
      "d": ["Neither", "Never"],
      "e": ["Sometimes", "Cannot be determined", "Does not exist"],
    };
    button.addEventListener("click", (e) => {
      const choice = e.target.getAttribute("data-multiple-choice");
      // Set content of multiple choice card
      const content = document.querySelector(`[data-answer-mode="choice"]>div`);
      content.innerHTML = `<p><b>Choice ${choice.toUpperCase()}</b></p>
  <p>Equivalent to submitting</p>
  <p>${descriptions[choice].join(", ")}</p>`;
      // Show multiple choice card
      answerMode("choice");
      multipleChoice = `CHOICE ${choice.toUpperCase()}`;
    });
  });

  // Hide multiple choice card
  document.getElementById("remove-choice-button").addEventListener("click", () => {
    answerMode(ui.getButtonSelectValue(document.getElementById("answer-mode-selector")));
    multipleChoice = null;
  });

  // Set answer mode
  function answerMode(mode) {
    const current = document.querySelector(`[data-answer-mode="${currentAnswerMode}"]`);
    const fromHeight = current?.getBoundingClientRect().height;

    if (currentAnswerMode == mode) return;
    document.querySelectorAll("[data-answer-mode]").forEach((item) => {
      if (item.getAttribute("data-answer-mode") == mode) {
        item.style.removeProperty("display");
      } else {
        item.style.display = "none";
      }
    });

    // Animate container
    const container = document.getElementById("answer-container");
    const target = document.querySelector(`[data-answer-mode="${mode}"]`);
    const toHeight = target.getBoundingClientRect().height;
    ui.animate(
      container,
      fromHeight
        ? {
          height: fromHeight + "px",
        }
        : undefined,
      {
        height: toHeight + "px",
      },
      500,
      false,
    );

    target?.querySelector('input, textarea, math-field')?.focus();

    currentAnswerMode = mode;
  }

  // Store click to storage and history
  function storeClick(code, question, answer, type) {
    const storageHistory = storage.get("history") || [];
    const timestamp = Date.now();
    storageHistory.push({
      "code": code,
      "question": question,
      "answer": answer,
      "timestamp": timestamp,
      "type": type || "text",
      "makeup": storage.get("makeUpDate") || null,
    });
    storage.set("history", storageHistory);
    try {
      updateHistory();
    } catch (error) {
      console.error(error);
    }
    try {
      fetch(`${domain}/record_click`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usr: storage.get("code"),
          pwd: storage.get("password"),
          question,
          answer,
          timestamp,
          type: type || "text",
          makeup: storage.get("makeUpDate") || null,
        }),
      });
    } catch (error) {
      console.error(error);
    }
  }

  document.getElementById("history-first")?.addEventListener("click", () => {
    historyIndex = getHistoryDates().length - 1;
    try {
      updateHistory();
    } catch (error) {
      console.error(error);
    }
  });

  document.getElementById("history-backward")?.addEventListener("click", () => {
    historyIndex++;
    try {
      updateHistory();
    } catch (error) {
      console.error(error);
    }
  });

  document.getElementById("history-forward")?.addEventListener("click", () => {
    historyIndex--;
    try {
      updateHistory();
    } catch (error) {
      console.error(error);
    }
  });

  document.getElementById("history-last")?.addEventListener("click", () => {
    historyIndex = 0;
    try {
      updateHistory();
    } catch (error) {
      console.error(error);
    }
  });

  // Count number of unique days
  function getHistoryDates() {
    const combinedHistory = [
      ...history.map(a => ({
        "code": String(a.code),
        "question": a.question,
        "answer": a.answer,
        "timestamp": Number(a.timestamp) || a.timestamp,
        "type": a.type,
        "makeup": a.makeup,
      })),
      ...(storage.get("history") || []).map(a => ({
        "code": String(a.code),
        "question": a.question,
        "answer": a.answer,
        "timestamp": Number(a.timestamp) || a.timestamp,
        "type": a.type,
        "makeup": a.makeup,
      }))
    ].filter((item, index, self) => index === self.findIndex(other => other.code === item.code && other.question === item.question && other.answer === item.answer && other.timestamp === item.timestamp && other.type === item.type && other.makeup === item.makeup)).sort((a, b) => a.timestamp - b.timestamp);
    const dates = combinedHistory.map((entry) => new Date(entry.timestamp).toISOString().split("T")[0]);
    const unique = [...new Set(dates)].reverse();
    return unique;
  }

  // Filter history by date
  function filterHistory() {
    const combinedHistory = [
      ...history.map(a => ({
        "code": String(a.code),
        "question": a.question,
        "answer": a.answer,
        "timestamp": Number(a.timestamp) || a.timestamp,
        "type": a.type,
        "makeup": a.makeup,
      })),
      ...(storage.get("history") || []).map(a => ({
        "code": String(a.code),
        "question": a.question,
        "answer": a.answer,
        "timestamp": Number(a.timestamp) || a.timestamp,
        "type": a.type,
        "makeup": a.makeup,
      }))
    ].filter((item, index, self) => index === self.findIndex(other => other.code === item.code && other.question === item.question && other.answer === item.answer && other.timestamp === item.timestamp && other.type === item.type && other.makeup === item.makeup)).sort((a, b) => a.timestamp - b.timestamp);
    var data = combinedHistory.map((entry) => {
      const day = new Date(entry.timestamp);
      const date = day.toISOString().split("T")[0];
      return { ...entry, day: day, date: date };
    });
    return data.filter((entry) => entry.date === getHistoryDates()[historyIndex]);
  }

  // Update history feed
  function updateHistory() {
    const combinedHistory = filterHistory();
    const date =
      combinedHistory[0] &&
      new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }).format(combinedHistory[0]?.day);

    // Update history navigation
    document.getElementById("history-first").disabled = historyIndex === getHistoryDates().length - 1;
    document.getElementById("history-backward").disabled =
      historyIndex === getHistoryDates().length - 1;
    document.getElementById("history-forward").disabled = historyIndex === 0;
    document.getElementById("history-last").disabled = historyIndex === 0;
    document.getElementById("history-date").textContent = date;

    const feed = document.getElementById("history-feed");
    if (combinedHistory.length != 0) {
      feed.innerHTML = "";
      combinedHistory.forEach((item) => {
        const button = document.createElement("button");
        const latex = item.type === "latex";
        const array = item.type === "array";
        const matrix = item.type === "matrix";
        const frq = item.type === "frq";
        if (latex) {
          button.innerHTML = `<p><b>${item.question}.</b> ${unixToTimeString(item.timestamp)} (${item.code})${item.makeup ? ` (Makeup for ${item.makeup.split(' ')[0]})` : ''}</p>\n${convertLatexToMarkup(item.answer)}\n<p class="hint">(Equation may not display properly)</p>`;
        } else if (array) {
          button.innerHTML = `<p><b>${item.question}.</b> ${unixToTimeString(item.timestamp)} (${item.code})${item.makeup ? ` (Makeup for ${item.makeup.split(' ')[0]})` : ''}</p>\n<p>${item.answer.slice(1, -1)}</p>`;
        } else if (matrix) {
          button.innerHTML = `<p><b>${item.question}.</b> ${unixToTimeString(item.timestamp)} (${item.code})${item.makeup ? ` (Makeup for ${item.makeup.split(' ')[0]})` : ''}</p>\n<p>${JSON.stringify((safeParseJSON(item.answer) || []).map(innerArray => innerArray.map(numString => String(numString)))).replaceAll('["', '[').replaceAll('","', ', ').replaceAll('"]', ']')}</p>`;
        } else if (frq) {
          button.innerHTML = `<p><b>${item.question}.</b> ${unixToTimeString(item.timestamp)} (${item.code})${item.makeup ? ` (Makeup for ${item.makeup.split(' ')[0]})` : ''}</p>\n<p>${item.answer}${(item.question === '1') ? '/9' : ''}</p>`;
        } else {
          button.innerHTML = `<p><b>${item.question}.</b> ${unixToTimeString(item.timestamp)} (${item.code})${item.makeup ? ` (Makeup for ${item.makeup.split(' ')[0]})` : ''}</p>\n<p>${item.answer}</p>`;
        }
        feed.prepend(button);
        renderMathInElement(button);
        // Resubmit click
        button.addEventListener("click", () => {
          if (document.querySelector('.clicker.chain-active')) document.getElementById('chain-toggle').click();
          questionInput.value = item.question;
          ui.view("");
          if (latex) {
            answerMode("math");
            ui.setButtonSelectValue(document.getElementById("answer-mode-selector"), "math");
            mf.value = item.answer;
          } else if (array) {
            answerMode("set");
            ui.setButtonSelectValue(document.getElementById("answer-mode-selector"), "set");
            resetSetInput();
            restoredSetType = "brackets";
            switch (item.answer.slice(0, 1)) {
              case "<":
                restoredSetType = "vector";
                break;
              case "[":
                restoredSetType = "array";
                break;
              case "(":
                restoredSetType = "coordinate";
                break;
              case "⟨":
                restoredSetType = "product";
                break;
              default:
                break;
            };
            ui.setButtonSelectValue(document.getElementById("set-type-selector"), restoredSetType);
            var i = 0;
            item.answer.slice(1, -1).split(', ').forEach(a => {
              setInputs = document.querySelectorAll("[data-set-input]");
              setInputs[i].value = a;
              i++;
              if (i < item.answer.slice(1, -1).split(', ').length) addSet();
            });
          } else if (matrix) {
            answerMode("matrix");
            ui.setButtonSelectValue(document.getElementById("answer-mode-selector"), "matrix");
            resetMatrix();
            var rows = safeParseJSON(item.answer) || [];
            if (rows.length != 2) {
              if (rows.length === 1) {
                removeRow();
              } else {
                for (let i = 0; i < rows.length - 2; i++) {
                  addRow();
                }
              }
            }
            var columns = rows[0].length;
            if (columns != 2) {
              if (columns === 1) {
                removeColumn();
              } else {
                for (let i = 0; i < columns - 2; i++) {
                  addColumn();
                }
              }
            }
            var matrixRows = document.querySelectorAll('#matrix [data-matrix-row]');
            for (let i = 0; i < rows.length; i++) {
              for (let j = 0; j < rows[i].length; j++) {
                matrixRows[i].querySelectorAll('[data-matrix-column]')[j].value = rows[i][j];
              }
            }
            matrixRows[matrixRows.length - 1].lastChild.focus();
          } else if (frq) {
            answerMode("frq");
            ui.setButtonSelectValue(document.getElementById("answer-mode-selector"), "frq");
            questionInput.value = '1';
            if (item.question === '1') {
              frqInput.value = item.answer;
              document.querySelector('[data-answer-mode="frq"] h1').innerText = item.answer;
              frqInput.focus();
            } else {
              if (document.querySelector(`[data-frq-part="${item.question}"]`)) {
                document.querySelector(`[data-frq-part="${item.question}"]`).value = item.answer;
                document.querySelector(`[data-frq-part="${item.question}"]`).focus();
              } else {
                while (!document.querySelector(`[data-frq-part="${item.question}"]`)) {
                  addPart();
                };
                document.querySelector(`[data-frq-part="${item.question}"]`).value = item.answer;
                document.querySelector(`[data-frq-part="${item.question}"]`).focus();
              };
            };
          } else {
            answerMode("input");
            ui.setButtonSelectValue(document.getElementById("answer-mode-selector"), "input");
            const choice = item.answer.match(/^CHOICE ([A-E])$/);
            if (!choice) {
              answerInput.value = item.answer;
            } else {
              document.querySelector(`[data-multiple-choice="${choice[1].toLowerCase()}"]`).click();
            }
            questionInput.focus();
            autocomplete.update();
          }
        });
      });
    } else {
      feed.innerHTML = "<p>Submitted clicks will show up here!</p>";
    }
  }

  // Reset modals
  const resets = {
    "history": () => {
      ui.prompt("Clear local history?", "This action cannot be reversed!", [
        {
          text: "Cancel",
          close: true,
        },
        {
          text: "Clear",
          close: true,
          onclick: () => {
            storage.delete("history");
            window.location.reload();
          },
        },
      ]);
    },
    "all": () => {
      ui.prompt("Reset all settings?", "This action cannot be reversed!", [
        {
          text: "Cancel",
          close: true,
        },
        {
          text: "Reset",
          close: true,
          onclick: () => {
            storage.obliterate();
            window.location.reload();
          },
        },
      ]);
    },
  };

  // Show reset modal
  document.querySelectorAll("[data-reset]").forEach((button) => {
    button.addEventListener("click", async (e) => {
      if (e.target.getAttribute("data-reset") === 'cache') {
        var timestamp = new Date().getTime();
        storage.set("cacheBust", true);
        document.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
          link.setAttribute("href", `${link.getAttribute("href")}?_=${timestamp}`);
        });
        document.querySelectorAll("script[src]").forEach(script => {
          script.setAttribute("src", `${script.getAttribute("src")}?_=${timestamp}`);
        });
        await storage.idbReady;
        storage.idbDelete("cache").catch((e) => console.error('IDB delete failed', e));
        storage.delete("lastBulkLoad");
      } else {
        resets[e.target.getAttribute("data-reset")]();
      };
    });
  });

  if (storage.get("cacheBust")) {
    var timestamp = new Date().getTime();
    document.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
      link.setAttribute("href", `${link.getAttribute("href")}?${timestamp}`);
    });
    document.querySelectorAll("script[src]").forEach(script => {
      script.setAttribute("src", `${script.getAttribute("src")}?_=${timestamp}`);
    });
  }

  // Disable developer mode button
  if (storage.get("developer")) {
    document.querySelector(`[data-modal-page="reset"]`).append(
      new Element("button", "Disable Developer Mode", {
        "click": () => {
          storage.delete("developer");
        },
      }).element,
    );
  }

  const answerLabel = document.querySelector(`label[for="answer-input"]`);

  // Select answer mode
  document.getElementById("answer-mode-selector").addEventListener("input", (e) => {
    const mode = e.detail;
    answerMode(mode);
    document.getElementById("submit-button").removeAttribute("hidden");
    if (mode === "input") {
      answerLabel.setAttribute("for", "answer-input");
    } else if (mode === "math") {
      answerLabel.setAttribute("for", "math-input");
    } else if (mode === "set") {
      answerLabel.setAttribute("for", "set-input");
    } else if (mode === "matrix") {
      answerLabel.setAttribute("for", "matrix");
    } else if (mode === "frq") {
      answerLabel.setAttribute("for", "frq-input");
    } else if (mode === "draw") {
      answerLabel.setAttribute("for", "draw-input");
      draw.connect(HTTPSockServerDomain);
      document.getElementById("submit-button").setAttribute("hidden", "");
    }
    if ((mode !== "draw") && drawLoaded) {
      draw.close();
      drawLoaded = false;
    }
  });

  // Select set type
  document.getElementById("set-type-selector").addEventListener("input", (e) => {
    const mode = e.detail;
    currentSetType = mode;
  });

  setInputs = document.querySelectorAll('[data-set-input]');

  // Add set input
  if (document.querySelector("[data-add-set-input]")) {
    document.querySelector("[data-add-set-input]").addEventListener("click", addSet);
  }

  function addSet() {
    setInputs = document.querySelectorAll('[data-set-input]');
    highestDataElement = null;
    setInputs.forEach(element => {
      if (highestDataElement === null || parseInt(element.getAttribute('data-set-input'), 10) > parseInt(highestDataElement.getAttribute('data-set-input'), 10)) highestDataElement = element;
    });
    if (highestDataElement !== null) {
      var newSetInput = document.createElement('input');
      newSetInput.setAttribute('type', 'text');
      newSetInput.setAttribute('autocomplete', 'off');
      newSetInput.setAttribute('data-set-input', Number(highestDataElement.getAttribute('data-set-input')) + 1);
      const buttonGrid = document.querySelector('[data-answer-mode="set"] .button-grid:has([id="set-input"])');
      if (!buttonGrid) return;
      const insertBeforePosition = buttonGrid.children.length - 2;
      if (insertBeforePosition > 0) {
        buttonGrid.insertBefore(newSetInput, buttonGrid.children[insertBeforePosition]);
      } else {
        buttonGrid.appendChild(newSetInput);
      }
      buttonGrid.style.flexWrap = (setInputs.length > 9) ? 'wrap' : 'nowrap';
      newSetInput.focus();
      document.querySelector("[data-remove-set-input]").disabled = false;
    }
  }

  // Remove set input
  if (document.querySelector("[data-remove-set-input]")) {
    document.querySelector("[data-remove-set-input]").addEventListener("click", removeSet);
  }

  function removeSet() {
    setInputs = document.querySelectorAll('[data-set-input]');
    if (setInputs.length > 1) {
      highestDataElement = null;
      setInputs.forEach(element => {
        if (highestDataElement === null || parseInt(element.getAttribute('data-set-input'), 10) > parseInt(highestDataElement.getAttribute('data-set-input'), 10)) highestDataElement = element;
      });
      if (highestDataElement !== null) highestDataElement.remove();
    }
    if (setInputs.length === 2) document.querySelector("[data-remove-set-input]").disabled = true;
    document.querySelector('[data-answer-mode="set"] .button-grid:has([data-set-input])').style.flexWrap = (setInputs.length < 12) ? 'nowrap' : 'wrap';
  }

  function resetSetInput() {
    ui.setButtonSelectValue(document.getElementById("set-type-selector"), "brackets");
    document.querySelector('[data-answer-mode="set"] .button-grid:has([data-set-input])').innerHTML = '<input type="text" autocomplete="off" id="set-input" data-set-input="1" /><button square data-add-set-input><i class="bi bi-plus"></i></button><button square data-remove-set-input disabled><i class="bi bi-dash"></i></button>';
    if (document.querySelector("[data-add-set-input]")) {
      document.querySelector("[data-add-set-input]").addEventListener("click", addSet);
    }
    if (document.querySelector("[data-remove-set-input]")) {
      document.querySelector("[data-remove-set-input]").addEventListener("click", removeSet);
    }
  }

  //Change FRQ choice
  frqInput.addEventListener("change", (input) => {
    document.querySelector('[data-answer-mode="frq"] h1').innerText = input.target.value;
  });

  frqInput.addEventListener("input", (input) => {
    document.querySelector('[data-answer-mode="frq"] h1').innerText = input.target.value;
  });

  // Add FRQ part
  if (document.querySelector("[data-add-frq-part]")) {
    document.querySelector("[data-add-frq-part]").addEventListener("click", addPart);
  }

  function addPart() {
    frqPartInputs = document.querySelectorAll('.frq-parts .part input');
    highestDataElement = frqPartInputs[frqPartInputs.length - 1];
    var newPartLetter = String.fromCharCode(highestDataElement.getAttribute('data-frq-part').charCodeAt(0) + 1);
    var newFRQPart = document.createElement('div');
    newFRQPart.classList = 'part';
    newFRQPart.innerHTML = `<div class="prefix">${newPartLetter}.</div>
          <input type="text" autocomplete="off" data-frq-part="${newPartLetter}" />
          <button data-save-part="${newPartLetter}">Save</button>`;
    document.querySelector('.frq-parts').insertBefore(newFRQPart, document.querySelector('.frq-parts').children[document.querySelector('.frq-parts').children.length - 1]);
    frqParts = document.querySelectorAll('.frq-parts .part');
    highestDataElement = frqParts[frqParts.length - 1];
    highestDataElement.querySelector('button').addEventListener("click", () => processClick(newPartLetter))
    highestDataElement.querySelector('input').focus();
    document.querySelector("[data-remove-frq-part]").disabled = false;
    if (newPartLetter === 'z') document.querySelector("[data-add-frq-part]").disabled = true;
  }

  // Remove FRQ part
  if (document.querySelector("[data-remove-frq-part]")) {
    document.querySelector("[data-remove-frq-part]").addEventListener("click", removePart);
  }

  function removePart() {
    frqParts = document.querySelectorAll('.frq-parts .part');
    if (frqParts.length > 4) frqParts[frqParts.length - 1].remove();
    if (frqParts.length === 5) document.querySelector("[data-remove-frq-part]").disabled = true;
  }

  // Add matrix column
  if (document.querySelector("[data-add-matrix-column]")) document.querySelector("[data-add-matrix-column]").addEventListener("click", addColumn);

  function addColumn() {
    var rows = [...document.getElementById('matrix').children];
    rows.forEach(row => {
      var newColumn = document.createElement('input');
      newColumn.setAttribute('type', 'text');
      newColumn.setAttribute('autocomplete', 'off');
      newColumn.classList.add('matrix-column');
      newColumn.setAttribute('data-matrix-column', row.children.length + 1);
      row.appendChild(newColumn);
    });
    rows[0].lastElementChild.focus();
    var columns = document.querySelectorAll('#matrix [data-matrix-row]:first-child [data-matrix-column]');
    if (columns.length === 10) document.querySelector("[data-add-matrix-column]").disabled = true;
    document.querySelector("[data-remove-matrix-column]").disabled = false;
  }

  // Remove matrix column
  if (document.querySelector("[data-remove-matrix-column]")) document.querySelector("[data-remove-matrix-column]").addEventListener("click", removeColumn);

  function removeColumn() {
    var rows = [...document.getElementById('matrix').children];
    rows.forEach(row => {
      var lastColumn = row.lastElementChild;
      if (lastColumn) lastColumn.remove();
    });
    if (rows[0].children.length < 10) document.querySelector("[data-add-matrix-column]").disabled = false;
    if (rows[0].children.length === 1) document.querySelector("[data-remove-matrix-column]").disabled = true;
  }

  // Add matrix row
  if (document.querySelector("[data-add-matrix-row]")) document.querySelector("[data-add-matrix-row]").addEventListener("click", addRow);

  function addRow() {
    var newRow = document.createElement('div');
    newRow.classList.add('row');
    newRow.setAttribute('data-matrix-row', document.querySelectorAll('[data-matrix-row]').length + 1);
    var columns = document.querySelectorAll('[data-matrix-row]:first-child [data-matrix-column]');
    columns.forEach(column => {
      var newColumn = document.createElement('input');
      newColumn.setAttribute('type', 'text');
      newColumn.setAttribute('autocomplete', 'off');
      newColumn.classList.add('matrix-column');
      newColumn.setAttribute('data-matrix-column', column.getAttribute('data-matrix-column'));
      newRow.appendChild(newColumn);
    });
    document.getElementById('matrix').appendChild(newRow);
    newRow.firstElementChild.focus();
    var rows = document.querySelectorAll('[data-matrix-row]');
    if (rows.length === 10) document.querySelector("[data-add-matrix-row]").disabled = true;
    document.querySelector("[data-remove-matrix-row]").disabled = false;
  }

  // Remove matrix row
  if (document.querySelector("[data-remove-matrix-row]")) document.querySelector("[data-remove-matrix-row]").addEventListener("click", removeRow);

  function removeRow() {
    var rows = document.querySelectorAll('[data-matrix-row]');
    if (rows.length > 1) {
      var lastRow = rows[rows.length - 1];
      lastRow.remove();
      if (rows.length < 10) document.querySelector("[data-add-matrix-row]").disabled = false;
      if (rows.length === 2) document.querySelector("[data-remove-matrix-row]").disabled = true;
    }
  }

  document.getElementById('matrix')?.addEventListener('keydown', event => {
    if (!event.key) return;
    const cell = event.target;
    if (!(cell instanceof HTMLInputElement) || !cell.matches('[data-matrix-column]')) return;
    const rows = [...document.querySelectorAll('#matrix [data-matrix-row]')];
    const rowIndex = rows.indexOf(cell.closest('[data-matrix-row]'));
    const columns = [...rows[rowIndex].querySelectorAll('[data-matrix-column]')];
    const columnIndex = columns.indexOf(cell);
    let nextRow = rowIndex;
    let nextColumn = columnIndex;
    if (event.key === 'ArrowLeft') {
      if ((cell.selectionStart !== cell.selectionEnd) || (cell.selectionStart !== 0)) return;
      nextColumn--;
    } else if (event.key === 'ArrowRight') {
      if ((cell.selectionStart !== cell.selectionEnd) || (cell.selectionEnd !== cell.value.length)) return;
      nextColumn++;
    } else if (event.key === 'ArrowUp') {
      nextRow--;
    } else if (event.key === 'ArrowDown') {
      nextRow++;
    } else {
      return;
    }
    const next = rows[nextRow]?.querySelectorAll('[data-matrix-column]')[nextColumn];
    if (!next) return;
    event.preventDefault();
    next.focus();
    const position = (event.key === 'ArrowLeft') ? next.value.length : ((event.key === 'ArrowRight') ? 0 : Math.min(cell.selectionStart, next.value.length));
    next.setSelectionRange(position, position);
  });

  function getMatrixValues() {
    return [...document.querySelectorAll('#matrix [data-matrix-row]')].map(row =>
      [...row.querySelectorAll('[data-matrix-column]')].map(input => input.value));
  }

  function setMatrixValues(values) {
    const matrix = document.getElementById('matrix');
    matrix.innerHTML = '';
    values.forEach((values, rowIndex) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.dataset.matrixRow = rowIndex + 1;
      values.forEach((value, columnIndex) => {
        const input = document.createElement('input');
        input.type = 'text';
        input.autocomplete = 'off';
        input.className = 'matrix-column';
        input.dataset.matrixColumn = columnIndex + 1;
        input.value = String(value);
        row.appendChild(input);
      });
      matrix.appendChild(row);
    });
    document.querySelector('[data-add-matrix-column]').disabled = values[0].length === 10;
    document.querySelector('[data-remove-matrix-column]').disabled = values[0].length === 1;
    document.querySelector('[data-add-matrix-row]').disabled = values.length === 10;
    document.querySelector('[data-remove-matrix-row]').disabled = values.length === 1;
    matrix.querySelector('[data-matrix-column]')?.focus();
  }

  document.getElementById('matrix')?.addEventListener('paste', event => {
    if (!(event.target instanceof HTMLInputElement) || !event.target.matches('[data-matrix-column]')) return;
    try {
      const values = JSON.parse(event.clipboardData?.getData('text') || '');
      if (!Array.isArray(values) || !values.length || (values.length > 10) || !values.every(row =>
        Array.isArray(row) && row.length && (row.length <= 10) && (row.length === values[0].length) &&
        row.every(value => ['string', 'number', 'boolean'].includes(typeof value)))) return;
      event.preventDefault();
      setMatrixValues(values);
      ui.toast('Pasted matrix from clipboard.', 3000, "success", "bi bi-copy");
    } catch { }
  });

  document.querySelector('[data-copy-matrix]')?.addEventListener('click', async () => {
    await navigator.clipboard.writeText(JSON.stringify(getMatrixValues()));
    ui.toast('Copied matrix to clipboard.', 3000, "success", "bi bi-copy");
  });

  function resetMatrix() {
    var matrix = document.getElementById('matrix');
    matrix.innerHTML = '<div class="row" data-matrix-row="1"><input type="text" autocomplete="off" class="matrix-column" data-matrix-column="1" /><input type="text" autocomplete="off" class="matrix-column" data-matrix-column="2" /></div><div class="row" data-matrix-row="2"><input type="text" autocomplete="off" class="matrix-column" data-matrix-column="1" /><input type="text" autocomplete="off" class="matrix-column" data-matrix-column="2" /></div>';
    document.querySelectorAll('[data-answer-mode="matrix"] .button-grid')[1].innerHTML = '<button square data-add-matrix-column tooltip="Add Matrix Column"><i class="bi bi-arrow-90deg-left rotate-right"></i></button><button square data-remove-matrix-column tooltip="Remove Matrix Column"><i class="bi bi-x"></i></button>';
    document.querySelectorAll('[data-answer-mode="matrix"] .button-grid')[2].innerHTML = '<button square data-add-matrix-row tooltip="Add Matrix Row"><i class="bi bi-arrow-return-left"></i></button><button square data-remove-matrix-row tooltip="Remove Matrix Row"><i class="bi bi-x"></i></button>';
    if (document.querySelector("[data-add-matrix-column]")) document.querySelector("[data-add-matrix-column]").addEventListener("click", addColumn);
    if (document.querySelector("[data-remove-matrix-column]")) document.querySelector("[data-remove-matrix-column]").addEventListener("click", removeColumn);
    if (document.querySelector("[data-add-matrix-row]")) document.querySelector("[data-add-matrix-row]").addEventListener("click", addRow);
    if (document.querySelector("[data-remove-matrix-row]")) document.querySelector("[data-remove-matrix-row]").addEventListener("click", removeRow);
  }

  async function saveBirthday() {
    const birthday = document.getElementById("birthday-input").value;
    const response = await fetch(`${domain}/birthday`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usr: storage.get("code"), pwd: storage.get("password"), birthday }),
    });
    if (!response.ok) throw new Error("Unable to save birthday.");
    ui.view("");
    ui.toast("Birthday saved.", 3000, "success", "bi bi-check-lg");
  }

  document.getElementById("save-birthday-button")?.addEventListener("click", () => {
    saveBirthday().catch(() => ui.view("api-fail"));
  });
} catch (error) {
  if (storage.get("developer")) {
    alert(`Error @ clicker.js: ${error.message}`);
  } else {
    ui.reportBugModal(null, String(error.stack));
  }
  throw error;
};

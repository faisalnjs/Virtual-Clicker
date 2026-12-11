import { toast } from '/src/modules/ui.js';

export function initializeClickChain({ onSubmit, onActivate, captureEditor, restoreEditor, serializeEditor }) {
  const clicker = document.querySelector('.clicker');
  const toggle = document.getElementById('chain-toggle');
  const panel = document.getElementById('click-chain');
  const tabs = document.getElementById('chain-tabs');
  const list = document.getElementById('chain-tab-list');
  const remove = document.getElementById('remove-chain-part');
  const add = document.getElementById('add-chain-part');
  const submit = document.getElementById('submit-chain');
  const question = document.getElementById('question-input');
  let parts = [];
  let active = 0;
  let singleEditor;
  let drag = null;
  let suppressClick = false;

  list.addEventListener('mousedown', event => {
    if (event.button !== 0 || event.target.closest('input') || event.clientY >= list.getBoundingClientRect().top + list.clientHeight) return;
    drag = { x: event.clientX, scroll: list.scrollLeft, moved: false };
    suppressClick = false;
  });
  window.addEventListener('mousemove', event => {
    if (!drag) return;
    const distance = event.clientX - drag.x;
    if (Math.abs(distance) > 5) drag.moved = true;
    if (drag.moved) {
      list.classList.add('dragging');
      list.scrollLeft = drag.scroll - distance;
      event.preventDefault();
    }
  });
  window.addEventListener('mouseup', () => {
    if (!drag) return;
    suppressClick = drag.moved;
    drag = null;
    list.classList.remove('dragging');
  });
  list.addEventListener('click', event => {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  function render() {
    list.replaceChildren();
    parts.forEach((part, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(index === active));
      button.textContent = `${question.value.trim()}${part.suffix}` || 'Part';
      button.addEventListener('click', () => select(index));
      button.addEventListener('dblclick', () => editSuffix(index));
      list.append(button);
    });
    remove.disabled = parts.length === 1;
    add.disabled = parts.length >= 26;
  }

  function select(index) {
    if (index === active) return;
    parts[active].editor = captureEditor();
    active = index;
    restoreEditor(parts[active].editor);
    [...list.children].forEach((button, position) => button.setAttribute('aria-selected', String(position === active)));
  }

  function editSuffix(index) {
    const button = list.children[index];
    if (!button || button.tagName !== 'BUTTON') return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'chain-tab-edit';
    input.maxLength = 2;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Question part');
    input.value = parts[index].suffix;
    button.replaceWith(input);
    const save = () => {
      parts[index].suffix = input.value.trim().toLowerCase();
      button.textContent = `${question.value.trim()}${parts[index].suffix}` || 'Part';
      input.replaceWith(button);
    };
    input.addEventListener('blur', save, { once: true });
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        input.blur();
        button.focus();
      }
    });
    input.focus();
    input.select();
  }

  toggle.addEventListener('click', () => {
    const enabled = !clicker.classList.contains('chain-active');
    if (enabled) {
      onActivate?.();
      singleEditor = captureEditor();
      if (!parts.length) parts.push({ suffix: 'a', editor: captureEditor() });
      restoreEditor(parts[active].editor);
    } else {
      parts[active].editor = captureEditor();
      restoreEditor(singleEditor);
    }
    clicker.classList.toggle('chain-active', enabled);
    panel.hidden = !enabled;
    tabs.hidden = !enabled;
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.innerHTML = enabled ? '<i class="bi bi-collection-fill"></i>' : '<i class="bi bi-collection"></i>';
    if (enabled) render();
  });

  question.addEventListener('input', () => { if (parts.length) render(); });
  add.addEventListener('click', () => {
    if (parts.length >= 26) return;
    parts[active].editor = captureEditor();
    const numbers = parts.map(part => part.suffix.trim().toLowerCase()).filter(value => /^[a-z]{1,2}$/.test(value)).map(value => [...value].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 96, 0));
    const next = Math.max(0, ...numbers) + 1;
    const label = next <= 702 ? (next > 26 ? String.fromCharCode(96 + Math.floor((next - 1) / 26)) : '') + String.fromCharCode(97 + (next - 1) % 26) : '';
    parts.push({ suffix: label, editor: null });
    active = parts.length - 1;
    restoreEditor(null);
    render();
    list.scrollLeft = list.scrollWidth;
  });
  remove.addEventListener('click', () => {
    if (parts.length === 1) return;
    parts.splice(active, 1);
    active = Math.min(active, parts.length - 1);
    restoreEditor(parts[active].editor);
    render();
  });
  submit.addEventListener('click', async () => {
    const base = question.value.trim().replaceAll(' ', '');
    if (!/^\d{1,10}$/.test(base)) {
      toast('Enter a question number using up to 10 digits.', 5000, 'error', 'bi bi-hash');
      question.focus();
      return;
    }
    parts[active].editor = captureEditor();
    const responses = [];
    const seen = new Set();
    for (let index = 0; index < parts.length; index++) {
      const part = parts[index].suffix.trim().toLowerCase();
      if (!/^[a-z]{1,2}$/.test(part) || seen.has(part)) {
        select(index);
        toast('Enter a unique letter or pair of letters for each part.', 5000, 'error', 'bi bi-pencil');
        editSuffix(index);
        return;
      }
      seen.add(part);
      const answer = serializeEditor(parts[index].editor);
      if (!answer.answer || !answer.pretty) {
        select(index);
        toast(`Complete the answer for ${base}${part}.`, 5000, 'error', 'bi bi-pencil');
        return;
      }
      const { subparts, ...response } = answer;
      responses.push({ question: `${base}${part}`, ...response });
      if (subparts) {
        for (const [subindex, value] of subparts.entries()) {
          if (!value.trim()) continue;
          if (part.length !== 1) {
            select(index);
            toast('FRQ parts with answers require a single-letter part label.', 5000, 'error', 'bi bi-pencil');
            return;
          }
          responses.push({ question: `${base}${part}${String.fromCharCode(97 + subindex)}`, answer: value.trim(), pretty: value.trim(), type: 'frq' });
        }
      }
    }
    if (responses.length > 26 || new Set(responses.map(response => response.question)).size !== responses.length) {
      toast('Use at most 26 distinct responses, including FRQ subparts.', 5000, 'error', 'bi bi-pencil');
      return;
    }
    submit.disabled = true;
    try {
      const sent = await onSubmit(responses);
      if (sent) toast('All parts submitted. You can edit and submit them again.', 5000, 'success', 'bi bi-check-circle');
    } catch (error) {
      toast(error.message || 'Could not submit the parts. Please try again.', 5000, 'error', 'bi bi-x-circle');
    } finally {
      submit.disabled = false;
    }
  });
}

import { convertLatexToAsciiMath } from 'mathlive';

export function initializeClickChain({ onSubmit, onActivate }) {
  const clicker = document.querySelector('.clicker');
  const toggle = document.getElementById('chain-toggle');
  const panel = document.getElementById('click-chain');
  const grid = document.getElementById('click-chain-grid');
  const question = document.getElementById('question-input');
  const add = document.getElementById('add-chain-part');
  const submit = document.getElementById('submit-chain');
  const status = document.getElementById('chain-status');

  function updateLabels() {
    for (const card of grid.children) {
      card.querySelector('.chain-question').textContent = `${question.value.trim()}`;
    }
  }

  question.addEventListener('input', updateLabels);

  toggle.addEventListener('click', () => {
    const active = !clicker.classList.contains('chain-active');
    if (active) onActivate?.();
    clicker.classList.toggle('chain-active', active);
    panel.hidden = !active;
    toggle.setAttribute('aria-pressed', String(active));
  });

  function addPart() {
    if (grid.children.length >= 26) return;
    const card = document.createElement('article');
    card.className = 'chain-part';
    card.innerHTML = `<div class="chain-part-header"><strong class="chain-question"></strong><input class="chain-suffix" type="text" maxlength="2" autocomplete="off" aria-label="Question part"><button type="button" class="chain-remove" aria-label="Remove part"><i class="bi bi-x-lg"></i></button></div>
      <label>Answer mode <select class="chain-mode"><option value="text">Text</option><option value="choice">Multiple Choice</option><option value="math">Math</option><option value="set">Set</option><option value="matrix">Matrix</option><option value="frq">FRQ Score</option></select></label>
      <div class="chain-answer" data-mode="text"><label>Answer<textarea rows="3" autocomplete="off"></textarea></label></div>
      <div class="chain-answer" data-mode="choice" hidden><label>Answer<select><option value="">Choose an answer</option><option>A</option><option>B</option><option>C</option><option>D</option><option>E</option></select></label></div>
      <div class="chain-answer" data-mode="math" hidden><label>Answer<math-field></math-field></label></div>
      <div class="chain-answer" data-mode="set" hidden><label>Set type<select><option value="brackets">{ Brackets }</option><option value="vector">&lt; Vector &gt;</option><option value="array">[ Array ]</option><option value="coordinate">( Coordinate )</option><option value="product">⟨ Product ⟩</option></select></label><span>Items</span><div class="chain-set-items"><input type="text" autocomplete="off" aria-label="Set item 1"><button type="button" square class="chain-set-add" aria-label="Add set item" tooltip="Add Set Item"><i class="bi bi-plus"></i></button><button type="button" square class="chain-set-remove" aria-label="Remove set item" tooltip="Remove Set Item" disabled><i class="bi bi-dash"></i></button></div></div>
      <div class="chain-answer" data-mode="matrix" hidden><span>Matrix</span><div class="chain-matrix"></div><div class="button-grid"><button type="button" data-matrix-add-row>Add row</button><button type="button" data-matrix-remove-row>Remove row</button></div><div class="button-grid"><button type="button" data-matrix-add-column>Add column</button><button type="button" data-matrix-remove-column>Remove column</button></div></div>
      <div class="chain-answer" data-mode="frq" hidden><label>Score: <output>4</output> / 9<input type="range" min="0" max="9" value="4" step="1"></label></div>`;
    const suffix = card.querySelector('.chain-suffix');
    const used = [...grid.querySelectorAll('.chain-suffix')].map(input => input.value.trim().toLowerCase()).filter(value => /^[a-z]{1,2}$/.test(value));
    const last = Math.max(0, ...used.map(value => [...value].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 96, 0)));
    const next = last + 1;
    suffix.value = next <= 702 ? (next > 26 ? String.fromCharCode(96 + Math.floor((next - 1) / 26)) : '') + String.fromCharCode(97 + (next - 1) % 26) : '';
    suffix.addEventListener('input', updateLabels);
    const mode = card.querySelector('.chain-mode');
    mode.addEventListener('change', () => {
      card.querySelectorAll('.chain-answer').forEach(element => { element.hidden = element.dataset.mode !== mode.value; });
    });
    card.querySelector('.chain-remove').addEventListener('click', () => {
      if (grid.children.length === 1) return;
      card.remove();
      add.disabled = false;
    });
    const setItems = card.querySelector('.chain-set-items');
    const setAdd = card.querySelector('.chain-set-add');
    const setRemove = card.querySelector('.chain-set-remove');
    setAdd.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'text';
      input.autocomplete = 'off';
      input.setAttribute('aria-label', `Set item ${setItems.querySelectorAll('input').length + 1}`);
      setItems.insertBefore(input, setAdd);
      setRemove.disabled = false;
      input.focus();
    });
    setRemove.addEventListener('click', () => {
      const inputs = setItems.querySelectorAll('input');
      if (inputs.length > 1) inputs[inputs.length - 1].remove();
      setRemove.disabled = setItems.querySelectorAll('input').length === 1;
    });
    const matrix = card.querySelector('.chain-matrix');
    function addRow() {
      const count = matrix.firstElementChild?.children.length || 2;
      const row = document.createElement('div');
      row.className = 'chain-matrix-row';
      for (let index = 0; index < count; index++) {
        const input = document.createElement('input');
        input.type = 'text';
        input.autocomplete = 'off';
        input.setAttribute('aria-label', `Matrix row ${matrix.children.length + 1}, column ${index + 1}`);
        row.append(input);
      }
      matrix.append(row);
    }
    addRow();
    addRow();
    card.querySelector('[data-matrix-add-row]').addEventListener('click', () => { if (matrix.children.length < 8) addRow(); });
    card.querySelector('[data-matrix-remove-row]').addEventListener('click', () => { if (matrix.children.length > 1) matrix.lastElementChild.remove(); });
    card.querySelector('[data-matrix-add-column]').addEventListener('click', () => {
      if (matrix.firstElementChild.children.length >= 8) return;
      [...matrix.children].forEach((row, index) => {
        const input = document.createElement('input');
        input.type = 'text';
        input.autocomplete = 'off';
        input.setAttribute('aria-label', `Matrix row ${index + 1}, column ${row.children.length + 1}`);
        row.append(input);
      });
    });
    card.querySelector('[data-matrix-remove-column]').addEventListener('click', () => {
      if (matrix.firstElementChild.children.length > 1) [...matrix.children].forEach(row => row.lastElementChild.remove());
    });
    const score = card.querySelector('[data-mode="frq"] input');
    score.addEventListener('input', () => { card.querySelector('[data-mode="frq"] output').value = score.value; });
    grid.append(card);
    updateLabels();
    add.disabled = grid.children.length >= 26;
  }

  add.addEventListener('click', addPart);
  addPart();
  addPart();

  submit.addEventListener('click', async () => {
    if (submit.disabled) return;
    status.textContent = '';
    const base = question.value.trim().replaceAll(' ', '');
    if (!/^\d{1,10}$/.test(base)) {
      status.textContent = 'Enter a question number using up to 10 digits.';
      question.focus();
      return;
    }
    const parts = [];
    const seen = new Set();
    for (const card of grid.children) {
      const suffix = card.querySelector('.chain-suffix');
      const part = suffix.value.trim().toLowerCase();
      if (!/^[a-z]{1,2}$/.test(part) || seen.has(part)) {
        status.textContent = 'Enter a unique letter or pair of letters for each part.';
        suffix.focus();
        return;
      }
      seen.add(part);
      const mode = card.querySelector('.chain-mode').value;
      const area = card.querySelector(`[data-mode="${mode}"]`);
      let answer;
      let pretty;
      let type = 'text';
      if (mode === 'math') {
        answer = area.querySelector('math-field').value.trim();
        pretty = answer ? convertLatexToAsciiMath(answer) : '';
        type = 'latex';
      } else if (mode === 'set') {
        const values = [...area.querySelectorAll('.chain-set-items input')].map(input => input.value.replaceAll(',', '').trim()).filter(Boolean);
        const brackets = { brackets: ['{', '}'], vector: ['<', '>'], array: ['[', ']'], coordinate: ['(', ')'], product: ['⟨', '⟩'] };
        const [open, close] = brackets[area.querySelector('select').value];
        answer = values.length ? `${open}${values.join(', ')}${close}` : '';
        pretty = answer;
        type = 'array';
      } else if (mode === 'matrix') {
        const rows = [...area.querySelectorAll('.chain-matrix-row')].map(row => [...row.querySelectorAll('input')].map(input => input.value.trim()));
        answer = rows.every(row => row.every(Boolean)) ? JSON.stringify(rows) : '';
        pretty = answer ? JSON.stringify(rows).replaceAll('["', '[').replaceAll('","', ', ').replaceAll('"]', ']') : '';
        type = 'matrix';
      } else if (mode === 'choice') {
        const value = area.querySelector('select').value;
        answer = value ? `CHOICE ${value}` : '';
        pretty = answer;
      } else {
        answer = area.querySelector(mode === 'frq' ? 'input' : 'textarea').value.trim();
        pretty = answer;
        if (mode === 'frq') type = 'frq';
      }
      if (!answer || !pretty) {
        status.textContent = `Complete the answer for ${base}${part}.`;
        area.querySelector('input, textarea, select, math-field')?.focus();
        return;
      }
      parts.push({ question: `${base}${part}`, answer, pretty, type });
    }
    submit.disabled = true;
    status.textContent = 'Submitting…';
    try {
      const sent = await onSubmit(parts);
      status.textContent = sent ? 'All parts submitted. You can edit and submit them again.' : '';
    } catch (error) {
      status.textContent = error.message || 'Could not submit the parts. Please try again.';
    } finally {
      submit.disabled = false;
    }
  });
}

import { pushSupported, syncSuggestionPush, disableSuggestionPush, initializeNotificationPermission } from "./suggestion-push.js";
import * as ui from "./ui.js";
import * as auth from "./auth.js";
import storage from "./storage.js";
import { notifySuggestionResponses } from "./service-worker.js";

export function suggestionCard(record) {
  const card = document.createElement("article");
  card.className = "enhanced-card";
  const heading = document.createElement("h3");
  heading.textContent = record.platform;
  const timestamp = document.createElement("small");
  const date = new Date(record.timestamp);
  timestamp.textContent = Number.isNaN(date.getTime()) ? record.timestamp : date.toLocaleString();
  card.append(heading, timestamp);
  if (record.image && /^data:image\/(jpeg|png|gif|webp);base64,/i.test(record.image)) {
    const image = document.createElement('img');
    image.src = record.image;
    image.alt = record.platform === 'Theme' ? 'Suggested background image' : 'Suggested pet image';
    image.style.maxWidth = '100%';
    image.style.maxHeight = '300px';
    image.style.objectFit = 'contain';
    card.append(image);
  }
  if (record.contactInformation) {
    const contact = document.createElement("p");
    contact.className = "suggestion-text";
    contact.textContent = `Contact: ${record.contactInformation}`;
    card.append(contact);
  }
  const thread = document.createElement("section");
  thread.className = "suggestion-response";
  const messages = record.messages || [{ author: 'student', message: record.suggestion, timestamp: record.timestamp }, ...(record.response ? [{ author: 'admin', message: record.response, timestamp: record.timestamp }] : [])];
  for (const message of messages) {
    const entry = document.createElement("div");
    entry.className = `suggestion-message ${message.author}`;
    const author = document.createElement("strong");
    author.textContent = (message.author === 'admin') ? 'Admin' : 'You';
    const body = document.createElement("p");
    body.className = "suggestion-text";
    body.textContent = message.message;
    entry.append(author, body);
    thread.append(entry);
  }
  const form = document.createElement('form');
  const input = document.createElement('textarea');
  input.required = true;
  input.maxLength = 10000;
  input.placeholder = 'Reply...';
  const send = document.createElement('button');
  send.type = 'submit';
  send.textContent = 'Reply';
  const status = document.createElement('p');
  status.className = 'suggestion-save-status';
  status.setAttribute('role', 'status');
  form.append(input, send, status);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || send.disabled) return;
    send.disabled = true;
    input.disabled = true;
    status.textContent = 'Sending...';
    try {
      const result = await auth.suggestionRequest(`/suggestions/${record.id}/messages`, { message });
      rows = rows.map(row => (row.id === record.id) ? result.suggestion : row);
      renderHistory();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      send.disabled = false;
      input.disabled = false;
    }
  });
  thread.append(form);
  card.append(thread);
  return card;
}

let dialog = null;
let account = "";
let rows = [];
let pending = null;
let pendingAccount = "";
let initialized = false;
const memoryState = new Map();
const identity = () => JSON.stringify([storage.get("code"), storage.get("password")]);
const version = row => JSON.stringify((row.messages || []).filter(message => message.author === 'admin').map(message => [message.id, message.timestamp]));

function readState(seat) {
  try {
    const state = JSON.parse(localStorage.getItem(`suggestion-replies:${seat}`));
    return (state && (typeof state === 'object') && !Array.isArray(state)) ? state : (memoryState.get(seat) || {});
  } catch {
    return memoryState.get(seat) || {};
  }
}
function writeState(seat, state) {
  memoryState.set(seat, state);
  try { localStorage.setItem(`suggestion-replies:${seat}`, JSON.stringify(state)); } catch { /* Private browsing. */ }
}
function updateBadge(count) {
  document.querySelectorAll('[data-my-suggestions]').forEach(button => {
    if (count) {
      button.classList.add('unread');
    } else {
      button.classList.remove('unread');
    }
    button.setAttribute('aria-label', count ? `My Suggestions, ${count} unread replies` : 'My Suggestions');
    button.setAttribute('tooltip', count ? `My Suggestions (${count} unread)` : 'My Suggestions');
  });
  const hub = document.querySelector('[data-feedback-hub]');
  if (hub) {
    hub.dataset.suggestionUnread = String(count);
    const total = count + Number(hub.dataset.bugUnread || 0);
    hub.classList.toggle('unread', total > 0);
    hub.querySelector('span').textContent = total ? `Feedback (${total} unread)` : 'Feedback';
  }
}
function renderHistory() {
  if (!dialog?.open) return;
  const list = dialog.querySelector('.col');
  const scroll = list.scrollTop;
  list.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.textContent = 'You have not submitted any suggestions yet.';
    list.append(empty);
  } else rows.forEach(row => list.append(suggestionCard(row)));
  list.scrollTop = scroll;
}
async function refresh() {
  const current = identity();
  if (account !== current) {
    account = current;
    rows = [];
    updateBadge(0);
    if (dialog?.open) dialog.querySelector('.col').replaceChildren();
  }
  if (!storage.get('code') || !storage.get('password')) {
    if (dialog?.open) dialog.querySelector('.suggestions-status').textContent = 'Sign in with your seat code and password to view suggestions.';
    return;
  }
  if (pending) {
    if (pendingAccount === current) return pending;
    await pending;
    return refresh();
  }
  pendingAccount = current;
  const seat = String(storage.get('code'));
  pending = (async () => {
    try {
      const result = await auth.suggestionRequest('/suggestions/list');
      if (identity() !== current) return;
      rows = result.suggestions;
      if (dialog?.open) {
        dialog.querySelector('.suggestions-status').textContent = '';
        renderHistory();
      }
      const state = readState(seat);
      const visible = dialog?.open && !document.hidden;
      const unread = rows.filter(row => JSON.parse(version(row)).length && (state[row.id]?.seen !== version(row)));
      if (visible) {
        for (const row of rows) if (JSON.parse(version(row)).length) state[row.id] = { seen: version(row), notified: version(row) };
        writeState(seat, state);
        updateBadge(0);
      } else {
        updateBadge(unread.length);
        const unnotified = unread.filter(row => state[row.id]?.notified !== version(row));
        if (unnotified.length && await notifySuggestionResponses(unnotified.length, seat).catch(() => false)) {
          for (const row of unnotified) state[row.id] = { ...state[row.id], notified: version(row) };
          writeState(seat, state);
        }
      }
    } catch (error) {
      console.error(error);
      if ((identity() === current) && dialog?.open) dialog.querySelector('.suggestions-status').textContent = error.message || 'Could not load suggestions. Try Refresh.';
    } finally { pending = null; }
  })();
  return pending;
}

export function openSuggestions() {
  if (dialog?.open) {
    refresh();
    return;
  }
  ui.view();
  dialog = ui.modal({
    title: 'My Suggestions',
    body: '<p class="suggestions-status" role="status">Loading suggestions...</p><div class="col"></div>',
    buttons: [
      { text: 'Make Suggestion', onclick: () => { dialog.close(); ui.suggestionsModal(); } },
      { text: 'Refresh', onclick: refresh },
    ],
  });
  dialog.classList.add('suggestions-dialog');
  if (pushSupported()) {
    const label = document.createElement('label');
    label.className = 'checkboxGroup suggestion-notifications';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.disabled = true;
    const indicator = document.createElement('span');
    indicator.className = 'checkbox';
    indicator.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.textContent = 'Enable notifications';
    const status = document.createElement('p');
    status.className = 'suggestions-status';
    status.setAttribute('role', 'status');
    label.append(checkbox, indicator, text);
    dialog.querySelector('.suggestions-status').after(label, status);

    async function updateNotificationCheckbox() {
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        checkbox.checked = localStorage.getItem('suggestion-notifications-disabled') !== 'true';
        if (checkbox.checked && Notification.permission === 'default') status.textContent = 'Notifications are enabled in the app. Allow browser permission to receive them.';
        if (checkbox.checked && (Notification.permission === 'granted') && !subscription && !status.textContent) status.textContent = 'Notifications are enabled. Connecting this device...';
      } catch (error) {
        checkbox.checked = localStorage.getItem('suggestion-notifications-disabled') !== 'true';
        status.textContent = error.message;
      } finally {
        checkbox.disabled = false;
        if (Notification.permission === 'denied') status.textContent = 'Notifications blocked in browser settings.';
      }
    }

    dialog.addEventListener('notification-permission-updated', () => {
      status.textContent = '';
      updateNotificationCheckbox();
    });
    checkbox.addEventListener('change', async () => {
      checkbox.disabled = true;
      status.textContent = '';
      try {
        if (checkbox.checked) {
          if (!await syncSuggestionPush(true)) throw new Error('Sign in to enable reply notifications.');
        } else {
          await disableSuggestionPush();
        }
      } catch (error) {
        status.textContent = error.message;
      } finally {
        await updateNotificationCheckbox();
      }
    });
    updateNotificationCheckbox();
  }
  refresh();
}

export function initializeSuggestions() {
  if (initialized) return;
  initialized = true;
  initializeNotificationPermission();
  document.querySelectorAll('[data-my-suggestions]').forEach(button => button.addEventListener('click', openSuggestions));
  const syncPush = () => { syncSuggestionPush().catch(() => { }); };
  syncPush();
  setInterval(syncPush, 30000);
  window.addEventListener('focus', syncPush);
  window.addEventListener('storage', syncPush);
  window.addEventListener('suggestions-updated', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('online', refresh);
  window.addEventListener('storage', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('hashchange', () => { if (location.hash === '#suggestions') openSuggestions(); });
  navigator.serviceWorker?.addEventListener('message', event => {
    if (event.data?.type === 'open-suggestions') openSuggestions();
    if (event.data?.type === 'suggestions-updated') refresh();
  });
  setInterval(refresh, 30000);
  if (location.hash === '#suggestions') {
    openSuggestions();
  } else {
    refresh();
  }
}

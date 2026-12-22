import { STATES } from './lib.js';

const state = STATES[await chrome.runtime.sendMessage('state').catch(() => null)] ?? STATES.unreachable;
document.getElementById('title').textContent = state.title;
document.getElementById('detail').textContent = state.detail;

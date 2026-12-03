// On-screen keyboard strip. It ALWAYS shows what you play (blue, with the note name).
// Gold hints show where to start, or where a brand-new note is; they fade as you learn (see run.js).
import { noteName, isBlack } from './music.js';

export class KeyboardView {
  constructor(container, { low = 48, high = 84 } = {}) {
    this.low = low; this.high = high;
    this.el = document.createElement('div');
    this.el.className = 'kbstrip';
    container.appendChild(this.el);
    const whites = [];
    for (let m = low; m <= high; m++) if (!isBlack(m)) whites.push(m);
    const W = 100 / whites.length;
    let html = '';
    whites.forEach((m, i) => {
      html += `<div class="wk" data-m="${m}" style="left:${i * W}%;width:${W}%">${m % 12 === 0 ? `<span class="c">${noteName(m)}</span>` : ''}<span class="lbl"></span></div>`;
    });
    for (let m = low; m <= high; m++) {
      if (!isBlack(m)) continue;
      const i = whites.indexOf(m - 1);
      html += `<div class="bk" data-m="${m}" style="left:${(i + 1) * W - W * 0.3}%;width:${W * 0.6}%"><span class="lbl"></span></div>`;
    }
    this.el.innerHTML = html;
    this.keys = new Map([...this.el.querySelectorAll('[data-m]')].map(k => [Number(k.dataset.m), k]));
  }
  /** A key you play: blue with its name. */
  press(midi, on) {
    const k = this.keys.get(midi);
    if (!k) return;
    k.classList.toggle('down', on);
    k.querySelector('.lbl').textContent = on ? noteName(midi).replace(/\d/, '') : '';
  }
  /** hints: Map/obj midi -> 'start' | 'new' | 'area'. Replaces previous hints. */
  hint(hints = {}) {
    for (const [m, k] of this.keys) {
      const h = hints instanceof Map ? hints.get(m) : hints[m];
      k.classList.toggle('h-start', h === 'start');
      k.classList.toggle('h-new', h === 'new');
      k.classList.toggle('h-area', h === 'area');
    }
  }
  /** Follow the player's input. Returns an unsubscribe function. */
  follow(input) {
    return input.on(e => { if (e.type === 'on') this.press(e.midi, true); else if (e.type === 'off') this.press(e.midi, false); });
  }
}

// Текст, който „оживява“ заедно с гласа: прочетените думи светват, предстоящите са бледи.
// Ако няма глас, думите се показват с темпото на четене (около 15 знака в секунда).
const timers = new WeakMap();

export function karaoke(el, speaking) {
  stop(el);
  const words = [];
  let total = 0;
  const walk = node => {
    for (const c of [...node.childNodes]) {
      if (c.nodeType === 3) {
        const parts = c.textContent.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        for (const p of parts) {
          if (!p) continue;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); continue; }
          const s = document.createElement('span'); s.className = 'w'; s.textContent = p;
          s.dataset.at = total; total += p.length + 1;
          frag.appendChild(s); words.push(s);
        }
        c.replaceWith(frag);
      } else if (c.nodeType === 1 && c.tagName !== 'CITE') walk(c);
    }
  };
  walk(el);
  el.classList.add('kara');
  let shown = 0;
  const upTo = n => { for (; shown < Math.min(n, words.length); shown++) words[shown].classList.add('on'); };
  const ctl = {
    // i: позиция в прочетения текст (в знаци); len: дължината му
    word(i, len) { const at = total * Math.min(1, i / Math.max(1, len)); let n = 0; while (n < words.length && +words[n].dataset.at <= at) n++; upTo(n); },
    all() { upTo(words.length); stop(el); }
  };
  if (!speaking) {
    let n = 0;
    const tick = () => { n++; upTo(n); if (n < words.length) timers.set(el, setTimeout(tick, Math.max(60, (words[n - 1]?.textContent.length || 4) * 60))); };
    timers.set(el, setTimeout(tick, 120));
  }
  el.onclick = () => ctl.all();
  el._kara = ctl;
  return ctl;
}
function stop(el) { clearTimeout(timers.get(el)); }

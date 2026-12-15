// Камера в браузъра: мерене с прицел (жироскоп + наклон) и изглед „на живо“ (сцената върху камерата).
// Браузърът няма достъп до LiDAR, затова разстоянието до точка от пода се смята от
// височината на телефона и ъгъла, под който гледа надолу: d = h / tan(ъгъл).

import * as THREE from 'three';

const DEG = Math.PI / 180;
const Y = new THREE.Vector3(0, 1, 0);
// Памет за текущата сесия: посока и място, от които е мерено (за изгледа на живо без калибриране)
const session = { yawOffset: null, stand: null, h: null };

// ---------- Жироскоп ----------
async function requestOrientation() {
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    const r = await DeviceOrientationEvent.requestPermission();
    if (r !== 'granted') throw new Error('Няма разрешение за сензора за движение. Разреши го от Safari и опитай пак.');
  }
}
function orientationSource() {
  const zee = new THREE.Vector3(0, 0, 1), euler = new THREE.Euler(), q0 = new THREE.Quaternion();
  const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  const q = new THREE.Quaternion(), t = new THREE.Quaternion();
  let ready = false;
  const handler = (e) => {
    if (e.alpha == null || e.beta == null) return;
    euler.set(e.beta * DEG, e.alpha * DEG, -e.gamma * DEG, 'YXZ');
    t.setFromEuler(euler).multiply(q1);
    const orient = ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * DEG;
    t.multiply(q0.setFromAxisAngle(zee, -orient));
    if (!ready) { q.copy(t); ready = true; } else q.slerp(t, 0.35);
  };
  window.addEventListener('deviceorientation', handler);
  return { q, get ready() { return ready; }, stop() { window.removeEventListener('deviceorientation', handler); } };
}
const forward = (q) => new THREE.Vector3(0, 0, -1).applyQuaternion(q);
const heading = (f) => Math.atan2(f.x, -f.z); // 0 = напред (-Z), + надясно

async function startVideo(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Камерата не е достъпна (нужен е https и Safari).');
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
  });
  video.srcObject = stream;
  video.setAttribute('playsinline', '');
  video.muted = true;
  await video.play();
  return stream;
}

// Точка от пода, към която гледа кръстчето (в координати на мястото, спрямо точката на стоене)
function floorPoint(q, h, yawOffset) {
  const f = forward(q);
  if (f.y > -0.03) return null; // не гледа към пода
  const t = h / -f.y;
  const p = new THREE.Vector3(f.x * t, 0, f.z * t);
  p.applyAxisAngle(Y, yawOffset);
  return p;
}
const elevation = (q) => Math.asin(Math.max(-1, Math.min(1, forward(q).y)));

function shell(ctx) {
  const root = document.getElementById('cam');
  root.replaceChildren();
  root.hidden = false;
  const video = ctx.el('video', { playsinline: '', muted: '', autoplay: '' });
  root.append(video);
  return { root, video };
}
function teardown(root, stream, ori) {
  stream?.getTracks().forEach((t) => t.stop());
  ori?.stop();
  root.replaceChildren();
  root.hidden = true;
}

// ======================= Мерене =======================
export function startCameraMeasure(ctx) {
  const { el, toast, fmt } = ctx;
  const { root, video } = shell(ctx);
  let stream = null, ori = null, raf = 0;
  let h = parseFloat(localStorage.getItem('sp.camH')) || 1.4;
  let yaw = 0;
  const corners = [], columns = [], order = [];
  let heightStep = 0, baseDist = 0, wallH = 0;

  const close = () => { cancelAnimationFrame(raf); teardown(root, stream, ori); ctx.done(); };

  // --- начален екран ---
  const hInp = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', step: 0.05, value: h });
  root.append(el('div', { class: 'cmsg' },
    el('b', { text: 'Мерене на мястото с камерата' }),
    el('p', { class: 'hint', text: 'Застани на едно място, с лице към мястото на сцената. Не се мести, докато мериш – само въртиш телефона. Най-точно е на равен терен и до около 15 м.' }),
    el('label', { class: 'field' }, el('span', { text: 'Височина на телефона от земята (м) – обикновено ръстът ти минус 25 см' }), hInp),
    el('div', { class: 'crow' },
      el('button', { class: 'cbtn', text: 'Отказ', onclick: close }),
      el('button', { class: 'cbtn big', text: 'Старт', onclick: start }))));

  async function start() {
    h = Math.max(0.3, parseFloat(String(hInp.value).replace(',', '.')) || 1.4);
    localStorage.setItem('sp.camH', h);
    try {
      await requestOrientation();
      ori = orientationSource();
      stream = await startVideo(video);
    } catch (e) {
      toast(e.message || String(e), 5000);
      return close();
    }
    const t0 = performance.now();
    const wait = () => {
      if (ori.ready) { yaw = heading(forward(ori.q)); buildUI(); return; }
      if (performance.now() - t0 > 2500) { toast('Няма данни от жироскопа на това устройство.', 5000); return close(); }
      requestAnimationFrame(wait);
    };
    wait();
  }

  function buildUI() {
    root.querySelector('.cmsg')?.remove();
    const read = el('div', { class: 'read' });
    const mm = el('canvas', { class: 'minimap', width: 280, height: 280 });
    const hint = el('div', { class: 'hint', style: 'text-align:center;color:#fff;text-shadow:0 1px 3px #000' });
    const bCorner = el('button', { class: 'cbtn big', text: '＋ Ъгъл', onclick: () => addPoint('corner') });
    const bCol = el('button', { class: 'cbtn', text: '● Колона', onclick: () => addPoint('column') });
    const bH = el('button', { class: 'cbtn', text: '↕ Височина', onclick: heightClick });
    root.append(
      el('div', { class: 'cross' }),
      el('div', { class: 'ctop' }, read, el('button', { class: 'cbtn', text: '✕', onclick: () => { if (!corners.length || confirm('Откажи мерането?')) close(); } })),
      mm,
      el('div', { class: 'cbot' }, hint,
        el('div', { class: 'crow' }, bCorner, bCol, bH),
        el('div', { class: 'crow' },
          el('button', { class: 'cbtn', text: '↶ Последната', onclick: undoPoint }),
          el('button', { class: 'cbtn', text: '⟲ Нова посока', onclick: () => { yaw = heading(forward(ori.q)); toast('Посоката „напред“ е зададена отново'); } }),
          el('button', { class: 'cbtn big', text: '✓ Готово', onclick: finish }))));

    function addPoint(type) {
      const p = floorPoint(ori.q, h, yaw);
      if (!p) return toast('Насочи кръстчето към пода');
      if (p.length() > 40) return toast('Твърде далеч (над 40 м) – точността е ниска');
      (type === 'corner' ? corners : columns).push(p);
      order.push(type);
      navigator.vibrate?.(20);
      toast(type === 'corner' ? `Ъгъл ${corners.length}: ${fmt(p.length())} м` : `Колона: ${fmt(p.length())} м`, 1200);
    }
    function undoPoint() {
      const t = order.pop();
      if (t === 'column') columns.pop(); else if (t === 'corner') corners.pop();
    }
    function heightClick() {
      if (heightStep === 0) {
        const p = floorPoint(ori.q, h, yaw);
        if (!p) return toast('Първо насочи към основата на стената (на пода)');
        baseDist = p.length();
        heightStep = 1;
        bH.textContent = '↑ Горен ръб';
        bH.classList.add('on');
        toast(`Основа: ${fmt(baseDist)} м. Сега насочи към горния ръб (таван) и натисни пак.`, 3000);
      } else {
        const e = elevation(ori.q);
        wallH = Math.max(0, h + baseDist * Math.tan(e));
        heightStep = 0;
        bH.textContent = `↕ Височина: ${fmt(wallH)} м`;
        bH.classList.remove('on');
        toast(`Височина: ${fmt(wallH)} м`, 2500);
      }
    }

    const ctx2 = mm.getContext('2d');
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const p = floorPoint(ori.q, h, yaw);
      const e = elevation(ori.q) / DEG;
      read.replaceChildren(
        p ? el('b', { text: `${fmt(p.length())} м` }) : el('b', { text: heightStep ? `${e.toFixed(1)}° нагоре` : 'насочи към пода' }),
        el('span', { text: `Ъгли: ${corners.length} · Колони: ${columns.length}${wallH ? ` · Височина ${fmt(wallH)} м` : ''}` }));
      hint.textContent = heightStep ? 'Насочи към горния ръб на стената/тавана' : corners.length < 3
        ? 'Насочи кръстчето към ъгъл на мястото (където стената среща пода) и натисни „Ъгъл“. Обикаляй по ред.'
        : 'Продължи по ред или натисни „Готово“.';
      drawMinimap(ctx2, mm.width, mm.height, corners, columns, p);
    };
    loop();
  }

  function finish() {
    if (corners.length < 2 && !columns.length) return toast('Измери поне 2 ъгъла');
    const pts = corners.map((p) => [Math.round(p.x * 1000) / 1000, Math.round(p.z * 1000) / 1000]);
    // центрираме очертанието около (0,0) – точката на стоене остава като начало на обекта
    const all = [...corners, ...columns];
    const c = all.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / all.length);
    const stand = [-Math.round(c.x * 100) / 100, -Math.round(c.z * 100) / 100];
    const items = [];
    if (corners.length >= 2) {
      items.push({
        name: 'Очертание на мястото', kind: 'outline', cat: 'venue',
        params: { pts, h: Math.round(wallH * 100) / 100, closed: corners.length > 2, color: '#55606c' },
        p: [stand[0], 0, stand[1]], r: [0, 0, 0],
      });
    }
    for (const p of columns) {
      items.push({
        name: 'Колона / стълб', kind: 'column', cat: 'venue',
        params: { shape: 'round', size: 0.4, h: wallH > 0.5 ? Math.round(wallH * 100) / 100 : 4 },
        p: [stand[0] + p.x, 0, stand[1] + p.z].map((v) => Math.round(v * 1000) / 1000), r: [0, 0, 0],
      });
    }
    ctx.addItems(items);
    session.yawOffset = yaw;
    session.stand = stand;
    session.h = h;
    // обиколка
    let per = 0;
    for (let i = 1; i < corners.length; i++) per += corners[i].distanceTo(corners[i - 1]);
    if (corners.length > 2) per += corners[0].distanceTo(corners.at(-1));
    toast(`Мястото е добавено · обиколка ≈ ${fmt(per)} м`, 3500);
    close();
  }
}

function drawMinimap(g, W, H, corners, columns, live) {
  g.clearRect(0, 0, W, H);
  const pts = [new THREE.Vector3(), ...corners, ...columns, ...(live ? [live] : [])];
  let R = 5;
  for (const p of pts) R = Math.max(R, Math.abs(p.x), Math.abs(p.z));
  const s = (W / 2 - 16) / R;
  const X = (p) => W / 2 + p.x * s, Z = (p) => H / 2 + p.z * s;
  g.strokeStyle = 'rgba(255,255,255,0.15)';
  g.lineWidth = 1;
  const step = R > 20 ? 10 : R > 8 ? 5 : 1;
  for (let v = -Math.floor(R / step) * step; v <= R; v += step) {
    g.beginPath(); g.moveTo(X({ x: v }), 0); g.lineTo(X({ x: v }), H); g.stroke();
    g.beginPath(); g.moveTo(0, Z({ z: v })); g.lineTo(W, Z({ z: v })); g.stroke();
  }
  if (corners.length) {
    g.strokeStyle = '#ffd400'; g.lineWidth = 4; g.beginPath();
    corners.forEach((p, i) => (i ? g.lineTo(X(p), Z(p)) : g.moveTo(X(p), Z(p))));
    if (corners.length > 2) g.closePath();
    g.stroke();
    g.fillStyle = '#ff8a00';
    for (const p of corners) { g.beginPath(); g.arc(X(p), Z(p), 6, 0, 7); g.fill(); }
  }
  g.fillStyle = '#c0c6cf';
  for (const p of columns) { g.beginPath(); g.arc(X(p), Z(p), 7, 0, 7); g.fill(); }
  if (live) { g.strokeStyle = '#ffd400'; g.lineWidth = 2; g.beginPath(); g.arc(X(live), Z(live), 9, 0, 7); g.stroke(); }
  g.fillStyle = '#3fa7ff'; g.beginPath(); g.arc(W / 2, H / 2, 8, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.font = '20px system-ui'; g.fillText(`${step} м`, 8, H - 10);
}

// ======================= Изглед на живо =======================
export function startCameraLive(ctx) {
  const { el, toast, fmt, project } = ctx;
  if (!project.items.length) return toast('Първо добави техника');
  const { root, video } = shell(ctx);
  let stream = null, ori = null, raf = 0, r2 = null;
  const outline = project.items.find((i) => i.kind === 'outline');
  const cb = ctx.contentBox(), cc = cb.getCenter(new THREE.Vector3());
  // къде стоиш: от мерането в тази сесия, или от очертанието, или 12 м пред сцената
  const stand = session.stand ? [...session.stand] : outline ? [outline.p[0], outline.p[2]] : [Math.round(cc.x), Math.round(cb.max.z + 10)];
  let h = session.h || parseFloat(localStorage.getItem('sp.camH')) || 1.4;
  let yawOffset = session.stand && session.yawOffset != null ? session.yawOffset : null;
  let longFov = parseFloat(localStorage.getItem('sp.camFov')) || 67;
  const cam3 = new THREE.PerspectiveCamera(60, 1, 0.05, 500);

  const close = () => {
    cancelAnimationFrame(raf);
    ctx.hideForLive(false);
    ctx.pauseMain(false);
    r2?.dispose();
    teardown(root, stream, ori);
    ctx.done();
  };

  const target = outline
    ? { name: 'първия ъгъл, който измери (оранжева точка 1)', pt: new THREE.Vector3(outline.p[0] + outline.params.pts[0][0], 0, outline.p[2] + outline.params.pts[0][1]) }
    : { name: 'мястото, където ще е центърът на сцената', pt: new THREE.Vector3(cc.x, 0, cc.z) };

  const xi = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', step: 0.5, value: stand[0] });
  const zi = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', step: 0.5, value: stand[1] });
  const hi = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', step: 0.05, value: h });
  root.append(el('div', { class: 'cmsg' },
    el('b', { text: 'Сцената върху камерата' }),
    el('p', { class: 'hint', text: 'Застани на мястото, от което гледаш (по подразбиране – където си мерил). Само въртиш телефона, не ходиш. За свободно обикаляне ползвай бутона AR.' }),
    el('div', { class: 'grid3' },
      el('label', { class: 'field' }, el('span', { text: 'Ти стоиш X (м)' }), xi),
      el('label', { class: 'field' }, el('span', { text: 'Ти стоиш Z (м)' }), zi),
      el('label', { class: 'field' }, el('span', { text: 'Телефон h (м)' }), hi)),
    el('div', { class: 'crow' },
      el('button', { class: 'cbtn', text: 'Отказ', onclick: close }),
      el('button', { class: 'cbtn big', text: 'Старт', onclick: start }))));

  async function start() {
    const num = (i, d) => { const v = parseFloat(String(i.value).replace(',', '.')); return isNaN(v) ? d : v; };
    stand[0] = num(xi, stand[0]); stand[1] = num(zi, stand[1]); h = num(hi, h);
    try {
      await requestOrientation();
      ori = orientationSource();
      stream = await startVideo(video);
    } catch (e) { toast(e.message || String(e), 5000); return close(); }
    root.querySelector('.cmsg')?.remove();

    r2 = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r2.setPixelRatio(Math.min(devicePixelRatio, 2));
    r2.toneMapping = THREE.ACESFilmicToneMapping;
    r2.outputColorSpace = THREE.SRGBColorSpace;
    r2.shadowMap.enabled = true;
    r2.domElement.className = 'cam3d';
    root.append(r2.domElement);
    ctx.pauseMain(true);
    ctx.hideForLive(true);

    const status = el('div', { class: 'read' });
    const calBtn = el('button', { class: 'cbtn big', text: '🎯 Калибрирай', onclick: calibrate });
    root.append(
      el('div', { class: 'cross' }),
      el('div', { class: 'ctop' }, status, el('button', { class: 'cbtn', text: '✕', onclick: close })),
      el('div', { class: 'cbot' },
        el('div', { class: 'crow' },
          el('button', { class: 'cbtn', text: '◀ 1°', onclick: () => nudge(-1) }),
          el('button', { class: 'cbtn', text: '1° ▶', onclick: () => nudge(1) }),
          el('button', { class: 'cbtn', text: 'Зум −', onclick: () => zoom(2) }),
          el('button', { class: 'cbtn', text: 'Зум +', onclick: () => zoom(-2) })),
        el('div', { class: 'crow' }, calBtn,
          el('button', { class: 'cbtn', text: '📷 Снимка', onclick: photo }))));

    function calibrate() {
      const f = forward(ori.q);
      const dx = target.pt.x - stand[0], dz = target.pt.z - stand[1];
      yawOffset = heading(f) - Math.atan2(dx, -dz);
      toast('Калибрирано', 1200);
    }
    function nudge(d) { if (yawOffset != null) yawOffset += d * DEG; }
    function zoom(d) { longFov = Math.min(100, Math.max(30, longFov + d)); localStorage.setItem('sp.camFov', longFov); }
    async function photo() {
      const W = root.clientWidth * 2, H = root.clientHeight * 2;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      const vw = video.videoWidth, vh = video.videoHeight, s = Math.max(W / vw, H / vh);
      g.drawImage(video, (W - vw * s) / 2, (H - vh * s) / 2, vw * s, vh * s);
      g.drawImage(r2.domElement, 0, 0, W, H);
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
      const file = new File([blob], (project.name || 'scena') + '-kamera.jpg', { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch {} }
      else el('a', { href: URL.createObjectURL(blob), download: file.name }).click();
    }

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const W = root.clientWidth, H = root.clientHeight;
      const size = r2.getSize(new THREE.Vector2());
      if (size.x !== W || size.y !== H) r2.setSize(W, H, false);
      // зрителен ъгъл според видеото (покриване на екрана)
      const vw = video.videoWidth || 1080, vh = video.videoHeight || 1920;
      const f = (Math.max(vw, vh) / 2) / Math.tan((longFov / 2) * DEG);
      const s = Math.max(W / vw, H / vh);
      cam3.fov = 2 * Math.atan((H / (2 * s)) / f) / DEG;
      cam3.aspect = W / H;
      cam3.updateProjectionMatrix();
      cam3.position.set(stand[0], h, stand[1]);
      if (ori.ready) {
        cam3.quaternion.copy(ori.q);
        if (yawOffset != null) cam3.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(Y, yawOffset));
      }
      if (yawOffset == null) {
        status.replaceChildren(el('b', { text: 'Калибриране' }), el('span', { text: `Насочи кръстчето към ${target.name} и натисни „Калибрирай“.` }));
        r2.clear();
      } else {
        const d = Math.hypot(cc.x - stand[0], cc.z - stand[1]);
        status.replaceChildren(el('b', { text: `${fmt(d)} м до сцената` }), el('span', { text: 'Ако се разминава: ◀ ▶ завърта, „Зум“ оправя размера.' }));
        r2.render(ctx.scene, cam3);
      }
    };
    loop();
  }
}

// ==UserScript==
// @name         Arena - Sohbet Secimi (Deneme)
// @namespace    https://github.com/trd-shn/genel4
// @version      0.2.0
// @description  Gorunen sohbetleri secerek arsivler veya arsivdekileri onayla siler.
// @match        https://arena.ai/*
// @match        https://*.arena.ai/*
// @match        https://lmarena.ai/*
// @match        https://*.lmarena.ai/*
// @grant        none
// @run-at       document-idle
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  const id = 'arena-sohbet-secimi-deneme-paneli';
  if (document.getElementById(id)) return;
  const host = document.createElement('div');
  host.id = id;
  Object.assign(host.style, { position: 'fixed', inset: '0', zIndex: '2147483646', pointerEvents: 'none' });
  (document.body || document.documentElement).appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { font-family: Arial, sans-serif; color: #f8fafc; }
      .control { position: fixed; left: 18px; bottom: 18px; pointer-events: auto; }
      button { font: 600 13px Arial, sans-serif; cursor: pointer; border: 0; border-radius: 8px;
        padding: 9px 12px; background: #2563eb; color: white; }
      button:focus-visible, input:focus-visible { outline: 3px solid #fbbf24; outline-offset: 2px; }
      button:disabled { opacity: .5; cursor: not-allowed; }
      .panel { width: min(350px, calc(100vw - 36px)); box-sizing: border-box; padding: 12px;
        border-radius: 12px; background: #111827; box-shadow: 0 4px 18px #0008; }
      .panel[hidden], .open[hidden] { display: none; }
      .heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .close, .secondary { background: #374151; }
      .close { padding: 5px 9px; }
      .danger { background: #b91c1c; }
      .note, .status { margin: 8px 0; font-size: 12px; line-height: 1.4; }
      .status { color: #fde68a; }
      .actions { display: flex; gap: 7px; flex-wrap: wrap; }
      ol { padding-left: 24px; max-height: 160px; overflow: auto; margin: 8px 0; }
      li { font-size: 12px; margin: 5px 0; overflow-wrap: anywhere; }
      .check { position: fixed; width: 18px; height: 18px; margin: 0; cursor: pointer;
        accent-color: #2563eb; pointer-events: auto; box-shadow: 0 0 0 3px #111827; }
    </style>
    <div class="control">
      <button type="button" class="open">🗂️ Sohbet seçimi</button>
      <section class="panel" hidden aria-label="Sohbet seçimi">
        <div class="heading"><strong>Sohbet seçimi</strong><button type="button" class="close" aria-label="Paneli kapat">✕</button></div>
        <p class="note">Seçim modunda yalnızca ekranda tanınan sohbetlerin kutuları görünür. En fazla 10 sohbet seçilebilir.</p>
        <div class="actions"><button type="button" class="toggle">Seçim modunu aç</button><button type="button" class="clear secondary">Seçimi temizle</button></div>
        <div class="status" role="status" aria-live="polite">Önce seçim modunu açın.</div>
        <strong class="count">Seçilen: 0</strong><ol class="list"></ol>
        <div class="actions"><button type="button" class="archive secondary">Seçileni arşivle</button><button type="button" class="delete danger">Arşivdekileri sil</button><button type="button" class="cancel secondary" hidden>İşlemi durdur</button></div>
        <p class="note">Silme kalıcıdır. Arşivlenmemişler önce arşivlenmelidir. İlk denemeyi boş sohbetlerle yapın.</p>
      </section>
    </div>
    <div class="checks"></div>`;

  const open = root.querySelector('.open');
  const panel = root.querySelector('.panel');
  const toggle = root.querySelector('.toggle');
  const clear = root.querySelector('.clear');
  const close = root.querySelector('.close');
  const archive = root.querySelector('.archive');
  const remove = root.querySelector('.delete');
  const cancel = root.querySelector('.cancel');
  const status = root.querySelector('.status');
  const count = root.querySelector('.count');
  const list = root.querySelector('.list');
  const checks = root.querySelector('.checks');
  const selected = new Map();
  const overlays = new Map();
  let selecting = false;
  let running = false;
  let cancelled = false;
  let scanTimer = null;

  function cleanText(node) {
    return (node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function isVisible(node) {
    if (!node || !node.isConnected) return false;
    const style = getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight
      && rect.right > 0 && rect.left < innerWidth;
  }

  function menuTrigger(button) {
    if (!(button instanceof Element) || !button.matches('button, [role="button"]') || button.disabled) return false;
    const label = [button.getAttribute('aria-label'), button.getAttribute('title'), cleanText(button)]
      .filter(Boolean).join(' ').trim();
    if (label && !/(?:\.\.\.|⋯|…|more|options|menu|menü|seçenek)/iu.test(label)) return false;
    return Boolean(label || button.querySelector('svg'));
  }

  function findArchivedRow(trigger) {
    let node = trigger.parentElement;
    for (let depth = 0; node && node !== document.body && depth < 12; depth++, node = node.parentElement) {
      const text = cleanText(node);
      const markers = text.match(/(?:arşivlendi|arşivlenmiş|archived)/giu) || [];
      if (markers.length > 1 || text.length > 600) return null;
      if (markers.length === 1) {
        const rect = node.getBoundingClientRect();
        if ((rect.height && rect.height > 160) || node.querySelectorAll('button, [role="button"]').length > 3) return null;
        const label = text.replace(/(?:\s*[⋯…]\s*)+$/u, '').slice(0, 300).trim();
        return label ? { row: node, label, kind: 'archived' } : null;
      }
    }
    return null;
  }

  function chatUrl(anchor) {
    try {
      const url = new URL(anchor.getAttribute('href'), location.href);
      if (url.origin !== location.origin) return null;
      if (!/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:agent|c)\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}(?:\/|$)/i.test(url.pathname)) return null;
      return url.pathname;
    } catch (_) { return null; }
  }

  function findActiveRow(trigger) {
    let node = trigger.parentElement;
    for (let depth = 0; node && node !== document.body && depth < 12; depth++, node = node.parentElement) {
      const text = cleanText(node);
      if (text.length > 600 || /(?:arşivlendi|arşivlenmiş|archived)/iu.test(text)) return null;
      const anchors = [
        ...(node.matches('a[href]') ? [node] : []),
        ...node.querySelectorAll('a[href]')
      ].filter(a => chatUrl(a));
      const paths = [...new Set(anchors.map(chatUrl))];
      if (paths.length > 1) return null;
      if (paths.length === 1) {
        const rect = node.getBoundingClientRect();
        if ((rect.height && rect.height > 160) || node.querySelectorAll('button, [role="button"]').length > 3) return null;
        const label = cleanText(anchors[0]);
        return label ? { row: node, label: label.slice(0, 300), kind: 'active', path: paths[0] } : null;
      }
    }
    return null;
  }

  function rowFor(trigger) {
    return findArchivedRow(trigger) || findActiveRow(trigger);
  }

  function getCandidates() {
    const groups = new Map();
    for (const button of document.querySelectorAll('button, [role="button"]')) {
      if (!menuTrigger(button)) continue;
      const info = rowFor(button);
      if (!info || !isVisible(info.row)) continue;
      const items = groups.get(info.row) || [];
      items.push({ ...info, trigger: button });
      groups.set(info.row, items);
    }
    // Ambiguous rows are intentionally not selectable.
    return [...groups.values()].filter(items => items.length === 1).map(items => items[0]);
  }

  function setStatus(message) { status.textContent = message; }
  function updatePanel() {
    count.textContent = `Seçilen: ${selected.size}`;
    toggle.textContent = selecting ? 'Seçim modunu kapat' : 'Seçim modunu aç';
    list.replaceChildren();
    for (const item of selected.values()) {
      const entry = document.createElement('li');
      entry.textContent = `${item.kind === 'archived' ? '[Arşivde]' : '[Aktif]'} ${item.label}`;
      list.appendChild(entry);
    }
    for (const button of [open, close, toggle, clear, archive, remove]) button.disabled = running;
    cancel.hidden = !running;
  }

  function clearSelection() {
    selected.clear();
    updatePanel();
    scheduleScan();
  }

  function positionOverlay(input, row) {
    const rect = row.getBoundingClientRect();
    input.style.left = `${Math.max(2, rect.left + 4)}px`;
    input.style.top = `${Math.max(2, rect.top + (rect.height - 18) / 2)}px`;
  }

  function scan() {
    scanTimer = null;
    if (running || !selecting) {
      for (const input of overlays.values()) input.remove();
      overlays.clear();
      return;
    }
    const candidates = getCandidates();
    const seen = new Set();
    for (const item of candidates) {
      seen.add(item.row);
      let input = overlays.get(item.row);
      if (!input) {
        input = document.createElement('input');
        input.type = 'checkbox';
        input.className = 'check';
        input.addEventListener('change', () => {
          const current = getCandidates().find(candidate => candidate.row === item.row);
          if (!current || current.trigger !== item.trigger || current.kind !== item.kind || current.label !== item.label) {
            input.checked = false;
            selected.delete(item.row);
            setStatus('Satır değişti; güvenlik için seçilmedi. Tekrar deneyin.');
          } else if (input.checked && selected.size >= 10 && !selected.has(item.row)) {
            input.checked = false;
            setStatus('Bir işlemde en fazla 10 sohbet seçebilirsiniz.');
          } else if (input.checked) {
            selected.set(item.row, current);
            setStatus('Seçimleri aşağıdaki listeden kontrol edin.');
          } else {
            selected.delete(item.row);
          }
          updatePanel();
        });
        overlays.set(item.row, input);
        checks.appendChild(input);
      }
      input.checked = selected.has(item.row);
      input.setAttribute('aria-label', `${item.label} sohbetini seç`);
      positionOverlay(input, item.row);
    }
    for (const [row, input] of overlays) {
      if (!seen.has(row)) { input.remove(); overlays.delete(row); }
    }
    let changed = false;
    for (const [row, item] of selected) {
      // Scrolling out of view is fine; a detached/replaced row is not.
      if (!row.isConnected || !item.trigger.isConnected || !row.contains(item.trigger)) {
        selected.delete(row);
        changed = true;
      }
    }
    if (changed) {
      setStatus('Sayfa değiştiği için bazı seçimler kaldırıldı. Listeyi tekrar kontrol edin.');
      updatePanel();
    }
  }

  function scheduleScan() {
    if (scanTimer !== null || running) return;
    scanTimer = setTimeout(scan, 150);
  }

  function visibleElements(selector) {
    return Array.from(document.querySelectorAll(selector)).filter(isVisible);
  }
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function waitFor(getter, timeout = 4000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (cancelled) throw new Error('İşlem kullanıcı tarafından durduruldu.');
      const result = getter();
      if (result) return result;
      await sleep(100);
    }
    throw new Error('Arena beklenen yanıtı vermedi; güvenlik için durduruldu.');
  }

  function noOpenDialogOrMenu() {
    return visibleElements('[role="dialog"], [role="alertdialog"], [role="menu"]').length === 0;
  }

  function sameRow(item) {
    if (!item.row.isConnected || !item.trigger.isConnected || !item.row.contains(item.trigger)) return false;
    // Recheck that exactly this trigger is still the only recognized trigger for this row.
    const matches = getCandidates().filter(current => current.row === item.row);
    if (matches.length !== 1) return false;
    const current = matches[0];
    return current.trigger === item.trigger && current.kind === item.kind && current.label === item.label
      && (item.kind !== 'active' || current.path === item.path);
  }

  function clickMenuTrigger(trigger) {
    const options = { bubbles: true, cancelable: true, composed: true, button: 0, pointerType: 'mouse', isPrimary: true };
    const EventType = window.PointerEvent || window.MouseEvent;
    trigger.dispatchEvent(new EventType('pointerdown', options));
  }

  function exactButtons(container, selector, pattern) {
    return Array.from(container.querySelectorAll(selector)).filter(element => isVisible(element) && pattern.test(cleanText(element)));
  }

  async function performOne(item, action) {
    if (!sameRow(item) || !isVisible(item.row)) throw new Error('Seçilen satır değişti veya görünmüyor; işlem durduruldu.');
    if (!noOpenDialogOrMenu()) throw new Error('Açık bir menü veya onay penceresi var; önce kapatın.');
    clickMenuTrigger(item.trigger);
    const menu = await waitFor(() => {
      const menus = visibleElements('[role="menu"]');
      return menus.length === 1 ? menus[0] : null;
    });
    const pattern = action === 'archive' ? /^(?:Arşiv|Arşivle|Archive|Archive Chat)$/iu : /^(?:Sil|Sohbeti Sil|Delete|Delete Chat)$/iu;
    const actions = exactButtons(menu, '[role="menuitem"], button', pattern);
    if (actions.length !== 1 || !sameRow(item)) throw new Error('Doğru menü doğrulanamadı; işlem durduruldu.');
    actions[0].click();

    if (action === 'delete') {
      const dialog = await waitFor(() => {
        const dialogs = visibleElements('[role="dialog"], [role="alertdialog"]');
        if (dialogs.length !== 1) return null;
        const text = cleanText(dialogs[0]);
        return /(?:bu sohbeti silmek istediğinizden emin misiniz|are you sure you want to delete)/iu.test(text) ? dialogs[0] : null;
      });
      const yes = exactButtons(dialog, 'button, [role="button"]', /^(?:Evet,? sil|Yes,? delete)$/iu);
      if (yes.length !== 1 || !sameRow(item) || cancelled) throw new Error('Silme onayı doğrulanamadı; işlem durduruldu.');
      yes[0].click();
    }
    await waitFor(() => !item.row.isConnected, 8000);
    // The interface may optimistically remove a row before a server response. Do not retry automatically.
    await sleep(500);
  }

  async function runBatch(action) {
    if (running) return;
    const items = [...selected.values()];
    const expected = action === 'archive' ? 'active' : 'archived';
    if (!items.length) return setStatus('Önce sohbetleri kutucuklardan seçin.');
    if (items.some(item => item.kind !== expected)) {
      return setStatus(action === 'archive' ? 'Arşivlemek için yalnızca aktif sohbetleri seçin.' : 'Silmek için yalnızca arşivdeki sohbetleri seçin.');
    }
    if (!noOpenDialogOrMenu() || items.some(item => !sameRow(item) || !isVisible(item.row))) {
      return setStatus('Açık pencereyi kapatın ve seçilen, görünür satırları tekrar kontrol edin.');
    }
    const verb = action === 'archive' ? 'arşivlenecek' : 'KALICI OLARAK SİLİNECEK';
    const summary = items.map((item, i) => `${i + 1}. ${item.label}`).join('\n');
    if (!window.confirm(`${items.length} sohbet ${verb}:\n\n${summary}\n\nDevam edilsin mi?`)) return;
    if (action === 'delete' && !window.confirm('Bu işlem geri alınamaz. Seçilen sohbetleri kalıcı olarak silmeyi onaylıyor musunuz?')) return;
    running = true;
    cancelled = false;
    updatePanel();
    scan();
    let completed = 0;
    try {
      for (const item of items) {
        if (cancelled) throw new Error('İşlem kullanıcı tarafından durduruldu.');
        setStatus(`İşleniyor: ${completed + 1}/${items.length}. Bu sırada sayfayı değiştirmeyin.`);
        await performOne(item, action);
        selected.delete(item.row);
        completed++;
      }
      setStatus(`${completed} sohbet için işlem başlatıldı. Sonucu Arena listesinde kontrol edin.`);
    } catch (error) {
      setStatus(`${completed}/${items.length} satır listeden kayboldu. İşlem durdu: ${error.message} Başlamış istek olabilir; Arena'da kontrol edin. Otomatik tekrar yapılmaz.`);
    } finally {
      running = false;
      updatePanel();
      scheduleScan();
    }
  }

  open.addEventListener('click', () => { panel.hidden = false; open.hidden = true; });
  close.addEventListener('click', () => { selecting = false; clearSelection(); panel.hidden = true; open.hidden = false; });
  toggle.addEventListener('click', () => {
    selecting = !selecting;
    setStatus(selecting ? 'Kutucuklardan seçin; listeyi kontrol edip işlemi seçin.' : 'Seçim modu kapalı.');
    updatePanel();
    scheduleScan();
  });
  clear.addEventListener('click', () => { clearSelection(); setStatus('Seçimler temizlendi.'); });
  archive.addEventListener('click', event => { if (event.isTrusted) runBatch('archive'); });
  remove.addEventListener('click', event => { if (event.isTrusted) runBatch('delete'); });
  cancel.addEventListener('click', () => { cancelled = true; setStatus('Durduruluyor; başlamış işlem geri alınamaz.'); });
  for (const eventType of ['pointerdown', 'click', 'contextmenu', 'keydown']) {
    document.addEventListener(eventType, event => {
      if (running && event.isTrusted && !event.composedPath().includes(host)) {
        event.preventDefault(); event.stopImmediatePropagation();
      }
    }, true);
  }
  window.addEventListener('scroll', scheduleScan, true);
  window.addEventListener('resize', scheduleScan);
  new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true, characterData: true });
  updatePanel();
})();

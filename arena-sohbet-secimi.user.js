// ==UserScript==
// @name         Arena - Sohbet Secimi (Deneme)
// @namespace    https://github.com/trd-shn/genel4
// @version      0.1.0
// @description  Arsivde secilen sohbetleri onizler. Bu deneme surumu hicbir seyi silmez.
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
  Object.assign(host.style, { position: 'fixed', left: '18px', bottom: '18px', zIndex: '2147483646' });
  (document.body || document.documentElement).appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { font-family: Arial, sans-serif; color: #f8fafc; }
      button { font: 600 13px Arial, sans-serif; cursor: pointer; border: 0; border-radius: 8px;
        padding: 9px 12px; background: #2563eb; color: white; }
      button:focus-visible { outline: 3px solid #fbbf24; outline-offset: 2px; }
      .panel { width: min(330px, calc(100vw - 36px)); box-sizing: border-box;
        padding: 12px; border-radius: 12px; background: #111827; box-shadow: 0 4px 18px #0008; }
      .panel[hidden] { display: none; }
      .heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .close { background: #374151; padding: 5px 9px; }
      .note { margin: 9px 0; font-size: 13px; line-height: 1.4; }
      .status { margin: 8px 0; font-size: 13px; line-height: 1.4; color: #fde68a; }
      .actions { display: flex; gap: 8px; flex-wrap: wrap; }
      .secondary { background: #374151; }
      ol { padding-left: 24px; max-height: 180px; overflow: auto; margin: 8px 0 0; }
      li { font-size: 12px; margin: 6px 0; overflow-wrap: anywhere; }
    </style>
    <button type="button" class="open">🗂️ Sohbet seçimi</button>
    <section class="panel" hidden aria-label="Sohbet seçimi denemesi">
      <div class="heading"><strong>Seçim denemesi</strong><button type="button" class="close" aria-label="Paneli kapat">✕</button></div>
      <p class="note">Bu sürüm sadece seçimi gösterir; <strong>hiçbir sohbeti silmez veya arşivlemez.</strong></p>
      <div class="actions"><button type="button" class="toggle">Seçim modunu aç</button><button type="button" class="clear secondary">Seçimi temizle</button></div>
      <div class="status" role="status" aria-live="polite">Arama → Arşivlendi ekranını açın.</div>
      <strong class="count">Seçilen: 0</strong><ol class="list"></ol>
    </section>`;

  const open = root.querySelector('.open');
  const panel = root.querySelector('.panel');
  const toggle = root.querySelector('.toggle');
  const clear = root.querySelector('.clear');
  const status = root.querySelector('.status');
  const count = root.querySelector('.count');
  const list = root.querySelector('.list');
  const selected = new Map();
  let selecting = false;
  let intercepted = null;

  function cleanText(node) {
    return (node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function menuTrigger(element) {
    if (!(element instanceof Element)) return null;
    const button = element.closest('button, [role="button"]');
    if (!button || button.closest(`#${id}`) || button.disabled) return null;
    const label = [button.getAttribute('aria-label'), button.getAttribute('title'), cleanText(button)]
      .filter(Boolean).join(' ').trim();
    if (label && !/(?:\.\.\.|⋯|…|more|options|menu|menü|seçenek)/iu.test(label)) return null;
    if (!label && !button.querySelector('svg')) return null;
    return button;
  }

  function findArchivedRow(trigger) {
    let node = trigger.parentElement;
    for (let depth = 0; node && node !== document.body && depth < 12; depth++, node = node.parentElement) {
      const text = cleanText(node);
      const markers = text.match(/(?:arşivlendi|arşivlenmiş|archived)/giu) || [];
      if (markers.length > 1 || text.length > 600) return null;
      if (markers.length === 1) {
        const rect = node.getBoundingClientRect();
        const controls = node.querySelectorAll('button, [role="button"]');
        // Reject a whole list or section rather than risk selecting the wrong row.
        if ((rect.height && rect.height > 160) || controls.length > 3) return null;
        const label = text.replace(/(?:\s*[⋯…]\s*)+$/u, '').slice(0, 300).trim();
        return label ? { row: node, label } : null;
      }
    }
    return null;
  }

  function updateView() {
    list.replaceChildren();
    for (const { label } of selected.values()) {
      const item = document.createElement('li');
      item.textContent = label;
      list.appendChild(item);
    }
    count.textContent = `Seçilen: ${selected.size}`;
    toggle.textContent = selecting ? 'Seçim modunu kapat' : 'Seçim modunu aç';
  }

  function unmark(entry) {
    entry.row.style.outline = entry.oldOutline;
    entry.row.style.outlineOffset = entry.oldOutlineOffset;
  }

  function clearSelection() {
    for (const entry of selected.values()) unmark(entry);
    selected.clear();
    updateView();
  }

  function toggleRow(trigger) {
    const found = findArchivedRow(trigger);
    if (!found) {
      status.textContent = 'Bu satır arşiv sohbeti olarak tanınamadı. Hiçbir işlem yapılmadı.';
      return false;
    }
    if (selected.has(found.row)) {
      unmark(selected.get(found.row));
      selected.delete(found.row);
      status.textContent = 'Seçim kaldırıldı. Bu deneme hiçbir sohbeti silmez.';
    } else {
      selected.set(found.row, {
        row: found.row,
        label: found.label,
        oldOutline: found.row.style.outline,
        oldOutlineOffset: found.row.style.outlineOffset
      });
      found.row.style.outline = '2px solid #60a5fa';
      found.row.style.outlineOffset = '-2px';
      status.textContent = 'Sohbet seçildi. Bu deneme hiçbir sohbeti silmez.';
    }
    updateView();
    return true;
  }

  open.addEventListener('click', () => {
    panel.hidden = false;
    open.hidden = true;
  });
  root.querySelector('.close').addEventListener('click', () => {
    selecting = false;
    clearSelection();
    panel.hidden = true;
    open.hidden = false;
  });
  toggle.addEventListener('click', () => {
    selecting = !selecting;
    status.textContent = selecting
      ? 'Arşivdeki seçmek istediğiniz sohbetlerin ⋯ düğmelerine tıklayın.'
      : 'Seçim modu kapalı. Bu deneme hiçbir sohbeti silmez.';
    updateView();
  });
  clear.addEventListener('click', () => {
    clearSelection();
    status.textContent = 'Seçimler temizlendi; hiçbir sohbet silinmedi.';
  });

  document.addEventListener('pointerdown', event => {
    if (!selecting || event.button !== 0 || event.composedPath().includes(host)) return;
    const trigger = menuTrigger(event.target);
    if (trigger && toggleRow(trigger)) {
      intercepted = trigger;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  document.addEventListener('click', event => {
    if (!selecting || event.composedPath().includes(host)) return;
    const trigger = menuTrigger(event.target);
    if (!trigger) return;
    if (trigger === intercepted) {
      intercepted = null;
      event.preventDefault();
      event.stopImmediatePropagation();
    } else if (event.detail === 0 && toggleRow(trigger)) {
      // Keyboard activation may not fire pointerdown.
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
})();

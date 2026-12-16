// ==UserScript==
// @name         Arena - Turkce Sesle Yaz
// @namespace    https://github.com/trd-shn/genel4
// @version      1.0.0
// @description  Secilen mesaj kutusuna Turkce dikte eder; mesaji otomatik gondermez.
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

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const hostId = 'arena-turkce-sesle-yaz-paneli';
  if (document.getElementById(hostId)) return;

  const host = document.createElement('div');
  host.id = hostId;
  Object.assign(host.style, {
    position: 'fixed', right: '16px', bottom: '110px', zIndex: '2147483647'
  });
  (document.body || document.documentElement).appendChild(host);

  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { font-family: Arial, sans-serif; }
      .panel { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
      button { border: 0; border-radius: 22px; background: #2563eb; color: white;
        padding: 11px 16px; font: 600 14px Arial, sans-serif; cursor: pointer;
        box-shadow: 0 3px 12px #0004; }
      button:focus-visible { outline: 3px solid #fbbf24; outline-offset: 2px; }
      .status { max-width: 260px; border-radius: 8px; background: #111827;
        color: white; padding: 8px 10px; font-size: 13px; line-height: 1.35; }
      .status:empty { display: none; }
    </style>
    <div class="panel">
      <div class="status" role="status" aria-live="polite"></div>
      <button type="button" aria-label="Türkçe sesle yaz">🎙️ Sesle yaz</button>
    </div>`;

  const button = root.querySelector('button');
  const status = root.querySelector('.status');
  let target = null;
  let savedRange = null;
  let savedStart = null;
  let savedEnd = null;
  let recognition = null;
  let listening = false;

  function findEditable(element) {
    if (!(element instanceof Element)) return null;
    const editable = element.closest('textarea, input, [contenteditable]');
    if (!editable) return null;
    if (editable instanceof HTMLTextAreaElement) {
      return editable.disabled || editable.readOnly ? null : editable;
    }
    if (editable instanceof HTMLInputElement) {
      return ['text', 'search'].includes(editable.type) && !editable.disabled && !editable.readOnly
        ? editable : null;
    }
    return editable.isContentEditable ? editable : null;
  }

  function remember(element) {
    const editable = findEditable(element);
    if (!editable) return;
    if (target !== editable) {
      target = editable;
      savedRange = null;
      savedStart = null;
      savedEnd = null;
    }
    if (editable instanceof HTMLTextAreaElement || editable instanceof HTMLInputElement) {
      savedStart = editable.selectionStart;
      savedEnd = editable.selectionEnd;
    } else {
      const selection = window.getSelection();
      if (selection && selection.rangeCount && editable.contains(selection.anchorNode)
          && editable.contains(selection.focusNode)) {
        savedRange = selection.getRangeAt(0).cloneRange();
      }
    }
  }

  document.addEventListener('focusin', event => remember(event.target), true);
  document.addEventListener('click', event => remember(event.target), true);
  document.addEventListener('keyup', event => remember(event.target), true);
  document.addEventListener('select', event => remember(event.target), true);
  document.addEventListener('selectionchange', () => {
    if (target && target.isContentEditable) remember(target);
  });
  remember(document.activeElement);

  function makeInputEvent(text) {
    try {
      return new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text });
    } catch (_) {
      return new Event('input', { bubbles: true });
    }
  }

  function insertText(text) {
    if (!target || !target.isConnected || !findEditable(target)) {
      status.textContent = 'Mesaj kutusu bulunamadı. Önce mesaj kutusuna tıklayın.';
      return false;
    }
    target.focus();

    if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
      const start = savedStart == null ? target.value.length : savedStart;
      const end = savedEnd == null ? start : savedEnd;
      const next = target.value.slice(0, start) + text + target.value.slice(end);
      const proto = target instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(target, next);
      target.dispatchEvent(makeInputEvent(text));
      const cursor = start + text.length;
      target.setSelectionRange(cursor, cursor);
      savedStart = cursor;
      savedEnd = cursor;
      return true;
    }

    const selection = window.getSelection();
    const range = savedRange && target.contains(savedRange.startContainer)
      && target.contains(savedRange.endContainer) ? savedRange : document.createRange();
    if (range !== savedRange) {
      range.selectNodeContents(target);
      range.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(range);
    // execCommand, supported by Chromium editors, emits the editor's input event.
    const inserted = document.execCommand('insertText', false, text);
    if (!inserted) {
      status.textContent = 'Bu mesaj kutusuna yazı eklenemedi. Sayfayı yenileyip tekrar deneyin.';
      return false;
    }
    if (selection.rangeCount) savedRange = selection.getRangeAt(0).cloneRange();
    return true;
  }

  const errorMessages = {
    'not-allowed': 'Mikrofon izni verilmedi. Tarayıcıdan mikrofon iznine izin verin.',
    'service-not-allowed': 'Tarayıcı ses tanıma servisine izin vermiyor.',
    'audio-capture': 'Mikrofon bulunamadı. Kulaklığın mikrofonunu kontrol edin.',
    'network': 'Ses tanıma servisine ulaşılamadı. İnternet bağlantısını kontrol edin.',
    'no-speech': 'Konuşma duyulmadı. Tekrar deneyin.',
    'aborted': 'Sesle yazma durduruldu.'
  };

  button.addEventListener('click', () => {
    if (listening && recognition) {
      recognition.stop();
      status.textContent = 'Dinleme bitiriliyor...';
      return;
    }
    if (!SpeechRecognition) {
      status.textContent = 'Bu tarayıcı ses tanımayı desteklemiyor. Güncel Chrome ile deneyin.';
      return;
    }
    if (!target || !target.isConnected || !findEditable(target)) {
      status.textContent = 'Önce mesaj kutusuna tıklayın, ardından Sesle yaz düğmesine basın.';
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = 'tr-TR';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => {
      listening = true;
      button.textContent = '⏹️ Durdur';
      status.textContent = 'Dinliyorum... Konuşabilirsiniz.';
    };
    recognition.onresult = event => {
      let text = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) text += event.results[i][0].transcript;
      }
      if (text && insertText(text)) {
        status.textContent = 'Yazı eklendi. Kontrol ettikten sonra kendiniz gönderin.';
      }
    };
    recognition.onerror = event => {
      status.textContent = errorMessages[event.error] || `Ses tanıma hatası: ${event.error}`;
    };
    recognition.onend = () => {
      listening = false;
      button.textContent = '🎙️ Sesle yaz';
      if (status.textContent === 'Dinliyorum... Konuşabilirsiniz.' ||
          status.textContent === 'Dinleme bitiriliyor...') {
        status.textContent = 'Dinleme bitti. Tekrar konuşmak için düğmeye basın.';
      }
    };
    try {
      recognition.start();
    } catch (_) {
      listening = false;
      status.textContent = 'Ses tanıma başlatılamadı. Sayfayı yenileyip tekrar deneyin.';
    }
  });
})();

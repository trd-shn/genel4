// ==UserScript==
// @name         Arena - Turkce Sesle Yaz
// @namespace    https://github.com/trd-shn/genel4
// @version      1.1.0
// @description  Secilen mesaj kutusuna surekli Turkce dikte eder; mesaji otomatik gondermez.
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
  let retryTimer = null;
  let rapidEnds = 0;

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

  function addSpaceIfNeeded(text, previousText) {
    if (previousText && !/\s$/u.test(previousText) && !/^[\s.,!?;:…]/u.test(text)) {
      return ` ${text}`;
    }
    return text;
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
      text = addSpaceIfNeeded(text, target.value.slice(0, start));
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
    const before = range.cloneRange();
    before.selectNodeContents(target);
    before.setEnd(range.startContainer, range.startOffset);
    text = addSpaceIfNeeded(text, before.toString());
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

  function setIdle() {
    button.disabled = false;
    button.textContent = '🎙️ Sesle yaz';
    button.setAttribute('aria-label', 'Türkçe sesle yaz');
  }

  function stopListening(message) {
    listening = false;
    clearTimeout(retryTimer);
    retryTimer = null;
    status.textContent = message;
    if (recognition) {
      button.disabled = true;
      try {
        recognition.stop();
      } catch (_) {
        recognition = null;
        setIdle();
      }
    } else {
      setIdle();
    }
  }

  function startRecognition() {
    if (!listening) return;
    if (!target || !target.isConnected || !findEditable(target)) {
      stopListening('Mesaj kutusu değişti. Yeniden kutuya tıklayıp başlatın.');
      return;
    }
    const current = new SpeechRecognition();
    recognition = current;
    current.lang = 'tr-TR';
    current.continuous = true;
    current.interimResults = false;
    let startedAt = 0;
    let gotResult = false;

    current.onstart = () => {
      if (!listening) {
        try { current.stop(); } catch (_) { /* Already stopped. */ }
        return;
      }
      startedAt = Date.now();
      status.textContent = 'Dinliyorum... Bitirmek için Durdur’a basın.';
    };
    current.onresult = event => {
      const parts = [];
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) parts.push(event.results[i][0].transcript.trim());
      }
      const text = parts.filter(Boolean).join(' ');
      if (text) {
        gotResult = true;
        rapidEnds = 0;
        if (insertText(text)) {
          if (listening) status.textContent = 'Yazı eklendi. Dinlemeye devam ediyorum.';
        } else {
          stopListening(status.textContent);
        }
      }
    };
    current.onerror = event => {
      if (event.error === 'no-speech' && listening) {
        status.textContent = 'Duraklatıldı; dinleme yeniden başlayacak.';
        return;
      }
      if (event.error === 'aborted' && !listening) return;
      // Do not retry permission, hardware, network, or other fatal errors.
      listening = false;
      status.textContent = errorMessages[event.error] || `Ses tanıma hatası: ${event.error}`;
    };
    current.onend = () => {
      if (recognition !== current) return;
      recognition = null;
      if (!listening) {
        setIdle();
        return;
      }
      // Guard against a broken service cycling rapidly forever.
      if (!gotResult && (!startedAt || Date.now() - startedAt < 1000)) rapidEnds++;
      else rapidEnds = 0;
      if (rapidEnds >= 5) {
        stopListening('Ses tanıma tekrar tekrar durdu. Biraz sonra yeniden deneyin.');
        return;
      }
      status.textContent = 'Dinleme yeniden başlatılıyor...';
      retryTimer = setTimeout(() => {
        retryTimer = null;
        startRecognition();
      }, 800);
    };
    try {
      current.start();
    } catch (_) {
      recognition = null;
      listening = false;
      setIdle();
      status.textContent = 'Ses tanıma başlatılamadı. Sayfayı yenileyip tekrar deneyin.';
    }
  }

  button.addEventListener('click', () => {
    if (listening) {
      stopListening('Dinleme durduruldu. Yazıyı kontrol edip kendiniz gönderebilirsiniz.');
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
    rapidEnds = 0;
    listening = true;
    button.textContent = '⏹️ Durdur';
    button.setAttribute('aria-label', 'Sesle yazmayı durdur');
    status.textContent = 'Dinleme başlatılıyor...';
    startRecognition();
  });
})();

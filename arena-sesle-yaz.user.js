// ==UserScript==
// @name         Arena - Turkce Sesle Yaz
// @namespace    https://github.com/trd-shn/genel4
// @version      1.3.0
// @description  Turkce dikte ve secili metni ayarlanabilir sesle okuma. Mesaji otomatik gondermez.
// @match        https://arena.ai/*
// @match        https://*.arena.ai/*
// @match        https://lmarena.ai/*
// @match        https://*.lmarena.ai/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// @connect      generativelanguage.googleapis.com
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

  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>
      :host { font-family: Arial, sans-serif; }
      .panel { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
      .controls { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; max-width: 330px; }
      button { border: 0; border-radius: 18px; background: #2563eb; color: white;
        padding: 9px 12px; font: 600 13px Arial, sans-serif; cursor: pointer;
        box-shadow: 0 3px 12px #0004; }
      button:disabled { opacity: .6; cursor: not-allowed; }
      button:focus-visible, select:focus-visible, input:focus-visible, textarea:focus-visible {
        outline: 3px solid #fbbf24; outline-offset: 2px; }
      .status, .reader-status { max-width: 300px; border-radius: 8px; background: #111827;
        color: white; padding: 8px 10px; font-size: 13px; line-height: 1.35; }
      .status:empty, .reader-status:empty { display: none; }
      .settings { box-sizing: border-box; width: min(330px, calc(100vw - 32px));
        max-height: min(520px, calc(100vh - 220px)); overflow: auto;
        background: #111827; color: #f8fafc; border-radius: 12px; padding: 12px;
        box-shadow: 0 3px 12px #0005; font-size: 13px; line-height: 1.35; }
      .settings[hidden] { display: none; }
      .settings label { display: block; margin: 8px 0; }
      .settings select, .settings textarea, .settings input[type=password] { box-sizing: border-box; width: 100%; margin-top: 4px;
        color: #111827; background: #fff; border: 1px solid #94a3b8; border-radius: 5px; padding: 6px; }
      .settings input[type=range] { width: 100%; }
      .settings small { display: block; color: #cbd5e1; margin-top: 5px; }
      .settings details { margin: 9px 0; }
      .settings textarea { resize: vertical; min-height: 115px; font: 12px monospace; }
    </style>
    <div class="panel">
      <section class="settings" hidden aria-label="Sesli okuma ayarları">
        <strong>Sesli okuma ayarları</strong>
        <label>Okuma motoru <select class="reader-engine"><option value="browser">Bilgisayardaki sesler</option><option value="gemini">Google Gemini (internet)</option></select></label>
        <div class="gemini-settings" hidden>
          <small>Seçilen metin Google'a gönderilir. Ücretsiz kullanımda Google içeriği hizmetlerini geliştirmek için kullanabilir. Gizli veya kişisel bilgileri okutmayın. Kota ve ücretler değişebilir; ücretli proje ücret doğurabilir.</small>
          <label>Gemini API anahtarı <input type="password" class="gemini-key" autocomplete="off" placeholder="Anahtarı buraya yapıştırın"></label>
          <button type="button" class="gemini-save">Anahtarı kaydet</button>
          <button type="button" class="gemini-delete">Anahtarı sil</button>
          <small class="gemini-key-status"></small>
          <label>Gemini sesi <select class="gemini-voice">
            <option value="Kore">Kore — Kadın</option><option value="Zephyr">Zephyr — Kadın</option>
            <option value="Aoede">Aoede — Kadın</option><option value="Leda">Leda — Kadın</option>
            <option value="Charon">Charon — Erkek</option><option value="Fenrir">Fenrir — Erkek</option>
            <option value="Puck">Puck — Erkek</option><option value="Orus">Orus — Erkek</option>
          </select></label>
          <small>Sesleri deneyerek seçin. Gemini'de perde ayarı uygulanmaz; hız ve ses düzeyi oynatmada uygulanır. Her okumada en fazla 1500 karakter Google'a gönderilir.</small>
        </div>
        <div class="browser-settings"><label>Ses <select class="reader-voice" aria-label="Okuma sesi"></select></label>
        <small>Sesler cihazınıza bağlıdır. Erkek/kadın bilgisi her seste bulunmayabilir; önizleme ile seçin.</small></div>
        <label>Hız: <output class="rate-value"></output><input class="reader-rate" type="range" min="0.6" max="1.6" step="0.05"></label>
        <label>Perde: <output class="pitch-value"></output><input class="reader-pitch" type="range" min="0.5" max="2" step="0.05"></label>
        <label>Ses düzeyi: <output class="volume-value"></output><input class="reader-volume" type="range" min="0" max="1" step="0.05"></label>
        <label><input class="reader-expand" type="checkbox"> Kısaltmaları açık oku</label>
        <details><summary>Kısaltma listesini düzenle</summary>
          <small>Her satıra KISALTMA=okunuş yazın. Değişiklikler yalnızca okumayı etkiler.</small>
          <textarea class="reader-dictionary" spellcheck="false" aria-label="Kısaltma listesi"></textarea>
          <button type="button" class="reader-reset">Listeyi varsayılana döndür</button>
        </details>
        <button type="button" class="reader-preview">▶ Sesi dene</button>
      </section>
      <div class="status" role="status" aria-live="polite"></div>
      <div class="reader-status" role="status" aria-live="polite"></div>
      <div class="controls">
        <button type="button" class="dictate" aria-label="Türkçe sesle yaz">🎙️ Sesle yaz</button>
        <button type="button" class="reader-read">🔊 Seçileni oku</button>
        <button type="button" class="reader-stop">⏹ Okumayı durdur</button>
        <button type="button" class="reader-settings-toggle" aria-expanded="false">⚙️ Ses ayarları</button>
      </div>
    </div>`;

  const button = root.querySelector('.dictate');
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

  // Speech synthesis is deliberately independent of dictation and never sends a chat message.
  const synth = window.speechSynthesis;
  const Utterance = window.SpeechSynthesisUtterance;
  const readerStatus = root.querySelector('.reader-status');
  const readerPanel = root.querySelector('.settings');
  const readerToggle = root.querySelector('.reader-settings-toggle');
  const readerVoice = root.querySelector('.reader-voice');
  const readerRate = root.querySelector('.reader-rate');
  const readerPitch = root.querySelector('.reader-pitch');
  const readerVolume = root.querySelector('.reader-volume');
  const readerExpand = root.querySelector('.reader-expand');
  const readerDictionary = root.querySelector('.reader-dictionary');
  const readerRead = root.querySelector('.reader-read');
  const readerStop = root.querySelector('.reader-stop');
  const readerPreview = root.querySelector('.reader-preview');
  const readerEngine = root.querySelector('.reader-engine');
  const geminiKeyInput = root.querySelector('.gemini-key');
  const geminiVoice = root.querySelector('.gemini-voice');
  const geminiKeyStatus = root.querySelector('.gemini-key-status');
  const geminiStorageKey = 'gemini-api-key-v1';
  const geminiEngineKey = 'reader-engine-v1';
  const geminiVoiceKey = 'gemini-voice-v1';
  const gmAvailable = typeof GM_getValue === 'function' && typeof GM_setValue === 'function' &&
    typeof GM_deleteValue === 'function' && typeof GM_xmlhttpRequest === 'function';
  function updateGeminiSettings() {
    const enabled = readerEngine.value === 'gemini';
    root.querySelector('.gemini-settings').hidden = !enabled;
    root.querySelector('.browser-settings').hidden = enabled;
    readerPitch.disabled = enabled;
    let hasKey = false;
    try { hasKey = gmAvailable && Boolean(GM_getValue(geminiStorageKey, '')); } catch (_) {}
    geminiKeyStatus.textContent = hasKey ? 'Anahtar Tampermonkey içinde kayıtlı.' : 'Anahtar kayıtlı değil.';
  }
  try {
    if (gmAvailable) {
      readerEngine.value = GM_getValue(geminiEngineKey, 'browser') === 'gemini' ? 'gemini' : 'browser';
      geminiVoice.value = GM_getValue(geminiVoiceKey, 'Kore');
      if (!geminiVoice.value) geminiVoice.value = 'Kore';
    }
  } catch (_) { readerEngine.value = 'browser'; }
  updateGeminiSettings();
  readerEngine.addEventListener('change', event => {
    if (!event.isTrusted) return;
    if (!gmAvailable) { readerEngine.value = 'browser'; readerStatus.textContent = 'Tampermonkey izinleri gerekli. Betiği yeniden yükleyin.'; }
    else { try { GM_setValue(geminiEngineKey, readerEngine.value); } catch (_) { readerStatus.textContent = 'Motor tercihi kaydedilemedi.'; } }
    updateGeminiSettings();
  });
  geminiVoice.addEventListener('change', event => {
    if (!event.isTrusted) return;
    try { GM_setValue(geminiVoiceKey, geminiVoice.value); } catch (_) { readerStatus.textContent = 'Ses tercihi kaydedilemedi.'; }
  });
  root.querySelector('.gemini-save').addEventListener('click', event => {
    if (!event.isTrusted) return;
    const key = geminiKeyInput.value.trim();
    geminiKeyInput.value = '';
    if (!gmAvailable || !key || key.length > 256 || /\s/u.test(key)) {
      readerStatus.textContent = 'Geçerli bir Gemini API anahtarı girin.'; return;
    }
    try { GM_setValue(geminiStorageKey, key); updateGeminiSettings(); readerStatus.textContent = 'Anahtar kaydedildi; doğruluğu henüz denenmedi.'; }
    catch (_) { readerStatus.textContent = 'Anahtar kaydedilemedi.'; }
  });
  root.querySelector('.gemini-delete').addEventListener('click', event => {
    if (!event.isTrusted) return;
    geminiKeyInput.value = '';
    try { GM_deleteValue(geminiStorageKey); updateGeminiSettings(); readerStatus.textContent = 'Kayıtlı anahtar silindi.'; }
    catch (_) { readerStatus.textContent = 'Anahtar silinemedi.'; }
  });
  const storageKey = 'arena-sesli-okuma-ayar-v1';
  const defaultDictionary = [
    'TBMM=Türkiye Büyük Millet Meclisi',
    'TCMB=Türkiye Cumhuriyet Merkez Bankası',
    'KDV=katma değer vergisi',
    'TL=Türk lirası',
    'T.C.=Türkiye Cumhuriyeti',
    'Prof.=profesör',
    'Doç.=doçent',
    'Dr.=doktor',
    'Ltd.=limited',
    'Şti.=şirketi',
    'vb.=ve benzeri',
    'vs.=vesaire'
  ].join('\n');
  const defaults = { voiceURI: null, rate: 1, pitch: 1, volume: 1, expand: true, dictionary: defaultDictionary };
  let readerSettings = { ...defaults };
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
      readerSettings = { ...defaults, ...stored };
    }
  } catch (_) { /* Settings remain available for this page even if storage is blocked. */ }

  function clampNumber(value, fallback, min, max) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  }
  readerSettings.rate = clampNumber(readerSettings.rate, 1, 0.6, 1.6);
  readerSettings.pitch = clampNumber(readerSettings.pitch, 1, 0.5, 2);
  readerSettings.volume = clampNumber(readerSettings.volume, 1, 0, 1);
  readerSettings.expand = readerSettings.expand !== false;
  if (typeof readerSettings.dictionary !== 'string') readerSettings.dictionary = defaultDictionary;
  readerSettings.dictionary = readerSettings.dictionary.slice(0, 10000);
  if (typeof readerSettings.voiceURI !== 'string') readerSettings.voiceURI = null;

  readerRate.value = readerSettings.rate;
  readerPitch.value = readerSettings.pitch;
  readerVolume.value = readerSettings.volume;
  readerExpand.checked = readerSettings.expand;
  readerDictionary.value = readerSettings.dictionary;

  function saveReaderSettings() {
    try { localStorage.setItem(storageKey, JSON.stringify(readerSettings)); }
    catch (_) { readerStatus.textContent = 'Ses ayarları bu oturumda kullanılacak; kalıcı olarak kaydedilemedi.'; }
  }

  function updateReaderValues() {
    root.querySelector('.rate-value').textContent = `${Number(readerRate.value).toFixed(2)}x`;
    root.querySelector('.pitch-value').textContent = Number(readerPitch.value).toFixed(2);
    root.querySelector('.volume-value').textContent = `${Math.round(Number(readerVolume.value) * 100)}%`;
  }
  updateReaderValues();
  for (const [input, key] of [[readerRate, 'rate'], [readerPitch, 'pitch'], [readerVolume, 'volume']]) {
    input.addEventListener('input', () => {
      readerSettings[key] = Number(input.value);
      updateReaderValues();
      saveReaderSettings();
    });
  }
  readerExpand.addEventListener('change', () => {
    readerSettings.expand = readerExpand.checked;
    saveReaderSettings();
  });
  readerDictionary.addEventListener('input', () => {
    readerSettings.dictionary = readerDictionary.value.slice(0, 10000);
    saveReaderSettings();
  });
  root.querySelector('.reader-reset').addEventListener('click', () => {
    readerDictionary.value = defaultDictionary;
    readerSettings.dictionary = defaultDictionary;
    saveReaderSettings();
    readerStatus.textContent = 'Kısaltma listesi varsayılana döndürüldü.';
  });
  readerVoice.addEventListener('change', () => {
    readerSettings.voiceURI = readerVoice.value;
    saveReaderSettings();
  });

  let voices = [];
  function refreshVoices() {
    try { voices = synth && typeof synth.getVoices === 'function' ? synth.getVoices() : []; }
    catch (_) { voices = []; }
    voices = [...voices].sort((a, b) => {
      const aTr = /^tr(?:-|$)/i.test(a.lang || '') ? 0 : 1;
      const bTr = /^tr(?:-|$)/i.test(b.lang || '') ? 0 : 1;
      return aTr - bTr || (a.name || '').localeCompare(b.name || '', 'tr');
    });
    readerVoice.replaceChildren();
    const fallback = document.createElement('option');
    fallback.value = '';
    fallback.textContent = 'Tarayıcı varsayılanı';
    readerVoice.appendChild(fallback);
    for (const voice of voices) {
      const option = document.createElement('option');
      option.value = voice.voiceURI;
      option.textContent = `${voice.name} (${voice.lang || 'dil belirtilmemiş'})`;
      readerVoice.appendChild(option);
    }
    const requested = readerSettings.voiceURI;
    const chosen = requested === null ? (voices.find(voice => /^tr(?:-|$)/i.test(voice.lang || ''))?.voiceURI || '') : requested;
    readerVoice.value = voices.some(voice => voice.voiceURI === chosen) ? chosen : '';
  }
  refreshVoices();
  if (synth && typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', refreshVoices);
  }
  readerToggle.addEventListener('click', () => {
    readerPanel.hidden = !readerPanel.hidden;
    readerToggle.setAttribute('aria-expanded', String(!readerPanel.hidden));
    if (!readerPanel.hidden) refreshVoices();
  });

  function expandAbbreviations(input) {
    if (!readerExpand.checked) return input;
    const rules = readerDictionary.value.split(/\r?\n/u).slice(0, 60).map(line => {
      const separator = line.indexOf('=');
      if (separator <= 0) return null;
      const source = line.slice(0, separator).trim();
      const replacement = line.slice(separator + 1).trim();
      return source && source.length <= 64 && replacement && replacement.length <= 256
        ? { source, replacement } : null;
    }).filter(Boolean).sort((a, b) => b.source.length - a.source.length);
    // Avoid changing URL/email contents and only replace complete words.
    const segments = input.split(/(https?:\/\/[^\s]+|[\w.+-]+@[\w.-]+\.[a-z]{2,})/giu);
    return segments.map((segment, index) => {
      if (index % 2) return segment;
      for (const rule of rules) {
        const escaped = rule.source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'giu');
        segment = segment.replace(pattern, () => rule.replacement);
      }
      return segment;
    }).join('');
  }

  function splitForSpeech(text, limit = 220) {
    const normalized = text.replace(/\s+/gu, ' ').trim();
    const chunks = [];
    let start = 0;
    while (start < normalized.length) {
      let end = Math.min(start + limit, normalized.length);
      if (end < normalized.length) {
        let sentenceEnd = -1;
        for (let i = end - 1; i >= start + 80; i--) {
          if (/[.!?;:]/u.test(normalized[i]) && /\s/u.test(normalized[i + 1] || '')) { sentenceEnd = i + 1; break; }
        }
        const space = normalized.lastIndexOf(' ', end);
        if (sentenceEnd > start) end = sentenceEnd;
        else if (space > start + 80) end = space;
        // Never split the two code units of a supplementary Unicode character.
        if (end < normalized.length && /[\uD800-\uDBFF]/u.test(normalized[end - 1]) && /[\uDC00-\uDFFF]/u.test(normalized[end])) end--;
      }
      const chunk = normalized.slice(start, end).trim();
      if (chunk) chunks.push(chunk);
      start = end;
      while (start < normalized.length && /\s/u.test(normalized[start])) start++;
    }
    return chunks;
  }

  let readerSession = 0;
  let readerActive = false;
  let activeUtterance = null;
  let geminiRequest = null;
  let geminiAudio = null;
  let geminiAudioURL = null;
  function stopReading(message) {
    readerSession++;
    if (geminiRequest) { try { geminiRequest.abort(); } catch (_) {} geminiRequest = null; }
    if (geminiAudio) { geminiAudio.pause(); geminiAudio = null; }
    if (geminiAudioURL) { URL.revokeObjectURL(geminiAudioURL); geminiAudioURL = null; }
    if (readerActive && synth) {
      try { synth.cancel(); } catch (_) { /* No speech service is available. */ }
    }
    readerActive = false;
    activeUtterance = null;
    if (message) readerStatus.textContent = message;
  }

  function startReading(input) {
    if (readerEngine.value !== 'gemini' && (!synth || !Utterance)) {
      readerStatus.textContent = 'Bu tarayıcı sesli okumayı desteklemiyor.';
      return;
    }
    if (listening || recognition) {
      readerStatus.textContent = 'Önce sesle yazmayı Durdur düğmesiyle kapatın.';
      return;
    }
    if (!input || !input.trim()) {
      readerStatus.textContent = 'Önce okumak istediğiniz yazıyı fareyle seçin.';
      return;
    }
    if (input.length > 100000) {
      readerStatus.textContent = 'Seçim çok uzun. Lütfen metni daha küçük parçalara bölün.';
      return;
    }
    let text;
    try { text = expandAbbreviations(input); }
    catch (_) { readerStatus.textContent = 'Kısaltma listesi işlenemedi. Listeyi kontrol edin.'; return; }
    if (text.length > 120000) {
      readerStatus.textContent = 'Kısaltmalar açılınca metin çok uzadı. Daha kısa bir bölüm seçin.';
      return;
    }
    if (readerEngine.value === 'gemini') { startGeminiReading(text); return; }
    const chunks = splitForSpeech(text);
    if (!chunks.length) { readerStatus.textContent = 'Okunacak metin bulunamadı.'; return; }
    stopReading();
    readerActive = true;
    const session = ++readerSession;
    const chosen = voices.find(voice => voice.voiceURI === readerVoice.value);
    const rate = clampNumber(readerRate.value, 1, 0.6, 1.6);
    const pitch = clampNumber(readerPitch.value, 1, 0.5, 2);
    const volume = clampNumber(readerVolume.value, 1, 0, 1);
    let index = 0;
    function speakNext() {
      if (!readerActive || session !== readerSession) return;
      if (index >= chunks.length) {
        readerActive = false;
        activeUtterance = null;
        readerStatus.textContent = 'Okuma tamamlandı.';
        return;
      }
      const currentIndex = index++;
      const utterance = new Utterance(chunks[currentIndex]);
      activeUtterance = utterance;
      utterance.lang = chosen?.lang || 'tr-TR';
      if (chosen) utterance.voice = chosen;
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.volume = volume;
      utterance.onstart = () => {
        if (session === readerSession) readerStatus.textContent = `Okunuyor (${currentIndex + 1}/${chunks.length}).`;
      };
      utterance.onend = () => {
        if (readerActive && session === readerSession) speakNext();
      };
      utterance.onerror = event => {
        if (session !== readerSession) return;
        readerActive = false;
        activeUtterance = null;
        readerStatus.textContent = `Sesli okuma başlatılamadı veya kesildi: ${event.error || 'ses hatası'}.`;
      };
      try { synth.speak(utterance); }
      catch (_) {
        readerActive = false;
        activeUtterance = null;
        readerStatus.textContent = 'Sesli okuma başlatılamadı. Başka bir ses deneyin.';
      }
    }
    speakNext();
  }

  // Gemini 3.8 non-streaming responses contain a complete WAV file.
  function decodeGeminiWav(base64, mimeType) {
    if (!/^audio\/(?:wav|x-wav)(?:;|$)/i.test(mimeType || '')) throw new Error('format');
    const raw = atob(base64);
    if (raw.length < 44 || raw.length > 15_000_000 || raw.slice(0, 4) !== 'RIFF' || raw.slice(8, 12) !== 'WAVE') throw new Error('audio');
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Blob([bytes], { type: 'audio/wav' });
  }

  function startGeminiReading(text) {
    if (text.length > 1500) { readerStatus.textContent = 'Gemini için en fazla 1500 karakter seçin; uzun yazıyı bölerek okuyun.'; return; }
    let key;
    try { key = gmAvailable ? GM_getValue(geminiStorageKey, '') : ''; } catch (_) { key = ''; }
    if (!key) { readerStatus.textContent = 'Ses ayarlarında Gemini API anahtarını kaydedin.'; return; }
    stopReading();
    readerActive = true;
    const session = ++readerSession;
    readerStatus.textContent = 'Gemini sesi hazırlanıyor; metin Google’a gönderildi...';
    const fail = message => { if (session !== readerSession) return; stopReading(); readerStatus.textContent = message; };
    try {
      geminiRequest = GM_xmlhttpRequest({
        method: 'POST', url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        data: JSON.stringify({ model: 'gemini-3.8-flash-tts', store: false,
          input: [{ type: 'user_input', content: [{ type: 'text', text }] }],
          response_format: { type: 'audio', mime_type: 'audio/wav' },
          generation_config: { speech_config: [{ voice: geminiVoice.value }] }
        }), timeout: 90000,
        onload: response => {
          if (session !== readerSession) return;
          geminiRequest = null;
          if (response.status < 200 || response.status >= 300) {
            const reason = response.status === 429 ? 'Kota veya istek sınırı doldu. Daha sonra tekrar deneyin.' :
              response.status === 400 || response.status === 401 || response.status === 403 ? 'Anahtarı, model erişimini ve proje ayarlarını kontrol edin.' : 'Google servisi yanıt vermedi.';
            fail(`Gemini hatası (${response.status}): ${reason}`); return;
          }
          try {
            const result = JSON.parse(response.responseText);
            if (result.status !== 'completed' || !Array.isArray(result.steps)) throw new Error('incomplete');
            const parts = result.steps.filter(step => step.type === 'model_output')
              .flatMap(step => Array.isArray(step.content) ? step.content : []).filter(part => part.type === 'audio');
            if (parts.length !== 1 || !parts[0].data) throw new Error('incomplete');
            const blob = decodeGeminiWav(parts[0].data, parts[0].mime_type);
            geminiAudioURL = URL.createObjectURL(blob);
            geminiAudio = new Audio(geminiAudioURL);
            geminiAudio.playbackRate = clampNumber(readerRate.value, 1, 0.6, 1.6);
            geminiAudio.volume = clampNumber(readerVolume.value, 1, 0, 1);
            geminiAudio.onended = () => { if (session === readerSession) stopReading('Okuma tamamlandı.'); };
            geminiAudio.onerror = () => fail('Gemini sesi oynatılamadı.');
            readerStatus.textContent = 'Gemini sesi okunuyor.';
            const playing = geminiAudio.play();
            if (playing && typeof playing.catch === 'function') playing.catch(() => fail('Ses başlatılamadı. Tarayıcının ses izinlerini kontrol edin.'));
          } catch (_) { fail('Gemini geçerli veya tam bir ses döndürmedi. Daha kısa bir metin deneyin.'); }
        },
        onerror: () => fail('Google’a bağlanılamadı. İnternet bağlantısını kontrol edin.'),
        ontimeout: () => fail('Gemini yanıtı zaman aşımına uğradı.'),
      });
    } catch (_) { fail('Gemini isteği başlatılamadı. Tampermonkey izinlerini kontrol edin.'); }
  }

  function selectedText() {
    const active = document.activeElement;
    if ((active instanceof HTMLTextAreaElement ||
         (active instanceof HTMLInputElement && ['text', 'search'].includes(active.type))) &&
        active.selectionStart != null && active.selectionEnd > active.selectionStart) {
      return active.value.slice(active.selectionStart, active.selectionEnd);
    }
    return window.getSelection()?.toString() || '';
  }
  let selectedAtPointerDown = '';
  readerRead.addEventListener('pointerdown', () => { selectedAtPointerDown = selectedText(); });
  readerRead.addEventListener('click', event => {
    if (readerEngine.value === 'gemini' && !event.isTrusted) return;
    const text = selectedAtPointerDown || selectedText();
    selectedAtPointerDown = '';
    startReading(text);
  });
  readerStop.addEventListener('click', () => stopReading('Okuma durduruldu.'));
  readerPreview.addEventListener('click', event => { if (readerEngine.value === 'gemini' && !event.isTrusted) return; startReading('Merhaba. Seçtiğiniz sesle metinleriniz böyle okunacak.'); });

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
    if (readerActive) stopReading('Sesle yazma açıldığı için okuma durduruldu.');
    rapidEnds = 0;
    listening = true;
    button.textContent = '⏹️ Durdur';
    button.setAttribute('aria-label', 'Sesle yazmayı durdur');
    status.textContent = 'Dinleme başlatılıyor...';
    startRecognition();
  });
})();

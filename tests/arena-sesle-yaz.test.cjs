// Mock browser APIs exercise behavior without contacting a speech provider or the real Arena site.
const { JSDOM } = require('jsdom');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const source = fs.readFileSync(path.join(__dirname, '..', 'arena-sesle-yaz.user.js'), 'utf8');

function setup(savedSettings, options = {}) {
  const dom = new JSDOM('<!doctype html><html><body><textarea></textarea><p id="response"></p></body></html>', {
    url: 'https://arena.ai/', runScripts: 'dangerously', pretendToBeVisual: true
  });
  const w = dom.window;
  const spoken = [];
  const sessions = [];
  const requests = [];
  const audioPlayers = [];
  const storage = new Map();
  const blobs = [];
  const revoked = [];
  w.GM_getValue = (key, fallback) => storage.has(key) ? storage.get(key) : fallback;
  w.GM_setValue = (key, value) => storage.set(key, value);
  w.GM_deleteValue = key => storage.delete(key);
  w.GM_xmlhttpRequest = request => { requests.push(request); return { abort() { request.aborted = true; } }; };
  w.URL.createObjectURL = blob => { blobs.push(blob); return `blob:test-${blobs.length}`; };
  w.URL.revokeObjectURL = url => revoked.push(url);
  w.Audio = class {
    constructor(url) { this.url = url; this.paused = false; audioPlayers.push(this); }
    play() { this.played = true; return Promise.resolve(); }
    pause() { this.paused = true; }
  };
  let root;
  const attachShadow = w.Element.prototype.attachShadow;
  w.Element.prototype.attachShadow = function(init) { const shadow = attachShadow.call(this, init); root = shadow; return shadow; };
  let cancelled = 0;
  const voices = [
    { voiceURI: 'en-voice', name: 'English', lang: 'en-US' },
    { voiceURI: 'tr-one', name: 'Türkçe Bir', lang: 'tr-TR' },
    { voiceURI: 'tr-two', name: 'Türkçe İki', lang: 'tr-TR' }
  ];
  Object.defineProperty(w, 'speechSynthesis', { value: {
    getVoices: () => voices,
    addEventListener() {},
    speak(utterance) { spoken.push(utterance); utterance.onstart?.(); },
    cancel() { cancelled++; }
  }});
  w.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  w.webkitSpeechRecognition = class {
    constructor() { sessions.push(this); }
    start() { this.onstart(); }
    stop() { this.onend(); }
  };
  if (savedSettings) w.localStorage.setItem('arena-sesli-okuma-ayar-v1', savedSettings);
  // jsdom cannot produce trusted user events; only the behavioral test copy removes this guard.
  const script = options.simulateUser ? source.replaceAll('!event.isTrusted', 'false') : source;
  w.eval(script);
  assert.equal(w.document.querySelector('#arena-turkce-sesle-yaz-paneli').shadowRoot, null);
  function select(text) {
    const response = w.document.querySelector('#response');
    response.textContent = text;
    const range = w.document.createRange();
    range.selectNodeContents(response);
    const selection = w.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  function read() {
    const readButton = root.querySelector('.reader-read');
    readButton.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true }));
    readButton.click();
  }
  return { w, root, spoken, sessions, select, read, requests, audioPlayers, storage, blobs, revoked, cancelled: () => cancelled };
}

(async () => {
  const t = setup();
  const { w, root, spoken } = t;
  const voice = root.querySelector('.reader-voice');
  assert.equal(voice.value, 'tr-one', 'a Turkish voice should be preferred initially');
  voice.value = 'tr-two';
  voice.dispatchEvent(new w.Event('change'));
  const rate = root.querySelector('.reader-rate'); rate.value = '1.25'; rate.dispatchEvent(new w.Event('input'));
  const pitch = root.querySelector('.reader-pitch'); pitch.value = '1.5'; pitch.dispatchEvent(new w.Event('input'));
  const volume = root.querySelector('.reader-volume'); volume.value = '0.75'; volume.dispatchEvent(new w.Event('input'));
  t.select('Dr. Ali: KDV ve TBMM; 100 TL. https://ornek.test/KDV ve KDV@example.com');
  t.read();
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, 'doktor Ali: katma değer vergisi ve Türkiye Büyük Millet Meclisi; 100 Türk lirası. https://ornek.test/KDV ve KDV@example.com');
  assert.equal(spoken[0].voice.voiceURI, 'tr-two');
  assert.equal(spoken[0].rate, 1.25); assert.equal(spoken[0].pitch, 1.5); assert.equal(spoken[0].volume, 0.75);
  spoken[0].onend();
  assert.match(root.querySelector('.reader-status').textContent, /tamamlandı/);

  const dictionary = root.querySelector('.reader-dictionary');
  dictionary.value = 'C++=C artı artı\nKDV=özel açılım';
  dictionary.dispatchEvent(new w.Event('input'));
  t.select('C++ ve KDV.'); t.read();
  assert.equal(spoken[1].text, 'C artı artı ve özel açılım.');
  spoken[1].onend();

  const long = Array(110).fill('deneme').join(' ');
  t.select(long); t.read();
  let index = 2;
  while (index < spoken.length) { const item = spoken[index++]; item.onend(); }
  assert(spoken.length > 3, 'long text should be spoken in multiple pieces');
  assert.equal(spoken.slice(2).map(item => item.text).join(' '), long, 'no words should be lost');

  const before = spoken.length;
  t.select(long); t.read();
  const first = spoken[before];
  root.querySelector('.reader-stop').click();
  assert(t.cancelled() >= 1);
  first.onend();
  assert.equal(spoken.length, before + 1, 'a stopped session must not schedule another chunk');
  w.getSelection().removeAllRanges();
  t.read();
  assert.equal(spoken.length, before + 1, 'nothing should be read without a selection');
  assert.match(root.querySelector('.reader-status').textContent, /seçin/);

  const saved = w.localStorage.getItem('arena-sesli-okuma-ayar-v1');
  const second = setup(saved);
  assert.equal(second.root.querySelector('.reader-voice').value, 'tr-two');
  assert.equal(second.root.querySelector('.reader-rate').value, '1.25');
  assert.equal(second.root.querySelector('.reader-dictionary').value, dictionary.value);
  second.w.close();

  root.querySelector('.reader-reset').click();
  assert.match(dictionary.value, /KDV=katma değer vergisi/);
  t.select('Okuma ve mikrofon birlikte çalışmasın.'); t.read();
  const speakingBeforeMic = spoken[spoken.length - 1];
  const cancelledBeforeMic = t.cancelled();
  const countBeforeMic = spoken.length;
  const field = w.document.querySelector('textarea');
  field.value = 'Merhaba'; field.focus(); field.setSelectionRange(7, 7);
  field.dispatchEvent(new w.Event('keyup', { bubbles: true }));
  root.querySelector('.dictate').click();
  assert.equal(t.cancelled(), cancelledBeforeMic + 1, 'starting the microphone must stop speech');
  speakingBeforeMic.onend();
  assert.equal(spoken.length, countBeforeMic, 'stopped speech must not resume');
  assert.equal(t.sessions.length, 1); assert.equal(t.sessions[0].continuous, true);
  const result = [{ transcript: 'dünya' }]; result.isFinal = true;
  t.sessions[0].onresult({ resultIndex: 0, results: [result] });
  assert.equal(field.value, 'Merhaba dünya');
  t.sessions[0].onerror({ error: 'no-speech' }); t.sessions[0].onend();
  await new Promise(resolve => setTimeout(resolve, 950));
  assert.equal(t.sessions.length, 2, 'dictation must still restart after silence');
  const previousCount = spoken.length;
  root.querySelector('.reader-preview').click();
  assert.equal(spoken.length, previousCount, 'reader must not start while microphone is listening');
  assert.match(root.querySelector('.reader-status').textContent, /Önce sesle yazmayı/);
  root.querySelector('.dictate').click();
  w.close();
  // The production guard rejects script-generated clicks for cloud requests and key changes.
  const guarded = setup();
  guarded.root.querySelector('.gemini-key').value = 'test-key';
  guarded.root.querySelector('.gemini-save').click();
  assert.equal(guarded.storage.size, 0);
  guarded.root.querySelector('.reader-engine').value = 'gemini';
  guarded.select('gizli metin'); guarded.read();
  assert.equal(guarded.requests.length, 0);
  guarded.w.close();

  const cloud = setup(null, { simulateUser: true });
  const cr = cloud.root;
  cr.querySelector('.reader-engine').value = 'gemini';
  cr.querySelector('.reader-engine').dispatchEvent(new cloud.w.Event('change'));
  assert.equal(cr.querySelector('.reader-pitch').disabled, true);
  cloud.select('Deneme'); cloud.read();
  assert.match(cr.querySelector('.reader-status').textContent, /anahtarını kaydedin/);
  cr.querySelector('.gemini-key').value = 'test-key';
  cr.querySelector('.gemini-save').click();
  assert.equal(cr.querySelector('.gemini-key').value, '');
  assert.equal(cloud.storage.get('gemini-api-key-v1'), 'test-key');
  assert(!cloud.w.localStorage.getItem('arena-sesli-okuma-ayar-v1')?.includes('test-key'));
  cr.querySelector('.gemini-voice').value = 'Charon';
  cr.querySelector('.gemini-voice').dispatchEvent(new cloud.w.Event('change'));
  cr.querySelector('.reader-rate').value = '1.25';
  cr.querySelector('.reader-volume').value = '0.75';
  cloud.select('Dr. Ali ve KDV.'); cloud.read();
  assert.equal(cloud.requests.length, 1);
  const req = cloud.requests[0];
  assert.equal(req.method, 'POST');
  assert.equal(req.url, 'https://generativelanguage.googleapis.com/v1beta/interactions');
  assert.equal(req.headers['x-goog-api-key'], 'test-key');
  assert(!req.url.includes('test-key'));
  const body = JSON.parse(req.data);
  assert.equal(body.input[0].content[0].text, 'doktor Ali ve katma değer vergisi.');
  assert.equal(body.generation_config.speech_config[0].voice, 'Charon');
  assert.equal(body.model, 'gemini-3.8-flash-tts');
  assert.equal(body.store, false);
  const wav = Buffer.concat([Buffer.from('RIFF0000WAVE'), Buffer.alloc(36)]).toString('base64');
  const response = { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/wav', data: wav }] }] };
  req.onload({ status: 200, responseText: JSON.stringify(response) });
  assert.equal(cloud.audioPlayers.length, 1);
  assert.equal(cloud.audioPlayers[0].played, true);
  assert.equal(cloud.audioPlayers[0].playbackRate, 1.25);
  assert.equal(cloud.audioPlayers[0].volume, 0.75);
  assert.equal(cloud.blobs[0].size, 48);
  assert.equal(cloud.blobs[0].type, 'audio/wav');
  cloud.audioPlayers[0].onended();
  assert.deepEqual(cloud.revoked, ['blob:test-1']);
  assert.match(cr.querySelector('.reader-status').textContent, /tamamlandı/);

  cloud.select('x'.repeat(1501)); cloud.read();
  assert.equal(cloud.requests.length, 1);
  assert.match(cr.querySelector('.reader-status').textContent, /1500/);
  cloud.select('Yeni deneme.'); cloud.read();
  const stopped = cloud.requests[1];
  cr.querySelector('.reader-stop').click();
  assert(stopped.aborted);
  stopped.onload({ status: 200, responseText: '{}' });
  assert.equal(cloud.audioPlayers.length, 1);
  cloud.read();
  cloud.requests[2].onload({ status: 429 });
  assert.match(cr.querySelector('.reader-status').textContent, /Kota/);
  cloud.read();
  cloud.requests[3].onload({ status: 200, responseText: JSON.stringify({ ...response, status: 'in_progress' }) });
  assert.match(cr.querySelector('.reader-status').textContent, /tam bir ses/);
  assert.equal(cloud.audioPlayers.length, 1);
  cloud.read();
  const cloudMicRequest = cloud.requests[4];
  const micField = cloud.w.document.querySelector('textarea');
  micField.focus(); micField.dispatchEvent(new cloud.w.Event('keyup', { bubbles: true }));
  cr.querySelector('.dictate').click();
  assert(cloudMicRequest.aborted, 'dictation cancels an in-flight Gemini request');
  cr.querySelector('.dictate').click();
  cr.querySelector('.gemini-delete').click();
  assert.equal(cloud.storage.has('gemini-api-key-v1'), false);
  cloud.w.close();
  console.log('OK: mock browser speech, dictation and Gemini API behavior, storage, playback, cancellation and errors.');
})().catch(error => { console.error(error); process.exitCode = 1; });

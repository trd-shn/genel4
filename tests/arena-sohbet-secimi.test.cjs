// Tests operate only on synthetic DOM fixtures; real Arena behavior still requires a test account.
const { JSDOM } = require('jsdom');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const source = fs.readFileSync(path.join(__dirname, '..', 'arena-sohbet-secimi.user.js'), 'utf8');
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
const ids = ['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333','44444444-4444-4444-4444-444444444444'];
function setup(bypassTrusted=false, options={}) {
  const html = '<!doctype html><body><main>' + ids.map((id,i)=>`<div class="row" data-id="${id}"><a href="/c/${id}">${i===0?'Active':'Gecmis '+i}</a>${i===0?'':'<span>Bugün arşivlendi</span>'}<button aria-label="More"><svg></svg></button></div>`).join('')+'</main></body>';
  const dom = new JSDOM(html,{url:'https://arena.ai/',runScripts:'dangerously',pretendToBeVisual:true});
  const w=dom.window; let deletes=0,archives=0,confirmations=0, answers=[];
  w.Element.prototype.getBoundingClientRect=function(){return {x:10,y:10,top:10,left:10,bottom:40,right:300,width:290,height:30}};
  w.confirm=()=>{confirmations++;return answers.shift() ?? false};
  for (const row of w.document.querySelectorAll('.row')) {
    row.querySelector('button').addEventListener('pointerdown',()=>{
      const menu=w.document.createElement('div'); menu.setAttribute('role','menu');
      const action=w.document.createElement('div');action.setAttribute('role','menuitem');
      action.textContent=row.textContent.includes('arşivlendi')?'Sil':'Arşiv'; menu.appendChild(action); w.document.body.appendChild(menu);
      action.addEventListener('click',()=>{
        menu.remove();
        if(action.textContent==='Arşiv'){archives++;row.remove();return;}
        const dialog=w.document.createElement('div');dialog.setAttribute('role','dialog');
        dialog.textContent='Bu sohbeti silmek istediğinizden emin misiniz?';
        const yes=w.document.createElement('button');yes.textContent=options.unexpectedConfirm ? 'Başka bir işlem' : 'Evet, sil';dialog.appendChild(yes);w.document.body.appendChild(dialog);
        yes.addEventListener('click',()=>{deletes++;row.remove();dialog.remove()});
      });
    });
  }
  // Only mock fixtures bypass isTrusted so that simulated clicks can exercise the queue.
  const code=bypassTrusted?source.replaceAll('if (event.isTrusted) runBatch(', 'if (true) runBatch('):source;
  w.eval(code);
  const root=w.document.querySelector('#arena-sohbet-secimi-deneme-paneli').shadowRoot;
  root.querySelector('.open').click(); root.querySelector('.toggle').click();
  return {w,root,dom,counts:()=>({deletes,archives,confirmations}),setAnswers:x=>answers=x};
}
(async()=>{
  assert(source.includes('if (event.isTrusted) runBatch(\'delete\')'));
  let t=setup(false); await sleep(250);
  assert.equal(t.root.querySelectorAll('input.check').length,4,'all known rows should have checkboxes');
  t.root.querySelectorAll('input.check')[1].click(); t.root.querySelector('.delete').click(); await sleep(100);
  assert.deepEqual(t.counts(),{deletes:0,archives:0,confirmations:0},'synthetic confirmation must not start');t.w.close();

  t=setup(true); await sleep(250); let checks=t.root.querySelectorAll('input.check');
  checks[1].click(); checks[2].click(); assert.equal(t.root.querySelector('.count').textContent,'Seçilen: 2');
  t.setAnswers([true,false]); t.root.querySelector('.delete').click(); await sleep(200);
  assert.equal(t.counts().deletes,0,'declining second confirmation must never delete');
  t.setAnswers([true,true]); t.root.querySelector('.delete').click(); await sleep(1700);
  assert.equal(t.counts().deletes,2); assert.equal(t.w.document.querySelectorAll('main .row').length,2);
  assert(t.w.document.querySelector(`[data-id="${ids[3]}"]`),'unselected archived chat must remain');
  assert(t.w.document.querySelector(`[data-id="${ids[0]}"]`),'unselected active chat must remain');
  t.w.close();

  t=setup(true); await sleep(250); checks=t.root.querySelectorAll('input.check');
  checks[0].click();checks[1].click();t.setAnswers([true,true]);t.root.querySelector('.delete').click();await sleep(200);
  assert.equal(t.counts().deletes,0);assert.equal(t.counts().confirmations,0,'mixed types must be blocked before prompt');
  t.root.querySelector('.clear').click(); await sleep(200); checks=t.root.querySelectorAll('input.check');checks[0].click();t.setAnswers([true]);t.root.querySelector('.archive').click();await sleep(1000);
  assert.equal(t.counts().archives,1);assert.equal(t.counts().deletes,0); t.w.close();
  // A site UI change must not make the assistant click an unfamiliar confirmation.
  t=setup(true,{unexpectedConfirm:true}); await sleep(250); checks=t.root.querySelectorAll('input.check');
  checks[1].click(); t.setAnswers([true,true]); t.root.querySelector('.delete').click(); await sleep(600);
  assert.equal(t.counts().deletes,0,'unexpected confirmation must fail closed');
  assert.match(t.root.querySelector('.status').textContent,/doğrulanamadı/); t.w.close();

  // A pre-existing modal should block the operation before even asking for confirmation.
  t=setup(true); await sleep(250); checks=t.root.querySelectorAll('input.check');checks[1].click();
  const existing=t.w.document.createElement('div');existing.setAttribute('role','dialog');t.w.document.body.appendChild(existing);
  t.setAnswers([true,true]); t.root.querySelector('.delete').click(); await sleep(200);
  assert.equal(t.counts().deletes,0);assert.equal(t.counts().confirmations,0);t.w.close();

  // Ambiguous menu triggers for a row must never be offered for selection.
  t=setup(true);const ambiguous=t.w.document.querySelectorAll('.row')[1];
  const extra=t.w.document.createElement('button');extra.setAttribute('aria-label','More');ambiguous.appendChild(extra);
  await sleep(350);assert.equal(t.root.querySelectorAll('input.check').length,3);t.w.close();

  console.log('OK: checkbox selection, trusted-action guard, two confirmations, selected-only deletion, archive, and fail-closed checks in mock DOM.');
})().catch(e=>{console.error(e);process.exitCode=1});

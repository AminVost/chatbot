export const isIOSDesign = path => path==='/' || /^\/(ios|voice)\/?$/.test(path);
// Root is the canonical iOS view; explicit alternate paths retain their design after Google sign-in.
export const designAuthQuery = path => isVoicePage(path)?'?ui=voice':/^\/gemini\/?$/.test(path)?'?ui=gemini':/^\/classic\/?$/.test(path)?'?ui=classic':/^\/ios\/?$/.test(path)?'?ui=ios':'';
export const isVoicePage = path => /^\/voice\/?$/.test(path);
export const waveform = '<svg aria-hidden="true" viewBox="0 0 24 24"><path stroke-width="2.25" d="M3 10v4m4.5-9v14M12 3v18m4.5-14v10M21 9v6"/></svg>';
export const sphere = '<span class="voice-sphere" aria-hidden="true"><i></i><i></i></span>';

export function iosLanding(lang, icon) {
 const fa = lang === 'fa';
 const prompts = [
  ['write','edit',fa?'نوشتن متن':'Help me write'],
  ['coding','code',fa?'کدنویسی':'Code'],
  ['analyze','image',fa?'تحلیل عکس':'Analyze an image'],
  ['learn','spark',fa?'یادگیری':'Learn']
 ];
 return `<section class="ios-start">
  <button class="ios-orb" type="button" data-voice aria-label="${fa?'تبدیل صدا به متن':'Transcribe audio'}">${sphere}</button>
  <h1>${fa?'چطور می‌تونم کمکت کنم؟':'How can I help?'}</h1>
  <div class="ios-prompts">${prompts.map(([key,glyph,label]) =>
   `<button type="button" data-idea="${key}">${icon(glyph)}${label}</button>`).join('')}</div>
 </section>`;
}

export function mountIOS({lang, t, icon, openVoice}) {
 const fa = lang === 'fa';
 const get = selector => document.querySelector(selector);
 const voiceLabel = fa?'تبدیل صدا به متن با TinyASR':'Transcribe with TinyASR';
 get('#menu').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16M4 16h10"/></svg>';
 get('#newTop').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5H7a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4v-5M10 14l.55-3L19 2.5a1.77 1.77 0 0 1 2.5 2.5L13 13.45Z"/></svg>';
 get('#newTop').setAttribute('aria-label', t('new'));
 get('#prompt').placeholder = fa?'پیام به VOST AI':'Message VOST AI';
 get('#prompt').setAttribute('aria-label', get('#prompt').placeholder);
 get('#altVoice').title = fa?'دیکته با TinyASR':'Dictate with TinyASR';
 get('#altVoice').setAttribute('aria-label', get('#altVoice').title);
 get('#send').insertAdjacentHTML('afterend',
  `<button type="button" id="voicePage" title="${voiceLabel}" aria-label="${voiceLabel}">${waveform}</button>`);
 get('#voicePage').onclick = openVoice;
 const audio = get('.alt-upload-grid [data-alt-tool="stt"]');
 audio.innerHTML = waveform+'<span>TinyASR</span>';
 audio.onclick = () => {get('#altTools').close();openVoice()};
 get('#settings').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 4 10 2h4l.5 2 2.4 1.4 2.1-.5 2 3.5-1.6 1.5v4.2l1.6 1.5-2 3.5-2.1-.5-2.4 1.4-.5 2h-4l-.5-2-2.4-1.4-2.1.5-2-3.5 1.6-1.5V9.9L3 8.4l2-3.5 2.1.5Z"/><circle cx="12" cy="12" r="3.3"/></svg>';
 get('#new').innerHTML = icon('edit') + t('new');
 get('.foot').insertAdjacentHTML('afterbegin','<div class="ios-preferences"></div>');
 get('.ios-preferences').append(get('#theme'),get('#lang'));
 const note = get('.hint');
 note.title = note.textContent;
 note.textContent = fa?'پاسخ‌های هوش مصنوعی ممکن است اشتباه باشند.':'AI can make mistakes. Check important information.';
 get('.nav').insertAdjacentHTML('afterbegin',
  `<button type="button" id="voiceNav">${waveform}${fa?'دیکتهٔ صوتی':'Voice dictation'}</button>`);
 get('#voiceNav').onclick = openVoice;
}

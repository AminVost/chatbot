/* First-paint boot screen, deliberately independent of Vite and network authentication. */
(()=>{
 const splash=document.getElementById('vost-splash');if(!splash)return;
 const caption=document.getElementById('vs-caption'),retry=document.getElementById('vs-retry');
 let prefs={};try{prefs=JSON.parse(localStorage.getItem('nava.settings')||'{}')||{}}catch{}
 const en=prefs.lang==='en',light=prefs.theme==='light';
 splash.dataset.theme=light?'light':'dark';splash.lang=en?'en':'fa';splash.dir=en?'ltr':'rtl';
 const copy=en?{loading:'Preparing your workspace…',stalled:'Still loading. Check your connection or try again.',retry:'Try again'}:{loading:'در حال آماده‌سازی فضای کار…',stalled:'بارگذاری طول کشیده است. اتصال را بررسی کنید یا دوباره تلاش کنید.',retry:'تلاش مجدد'};
 caption.textContent=copy.loading;splash.setAttribute('aria-label',copy.loading);retry.textContent=copy.retry;
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',light?'#fafbff':'#101114');
 let done=false;const watchdog=setTimeout(()=>{if(done)return;splash.classList.add('is-stalled');caption.textContent=copy.stalled;splash.setAttribute('aria-label',copy.stalled);retry.hidden=false},12000);
 const pause=()=>splash.toggleAttribute('data-paused',document.hidden);
 document.addEventListener('visibilitychange',pause);pause();
 retry.addEventListener('click',()=>location.reload());
 const ready=async()=>{
  if(done)return;done=true;clearTimeout(watchdog);
  // A bounded font wait prevents layout flashes without delaying a usable app indefinitely.
  if(document.fonts?.ready)await Promise.race([document.fonts.ready.catch(()=>{}),new Promise(r=>setTimeout(r,450))]);
  const leave=()=>{splash.setAttribute('aria-hidden','true');splash.classList.add('is-leaving');const remove=()=>{splash.remove();document.getElementById('vost-splash-css')?.remove();document.removeEventListener('visibilitychange',pause)};if(matchMedia('(prefers-reduced-motion: reduce)').matches){remove();return}splash.addEventListener('transitionend',remove,{once:true});setTimeout(remove,440)};
  if(document.hidden)leave();else requestAnimationFrame(()=>requestAnimationFrame(leave));
 };
 window.addEventListener('vost:ready',ready,{once:true});
 if(document.documentElement.dataset.appReady==='true')ready();
})();

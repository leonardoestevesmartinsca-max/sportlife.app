const CACHE = 'sportlife-shell-__SPORTLIFE_WEB_RELEASE__';
const assetPath = /^\/assets\/[\w.-]+\.(js|mjs|css|woff2|png|webp|svg)$/;
const permitsCache = response => response.ok && !response.redirected &&
  !/\b(?:private|no-store)\b/i.test(response.headers.get('Cache-Control') ?? '');

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const [shell, manifest] = await Promise.all([
    fetch('/', {cache:'reload'}), fetch('/precache.json', {cache:'reload'}),
  ]);
  if (!permitsCache(shell) || !shell.headers.get('Content-Type')?.includes('text/html') || !manifest.ok || manifest.redirected) {
    throw new Error('App shell unavailable');
  }
  const assets = await manifest.json();
  if (!Array.isArray(assets) || !assets.length || assets.some(path => typeof path !== 'string' || !assetPath.test(path))) {
    throw new Error('Invalid app shell assets');
  }
  const shellHtml = await shell.clone().text();
  if (!shellHtml.includes('<div id="root">') || !assets.some(path => path.endsWith('.js') && shellHtml.includes(path))) {
    throw new Error('Invalid app shell');
  }
  await Promise.all(assets.map(async path => {
    const response = await fetch(path, {cache:'reload'});
    if (!permitsCache(response)) throw new Error('App asset unavailable');
    await cache.put(path,response);
  }));
  await cache.put('/',shell);
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await Promise.all((await caches.keys()).filter(key => key.startsWith('sportlife-shell-') && key !== CACHE).map(key => caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  let path;
  try { path = decodeURIComponent(url.pathname).toLowerCase(); } catch { return; }
  if (/^\/(?:api|admin\/v1)(?:\/|$)/.test(path)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request,{cache:'no-store'}).catch(async () => (await (await caches.open(CACHE)).match('/')) ?? Response.error()));
  } else if (assetPath.test(url.pathname)) {
    event.respondWith((async () => (await (await caches.open(CACHE)).match(request)) ?? fetch(request))());
  }
});

// Web Push is dispatched by the SportLife worker, so the app need not be open.
const sportMarks = {
  Corrida:'🏃', Caminhada:'🚶', Ciclismo:'🚴', Natação:'🏊', Trilha:'🥾', Musculação:'🏋️',
  Yoga:'🧘', Pilates:'🤸', Futebol:'⚽', Tênis:'🎾', Dança:'💃', 'Treino funcional':'⏱️',
};
const reminderId = /^[A-Za-z0-9_-]{1,96}$/;
const reminderDay = /^\d{4}-\d{2}-\d{2}$/;
const reminderTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

self.addEventListener('push', event => event.waitUntil((async () => {
  let item;
  try { item=event.data?.json(); } catch { return; }
  if (!item || item.kind!=='schedule-reminder' ||
      typeof item.id!=='string' || !reminderId.test(item.id) ||
      typeof item.day!=='string' || !reminderDay.test(item.day) ||
      typeof item.time!=='string' || !reminderTime.test(item.time) ||
      typeof item.title!=='string' || !item.title.trim() || item.title.length>70 ||
      !Object.hasOwn(sportMarks,item.sport) || ![30,60].includes(item.lead) ||
      typeof item.tag!=='string' || !/^[A-Za-z0-9_-]{32}$/.test(item.tag)) return;
  const minutes=Math.ceil((Date.parse(item.startsAt)-Date.now())/60000);
  if (!Number.isFinite(minutes) || minutes<1 || minutes>item.lead+1) return;
  const remaining=minutes>=60 ? 'Falta 1 hora para começar.' :
    minutes===1 ? 'Falta 1 minuto para começar.' : 'Faltam '+minutes+' minutos para começar.';
  await self.registration.showNotification(sportMarks[item.sport]+' '+item.title,{
    body:'Horário programado '+item.time+'. '+remaining,
    icon:'/assets/logo.svg',
    tag:'sportlife-schedule-'+item.tag,
    renotify:false,
    data:{id:item.id,day:item.day},
  });
})()));

self.addEventListener('notificationclick', event => {
  if (!event.notification.tag?.startsWith('sportlife-schedule-')) return;
  event.notification.close();
  event.waitUntil((async () => {
    const {id,day}=event.notification.data ?? {};
    if (typeof id!=='string' || !reminderId.test(id) || typeof day!=='string' || !reminderDay.test(day)) return;
    const path='/schedule?'+new URLSearchParams({day,activity:id,reminder:'1'});
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const open=windows.find(client=>new URL(client.url).origin===self.location.origin);
    if (open && 'navigate' in open) {
      try {
        const client=await open.navigate(path);
        if (client) {await client.focus(); return;}
      } catch {}
    }
    await self.clients.openWindow(path);
  })());
});

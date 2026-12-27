/* SpatialX Service Worker — 本地应用壳离线缓存（无外部 CDN）
 *
 * 策略：
 *  - 导航请求（HTML）：网络优先，离线回退缓存的 index.html
 *  - 应用壳静态资源（css/js/vendor/图标/演示资产/data/seed.json）：缓存优先；js/css 后台静默刷新
 *  - 用户数据：/api/*、/data/state.json、/assets/uploads/* 一律不缓存、不拦截（直连网络）
 * 版本更新：发版时把 VERSION 递增（x.y.z）→ install 重新预缓存全部壳资源
 * → 新 SW 进入 waiting → 页面提示「发现新版本，点击刷新更新」
 * → 用户点击后 postMessage SKIP_WAITING → activate 删除旧版本缓存并 clients.claim 接管
 * 只清理应用壳缓存（spatialx-v* / 旧 spatialx-shell-*），绝不触碰用户数据（/api/*、/data/state.json、/assets/uploads/*）
 */
const VERSION = '20261227-92';
const CACHE_PREFIX = 'spatialx-v';
const LEGACY_CACHE_PREFIXES = ['spatialx-shell-'];
const CACHE_NAME = CACHE_PREFIX + VERSION;

const SHELL_ASSETS = [
    'index.html',
    'styles.css',
    'manifest.webmanifest',
    'css/backlinks.css',
    'css/canvasshow.css',
    'css/color-wheel.css',
    'css/style-presets.css',
    'css/fabbox.css',
    'css/globalsearch.css',
    'css/history.css',
    'css/informula.css',
    'css/formula-library.css',
    'css/nodestyle.css',
    'css/edge-arrows.css',
    'css/free-shapes.css',
    'css/nodevideo.css',
    'css/graph3d.css',
    'css/pockets.css',
    'css/polish.css',
    'css/richblocks.css',
    'css/richtext.css',
    'css/settings.css',
    'css/custom-shortcuts.css',
    'css/smart-scrollbar.css',
    'css/canvas-text.css',
    'css/tooltip.css',
    'css/density.css',
    'css/scrollbar.css',
    'css/table.css',
    'css/theme.css',
    'css/tool-formula-analyze.css',
    'css/tool-graph.css',
    'js/backlinks.js',
    'js/blockdrag.js',
    'js/canvas.js',
    'js/canvas-text.js',
    'js/color-wheel.js',
    'js/canvasshow.js',
    'js/codelang.js',
    'js/document.js',
    'js/embed.js',
    'js/fabbox.js',
    'js/edge-arrows.js',
    'js/free-shapes.js',
    'js/flowmap.js',
    'js/flows.js',
    'js/globalsearch.js',
    'js/graphview.js',
    'js/graph3d.js',
    'js/history.js',
    'js/i18n.js',
    'js/formula-library.js',
    'js/informula.js',
    'js/main.js',
    'js/mathclip.js',
    'js/nodemedia.js',
    'js/nodevideo.js',
    'js/nodestyle.js',
    'js/parser.js',
    'js/pockets.js',
    'js/pwa.js',
    'js/richblocks.js',
    'js/richtext.js',
    'js/settings.js',
    'js/custom-shortcuts.js',
    'js/shortcut-dispatch.js',
    'js/smart-scrollbar.js',
    'js/store.js',
    'js/tableblock.js',
    'js/theme.js',
    'js/tool-formula-analyze.js',
    'js/tool-graph.js',
    'js/tree.js',
    'js/tooltip.js',
    'js/util.js',
    'js/widgets.js',
    'js/workspaces.js',
    'vendor/katex/katex.min.css',
    'vendor/katex/katex.min.js',
    'vendor/highlight/github.min.css',
    'vendor/highlight/highlight.min.js',
    'vendor/nerdamer/nerdamer.min.js',
    'vendor/katex/fonts/KaTeX_AMS-Regular.ttf',
    'vendor/katex/fonts/KaTeX_AMS-Regular.woff',
    'vendor/katex/fonts/KaTeX_AMS-Regular.woff2',
    'vendor/katex/fonts/KaTeX_Caligraphic-Bold.ttf',
    'vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff',
    'vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2',
    'vendor/katex/fonts/KaTeX_Caligraphic-Regular.ttf',
    'vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff',
    'vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2',
    'vendor/katex/fonts/KaTeX_Fraktur-Bold.ttf',
    'vendor/katex/fonts/KaTeX_Fraktur-Bold.woff',
    'vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2',
    'vendor/katex/fonts/KaTeX_Fraktur-Regular.ttf',
    'vendor/katex/fonts/KaTeX_Fraktur-Regular.woff',
    'vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2',
    'vendor/katex/fonts/KaTeX_Main-Bold.ttf',
    'vendor/katex/fonts/KaTeX_Main-Bold.woff',
    'vendor/katex/fonts/KaTeX_Main-Bold.woff2',
    'vendor/katex/fonts/KaTeX_Main-BoldItalic.ttf',
    'vendor/katex/fonts/KaTeX_Main-BoldItalic.woff',
    'vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2',
    'vendor/katex/fonts/KaTeX_Main-Italic.ttf',
    'vendor/katex/fonts/KaTeX_Main-Italic.woff',
    'vendor/katex/fonts/KaTeX_Main-Italic.woff2',
    'vendor/katex/fonts/KaTeX_Main-Regular.ttf',
    'vendor/katex/fonts/KaTeX_Main-Regular.woff',
    'vendor/katex/fonts/KaTeX_Main-Regular.woff2',
    'vendor/katex/fonts/KaTeX_Math-BoldItalic.ttf',
    'vendor/katex/fonts/KaTeX_Math-BoldItalic.woff',
    'vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2',
    'vendor/katex/fonts/KaTeX_Math-Italic.ttf',
    'vendor/katex/fonts/KaTeX_Math-Italic.woff',
    'vendor/katex/fonts/KaTeX_Math-Italic.woff2',
    'vendor/katex/fonts/KaTeX_SansSerif-Bold.ttf',
    'vendor/katex/fonts/KaTeX_SansSerif-Bold.woff',
    'vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2',
    'vendor/katex/fonts/KaTeX_SansSerif-Italic.ttf',
    'vendor/katex/fonts/KaTeX_SansSerif-Italic.woff',
    'vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2',
    'vendor/katex/fonts/KaTeX_SansSerif-Regular.ttf',
    'vendor/katex/fonts/KaTeX_SansSerif-Regular.woff',
    'vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2',
    'vendor/katex/fonts/KaTeX_Script-Regular.ttf',
    'vendor/katex/fonts/KaTeX_Script-Regular.woff',
    'vendor/katex/fonts/KaTeX_Script-Regular.woff2',
    'vendor/katex/fonts/KaTeX_Size1-Regular.ttf',
    'vendor/katex/fonts/KaTeX_Size1-Regular.woff',
    'vendor/katex/fonts/KaTeX_Size1-Regular.woff2',
    'vendor/katex/fonts/KaTeX_Size2-Regular.ttf',
    'vendor/katex/fonts/KaTeX_Size2-Regular.woff',
    'vendor/katex/fonts/KaTeX_Size2-Regular.woff2',
    'vendor/katex/fonts/KaTeX_Size3-Regular.ttf',
    'vendor/katex/fonts/KaTeX_Size3-Regular.woff',
    'vendor/katex/fonts/KaTeX_Size3-Regular.woff2',
    'vendor/katex/fonts/KaTeX_Size4-Regular.ttf',
    'vendor/katex/fonts/KaTeX_Size4-Regular.woff',
    'vendor/katex/fonts/KaTeX_Size4-Regular.woff2',
    'vendor/katex/fonts/KaTeX_Typewriter-Regular.ttf',
    'vendor/katex/fonts/KaTeX_Typewriter-Regular.woff',
    'vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2',
    'data/seed.json',
    'assets/icons/apple-touch-icon.png',
    'assets/icons/icon-192.png',
    'assets/icons/icon-512.png',
    'assets/icons/icon-maskable-512.png',
    'assets/icons/icon.svg'
];

// 用户数据：永不缓存、不拦截请求（直连服务器，避免被旧缓存覆盖）
const NEVER_CACHE_PREFIXES = ['/api/', '/assets/uploads/'];
const NEVER_CACHE_PATHS = ['/data/state.json'];
// 这些壳资源走「缓存优先 + 后台静默刷新」，让未改版本号的源码改动也能在下次加载生效
const REVALIDATE_PREFIXES = ['/js/', '/css/', '/styles.css'];
// 只有静态资源类型才写入运行时缓存
const CACHEABLE_EXT = /\.(?:html|css|js|json|webmanifest|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|otf|mp4|webm|ogg)$/i;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // 分批并发预缓存；单个失败不阻塞安装
    const queue = SHELL_ASSETS.slice();
    const worker = async () => {
      while (queue.length) {
        const p = queue.shift();
        try {
          const req = new Request(p, { cache: 'reload' });
          const resp = await fetch(req);
          if (resp && resp.ok) await cache.put(p, resp);
        } catch (err) { /* 单个资源缺失不影响其余 */ }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    // 不自动 skipWaiting：等页面提示条由用户点击刷新（postMessage SKIP_WAITING）再接管，
    // 避免正在编辑的内容被静默换版打断。
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(k => {
      const mine = k.indexOf(CACHE_PREFIX) === 0 ||
        LEGACY_CACHE_PREFIXES.some(p => k.indexOf(p) === 0);
      return (mine && k !== CACHE_NAME) ? caches.delete(k) : null;
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'GET_VERSION') {
    try {
      if (event.ports && event.ports[0]) event.ports[0].postMessage({ type: 'SW_VERSION', version: VERSION });
      else if (event.source) event.source.postMessage({ type: 'SW_VERSION', version: VERSION });
    } catch (err) {}
  }
});

function isUserData(pathname) {
  if (NEVER_CACHE_PATHS.indexOf(pathname) !== -1) return true;
  for (const p of NEVER_CACHE_PREFIXES) if (pathname.indexOf(p) === 0) return true;
  return false;
}
function isRevalidatable(pathname) {
  for (const p of REVALIDATE_PREFIXES) if (pathname.indexOf(p) === 0 || pathname === p) return true;
  return false;
}

async function handleNavigate(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const resp = await fetch(req);
    if (resp && resp.ok && resp.type === 'basic') {
      cache.put('index.html', resp.clone()).catch(() => {});
    }
    return resp;
  } catch (err) {
    const cached = (await cache.match('index.html')) || (await cache.match(req, { ignoreSearch: true }));
    if (cached) return cached;
    return new Response('<!doctype html><meta charset="utf-8"><title>SpatialX 离线</title>' +
      '<p>SpatialX 当前离线，且应用壳尚未缓存完成。请联网打开一次后再离线使用。</p>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

function revalidate(req, cache) {
  try {
    fetch(new Request(req.url, { cache: 'no-cache' })).then(resp => {
      if (resp && resp.ok && resp.type === 'basic') return cache.put(req, resp.clone());
    }).catch(() => {});
  } catch (err) { /* ignore */ }
}

async function handleAsset(req, url) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req);
  if (cached) {
    if (isRevalidatable(url.pathname)) revalidate(req, cache);
    return cached;
  }
  try {
    const resp = await fetch(req);
    if (resp && resp.ok && resp.type === 'basic' && CACHEABLE_EXT.test(url.pathname)) {
      cache.put(req, resp.clone()).catch(() => {});
    }
    return resp;
  } catch (err) {
    const again = await cache.match(req, { ignoreSearch: true });
    if (again) return again;
    return new Response('', { status: 504, statusText: 'offline' });
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;           // 外链/外部 CDN 不接管
  if (isUserData(url.pathname)) return;                      // /api/*、/data/state.json、/assets/uploads/* 直连网络
  if (req.headers.has('range')) return;                       // 视频 Range 请求走原生
  if (req.mode === 'navigate') { event.respondWith(handleNavigate(req)); return; }
  event.respondWith(handleAsset(req, url));
});

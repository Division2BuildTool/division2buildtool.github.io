// 网页版离线支持：预缓存站点外壳，离线时回退到 app-shell.html
const CACHE_VERSION = "v97";
const SHELL_CACHE = `d2bt-shell-${CACHE_VERSION}`;
const ASSET_CACHE = `d2bt-assets-${CACHE_VERSION}`;
const SHELL_PREFIX = "d2bt-";

// 所有地址都基于 Service Worker 作用域解析，兼容 / 与 /web/ 等子路径部署
const scopeUrl = path => new URL(path, self.registration.scope).toString();

const SHELL_FILES = [
    "",
    "index.html",
    // 静态入口页（不含 _framework，离线也直接可用）
    "introduction/index.html",
    "app/index.html",
    // Blazor 外壳：9 个仍是 Blazor 的页面与 /b/{code} 深链离线时都靠它
    "app-shell.html",
    "readme.html",
    "introduction.html",
    "app.html",
    "css/app.css",
    "js/chart.umd.min.js",
    "js/chartjs-plugin-zoom.min.js",
    "js/hammer.min.js",
    "js/damage-curve.js",
    "js/platform.js",
    "decode.js",
    "manifest.webmanifest",
    "favicon-app.png",
    "icon-192.png",
    "icon-512.png",
    "img/nav/home.png",
    "img/nav/build.png",
    "img/nav/weapon.png",
    "img/nav/brand.png",
    "img/nav/talent.png",
    "img/nav/exotic.png",
    "img/nav/search.png",
    "img/nav/setting.png",
    "img/nav/link.png",
    "img/nav/sponsor.png",
    "img/nav/app.png",
    "_framework/blazor.webassembly.js",
    "_framework/blazor.boot.json",
    "_framework/dotnet.js"
];

// 这些文件用网络优先，离线时回退缓存，避免发布后继续使用旧启动文件
// platform.js 含启动关键函数（卫星程序集预载等），同样必须网络优先
const NETWORK_FIRST_FILES = new Set([
    scopeUrl("_framework/blazor.webassembly.js"),
    scopeUrl("_framework/blazor.boot.json"),
    scopeUrl("js/platform.js")
]);

const STATIC_EXTENSIONS = /\.(css|js|png|jpe?g|gif|svg|webp|ico|ttf|otf|woff2?)$/i;

self.addEventListener("install", event => {
    event.waitUntil((async () => {
        const cache = await caches.open(SHELL_CACHE);
        await Promise.all(SHELL_FILES.map(async file => {
            try {
                await cache.add(new Request(scopeUrl(file), { cache: "reload" }));
            } catch (e) {
                // 单个文件失败不阻断安装，例如开发服务器尚未生成 _framework
                console.warn("[sw] 预缓存失败", file, e);
            }
        }));
        await cacheBootModules(cache);
        await self.skipWaiting();
    })());
});

// 提前缓存 dotnet.js 动态加载的模块，保证首次访问后即可离线启动
async function cacheBootModules(cache) {
    try {
        const response = await fetch(scopeUrl("_framework/blazor.boot.json"), { cache: "reload" });
        if (!response.ok) {
            return;
        }
        const boot = await response.json();
        const resources = boot.resources || {};
        const modules = new Set();
        Object.values(resources).forEach(group => {
            if (group && typeof group === "object" && !Array.isArray(group)) {
                Object.keys(group).forEach(name => {
                    if (name.endsWith(".js")) {
                        modules.add(name);
                    }
                });
            }
        });
        await Promise.all(Array.from(modules).map(async name => {
            try {
                await cache.add(new Request(scopeUrl("_framework/" + name), { cache: "reload" }));
            } catch (e) {
                console.warn("[sw] 预缓存启动模块失败", name, e);
            }
        }));
    } catch (e) {
        console.warn("[sw] 读取 blazor.boot.json 失败", e);
    }
}

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys
            .filter(key => key.startsWith(SHELL_PREFIX) && key !== SHELL_CACHE && key !== ASSET_CACHE)
            .map(key => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET") {
        return;
    }

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) {
        return;
    }

    if (request.mode === "navigate") {
        event.respondWith(handleNavigate(request));
        return;
    }

    if (NETWORK_FIRST_FILES.has(url.href)) {
        event.respondWith(networkFirst(request));
        return;
    }

    // dotnet.js 动态导入的启动模块需要离线可用，其余启动资源交给 Blazor 自身缓存
    if (url.pathname.includes("/_framework/") && url.pathname.endsWith(".js")) {
        event.respondWith(networkFirst(request));
        return;
    }

    // 其余启动资源（wasm / .br / icudt 等）同样网络优先：在线永远拿到当前发布版本，
    // 断网时回退到上次缓存的副本，工具页与 /b/{code} 深链才能真正离线打开。
    if (url.pathname.includes("/_framework/")) {
        event.respondWith(networkFirst(request));
        return;
    }

    if (STATIC_EXTENSIONS.test(url.pathname)) {
        event.respondWith(staleWhileRevalidate(request, event));
    }
});

async function handleNavigate(request) {
    try {
        const response = await fetch(request);
        if (response && response.ok) {
            return response;
        }
        // 服务器没有返回页面（子路径未做 SPA 回退、路径是旧目录等）：
        // 先看这张页面本身有没有缓存（静态主页 / 使用简介 / 客户端下载离线也要能用），
        // 没命中再退 Blazor 外壳，让 /b/{code} 之类深链由 Router 接住。
        const page = await cachedPage(request);
        return page || (await cachedShell()) || response;
    } catch (e) {
        const page = await cachedPage(request);
        if (page) {
            return page;
        }
        // 离线且页面未缓存：只能退外壳；外壳也没缓存才给出提示
        const shell = await cachedShell();
        if (shell) {
            return shell;
        }
        return new Response(
            "<!DOCTYPE html><meta charset=\"utf-8\"><title>离线</title><p>当前处于离线状态，且页面尚未缓存。</p>",
            { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
}

// 缓存的键是目录下的 index.html，而导航请求可能是 /app/ 甚至 /app，
// 这里把两种写法都还原成缓存键再匹配；未命中返回 null。
async function cachedPage(request) {
    const cache = await caches.open(SHELL_CACHE);
    const url = new URL(request.url);
    const path = url.pathname;
    const candidates = path.endsWith("/") ? [path + "index.html"] : [path, path + "/index.html"];
    for (const candidate of candidates) {
        const hit = await cache.match(new URL(candidate, url.origin).toString());
        if (hit) {
            return hit;
        }
    }
    return null;
}

// 只回退 Blazor 外壳，不回退静态主页：否则离线打开 /b/{code} 会变成首页
async function cachedShell() {
    const cache = await caches.open(SHELL_CACHE);
    return (await cache.match(scopeUrl("app-shell.html"))) || null;
}

async function networkFirst(request) {
    try {
        const response = await fetch(request);
        if (response && response.ok) {
            const cache = await caches.open(SHELL_CACHE);
            await cache.put(request, response.clone());
            return response;
        }
        const cached = await caches.match(request);
        return cached || response;
    } catch (e) {
        const cached = await caches.match(request);
        return cached || new Response("", { status: 504 });
    }
}

async function staleWhileRevalidate(request, event) {
    const cache = await caches.open(ASSET_CACHE);
    // 只接受精确的版本键：?v= 变化时必须回源，保住 d2btEnsureCurve 的自愈能力。
    const cached = await cache.match(request);
    if (cached) {
        const network = fetch(request).then(async response => {
            if (response && response.ok) {
                await cache.put(request, response.clone());
            }
            return response;
        }).catch(() => null);
        // 命中缓存时用 waitUntil 保持后台更新，避免 Service Worker 提前退出
        event.waitUntil(network);
        return cached;
    }

    // 没有精确匹配时先走网络，拿到新的 ?v= 脚本；离线再回退到安装时预缓存的版本。
    try {
        const response = await fetch(request);
        if (response && response.ok) {
            await cache.put(request, response.clone());
            return response;
        }
        const shell = await caches.open(SHELL_CACHE);
        return (await shell.match(request, { ignoreSearch: true })) || response;
    } catch (e) {
        const shell = await caches.open(SHELL_CACHE);
        return (await shell.match(request, { ignoreSearch: true }))
            || new Response("", { status: 504 });
    }
}

// Web 平台适配层：设置存储、对话框、剪贴板与提示
window.d2bt = {
    storageGetAll: function (prefix) {
        const result = {};
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && key.startsWith(prefix)) {
                    result[key] = localStorage.getItem(key);
                }
            }
        } catch (e) {
            console.warn("d2bt.storageGetAll", e);
        }
        return JSON.stringify(result);
    },

    getItem: function (key) {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            console.warn("d2bt.getItem", e);
            return null;
        }
    },

    setItem: function (key, value) {
        try {
            localStorage.setItem(key, value);
            return true;
        } catch (e) {
            console.warn("d2bt.setItem", e);
            return false;
        }
    },

    confirm: function (title, message, accept, cancel) {
        const text = [title, message].filter(Boolean).join("\n\n");
        try {
            return Promise.resolve(window.confirm(text));
        } catch (e) {
            return Promise.resolve(false);
        }
    },

    prompt: function (title, message, initialValue) {
        const text = [title, message].filter(Boolean).join("\n\n");
        try {
            return Promise.resolve(window.prompt(text, initialValue ?? ""));
        } catch (e) {
            return Promise.resolve(null);
        }
    },

    actionSheet: function (title, cancel, buttons) {
        return new Promise(function (resolve) {
            const overlay = document.createElement("div");
            overlay.className = "d2bt-overlay";
            const panel = document.createElement("div");
            panel.className = "d2bt-sheet";
            if (title) {
                const heading = document.createElement("div");
                heading.className = "d2bt-sheet-title";
                heading.textContent = title;
                panel.appendChild(heading);
            }
            (buttons || []).forEach(function (text) {
                const button = document.createElement("button");
                button.type = "button";
                button.textContent = text;
                button.onclick = function () {
                    document.body.removeChild(overlay);
                    resolve(text);
                };
                panel.appendChild(button);
            });
            const cancelButton = document.createElement("button");
            cancelButton.type = "button";
            cancelButton.className = "d2bt-sheet-cancel";
            cancelButton.textContent = cancel || "取消";
            cancelButton.onclick = function () {
                document.body.removeChild(overlay);
                resolve(null);
            };
            panel.appendChild(cancelButton);
            overlay.appendChild(panel);
            overlay.onclick = function (event) {
                if (event.target === overlay) {
                    document.body.removeChild(overlay);
                    resolve(null);
                }
            };
            document.body.appendChild(overlay);
        });
    },

    toast: function (message) {
        try {
            const toast = document.createElement("div");
            toast.className = "d2bt-toast";
            toast.textContent = message;
            document.body.appendChild(toast);
            setTimeout(function () {
                toast.classList.add("d2bt-toast-hide");
                setTimeout(function () {
                    toast.remove();
                }, 300);
            }, 2200);
        } catch (e) {
            console.warn("d2bt.toast", e);
        }
    },

    copyText: function (text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text).catch(function () {
                d2bt.fallbackCopy(text);
            });
        }
        d2bt.fallbackCopy(text);
        return Promise.resolve();
    },

    fallbackCopy: function (text) {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        try {
            document.execCommand("copy");
        } catch (e) {
            console.warn("d2bt.copyText", e);
        }
        document.body.removeChild(area);
    },

    downloadText: function (fileName, text) {
        try {
            const blob = new Blob([text], { type: "application/json;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(function () {
                URL.revokeObjectURL(url);
            }, 1000);
        } catch (e) {
            console.warn("d2bt.downloadText", e);
        }
    },

    readText: function () {
        if (navigator.clipboard && navigator.clipboard.readText) {
            return navigator.clipboard.readText().catch(function () {
                return null;
            });
        }
        return Promise.resolve(null);
    },

    // 设置与 C# WebSettingsStore 共用 d2bt. 前缀与 JSON 值格式
    getSetting: function (key, fallback) {
        try {
            const raw = localStorage.getItem("d2bt." + key);
            if (raw === null) {
                return fallback;
            }
            return JSON.parse(raw);
        } catch (e) {
            console.warn("d2bt.getSetting", e);
            return fallback;
        }
    },

    setSetting: function (key, value) {
        try {
            localStorage.setItem("d2bt." + key, JSON.stringify(value));
        } catch (e) {
            console.warn("d2bt.setSetting", e);
        }
    },

    // 预载指定文化的卫星程序集：必须在任何资源字符串首次访问前完成，
    // 否则 ResourceManager 会回退到中性（中文）资源并永久缓存该结果
    loadSatelliteAssemblies: async function (cultures) {
        try {
            const runtime = await globalThis.getDotnetRuntime(0);
            await runtime.INTERNAL.loadSatelliteAssemblies(cultures);
        } catch (e) {
            console.warn("d2bt.loadSatelliteAssemblies", e);
        }
    },

    // 主题色板由 C# Core AppThemes 注入（见 WebThemes），CSS 不再硬编码各主题颜色。
    // 注入的 5 个变量与 App 端 Global* 键一一对应；其余固定语义色由 app.css :root 提供。
    applyThemeColors: function (themesJson) {
        try {
            const themes = JSON.parse(themesJson);
            const index = d2bt.getSetting("BackgroundColorInt", 1);
            const theme = themes[index] || themes[1];
            const style = document.documentElement.style;
            style.setProperty("--bg", theme.background);
            style.setProperty("--panel", theme.panel);
            style.setProperty("--panel-2", theme.panel2);
            style.setProperty("--border", theme.border);
            style.setProperty("--text", theme.text);
            const meta = document.querySelector('meta[name="theme-color"]');
            if (meta) {
                meta.setAttribute("content", theme.background);
            }
        } catch (e) {
            console.warn("d2bt.applyThemeColors", e);
        }
    },

    applySettings: function () {
        try {
            const font = String(d2bt.getSetting("FontInt", 0));
            document.documentElement.setAttribute("data-font", font);

            const twoColumn = d2bt.getSetting("TwoColumnLayout", true);
            document.documentElement.setAttribute("data-layout", String(twoColumn) === "false" ? "single" : "two");

            const scaleMap = { "2": 1.1, "1": 1.05, "0": 1, "-1": 0.95, "-2": 0.9 };
            const scale = scaleMap[String(d2bt.getSetting("FontSizeIndex", 0))] ?? 1;
            document.documentElement.style.removeProperty("zoom");
            document.documentElement.style.setProperty("--font-scale", String(scale));
        } catch (e) {
            console.warn("d2bt.applySettings", e);
        }
    },

    // 顶部导航 Priority+ 布局：放不下的项自动收进「更多」下拉，始终单行。
    // 隐藏状态用行内 display 控制：Blazor 切页时会重写 NavLink 的 class，
    // 用 class 做标记会被抹掉。节点每次实时查询、事件委托到 nav，以适应 DOM 重建。
    // 导航交互：双栏的左侧竖栏由 CSS 悬停/聚焦展开；单栏的汉堡按钮打开左侧抽屉。
    // 抽屉打开时在历史栈顶压一层哨兵，移动端返回键先关抽屉而不是离开页面。
    initNav: function () {
        if (d2bt._navCleanup) {
            d2bt._navCleanup();
        }

        // 双栏侧栏：顶部按钮切换展开 / 收起，状态记在 localStorage，刷新后保持
        const rail = document.querySelector(".nav-rail");
        const railButton = rail ? rail.querySelector("[data-rail-toggle]") : null;
        const RAIL_KEY = "d2bt.RailOpen";
        let railOpen = false;
        try {
            railOpen = localStorage.getItem(RAIL_KEY) === "true";
        } catch (e) {
        }
        const applyRail = function (open) {
            document.documentElement.setAttribute("data-rail-open", open ? "true" : "false");
            if (railButton) {
                railButton.setAttribute("aria-expanded", open ? "true" : "false");
            }
        };
        applyRail(railOpen);

        const drawer = document.getElementById("nav-drawer");
        if (!drawer) {
            return;
        }

        function setOpen(open) {
            const root = document.documentElement;
            root.classList.toggle("nav-open", open);
            drawer.setAttribute("aria-hidden", open ? "false" : "true");
            const list = document.querySelectorAll("[data-nav-toggle]");
            for (let i = 0; i < list.length; i++) {
                list[i].setAttribute("aria-expanded", open ? "true" : "false");
            }
            if (open) {
                // 抽屉刚显示时 visibility 还没生效，聚焦要等过渡开始后再做
                setTimeout(function () {
                    if (!isOpen()) {
                        return;
                    }
                    const current = drawer.querySelector(".drawer-item.active") || drawer.querySelector(".drawer-item");
                    if (current) {
                        try {
                            current.focus({ preventScroll: true });
                        } catch (e) {
                            current.focus();
                        }
                    }
                }, 200);
            }
        }

        function isOpen() {
            return document.documentElement.classList.contains("nav-open");
        }

        // 摘掉哨兵标记但保留这条记录：跳走时用，避免 back() 把刚打开的新页顶回来
        function stripMarker() {
            const state = history.state;
            if (!state || !state.d2btNav) {
                return;
            }
            const next = Object.assign({}, state);
            delete next.d2btNav;
            try {
                history.replaceState(Object.keys(next).length > 0 ? next : null, "", location.href);
            } catch (e) {
                console.warn("d2bt.navStripMarker", e);
            }
        }

        function openDrawer() {
            if (isOpen()) {
                return;
            }
            setOpen(true);
            d2bt._navPushed = true;
            try {
                history.pushState({ d2btNav: true }, "", location.href);
            } catch (e) {
                d2bt._navPushed = false;
            }
        }

        function closeDrawer(viaBack) {
            if (!isOpen()) {
                return;
            }
            setOpen(false);
            const pushed = d2bt._navPushed;
            d2bt._navPushed = false;
            if (pushed && !viaBack) {
                try {
                    history.back();
                } catch (e) {
                    console.warn("d2bt.navClose", e);
                }
            }
            if (!viaBack) {
                const toggle = document.querySelector("[data-nav-toggle]");
                if (toggle) {
                    try {
                        toggle.focus({ preventScroll: true });
                    } catch (e) {
                    }
                }
            }
        }

        function onClick(e) {
            // 侧栏顶部的展开 / 收起按钮（只影响双栏侧栏，与单栏抽屉无关）
            if (e.target.closest("[data-rail-toggle]")) {
                e.preventDefault();
                railOpen = !railOpen;
                applyRail(railOpen);
                try {
                    localStorage.setItem(RAIL_KEY, railOpen ? "true" : "false");
                } catch (err) {
                    console.warn("d2bt.rail", err);
                }
                return;
            }
            if (e.target.closest("[data-nav-toggle]")) {
                e.preventDefault();
                if (isOpen()) {
                    closeDrawer(false);
                } else {
                    openDrawer();
                }
                return;
            }
            if (e.target.closest("[data-nav-close]")) {
                closeDrawer(false);
                return;
            }
            // 抽屉里点导航项：直接交给浏览器，哨兵标记就地摘掉
            if (e.target.closest(".nav-drawer .drawer-item")) {
                stripMarker();
                d2bt._navPushed = false;
                setOpen(false);
                return;
            }
        }

        function onKey(e) {
            if (e.key === "Escape" && isOpen()) {
                closeDrawer(false);
            }
        }

        function onPopState() {
            if (d2bt._navPushed) {
                d2bt._navPushed = false;
                setOpen(false);
                return;
            }
            // 从抽屉里跳走后留下的哨兵：就地摘掉标记并跳过这条重复记录，
            // 否则用户要按两次返回才能离开上一页
            const state = history.state;
            if (state && state.d2btNav && !isOpen()) {
                stripMarker();
                try {
                    history.back();
                } catch (e) {
                    console.warn("d2bt.navHeal", e);
                }
            }
        }

        document.addEventListener("click", onClick);
        document.addEventListener("keydown", onKey);
        window.addEventListener("popstate", onPopState);

        d2bt._navCleanup = function () {
            document.removeEventListener("click", onClick);
            document.removeEventListener("keydown", onKey);
            window.removeEventListener("popstate", onPopState);
            d2bt._navCleanup = null;
            d2bt._navPushed = false;
        };
    },

    // 变量含义：--build-head-h / --side-tabs-h（顶部导航已取消，不再测量）
    initLayoutHeight: function () {
        if (d2bt._heightCleanup) {
            d2bt._heightCleanup();
        }
        if (typeof ResizeObserver === "undefined") {
            return;
        }

        const observer = new ResizeObserver(function () {
            d2bt.syncLayoutHeight();
        });

        function observe(selector) {
            const el = document.querySelector(selector);
            if (el) {
                observer.observe(el);
            }
        }

        observe(".build-head");
        observe(".side-tabs-bar");
        d2bt.syncLayoutHeight();

        d2bt._heightCleanup = function () {
            observer.disconnect();
            d2bt._heightCleanup = null;
        };
    },

    // 重新测量配装页的固定栏高度；不存在的元素跳过，保留 CSS 里的降级值
    syncLayoutHeight: function () {
        const style = document.documentElement.style;
        const measure = function (selector, variable) {
            const el = document.querySelector(selector);
            if (!el) {
                return;
            }
            // 元素存在就写：切换单双栏时高度会变，留着旧值会让吸顶偏移错位
            style.setProperty(variable, Math.round(el.getBoundingClientRect().height) + "px");
        };
        measure(".build-head", "--build-head-h");
        measure(".side-tabs-bar", "--side-tabs-h");
    },

    // 静态页内没有 .NET，用户点「配装工具Web版」时才需要下载运行时（约 1.6MB）。
    // 主页可见后空闲时先把核心资源灌进 HTTP 缓存，第一次进工具页就接近即时。
    // 只预热、不解析、不启动 .NET；慢网和开启省流时完全跳过。
    prefetchApp: function () {
        if (d2bt._prefetchStarted) {
            return;
        }
        d2bt._prefetchStarted = true;

        const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
        if (connection) {
            if (connection.saveData === true) {
                return;
            }
            if (/^(slow-2g|2g|3g)$/.test(connection.effectiveType || "")) {
                return;
            }
        }

        const run = function () {
            d2bt._prefetchFramework().catch(function (e) {
                console.warn("d2bt.prefetchApp", e);
            });
        };
        if (typeof requestIdleCallback === "function") {
            requestIdleCallback(run, { timeout: 4000 });
        } else {
            setTimeout(run, 3000);
        }
    },

    _prefetchFramework: async function () {
        const base = "_framework/";
        const candidates = [];
        try {
            const response = await fetch(base + "blazor.boot.json", { cache: "force-cache" });
            if (response.ok) {
                const boot = await response.json();
                const resources = boot.resources || {};
                // 注意：boot.json 里各组的值是完整性哈希（sha256-…），文件名是键，
                // 实际地址是 _framework/<键>，别把哈希当成文件名
                const native = resources.wasmNative || {};
                Object.keys(native).forEach(function (name) {
                    if (name.endsWith(".wasm")) {
                        candidates.push(base + name);
                    }
                });
                const assembly = resources.assembly || {};
                ["System.Private.CoreLib.wasm", "Division2BuildTool.Web.wasm", "Division2BuildTool.Core.wasm"]
                    .forEach(function (name) {
                        if (assembly[name]) {
                            candidates.push(base + name);
                        }
                    });
            }
        } catch (e) {
            console.warn("d2bt.prefetchBoot", e);
        }
        if (candidates.length === 0) {
            candidates.push(
                base + "dotnet.native.wasm",
                base + "System.Private.CoreLib.wasm",
                base + "Division2BuildTool.Web.wasm");
        }
        for (let i = 0; i < candidates.length; i++) {
            await d2bt._warmCache(candidates[i]);
        }
    },

    // 站点用 .br + decode.js 提供启动资源，预热压缩体才和真实请求命中同一份缓存
    _warmCache: async function (url) {
        const compressed = await fetch(url + ".br").catch(function () { return null; });
        if (compressed && compressed.ok) {
            try {
                await compressed.arrayBuffer();
            } catch (e) { }
            return;
        }
        const plain = await fetch(url).catch(function () { return null; });
        if (plain && plain.ok) {
            try {
                await plain.arrayBuffer();
            } catch (e) { }
        }
    },

    // 按需加载第三方脚本，避免首屏加载体积
    loadScript: function (src) {
        d2bt._scripts = d2bt._scripts || {};
        if (d2bt._scripts[src]) {
            return d2bt._scripts[src];
        }
        d2bt._scripts[src] = new Promise(function (resolve, reject) {
            const script = document.createElement("script");
            script.src = new URL(src, document.baseURI).toString();
            script.async = true;
            script.onload = resolve;
            script.onerror = function () {
                reject(new Error("script load failed: " + src));
            };
            document.head.appendChild(script);
        });
        return d2bt._scripts[src];
    },

    captureBuildImage: async function (selector, hideSelectors) {
        try {
            if (typeof htmlToImage === "undefined" || typeof htmlToImage.toPng !== "function") {
                await d2bt.loadScript("js/html-to-image.js");
            }
            const element = document.querySelector(selector);
            if (!element || typeof htmlToImage === "undefined") {
                return "";
            }
            // 用页面实际背景色（body 的 background），而不是读 --bg 变量：
            // html-to-image 克隆 DOM 到 SVG 时会丢失 :root 上的 CSS 变量定义，
            // 导致 var(--panel)/var(--bg) 等背景在导出图里解析失败、变成非黑色。
            const rootStyle = getComputedStyle(document.documentElement);
            const bodyStyle = getComputedStyle(document.body);
            const background = (bodyStyle.backgroundColor && bodyStyle.backgroundColor !== "rgba(0, 0, 0, 0)")
                ? bodyStyle.backgroundColor
                : (rootStyle.getPropertyValue("--bg") || "#111111").trim();
            const hides = hideSelectors || [];
            // 截图前先隐藏指定元素（与 App 端 IsVisible=false 一致），比 filter 更可靠，
            // 同时让 element 的尺寸收缩，避免留下空白。
            const hidden = [];
            hides.forEach(function (hide) {
                element.querySelectorAll(hide).forEach(function (node) {
                    hidden.push({ node: node, display: node.style.display });
                    node.style.display = "none";
                });
            });
            // 把主题 CSS 变量内联到截图元素，确保克隆后的子树仍能解析 var(--panel) 等。
            const varNames = ["--bg", "--panel", "--panel-2", "--border", "--text", "--muted",
                "--accent", "--gold", "--font-ui", "--font-scale"];
            const prevVars = {};
            varNames.forEach(function (name) {
                const value = rootStyle.getPropertyValue(name);
                if (value) {
                    prevVars[name] = element.style.getPropertyValue(name);
                    element.style.setProperty(name, value.trim());
                }
            });
            const prevBg = element.style.backgroundColor;
            element.style.backgroundColor = background;
            try {
                const dataUrl = await htmlToImage.toPng(element, {
                    backgroundColor: background,
                    pixelRatio: Math.min(2, window.devicePixelRatio || 1),
                    cacheBust: true,
                    width: element.scrollWidth,
                    height: element.scrollHeight
                });
                return dataUrl || "";
            } finally {
                element.style.backgroundColor = prevBg;
                Object.keys(prevVars).forEach(function (name) {
                    if (prevVars[name]) {
                        element.style.setProperty(name, prevVars[name]);
                    } else {
                        element.style.removeProperty(name);
                    }
                });
                hidden.forEach(function (item) {
                    item.node.style.display = item.display;
                });
            }
        } catch (e) {
            console.warn("d2bt.captureBuildImage", e);
            return "";
        }
    },

    saveBuildImage: async function (selector, hideSelectors) {
        try {
            const dataUrl = await d2bt.captureBuildImage(selector, hideSelectors);
            if (!dataUrl) {
                return false;
            }
            const now = new Date();
            const pad = function (value) {
                return String(value).padStart(2, "0");
            };
            const name = "TD2Build"
                + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate())
                + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds())
                + ".png";
            const link = document.createElement("a");
            link.href = dataUrl;
            link.download = name;
            document.body.appendChild(link);
            link.click();
            link.remove();
            return true;
        } catch (e) {
            console.warn("d2bt.saveBuildImage", e);
            return false;
        }
    },

    copyBuildImage: async function (selector, hideSelectors) {
        try {
            if (!navigator.clipboard || !window.ClipboardItem) {
                return false;
            }
            const dataUrl = await d2bt.captureBuildImage(selector, hideSelectors);
            if (!dataUrl) {
                return false;
            }
            const response = await fetch(dataUrl);
            const blob = await response.blob();
            await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
            return true;
        } catch (e) {
            console.warn("d2bt.copyBuildImage", e);
            return false;
        }
    },

    decodeQrImage: async function (dataUrl) {
        try {
            if (typeof jsQR !== "function") {
                await d2bt.loadScript("js/jsQR.js");
            }
            if (typeof jsQR !== "function") {
                return "";
            }
            const image = new Image();
            await new Promise(function (resolve, reject) {
                image.onload = resolve;
                image.onerror = reject;
                image.src = dataUrl;
            });
            const canvas = document.createElement("canvas");
            canvas.width = image.naturalWidth || image.width;
            canvas.height = image.naturalHeight || image.height;
            const context = canvas.getContext("2d", { willReadFrequently: true });
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
            return code && code.data ? code.data : "";
        } catch (e) {
            console.warn("d2bt.decodeQrImage", e);
            return "";
        }
    },

    reload: function () {
        location.reload();
    },

    // 配装页全局快捷键：由页面注册，离开页面时注销
    registerShortcuts: function (dotNetRef) {
        d2bt.unregisterShortcuts();
        d2bt._shortcutRef = dotNetRef;
        d2bt._shortcutHandler = function (event) {
            if (event.repeat) {
                return;
            }
            const target = event.target;
            const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
            const typing = tag === "input" || tag === "select" || tag === "textarea" || (target && target.isContentEditable);
            const send = function (action) {
                try {
                    const pending = dotNetRef.invokeMethodAsync("OnShortcut", action);
                    // 返回值是 Promise，同步 try/catch 抓不到 C# 侧抛出的异常
                    if (pending && typeof pending.catch === "function") {
                        pending.catch(function (e) { console.warn("d2bt.shortcut", e); });
                    }
                } catch (e) {
                    console.warn("d2bt.shortcut", e);
                }
            };

            if (event.key === "Escape") {
                send("escape");
                return;
            }
            if (typing) {
                return;
            }
            if (event.altKey) {
                if (event.key >= "1" && event.key <= "3") {
                    event.preventDefault();
                    send("calc:" + (Number(event.key) - 1));
                }
                return;
            }
            // macOS 的修饰键是 ⌘（metaKey），Windows/Linux 是 Ctrl：两者等价处理。
            // 这里必须在按键分支之前整段吃掉并 return，否则 Cmd+W / Cmd+Z / Cmd+X 会掉到下面的
            // 字母分支（w/z/x 正是选择装备键），把浏览器自己的关标签页/撤销/剪切拦掉。
            if (event.ctrlKey || event.metaKey) {
                const ctrl = event.key.toLowerCase();
                if (ctrl === "s") {
                    event.preventDefault();
                    send("save");
                } else if (ctrl === "a") {
                    // 保存配装为图片：等同点「保存配装为图片」，先开选择弹层
                    event.preventDefault();
                    send("screenshot");
                } else if (ctrl === "d") {
                    // 删除选中配装：与按钮一样走确认弹窗；不拦截会被浏览器当成「加书签」
                    event.preventDefault();
                    send("delete");
                }
                return;
            }

            const key = event.key;
            const lower = key.toLowerCase();
            const digit = /^Digit([1-4])$/.exec(event.code || "");
            if (digit) {
                const n = Number(digit[1]);
                if (n === 4) {
                    // 4 与 Shift+4（即 $）都打开「更多」面板
                    event.preventDefault();
                    send("help");
                    return;
                }
                event.preventDefault();
                send((event.shiftKey ? "weapon:" : "select:") + (n - 1));
                return;
            }

            const pickMap = { q: 0, w: 1, a: 2, s: 3, z: 4, x: 5 };
            if (Object.prototype.hasOwnProperty.call(pickMap, lower)) {
                event.preventDefault();
                send("pick:" + pickMap[lower]);
                return;
            }
            if (/^F[1-4]$/.test(key)) {
                event.preventDefault();
                send("tab:" + (Number(key.slice(1)) - 1));
            }
        };
        document.addEventListener("keydown", d2bt._shortcutHandler);
    },

    unregisterShortcuts: function () {
        if (d2bt._shortcutHandler) {
            document.removeEventListener("keydown", d2bt._shortcutHandler);
            d2bt._shortcutHandler = null;
        }
        d2bt._shortcutRef = null;
    },

    // 页面隐藏或关闭时同步保存当前配装草稿；引用由页面创建和释放，这里只管理监听器。
    registerPageSave: function (dotNetRef) {
        d2bt.unregisterPageSave();
        d2bt._pageSaveRef = dotNetRef;
        d2bt._pageSaveHandler = function () {
            const target = d2bt._pageSaveRef;
            if (!target) {
                return;
            }
            try {
                target.invokeMethod("SaveDraftSync");
            } catch (e) {
                console.warn("d2bt.pageSave", e);
            }
        };
        d2bt._pageSaveVisibilityHandler = function () {
            if (document.visibilityState === "hidden") {
                d2bt._pageSaveHandler();
            }
        };
        window.addEventListener("pagehide", d2bt._pageSaveHandler);
        document.addEventListener("visibilitychange", d2bt._pageSaveVisibilityHandler);
    },

    unregisterPageSave: function () {
        if (d2bt._pageSaveHandler) {
            window.removeEventListener("pagehide", d2bt._pageSaveHandler);
            d2bt._pageSaveHandler = null;
        }
        if (d2bt._pageSaveVisibilityHandler) {
            document.removeEventListener("visibilitychange", d2bt._pageSaveVisibilityHandler);
            d2bt._pageSaveVisibilityHandler = null;
        }
        d2bt._pageSaveRef = null;
    },

    // 弹层“返回”接管：每有一层弹层打开，就在历史栈顶压一层同地址记录（哨兵）。
    // 移动端侧滑/返回键先消费最上面那层并关掉最上层弹层，页面不离开；层数用完才真的返回上一页。
    // 注意没有任何 API 能取消一次返回导航（popstate 只是通知），所以只能靠“多垫一层历史”。
    // 层数以 C# 上报的目标值为准（setOverlayDepth），JS 只负责让实际层数向它对账。
    registerOverlayBack: function (dotNetRef) {
        d2bt.unregisterOverlayBack();
        d2bt._overlayRef = dotNetRef;
        d2bt._overlayDepth = 0;   // 已压入的哨兵层数
        d2bt._overlayTarget = 0;  // C# 要求的目标层数
        d2bt._overlayDrop = 0;    // 我方发起、尚未收到 popstate 的 back() 次数
        d2bt._overlayHandler = function (event) {
            if (d2bt._overlayDrop > 0) {
                // 我方主动关闭触发的 back()：结算一层，还有未结算的就继续
                d2bt._overlayDrop -= 1;
                d2bt._overlayDepth = Math.max(0, d2bt._overlayDepth - 1);
                if (d2bt._overlayDrop > 0) {
                    d2bt._overlayGoBack();
                } else {
                    d2bt._overlayReconcile();
                }
                return;
            }
            if (d2bt._overlayDepth <= 0) {
                // 没有我方哨兵：这是真正的返回，放行；顺手清掉落点上可能残留的标记
                try {
                    d2bt._overlayStripMarker();
                } catch (e) {
                    console.warn("d2bt.overlayBack", e);
                }
                return;
            }
            // 用户返回/侧滑：消费掉一层哨兵，通知 C# 关掉最上层。
            // 目标层数要同步减一：C# 的关闭回调可能要等一次往返才上报，
            // 期间任何一次对账（退层结算、兜底）都不能按旧目标把刚消费掉的哨兵补回来。
            d2bt._overlayDepth = Math.max(0, d2bt._overlayDepth - 1);
            d2bt._overlayTarget = Math.max(0, d2bt._overlayTarget - 1);
            const target = d2bt._overlayRef;
            if (!target) {
                return;
            }
            try {
                const pending = target.invokeMethodAsync("OnOverlayBack");
                // invokeMethodAsync 返回 Promise，同步 try/catch 抓不到 C# 侧抛出的异常
                if (pending && typeof pending.catch === "function") {
                    pending.catch(function (e) { console.warn("d2bt.overlayBack", e); });
                }
            } catch (e) {
                console.warn("d2bt.overlayBack", e);
            }
        };
        window.addEventListener("popstate", d2bt._overlayHandler);
    },

    unregisterOverlayBack: function () {
        if (d2bt._overlayHandler) {
            window.removeEventListener("popstate", d2bt._overlayHandler);
            d2bt._overlayHandler = null;
        }
        d2bt._overlayRef = null;
        d2bt._overlayDepth = 0;
        d2bt._overlayTarget = 0;
        d2bt._overlayDrop = 0;
    },

    // C# 上报“当前有几层弹层”。幂等：栈上层数不足就补压，多了就退掉，返回是否成功对账
    setOverlayDepth: function (depth) {
        const target = Number(depth);
        d2bt._overlayTarget = target > 0 ? Math.floor(target) : 0;
        return d2bt._overlayReconcile();
    },

    _overlayReconcile: function () {
        if (d2bt._overlayDrop > 0) {
            // 还有 back() 没结算：先等 popstate 回来，否则新压的哨兵会被迟到的 popstate 吃掉
            return true;
        }
        const target = d2bt._overlayTarget;
        if (d2bt._overlayDepth < target) {
            try {
                while (d2bt._overlayDepth < target) {
                    d2bt._overlayPushOne();
                }
            } catch (e) {
                console.warn("d2bt.pushOverlayHistory", e);
                return false;
            }
            return true;
        }
        if (d2bt._overlayDepth > target) {
            d2bt._overlayDrop = d2bt._overlayDepth - target;
            d2bt._overlayGoBack();
        }
        return true;
    },

    _overlayPushOne: function () {
        // 不要在这里顺手摘掉下面那条记录的标记：多层弹层时它是我们自己的哨兵，
        // 摘掉之后退层就认不出「当前记录是自己的」，会退不动。遗留哨兵在落到它上面时再清。
        history.pushState({ d2btOverlay: true }, "", location.href);
        d2bt._overlayDepth += 1;
    },

    // 摘掉记录上的哨兵标记，保留 .NET 写在 history.state 里的字段（HistoryEntryState 靠它还原）
    _overlayStripMarker: function () {
        const state = history.state;
        if (!state || !state.d2btOverlay) {
            return;
        }
        const next = Object.assign({}, state);
        delete next.d2btOverlay;
        history.replaceState(Object.keys(next).length > 0 ? next : null, "", location.href);
    },

    _overlayGoBack: function () {
        // 只有当前记录确实是我方哨兵时才真的回退。若当前记录没有标记，说明页面已经换了文档
        // （Dispose 时 Blazor 已压过新页记录，或 disarm 没跑到），此时 back() 会把目标页顶回来，
        // 直接把层数对齐停止对账即可。这个判断也顺带挡掉了 back() 反复失败时的递归。
        if (!history.state || !history.state.d2btOverlay) {
            d2bt._overlayDrop = 0;
            d2bt._overlayDepth = d2bt._overlayTarget;
            return;
        }
        const scrollY = window.scrollY;
        try {
            history.back();
        } catch (e) {
            console.warn("d2bt.dropOverlayHistory", e);
            d2bt._overlayDrop = 0;
            d2bt._overlayDepth = d2bt._overlayTarget;
            return;
        }
        // 消费哨兵会让 Blazor 收到一次同地址 popstate，Router 可能重新聚焦 <h1> 把页面拉回顶部
        const restore = function () {
            if (Math.abs(window.scrollY - scrollY) > 1) {
                window.scrollTo(0, scrollY);
            }
        };
        requestAnimationFrame(function () { requestAnimationFrame(restore); });
        setTimeout(restore, 120);
        // 兜底：back() 没换来 popstate（历史栈异常）时不能让对账永久卡在等待里
        const expected = d2bt._overlayDrop;
        setTimeout(function () {
            if (expected > 0 && d2bt._overlayDrop === expected) {
                d2bt._overlayDrop = 0;
                d2bt._overlayReconcile();
            }
        }, 800);
    },

    // 放弃我方哨兵：页面销毁或跳转时用。不动历史栈（history.back() 会在跳转途中把目标页顶回来），
    // 只重置计数器。注意此刻 Blazor 通常已经压过新页记录，所以这里摘不到遗留哨兵的标记；
    // 真正清掉它的是之后落回那条记录时 popstate 里 _overlayDepth <= 0 的分支。
    disarmOverlayHistory: function () {
        if (d2bt._overlayDepth > 0) {
            try {
                d2bt._overlayStripMarker();
            } catch (e) {
                console.warn("d2bt.disarmOverlayHistory", e);
            }
        }
        d2bt._overlayDepth = 0;
        d2bt._overlayTarget = 0;
        d2bt._overlayDrop = 0;
    },

    // 锚点指向折叠块时自动展开：/app/#windows-install 这类链接落在静态页上，
    // 浏览器只会滚到 <details> 的 summary，不点一下看不到内容。静态页加载与页内跳转都走这里。
    expandDetailsForHash: function () {
        if (!location.hash) {
            return;
        }
        let id;
        try {
            id = decodeURIComponent(location.hash.slice(1));
        } catch (e) {
            return;
        }
        const target = id && document.getElementById(id);
        if (!target) {
            return;
        }
        let opened = false;
        for (let node = target; node && node !== document.body; node = node.parentElement) {
            if (node.tagName === "DETAILS" && !node.open) {
                node.open = true;
                opened = true;
            }
        }
        if (opened && target.scrollIntoView) {
            target.scrollIntoView({ block: "start" });
        }
    },

    // 注册离线 Service Worker；地址基于 <base href> 解析，兼容 / 与 /web/ 子路径
    registerServiceWorker: function () {
        if (!("serviceWorker" in navigator)) {
            return;
        }
        // 本地调试禁用离线缓存：旧缓存会让 launch.json 启动后仍看到上一次的页面样式
        if (/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname)) {
            navigator.serviceWorker.getRegistrations().then(function (regs) {
                regs.forEach(function (reg) { reg.unregister(); });
            }).catch(function () { });
            return;
        }
        window.addEventListener("load", function () {
            try {
                const url = new URL("serviceworker.js", document.baseURI).toString();
                navigator.serviceWorker.register(url).catch(function (e) {
                    console.warn("d2bt.registerServiceWorker", e);
                });
            } catch (e) {
                console.warn("d2bt.registerServiceWorker", e);
            }
        });
    }
};

// macOS 上修饰键是 ⌘：平台标记写到 <html> 上，快捷键面板据此把 Ctrl 文案换成 ⌘。
// 用 html 属性而不是改 DOM 文本：Blazor 重渲染会还原文本，属性不会被覆盖。
(function () {
    try {
        const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
        if (/mac|iphone|ipad|ipod/i.test(platform)) {
            document.documentElement.setAttribute("data-platform", "mac");
        }
    } catch (e) {
        console.warn("d2bt.platform", e);
    }
})();

d2bt.registerServiceWorker();
window.addEventListener("hashchange", function () { d2bt.expandDetailsForHash(); });
window.addEventListener("DOMContentLoaded", function () { d2bt.expandDetailsForHash(); });

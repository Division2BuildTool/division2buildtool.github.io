// 逐发模拟曲线：基于 Chart.js 的轻量封装，两张图各含两条序列，供 Blazor 通过 JS interop 调用。
// 颜色从主题 CSS 变量读取，随明暗主题自动适配；序列颜色由调用方指定。
(function () {
    const charts = new WeakMap();
    const resetHandlers = new WeakMap();

    function cssVar(name, fallback) {
        try {
            const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
            return value || fallback;
        } catch (e) {
            return fallback;
        }
    }

    function formatNumber(value) {
        return Number(value).toLocaleString("zh-CN", { maximumFractionDigits: 0 });
    }

    // 纵坐标使用紧凑单位：×1000 记为 K，×1000000 记为 M。
    function formatAxisNumber(value) {
        const num = Number(value);
        if (!Number.isFinite(num)) return "";
        const abs = Math.abs(num);
        if (abs >= 999500) return trimZeros(num / 1e6, 2) + "M";
        // 不超过 10000 的数值保留原样，不压缩。
        if (abs > 10000) return trimZeros(num / 1e3, 1) + "K";
        return formatNumber(num);
    }

    function trimZeros(value, digits) {
        return parseFloat(value.toFixed(digits)).toString();
    }

    // 将曲线颜色转为半透明，用于换弹段线段。
    function withAlpha(color, alpha) {
        const value = (color || "").trim();
        const hex6 = /^#([0-9a-f]{6})$/i.exec(value);
        if (hex6) {
            const r = parseInt(hex6[1].slice(0, 2), 16);
            const g = parseInt(hex6[1].slice(2, 4), 16);
            const b = parseInt(hex6[1].slice(4, 6), 16);
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
        const hex3 = /^#([0-9a-f]{3})$/i.exec(value);
        if (hex3) {
            const r = parseInt(hex3[1][0] + hex3[1][0], 16);
            const g = parseInt(hex3[1][1] + hex3[1][1], 16);
            const b = parseInt(hex3[1][2] + hex3[1][2], 16);
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
        const rgb = /^rgba?\(([^)]+)\)$/i.exec(value);
        if (rgb) {
            const parts = rgb[1].split(",").map(part => part.trim());
            return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alpha})`;
        }
        return value;
    }

    function destroy(canvas) {
        if (!canvas) return;
        const reset = resetHandlers.get(canvas);
        if (reset) {
            canvas.removeEventListener("dblclick", reset);
            resetHandlers.delete(canvas);
        }
        const chart = charts.get(canvas);
        if (chart) {
            chart.destroy();
            charts.delete(canvas);
        }
    }

    // seriesPoints/seriesLabels/seriesColors/seriesAxes 四个数组按序一一对应。
    // seriesAxes 取 "y"（左轴）或 "y2"（右轴）；shareScale 表示左右轴使用同一刻度范围。
    // 横纵坐标仅显示数值刻度，不显示坐标轴标题文字。
    function render(canvas, seriesPoints, seriesLabels, seriesColors, seriesAxes, shareScale, labelTime) {
        if (!canvas || typeof Chart === "undefined") return;
        destroy(canvas);

        const textColor = cssVar("--muted", "#9a9a9a");
        const gridColor = cssVar("--border", "#2c2c2c");
        const accent = cssVar("--accent", "#ff6d10");
        const hasRight = Array.from(seriesAxes || []).includes("y2");

        // 左右轴刻度数字颜色与各自曲线的颜色保持一致。
        function axisColor(axisName) {
            const index = Array.from(seriesAxes || []).indexOf(axisName);
            return index >= 0 ? (seriesColors[index] || accent) : textColor;
        }
        const leftAxisColor = axisColor("y");
        const rightAxisColor = axisColor("y2");

        let maxTime = 0;
        const datasets = (seriesPoints || []).map((points, i) => {
            for (const p of points) {
                maxTime = Math.max(maxTime, Number(p[0]) || 0);
            }
            const color = seriesColors[i] || accent;
            const reloadColor = withAlpha(color, 0.35);
            return {
                label: seriesLabels[i],
                data: points.map(p => ({ x: p[0], y: p[1], r: p[2] })),
                borderColor: color,
                backgroundColor: color,
                borderWidth: 2,
                pointRadius: 0,
                pointHitRadius: 8,
                tension: 0.15,
                fill: false,
                yAxisID: seriesAxes[i] || "y",
                // 换弹段的线段使用半透明颜色，射击段保持原色。
                segment: {
                    borderColor: ctx => {
                        const start = ctx.p0 && ctx.p0.raw ? ctx.p0.raw.r : false;
                        const end = ctx.p1 && ctx.p1.raw ? ctx.p1.raw.r : false;
                        return start || end ? reloadColor : color;
                    }
                }
            };
        });
        // 时间轴跟随实际曲线长度，但上限暂定 60 秒。
        maxTime = Math.min(60, Math.max(1, Math.ceil(maxTime)));

        const scales = {
            x: {
                type: "linear",
                min: 0,
                max: maxTime,
                ticks: { color: textColor, maxTicksLimit: 8 },
                grid: { color: gridColor }
            },
            y: {
                type: "linear",
                position: "left",
                min: 0,
                ticks: { color: leftAxisColor, callback: formatAxisNumber },
                grid: { color: gridColor }
            }
        };
        // 同单位左右轴共用刻度：统一取两条曲线的最大值作为上限，便于直观对比。
        if (shareScale) {
            let dataMax = 0;
            for (const points of seriesPoints || []) {
                for (const p of points) {
                    const value = Number(p[1]);
                    if (Number.isFinite(value) && value > dataMax) dataMax = value;
                }
            }
            if (!(dataMax > 0)) dataMax = 1;
            scales.y.max = dataMax * 1.05;
        }
        if (hasRight) {
            scales.y2 = {
                type: "linear",
                position: "right",
                min: 0,
                ticks: { color: rightAxisColor, callback: formatAxisNumber },
                grid: { drawOnChartArea: false }
            };
            if (shareScale) {
                scales.y2.min = scales.y.min;
                scales.y2.max = scales.y.max;
            }
        }

        const chart = new Chart(canvas.getContext("2d"), {
            type: "line",
            data: { datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                interaction: { mode: "nearest", intersect: false },
                plugins: {
                    // 滚轮/双指缩放时间轴，拖动平移；Y 轴保持全量范围（方案 B）。
                    zoom: {
                        limits: {
                            x: { min: 0, max: maxTime, minRange: 0.2 }
                        },
                        pan: { enabled: true, mode: "x", threshold: 4 },
                        zoom: {
                            wheel: { enabled: true, speed: 0.15 },
                            pinch: { enabled: true },
                            mode: "x"
                        }
                    },
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            title: items => `${labelTime} ${Number(items[0].parsed.x).toFixed(2)}`,
                            label: item => `${item.dataset.label} ${formatNumber(item.parsed.y)}`
                        }
                    }
                },
                scales
            }
        });
        charts.set(canvas, chart);

        // 双击画布复位缩放。
        const reset = () => {
            if (typeof chart.resetZoom === "function") {
                chart.resetZoom();
            }
        };
        canvas.addEventListener("dblclick", reset);
        resetHandlers.set(canvas, reset);
    }

    window.d2btCurve = { render, destroy, version: "77" };
})();

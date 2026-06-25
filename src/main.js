import './style.css';
// ─── State ───────────────────────────────────────────────────────────────────
let tapTimestamps = [];
let currentBPM = 0;
let restingBPM = 0;
let activeBPM = 0;
let history = [];
let tapCount = 0;
let lastBeatTime = 0;
let isBeating = false;
let animFrame = 0;
// ─── DOM refs ────────────────────────────────────────────────────────────────
const bpmValueEl = document.getElementById('bpm-value');
const currentBpmEl = document.getElementById('current-bpm');
const restingBpmEl = document.getElementById('resting-bpm');
const activeBpmEl = document.getElementById('active-bpm');
const tapCountEl = document.getElementById('tap-count');
const hrStatusEl = document.getElementById('hr-status');
const bpmRing = document.getElementById('bpm-ring');
const historyChart = document.getElementById('history-chart');
const pulseCircle = document.getElementById('pulse-circle');
const tapArea = document.getElementById('tap-area');
const resetBtn = document.getElementById('reset-bpm-btn');
const fpsValue = document.getElementById('fps-value');
// ─── FPS Monitor ─────────────────────────────────────────────────────────────
let fpsFrames = 0;
let fpsLast = performance.now();
let lowFpsCount = 0;
let qualityLevel = 1;
function updateFPS() {
    fpsFrames++;
    const now = performance.now();
    if (now - fpsLast >= 1000) {
        const fps = Math.round((fpsFrames * 1000) / (now - fpsLast));
        fpsValue.textContent = String(fps);
        if (fps < 20) {
            lowFpsCount++;
            if (lowFpsCount >= 5)
                reduceQuality();
        }
        else {
            lowFpsCount = Math.max(0, lowFpsCount - 1);
        }
        fpsFrames = 0;
        fpsLast = now;
    }
    requestAnimationFrame(updateFPS);
}
function reduceQuality() {
    qualityLevel = 0;
    lowFpsCount = 0;
}
// ─── BPM Ring ────────────────────────────────────────────────────────────────
function drawBPMMeter(bpm) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 200;
    bpmRing.width = size * dpr;
    bpmRing.height = size * dpr;
    bpmRing.style.width = size + 'px';
    bpmRing.style.height = size + 'px';
    const ctx = bpmRing.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;
    const r = 85;
    const lineWidth = 12;
    // Background ring
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#1a2240';
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    // BPM arc (proportional 0-200 BPM)
    const fraction = Math.min(bpm / 200, 1);
    const startAngle = -Math.PI * 0.75;
    const endAngle = startAngle + fraction * (Math.PI * 1.5);
    // Gradient
    const gradient = ctx.createLinearGradient(0, 0, size, size);
    gradient.addColorStop(0, '#4ade80');
    gradient.addColorStop(0.3, '#facc15');
    gradient.addColorStop(0.6, '#f97316');
    gradient.addColorStop(1, '#ef4444');
    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle, endAngle);
    ctx.strokeStyle = gradient;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
    // Tick marks
    ctx.strokeStyle = '#2a3a60';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
        const frac = i / 10;
        const angle = startAngle + frac * (Math.PI * 1.5);
        const innerR = r - lineWidth / 2 - 6;
        const outerR = r + lineWidth / 2 + 6;
        const x1 = cx + Math.cos(angle) * innerR;
        const y1 = cy + Math.sin(angle) * innerR;
        const x2 = cx + Math.cos(angle) * outerR;
        const y2 = cy + Math.sin(angle) * outerR;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }
}
// ─── History Chart ───────────────────────────────────────────────────────────
function drawHistoryChart() {
    const rect = historyChart.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = rect.width - 32;
    const h = 160;
    historyChart.width = w * dpr;
    historyChart.height = h * dpr;
    historyChart.style.width = w + 'px';
    historyChart.style.height = h + 'px';
    const ctx = historyChart.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const pad = { top: 12, bottom: 24, left: 8, right: 8 };
    const chartW = w - pad.left - pad.right;
    const chartH = h - pad.top - pad.bottom;
    // Grid lines
    ctx.strokeStyle = '#1a2240';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = pad.top + (chartH / 4) * i;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(w - pad.right, y);
        ctx.stroke();
    }
    if (history.length < 2) {
        ctx.fillStyle = '#444';
        ctx.font = '14px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('Tap to see your heart rate history', w / 2, h / 2 + 4);
        return;
    }
    // Show last 50 readings
    const data = history.slice(-50);
    const minBPM = Math.max(30, Math.min(...data.map(d => d.bpm)) - 10);
    const maxBPM = Math.max(...data.map(d => d.bpm)) + 10;
    const range = maxBPM - minBPM || 1;
    // Y-axis labels
    ctx.fillStyle = '#6a7a9a';
    ctx.font = '10px system-ui';
    ctx.textAlign = 'right';
    ctx.fillText(`${maxBPM.toFixed(0)}`, pad.left - 2, pad.top + 10);
    ctx.fillText(`${minBPM.toFixed(0)}`, pad.left - 2, h - pad.bottom);
    // Area fill
    ctx.beginPath();
    ctx.moveTo(pad.left, h - pad.bottom);
    for (let i = 0; i < data.length; i++) {
        const x = pad.left + (i / (data.length - 1)) * chartW;
        const y = pad.top + chartH - ((data[i].bpm - minBPM) / range) * chartH;
        ctx.lineTo(x, y);
    }
    ctx.lineTo(pad.left + chartW, h - pad.bottom);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(0, pad.top, 0, h - pad.bottom);
    gradient.addColorStop(0, 'rgba(239, 68, 68, 0.3)');
    gradient.addColorStop(1, 'rgba(239, 68, 68, 0.02)');
    ctx.fillStyle = gradient;
    ctx.fill();
    // Line
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
        const x = pad.left + (i / (data.length - 1)) * chartW;
        const y = pad.top + chartH - ((data[i].bpm - minBPM) / range) * chartH;
        if (i === 0)
            ctx.moveTo(x, y);
        else
            ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Dots
    for (let i = 0; i < data.length; i++) {
        const x = pad.left + (i / (data.length - 1)) * chartW;
        const y = pad.top + chartH - ((data[i].bpm - minBPM) / range) * chartH;
        ctx.beginPath();
        ctx.arc(x, y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ef4444';
        ctx.fill();
    }
}
// ─── Pulse Circle Animation ──────────────────────────────────────────────────
function animatePulse() {
    if (!isBeating && currentBPM > 0) {
        const interval = 60000 / currentBPM;
        const elapsed = performance.now() - lastBeatTime;
        if (elapsed >= interval) {
            triggerBeat();
        }
        else {
            // Subtle breathing between beats
            const progress = elapsed / interval;
            const scale = 0.8 + Math.sin(progress * Math.PI) * 0.15;
            pulseCircle.style.transform = `scale(${scale})`;
            pulseCircle.style.opacity = String(0.1 + Math.sin(progress * Math.PI) * 0.1);
        }
    }
    animFrame = requestAnimationFrame(animatePulse);
}
function triggerBeat() {
    lastBeatTime = performance.now();
    isBeating = true;
    pulseCircle.classList.add('beat');
    setTimeout(() => {
        pulseCircle.classList.remove('beat');
        isBeating = false;
    }, 120);
}
// ─── Tap Logic ───────────────────────────────────────────────────────────────
function handleTap(e) {
    e.preventDefault();
    const now = performance.now();
    tapTimestamps.push(now);
    tapCount++;
    tapCountEl.textContent = String(tapCount);
    // Keep last 10 taps
    if (tapTimestamps.length > 10) {
        tapTimestamps.shift();
    }
    // Trigger visual beat
    triggerBeat();
    // Calculate BPM from inter-tap intervals
    if (tapTimestamps.length >= 2) {
        const intervals = [];
        for (let i = 1; i < tapTimestamps.length; i++) {
            intervals.push(tapTimestamps[i] - tapTimestamps[i - 1]);
        }
        // Remove outliers (intervals outside 300-2000ms = 30-200 BPM)
        const valid = intervals.filter(i => i >= 300 && i <= 2000);
        if (valid.length >= 2) {
            // Use average of last few intervals
            const recent = valid.slice(-4);
            const avgInterval = recent.reduce((s, i) => s + i, 0) / recent.length;
            const bpm = Math.round(60000 / avgInterval);
            currentBPM = Math.min(220, Math.max(30, bpm));
            updateBPMDisplay();
            // Classify
            if (currentBPM < 70) {
                hrStatusEl.textContent = '💤 Resting';
            }
            else if (currentBPM < 100) {
                hrStatusEl.textContent = '😌 Normal';
            }
            else if (currentBPM < 130) {
                hrStatusEl.textContent = '🚶 Light Activity';
            }
            else if (currentBPM < 160) {
                hrStatusEl.textContent = '🏃 Moderate Activity';
            }
            else {
                hrStatusEl.textContent = '🔥 Intense Activity';
            }
            // Auto-classify as resting or active
            if (currentBPM < 80 && tapTimestamps.length >= 5) {
                restingBPM = Math.round((restingBPM + currentBPM) / 2);
            }
            else if (currentBPM > 100 && tapTimestamps.length >= 5) {
                activeBPM = Math.round((activeBPM + currentBPM) / 2);
            }
            // Save to history
            history.push({ bpm: currentBPM, time: now });
            if (history.length > 200)
                history.shift();
            localStorage.setItem('pulse_history', JSON.stringify(history));
            drawHistoryChart();
            updateStatsEls();
        }
    }
}
function updateBPMDisplay() {
    bpmValueEl.textContent = String(currentBPM);
    currentBpmEl.textContent = String(currentBPM);
    drawBPMMeter(currentBPM);
}
function updateStatsEls() {
    restingBpmEl.textContent = restingBPM > 0 ? String(restingBPM) : '--';
    activeBpmEl.textContent = activeBPM > 0 ? String(activeBPM) : '--';
}
// ─── Load / Reset ────────────────────────────────────────────────────────────
function loadHistory() {
    try {
        const data = localStorage.getItem('pulse_history');
        if (data) {
            history = JSON.parse(data);
            if (history.length > 0) {
                const last = history[history.length - 1];
                currentBPM = last.bpm;
                updateBPMDisplay();
                currentBpmEl.textContent = String(currentBPM);
            }
            drawHistoryChart();
        }
    }
    catch { }
}
function resetHistory() {
    history = [];
    tapTimestamps = [];
    currentBPM = 0;
    restingBPM = 0;
    activeBPM = 0;
    tapCount = 0;
    tapCountEl.textContent = '0';
    bpmValueEl.textContent = '--';
    currentBpmEl.textContent = '--';
    restingBpmEl.textContent = '--';
    activeBpmEl.textContent = '--';
    hrStatusEl.textContent = 'Tap to start';
    drawBPMMeter(0);
    drawHistoryChart();
    localStorage.removeItem('pulse_history');
}
// ─── Event Setup ─────────────────────────────────────────────────────────────
tapArea.addEventListener('click', handleTap);
tapArea.addEventListener('touchstart', handleTap, { passive: false });
resetBtn.addEventListener('click', resetHistory);
window.addEventListener('resize', () => {
    drawHistoryChart();
    drawBPMMeter(currentBPM);
});
// ─── Init ────────────────────────────────────────────────────────────────────
loadHistory();
drawBPMMeter(currentBPM);
drawHistoryChart();
animatePulse();
requestAnimationFrame(updateFPS);

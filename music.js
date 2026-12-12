/**
 * 背景音乐：音乐盒版《铃儿响叮当》（Jingle Bells，公有领域旋律）。
 * 纯 WebAudio 合成，无音频文件、无版权问题。
 * 浏览器不允许自动播放声音，所以等用户点「开始」或首次触摸页面时才启动。
 * 右上角有静音开关。接单定制时想换歌：把 MELODY 换掉，或改成播放买家给的 MP3。
 */
(function () {
    'use strict';

    // [MIDI 音高, 拍数]，C 大调，音乐盒音区
    const E = 76, G = 79, C = 72, D = 74, F = 77;
    const LINE1 = [
        [E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2],
        [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4],
    ];
    const LINE2 = [
        [F, 1], [F, 1], [F, 1], [F, 1], [F, 1], [E, 1], [E, 1], [E, 1],
        [E, 1], [D, 1], [D, 1], [E, 1], [D, 2], [G, 2],
    ];
    const ENDING = [
        [F, 1], [F, 1], [F, 1], [F, 1], [F, 1], [E, 1], [E, 1], [E, 1],
        [G, 1], [G, 1], [F, 1], [D, 1], [C, 4],
    ];
    const MELODY = [...LINE1, ...LINE2, ...LINE1, ...ENDING];
    // 每小节（4 拍）一个低音根音，轻轻垫底
    const BASS_ROOTS = [48, 48, 48, 48, 53, 48, 55, 55, 48, 48, 48, 48, 53, 48, 55, 48];
    const BEAT = 0.42;          // 每拍秒数
    const LOOP_GAP_BEATS = 2;   // 循环间隔

    let ctx = null;
    let master = null;
    let playing = false;
    let muted = false;
    let timer = null;
    let nextNoteTime = 0;
    let noteIndex = 0;
    let beatPos = 0;            // 当前音符在全曲中的拍位置

    function ensureContext() {
        if (ctx) return;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.9;
        // 一点回声，营造音乐盒的空间感
        const delay = ctx.createDelay(1);
        delay.delayTime.value = BEAT * 0.75;
        const feedback = ctx.createGain();
        feedback.gain.value = 0.22;
        const wet = ctx.createGain();
        wet.gain.value = 0.16;
        master.connect(ctx.destination);
        master.connect(delay);
        delay.connect(feedback);
        feedback.connect(delay);
        delay.connect(wet);
        wet.connect(ctx.destination);
    }

    /** 音乐盒音色：基频 + 高次泛音，快速衰减。 */
    function pluck(midi, time, velocity) {
        const freq = 440 * Math.pow(2, (midi - 69) / 12);
        const partials = [[1, 1], [3, 0.35], [5, 0.12], [8, 0.04]];
        for (const [mult, amp] of partials) {
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = freq * mult;
            const gain = ctx.createGain();
            const peak = velocity * amp;
            gain.gain.setValueAtTime(0, time);
            gain.gain.linearRampToValueAtTime(peak, time + 0.005);
            gain.gain.exponentialRampToValueAtTime(0.0001, time + 1.6);
            osc.connect(gain);
            gain.connect(master);
            osc.start(time);
            osc.stop(time + 1.7);
        }
    }

    function schedule() {
        while (nextNoteTime < ctx.currentTime + 0.35) {
            if (noteIndex >= MELODY.length) {
                // 一轮播完，停两拍再循环
                nextNoteTime += LOOP_GAP_BEATS * BEAT;
                noteIndex = 0;
                beatPos = 0;
                continue;
            }
            const [midi, beats] = MELODY[noteIndex];
            if (beatPos % 4 === 0) {
                const root = BASS_ROOTS[Math.floor(beatPos / 4) % BASS_ROOTS.length];
                pluck(root + 12, nextNoteTime, 0.10);
            }
            pluck(midi, nextNoteTime, 0.22);
            nextNoteTime += beats * BEAT;
            beatPos += beats;
            noteIndex += 1;
        }
    }

    function start() {
        ensureContext();
        if (!ctx || playing) return;
        if (ctx.state === 'suspended') ctx.resume();
        playing = true;
        nextNoteTime = ctx.currentTime + 0.1;
        noteIndex = 0;
        beatPos = 0;
        timer = setInterval(schedule, 100);
        schedule();
        updateButton();
    }

    function stop() {
        playing = false;
        if (timer) clearInterval(timer);
        timer = null;
        updateButton();
    }

    // ---- 静音开关按钮 ----
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-label', '背景音乐开关');
    btn.style.cssText = [
        'position:fixed', 'top:16px', 'right:16px', 'z-index:50',
        'width:44px', 'height:44px', 'border-radius:50%',
        'border:1px solid rgba(255,217,102,.55)',
        'background:rgba(5,13,26,.55)', 'color:#ffd966',
        'font-size:19px', 'cursor:pointer', 'backdrop-filter:blur(4px)',
    ].join(';');
    function updateButton() {
        btn.textContent = playing && !muted ? '🔊' : '🔇';
    }
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!playing) {
            muted = false;
            start();
        } else {
            muted = !muted;
            if (master) master.gain.value = muted ? 0 : 0.9;
            updateButton();
        }
    });
    document.addEventListener('DOMContentLoaded', () => {
        document.body.appendChild(btn);
        updateButton();
    });

    // 点「开始」或首次触摸页面时启动（满足浏览器自动播放限制）
    document.addEventListener('DOMContentLoaded', () => {
        const startBtn = document.getElementById('onboarding-close');
        if (startBtn) startBtn.addEventListener('click', start);
    });
    window.addEventListener('pointerdown', function once() {
        window.removeEventListener('pointerdown', once);
        // 引导弹窗还在时等用户点「开始」，不在弹窗后面偷偷响
        const onboarding = document.getElementById('onboarding');
        if (!onboarding || onboarding.hidden) start();
    });
})();

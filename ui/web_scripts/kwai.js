(() => {
    // Primeira versão do suporte ao Kwai. Implementa o básico (play/pausa, autor,
    // descrição, volume, avançar/voltar) com seletores genéricos; curtir, seguir,
    // comentar e buscar ainda serão ajustados com teste no app real.
    if (globalThis.__accessibleReelsInstalled) return;
    globalThis.__accessibleReelsInstalled = true;
    const transport = globalThis.__accessibleTransport;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    // Descobre o vídeo em destaque na tela (o de maior área visível).
    function activeVideo() {
        const videos = [...document.querySelectorAll('video')];
        const w = Math.max(document.documentElement.clientWidth, innerWidth || 0);
        const h = Math.max(document.documentElement.clientHeight, innerHeight || 0);
        let best = null, maxArea = 0;
        for (const v of videos) {
            const r = v.getBoundingClientRect();
            const vx = Math.max(0, Math.min(r.right, w) - Math.max(r.left, 0));
            const vy = Math.max(0, Math.min(r.bottom, h) - Math.max(r.top, 0));
            const area = vx * vy;
            if (area > maxArea) { maxArea = area; best = v; }
        }
        return best;
    }

    // Procura um texto perto do vídeo (autor, descrição) subindo pelos contêineres.
    function textNear(video, selectors) {
        let node = video;
        for (let i = 0; i < 7 && node; i++) {
            for (const sel of selectors) {
                const el = node.querySelector && node.querySelector(sel);
                if (el && el.textContent && el.textContent.trim()) return el.textContent.trim();
            }
            node = node.parentElement;
        }
        return '';
    }

    async function execute(action, argument) {
        const video = activeVideo();

        if (action === 'toggle') {
            if (!video) throw new Error('Vídeo não encontrado.');
            if (video.paused) { await video.play().catch(() => {}); return { state: 'playing' }; }
            video.pause(); return { state: 'paused' };
        }
        if (action === 'play') {
            if (video) await video.play().catch(() => {});
            return {};
        }
        if (action === 'author') {
            if (!video) throw new Error('Vídeo não encontrado.');
            const a = textNear(video, ['a[href*="/@"]', '[class*="author" i]', '[class*="user" i] a', '[class*="nick" i]', '[class*="name" i]']);
            if (!a) throw new Error('Autor não encontrado nesta versão do Kwai. Use F6 para ver a página.');
            return { text: a };
        }
        if (action === 'description') {
            if (!video) throw new Error('Vídeo não encontrado.');
            const d = textNear(video, ['[class*="desc" i]', '[class*="caption" i]', '[class*="content" i]', '[class*="title" i]']);
            if (!d) throw new Error('Descrição não encontrada nesta versão do Kwai. Use F6 para ver a página.');
            return { text: d };
        }
        if (action === 'next' || action === 'previous') {
            // Ajuste provisório: rola uma tela. Será afinado com teste no app.
            const dir = action === 'next' ? 1 : -1;
            window.scrollBy(0, dir * (window.innerHeight || 600));
            await sleep(400);
            return {};
        }
        if (action === 'volume_up' || action === 'volume_down') {
            if (!video) throw new Error('Vídeo não encontrado.');
            const step = action === 'volume_up' ? 0.1 : -0.1;
            video.volume = Math.max(0, Math.min(1, +(video.volume + step).toFixed(2)));
            if (video.volume > 0) video.muted = false;
            return { volume: Math.round(video.volume * 100) };
        }
        if (action === 'toggle_mute') {
            if (!video) throw new Error('Vídeo não encontrado.');
            video.muted = !video.muted;
            return { muted: video.muted };
        }
        if (action === 'seek') {
            if (!video) throw new Error('Vídeo não encontrado.');
            const secs = Number(argument) || 0;
            const dur = video.duration || 0;
            video.currentTime = Math.max(0, Math.min(dur || video.currentTime, video.currentTime + secs));
            return { position: Math.round(video.currentTime) };
        }
        if (action === 'copy_link') { return { url: location.href }; }
        if (action === 'refresh_info') { return {}; }

        throw new Error('Esta ação ainda não está disponível no Kwai (primeira versão do suporte).');
    }

    transport.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        execute(message.action, message.argument)
            .then((result) => sendResponse({ ok: true, ...result }))
            .catch((error) => sendResponse({ ok: false, error: error.message }));
        return true;
    });
})();

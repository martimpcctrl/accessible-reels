(() => {
    // Primeira versão do suporte ao Kwai. Implementa o básico (play/pausa, autor,
    // descrição, volume, avançar/voltar) com seletores genéricos; curtir, seguir,
    // comentar e buscar ainda serão ajustados com teste no app real.
    // As respostas seguem os campos que ui/app_frame.py lê em _result:
    // paused, author, description, link, volume (fração 0-1), muted e position.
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

    // Autor, descrição e link do vídeo em destaque, nos campos que o app lê
    // (os mesmos devolvidos pelo YouTube e pelo TikTok).
    function details(video) {
        const author = textNear(video, ['a[href*="/@"]', '[class*="author" i]', '[class*="user" i] a', '[class*="nick" i]', '[class*="name" i]']);
        const description = textNear(video, ['[class*="desc" i]', '[class*="caption" i]', '[class*="content" i]', '[class*="title" i]']);
        return {
            author: author || 'Autor não encontrado',
            description: description || 'Descrição não encontrada',
            link: location.href
        };
    }

    async function execute(action, argument) {
        let video = activeVideo();

        if (action === 'play' || action === 'toggle') {
            if (action === 'play') {
                // Um link recém-aberto ainda pode estar montando o player.
                const deadline = Date.now() + 8000;
                while (!video && Date.now() < deadline) {
                    await sleep(150);
                    video = activeVideo();
                }
            }
            if (!video) throw new Error('Vídeo não encontrado.');
            if (video.paused) await video.play().catch(() => {});
            else if (action === 'toggle') video.pause();
            return { paused: video.paused };
        }
        if (action === 'author' || action === 'description') {
            if (!video) throw new Error('Vídeo não encontrado.');
            return details(video);
        }
        if (action === 'refresh_info') {
            return video ? details(video) : {};
        }
        if (action === 'next' || action === 'previous') {
            // Ajuste provisório: rola uma tela. Será afinado com teste no app.
            const dir = action === 'next' ? 1 : -1;
            window.scrollBy(0, dir * (window.innerHeight || 600));
            await sleep(400);
            video = activeVideo();
            return video ? details(video) : {};
        }
        if (action === 'volume_up' || action === 'volume_down') {
            if (!video) throw new Error('Vídeo não encontrado.');
            const base = video.muted ? 0 : video.volume;
            const step = action === 'volume_up' ? 5 : -5;
            video.volume = Math.max(0, Math.min(100, Math.round(base * 100) + step)) / 100;
            video.muted = video.volume === 0;
            // O app espera o volume como fração (0 a 1) e converte para porcentagem.
            return { volume: video.volume, muted: video.muted };
        }
        if (action === 'toggle_mute') {
            if (!video) throw new Error('Vídeo não encontrado.');
            video.muted = !video.muted;
            return { muted: video.muted };
        }
        if (action === 'seek') {
            if (!video) throw new Error('Vídeo não encontrado.');
            const secs = Number(argument);
            if (!Number.isFinite(secs)) throw new Error('Intervalo inválido.');
            if (!Number.isFinite(video.duration) || video.duration <= 0) {
                throw new Error('Este vídeo ainda não permite avançar ou voltar no tempo.');
            }
            video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + secs));
            return { position: video.currentTime };
        }
        if (action === 'copy_link') { return { link: location.href }; }

        throw new Error('Esta ação ainda não está disponível no Kwai (primeira versão do suporte).');
    }

    transport.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        execute(message.action, message.argument)
            .then((result) => sendResponse({ ok: true, ...result }))
            .catch((error) => sendResponse({ ok: false, error: error.message }));
        return true;
    });
})();

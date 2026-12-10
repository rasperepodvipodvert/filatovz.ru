(function () {
    'use strict';

    const rail = document.querySelector('.projects');
    if (!rail) return;

    const cards = Array.from(rail.querySelectorAll('.project'));
    const prev = document.querySelector('[data-projects="prev"]');
    const next = document.querySelector('[data-projects="next"]');
    const nav = document.querySelector('.projects__nav');
    const dots = document.querySelector('[data-projects="dots"]');
    const GAP = 16;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior = reduceMotion ? 'auto' : 'smooth';

    const step = () => cards[0].getBoundingClientRect().width + GAP;
    const maxScroll = () => Math.max(rail.scrollWidth - rail.clientWidth, 0);
    const positions = () => Math.round(maxScroll() / step()) + 1;
    const index = () => Math.min(Math.round(rail.scrollLeft / step()), positions() - 1);

    function render() {
        const current = index();
        const end = rail.scrollLeft >= maxScroll() - 1;
        if (prev) prev.disabled = rail.scrollLeft <= 1;
        if (next) next.disabled = end;
        if (dots) {
            Array.from(dots.children).forEach((dot, i) => {
                dot.setAttribute('aria-current', String(i === current));
            });
        }
    }

    function buildDots() {
        if (!dots) return;
        dots.textContent = '';
        const count = positions();
        const idle = count <= 1;
        dots.hidden = idle;
        if (nav) nav.hidden = idle;
        if (idle) return;
        for (let i = 0; i < count; i++) {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'projects__dot';
            dot.setAttribute('aria-label', 'Позиция ' + (i + 1) + ' из ' + count);
            dot.addEventListener('click', () => {
                rail.scrollTo({ left: Math.min(i * step(), maxScroll()), behavior: behavior });
            });
            dots.appendChild(dot);
        }
    }

    if (prev) prev.addEventListener('click', () => rail.scrollBy({ left: -step(), behavior: behavior }));
    if (next) next.addEventListener('click', () => rail.scrollBy({ left: step(), behavior: behavior }));

    let queued = false;
    rail.addEventListener('scroll', () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            render();
        });
    }, { passive: true });
    window.addEventListener('resize', () => {
        buildDots();
        render();
    });

    buildDots();
    render();
})();

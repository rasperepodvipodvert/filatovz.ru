(function () {
    'use strict';

    const REPOS = [
        'laurent22/joplin',
        'instagrambot/instabot',
        'ovis-sh/ovis',
        'bitrixdock/bitrixdock',
        'clockify/browser-extension'
    ];
    const CACHE_KEY = 'oss-live-v1';
    const TTL = 6 * 3600 * 1000;

    const fmt = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + 'k' : String(n));
    const el = (name) => document.querySelector('[data-gh="' + name + '"]');

    function setStatus(text) {
        const node = el('status');
        if (node) node.textContent = text;
    }

    function apply(data, live) {
        if (!data) return;
        if (Number.isFinite(data.merged_pr)) el('merged').textContent = data.merged_pr;
        if (Number.isFinite(data.projects)) el('projects').textContent = data.projects;
        if (Number.isFinite(data.total_stars)) el('stars').textContent = fmt(data.total_stars);

        const stars = data.repos || {};
        document.querySelectorAll('[data-repo]').forEach((node) => {
            const value = stars[node.dataset.repo];
            if (Number.isFinite(value)) node.textContent = fmt(value) + ' ★';
        });

        if (data.updated) {
            const date = new Date(data.updated);
            if (!isNaN(date)) {
                setStatus((live ? 'live · ' : 'данные · ') +
                    date.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' }) + ' ' +
                    date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }));
            }
        }
    }

    async function getJSON(url) {
        const response = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
    }

    async function freshFromApi() {
        const [search, ...repos] = await Promise.all([
            getJSON('https://api.github.com/search/issues?q=author:rasperepodvipodvert+type:pr+is:merged+-user:rasperepodvipodvert&per_page=1'),
            ...REPOS.map((repo) => getJSON('https://api.github.com/repos/' + repo))
        ]);
        const map = {};
        REPOS.forEach((repo, index) => {
            const value = repos[index] && repos[index].stargazers_count;
            if (Number.isFinite(value)) map[repo] = value;
        });
        return {
            updated: new Date().toISOString(),
            merged_pr: search && Number.isFinite(search.total_count) ? search.total_count : undefined,
            total_stars: Object.values(map).reduce((sum, value) => sum + value, 0),
            repos: map
        };
    }

    async function init() {
        try {
            apply(await getJSON('data/github.json'), false);
        } catch (error) {
            setStatus('данные GitHub');
        }

        let cached = null;
        try {
            cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
        } catch (error) {
            cached = null;
        }
        if (cached && Date.now() - cached.at < TTL) {
            apply(cached.data, true);
            return;
        }

        try {
            const data = await freshFromApi();
            apply(data, true);
            localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: data }));
        } catch (error) {
            /* stay with the daily snapshot */
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();

const assert = require('assert');
const { TestCollector, startTestServer } = require('./test-helpers');

async function runLoadTest() {
    const c = new TestCollector('Performance & Concurrency');
    const srv = await startTestServer();

    try {
        await c.test(
            'TC-PERF-01',
            '50 simulated concurrent users requesting pages, config, locales, and assets (< 3000ms for 95% of requests)',
            'All requests succeed (HTTP 200) and p95 latency < 3000ms',
            async () => {
                const endpoints = [
                    '/index.html',
                    '/pages/products.html',
                    '/api/health',
                    '/api/public-config',
                    '/locales/en.json',
                    '/css/style.css'
                ];

                const latencies = [];
                const users = Array.from({ length: 50 }, (_, idx) => async () => {
                    for (let r = 0; r < 3; r++) {
                        const ep = endpoints[(idx + r) % endpoints.length];
                        const t0 = performance.now();
                        const resp = await fetch(`${srv.baseUrl}${ep}`);
                        await resp.arrayBuffer();
                        const dt = performance.now() - t0;
                        assert.strictEqual(resp.status, 200, `Unexpected status ${resp.status} for ${ep}`);
                        latencies.push(dt);
                    }
                });

                await Promise.all(users.map(fn => fn()));
                latencies.sort((a, b) => a - b);
                const p95Index = Math.floor(latencies.length * 0.95) - 1;
                const p95 = latencies[Math.max(0, p95Index)];
                const max = latencies[latencies.length - 1];
                assert.ok(p95 < 3000, `p95 latency ${p95.toFixed(1)}ms exceeded 3000ms`);
                return `150 requests across 50 concurrent users: 100% HTTP 200, p95=${p95.toFixed(2)}ms, max=${max.toFixed(2)}ms`;
            }
        );
    } finally {
        await srv.close();
    }

    return c.results;
}

if (require.main === module) {
    runLoadTest().then(r => console.table(r));
}

module.exports = { runLoadTest };

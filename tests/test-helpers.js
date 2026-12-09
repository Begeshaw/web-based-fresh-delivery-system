const fs = require('fs');
const path = require('path');
const { createAppServer } = require('../server');

const ROOT = path.resolve(__dirname, '..');

function readProjectFile(relPath) {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function fileExists(relPath) {
    return fs.existsSync(path.join(ROOT, relPath));
}

async function startTestServer() {
    const server = createAppServer();
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    return {
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise(resolve => server.close(resolve))
    };
}

class TestCollector {
    constructor(suiteName) {
        this.suiteName = suiteName;
        this.results = [];
    }

    async test(id, description, expected, fn) {
        try {
            const actual = await fn();
            this.results.push({ id, suite: this.suiteName, description, expected, actual: actual || expected, status: 'PASS' });
        } catch (err) {
            this.results.push({ id, suite: this.suiteName, description, expected, actual: err.message, status: 'FAIL' });
        }
    }
}

module.exports = { ROOT, readProjectFile, fileExists, startTestServer, TestCollector };

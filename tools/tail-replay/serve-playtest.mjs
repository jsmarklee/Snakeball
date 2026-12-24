import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

const usage = 'Usage: node tools/tail-replay/serve-playtest.mjs <a|b> <three-r160.js> [private-ip]';
const repo = fileURLToPath(new URL('../../', import.meta.url));
// The original source digests are recorded in docs/evidence/tail-20261209/fresh-run-summary.json.
const builds = {
    a: {
        ref: '73837f2acd9e819e9beb0bd291d4752df8bf784e',
        sha256: 'bf932c45a16dbdf5ffb80285e33e16f0c53d0c1d1e1896d42060bdeb722e5a2c',
    },
    b: {
        ref: '3505200c1105decab574a97500319812444d0bf8',
        sha256: '5e0af7e3a6972a6605c890f19a37b054a0cf5638c1217f9517338f0b54dc7b05',
    },
};
const threeSha256 = '170c6789f43217c96b3170f4b42fafe135de7f7cd48497a4218f9757ee1d49fa';
const threeTag = '<script src="https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js"></script>';
const firebaseLibraries = ['app', 'auth', 'firestore', 'functions'];
const contentSecurityPolicy = [
    "default-src 'none'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "connect-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
].join('; ');

function verifySha256(bytes, expected, name) {
    if (createHash('sha256').update(bytes).digest('hex') !== expected) {
        throw new Error(`${name} SHA-256 differs from the recorded digest`);
    }
}

function replaceOnce(html, text, replacement) {
    const start = html.indexOf(text);
    if (start === -1 || start !== html.lastIndexOf(text)) {
        throw new Error(`Expected exactly one match: ${text}`);
    }
    return html.slice(0, start) + replacement + html.slice(start + text.length);
}

function bindHost(privateIp) {
    if (privateIp === undefined) return '127.0.0.1';
    if (!isIPv4(privateIp)) throw new Error('Expected an RFC1918 IPv4 address on this Mac');

    const [first, second] = privateIp.split('.').map(Number);
    const isPrivate = first === 10 || (first === 172 && second >= 16 && second <= 31) ||
        (first === 192 && second === 168);
    const isLocal = Object.values(networkInterfaces()).flat().some(
        (entry) => entry.family === 'IPv4' && !entry.internal && entry.address === privateIp,
    );
    if (!isPrivate || !isLocal) throw new Error('Expected an RFC1918 IPv4 address on this Mac');
    return privateIp;
}

async function serve(args) {
    const [build, threePath, privateIp] = args;
    if (args.length < 2 || args.length > 3 || !Object.hasOwn(builds, build) || !threePath) {
        throw new Error('Choose a build and provide the frozen Three.js asset');
    }

    const host = bindHost(privateIp);
    const { ref, sha256 } = builds[build];
    const three = readFileSync(threePath);
    verifySha256(three, threeSha256, 'Three.js');
    const source = execFileSync('git', ['show', `${ref}:index.html`], { cwd: repo });
    verifySha256(source, sha256, 'index.html');

    let html = replaceOnce(source.toString('utf8'), threeTag, '<script src="/three.min.js"></script>');
    for (const library of firebaseLibraries) {
        const tag = `<script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-${library}-compat.js"></script>`;
        html = replaceOnce(html, tag, '');
    }
    for (const action of ['openExternal(LEGAL.privacy)', 'openExternal(LEGAL.terms)', 'composeEmail(LEGAL.support)']) {
        html = replaceOnce(html, `() => ${action}`, '() => {}');
    }

    const routes = new Map([
        ['/', { body: Buffer.from(html), type: 'text/html; charset=utf-8' }],
        ['/three.min.js', { body: three, type: 'text/javascript; charset=utf-8' }],
    ]);
    const server = createServer((request, response) => {
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('Content-Security-Policy', contentSecurityPolicy);
        response.setHeader('X-Content-Type-Options', 'nosniff');
        if (request.headers.host !== `${host}:${server.address().port}`) {
            response.writeHead(400).end();
            return;
        }
        if (request.method !== 'GET' && request.method !== 'HEAD') {
            response.writeHead(405, { Allow: 'GET, HEAD' }).end();
            return;
        }
        if (request.url === '/favicon.ico') {
            response.writeHead(204).end();
            return;
        }
        const resource = routes.get(request.url);
        if (!resource) {
            response.writeHead(404).end();
            return;
        }
        response.writeHead(200, { 'Content-Type': resource.type, 'Content-Length': resource.body.length });
        response.end(request.method === 'HEAD' ? undefined : resource.body);
    });
    server.listen(0, host);
    await once(server, 'listening');
    console.log(`Playtest URL: http://${host}:${server.address().port}/`);
    console.log(`Build ${build}: ${ref}`);
}

try {
    await serve(process.argv.slice(2));
} catch (error) {
    console.error(`${error.message}\n${usage}`);
    process.exitCode = 1;
}

const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const morgan = require('morgan');
const app = express();
const PORT = 3000;

// Middleware
app.use(morgan('dev'));
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// --- VULNERABILITY LOGIC ---

// 1. MOCK CDN (Simulates Web Cache Deception)
const cdnCache = new Map();

// Helper to simulate CDN behavior
const mockCdnMiddleware = (req, res, next) => {
    const url = req.url; // Full URL including query
    const pathName = req.path; // Just the path

    // WCD VECTORS:
    // 1. Classic: Ends in .css, .js, .png
    // 2. Semicolon: /path;.css (Server sees /path, CDN sees .css)
    // 3. Encoded: /path%23foo.png (Server sees /path#foo.png -> /path, CDN sees .png)
    // 4. Traversal: /assets/../private (CDN thinks it's assets)
    // 5. Case: /Path/Style.CSS (Case insensitivity issues)

    let shouldCache = false;

    // Simple regex to catch "static-looking" requests
    if (pathName.match(/\.(css|js|jpg|png|ico)$/i)) shouldCache = true;
    if (pathName.includes(';.css')) shouldCache = true;
    if (pathName.includes('%23')) shouldCache = true; // Encoded hash
    if (pathName.includes('..')) shouldCache = true; // Traversal attempt

    if (shouldCache) {
        if (cdnCache.has(url)) {
            console.log(`[CDN HIT] ${url}`);
            return res.send(cdnCache.get(url));
        }

        const originalSend = res.send;
        res.send = function (body) {
            console.log(`[CDN MISS] Caching: ${url}`);
            cdnCache.set(url, body);
            originalSend.call(this, body);
        };
    }
    next();
};

app.use(mockCdnMiddleware);

// 2. WEB CACHE POISONING CACHE
const wcpCache = new Map();

const wcpMiddleware = (req, res, next) => {
    // WCP VECTORS:
    // 1. Unkeyed Query: ?q=... ignored
    // 2. Host Header: X-Forwarded-Host ignored in key but used in response
    // 3. Port Header: X-Forwarded-Port ignored
    // 4. Param Pollution: ?q=good&q=bad (Key uses first, App uses last)
    // 5. Fat GET: Body ignored in key

    // VULNERABLE KEY GENERATION: Just the path!
    const cacheKey = req.path;

    if (wcpCache.has(cacheKey)) {
        console.log(`[WCP HIT] ${cacheKey}`);
        return res.send(wcpCache.get(cacheKey));
    }

    const originalSend = res.send;
    res.send = function (body) {
        console.log(`[WCP MISS] Storing: ${cacheKey}`);
        wcpCache.set(cacheKey, body);
        originalSend.call(this, body);
    };
    next();
};

// --- ROUTES ---

// Helper to render pages with layout
const renderPage = (res, view, title, user, path, data = {}) => {
    res.render(view, { user, ...data }, (err, content) => {
        res.render('layout', { title, user, path, body: content, query: data.query, host: data.host });
    });
};

// Public
app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => {
    if (req.cookies.session_user) return res.redirect('/dashboard');
    res.render('login', { title: 'Login' });
});
app.post('/login', (req, res) => {
    const { username } = req.body;
    if (username) {
        res.cookie('session_user', username, { httpOnly: true });
        return res.redirect('/dashboard');
    }
    res.redirect('/login');
});
app.get('/logout', (req, res) => {
    res.clearCookie('session_user');
    res.redirect('/login');
});

// Auth Middleware
const requireAuth = (req, res, next) => {
    if (!req.cookies.session_user) return res.redirect('/login');
    next();
};

// Authenticated Pages
app.get('/dashboard', requireAuth, (req, res) => {
    renderPage(res, 'dashboard', 'Dashboard', req.cookies.session_user, '/dashboard');
});

app.get('/messages', requireAuth, (req, res) => {
    renderPage(res, 'messages', 'Messages', req.cookies.session_user, '/messages');
});

app.get('/settings', requireAuth, (req, res) => {
    renderPage(res, 'settings', 'Account Settings', req.cookies.session_user, '/settings');
});

// --- WCD TARGETS ---

// 1. Classic & 5. Case Sensitivity
// Express is case-insensitive by default. /account/activity/style.css matches /account/activity*
app.get('/account/activity*', requireAuth, (req, res) => {
    renderPage(res, 'activity', 'Activity Log', req.cookies.session_user, '/account/activity');
});

// 2. Semicolon Delimiter
// /account/billing;.css -> Express sees /account/billing
app.get('/account/billing', requireAuth, (req, res) => {
    renderPage(res, 'billing', 'Billing', req.cookies.session_user, '/account/billing');
});

// 3. Encoded Characters
// /account/api%23foo.png -> Express decodes %23 to #, truncates, sees /account/api
app.get('/account/api', requireAuth, (req, res) => {
    renderPage(res, 'api', 'Developer API', req.cookies.session_user, '/account/api');
});

// 4. Directory Traversal (Simulated)
// /assets/../account/reports/report.js
// Express normalizes this to /account/reports/report.js
app.get('/account/reports*', requireAuth, (req, res) => {
    renderPage(res, 'reports', 'Reports', req.cookies.session_user, '/account/reports');
});


// --- WCP TARGETS ---

// 1. Unkeyed Query & 4. Param Pollution
// /search?q=<script>
app.get('/search', wcpMiddleware, (req, res) => {
    // VULNERABLE: If ?q=a&q=b, Express req.query.q might be ['a', 'b'] or 'b' depending on parser
    // We just take the value and reflect it.
    let query = req.query.q || '';
    if (Array.isArray(query)) query = query[query.length - 1]; // Take last one (Pollution target)

    res.render('search', { query }, (err, content) => {
        res.render('layout', {
            title: 'Search Results',
            user: req.cookies.session_user || 'Guest',
            path: '/search',
            query: query,
            body: content
        });
    });
});

// 2. Host Header & 3. Port Header
// /help
app.get('/help', wcpMiddleware, (req, res) => {
    // VULNERABLE: trusting the Host header for generating links
    const host = req.headers['x-forwarded-host'] || req.headers.host;

    renderPage(res, 'help', 'Help Center', req.cookies.session_user || 'Guest', '/help', { host });
});

// 5. Fat GET (Simulated)
// Some proxies allow bodies in GET. If we process it, we are vulnerable.
// Express body-parser usually ignores GET bodies unless configured, 
// but we can simulate reading a header or a specific param that acts like a body.
// For this demo, let's use a custom header "X-Body-Lang" to simulate a hidden input.
app.get('/lang', wcpMiddleware, (req, res) => {
    const lang = req.headers['x-body-lang'] || 'en';
    res.send(`Language set to: ${lang}`); // Reflected
});

// Utility
app.get('/reset-cache', (req, res) => {
    cdnCache.clear();
    wcpCache.clear();
    console.log('[DEMO] Caches cleared!');
    res.redirect('/dashboard');
});

app.use('/assets', express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
    console.log(`\n🚀 MySecurePortal v3.0 (Vulnerable) running on http://localhost:${PORT}`);
});

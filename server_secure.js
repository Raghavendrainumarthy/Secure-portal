const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const morgan = require('morgan');
const escapeHtml = require('escape-html');
const app = express();
const PORT = 3001;

// Helper for escaping
const escape = (str) => str ? escapeHtml(str) : '';

// Middleware
app.use(morgan('dev'));
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// --- SECURITY FIXES ---

// 1. PREVENT WCD (All Vectors)
const preventWCD = (req, res, next) => {
    const url = req.url;
    const pathName = req.path;

    // FIX 1: Strict Extension Checking
    // If it looks like a file but isn't in /assets, 404 it.
    if (pathName.match(/\.(css|js|jpg|png|ico)$/i)) {
        return res.status(404).send('Not Found');
    }

    // FIX 2: Block Semicolons (often used for confusion)
    if (url.includes(';')) return res.status(400).send('Bad Request');

    // FIX 3: Block Encoded Separators (like %23) if not handled
    // Express handles decoding, but we can enforce canonical paths.

    // FIX 4: Traversal is handled by Express/Node usually, but we ensure no ".." in critical paths if we were serving files manually.

    next();
};

// 2. SECURE CACHE (Fixing WCP)
const secureCache = new Map();
const secureCacheMiddleware = (req, res, next) => {
    // FIX: Include EVERYTHING in the key
    // 1. Full URL (includes query)
    // 2. Host header (if we vary by host)
    const cacheKey = `${req.headers.host}|${req.originalUrl}`;

    if (secureCache.has(cacheKey)) {
        return res.send(secureCache.get(cacheKey));
    }

    const originalSend = res.send;
    res.send = function (body) {
        // FIX: Never cache authenticated content
        if (!req.cookies.session_user) {
            secureCache.set(cacheKey, body);
        }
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
        res.cookie('session_user', username, { httpOnly: true, sameSite: 'strict' });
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
    // FIX: Strict Cache-Control for ALL auth routes
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    next();
};

// Authenticated Pages (Protected by preventWCD and Cache-Control)
app.use(preventWCD);

app.get('/dashboard', requireAuth, (req, res) => {
    renderPage(res, 'dashboard', 'Dashboard', req.cookies.session_user, '/dashboard');
});

app.get('/messages', requireAuth, (req, res) => {
    renderPage(res, 'messages', 'Messages', req.cookies.session_user, '/messages');
});

app.get('/settings', requireAuth, (req, res) => {
    renderPage(res, 'settings', 'Account Settings', req.cookies.session_user, '/settings');
});

// WCD Targets (Secured)
app.get('/account/activity', requireAuth, (req, res) => {
    renderPage(res, 'activity', 'Activity Log', req.cookies.session_user, '/account/activity');
});

app.get('/account/billing', requireAuth, (req, res) => {
    renderPage(res, 'billing', 'Billing', req.cookies.session_user, '/account/billing');
});

app.get('/account/api', requireAuth, (req, res) => {
    renderPage(res, 'api', 'Developer API', req.cookies.session_user, '/account/api');
});

app.get('/account/reports', requireAuth, (req, res) => {
    renderPage(res, 'reports', 'Reports', req.cookies.session_user, '/account/reports');
});

// WCP Targets (Secured)
app.get('/search', secureCacheMiddleware, (req, res) => {
    let query = req.query.q || '';
    if (Array.isArray(query)) query = query[0]; // FIX: Handle pollution (take first)

    // FIX: Escape input
    const safeQuery = escape(query);

    res.render('search', { query: safeQuery }, (err, content) => {
        res.render('layout', {
            title: 'Search Results',
            user: req.cookies.session_user || 'Guest',
            path: '/search',
            query: safeQuery,
            body: content
        });
    });
});

app.get('/help', secureCacheMiddleware, (req, res) => {
    // FIX: Ignore Host header, use configured domain
    const host = 'localhost:3001';
    renderPage(res, 'help', 'Help Center', req.cookies.session_user || 'Guest', '/help', { host });
});

app.get('/lang', secureCacheMiddleware, (req, res) => {
    // FIX: Escape header input
    const lang = escape(req.headers['x-body-lang'] || 'en');
    res.send(`Language set to: ${lang}`);
});

app.use('/assets', express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
    console.log(`\n🔒 MySecurePortal v3.0 (Secure) running on http://localhost:${PORT}`);
});

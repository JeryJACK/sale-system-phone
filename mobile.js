/* 九源祥销售系统 · 手机端
 * 独立前端，复用现有 FastAPI 后端，与电脑端/EXE 数据完全同源。
 */
(function () {
  'use strict';

  const TOKEN_KEY = 'billing_mobile_token';
  const LOGIN_ACCOUNTS_KEY = 'billing_mobile_login_accounts';
  const LOGIN_LAST_ACCOUNT_KEY = 'billing_mobile_login_last_account';
  const $ = (id) => document.getElementById(id);

  const M = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    base: '',
    user: null,
    shop: null,
    customers: [],
    goods: [],
    allGoods: [],
    priceMap: {},
    customer: null,
    cart: [],
    orderNo: '',
    editingOrderId: null,
    editingOrder: null,
    saleDate: today(),
    saleRemark: '',
    saleReturn: false,
    orderRange: 'all',
    page: 'home',
    stats: null,
    analytics: null,
    statsPeriod: 'month',
    statsFrom: '',
    statsTo: '',
    statsTab: 'customer',
    statsSegment: 'all',
    statsMarket: 'all',
    statsCategory: '',
    statsProfit: 'all',
    statsIncludeReturns: true,
    statsCompare: false,
    statsSearch: '',
    statsMetric: 'turnover',
    statsDonutBy: 'category',
    purchaseDraft: null,
    purchaseNo: '',
    purchaseSupplier: '',
    purchaseDate: today(),
    searchTimer: null,
    customerTimer: null,
    loadingCount: 0
  };

  /* ---------------- 基础工具 ---------------- */
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function daysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - num(n));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function monthStart() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function money(v) {
    const n = Number(v || 0);
    return n.toFixed(2);
  }
  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  function round4(v) { return Math.round(num(v) * 10000) / 10000; }
  function isPriceBlank(v) { return v === '' || v == null || String(v).trim() === ''; }
  function isValidPrice(v) { return !isPriceBlank(v) && Number.isFinite(Number(v)) && Number(v) >= 0; }
  function pct(v) { return (num(v)).toFixed(2) + '%'; }
  function fmtQtyGroup(raw, factor, maxUnit, baseUnit) {
    if (factor > 1 && maxUnit) {
      const whole = Math.floor(Math.abs(raw) / factor + 1e-9);
      const rem = Math.round(Math.abs(raw) - whole * factor) / 1;
      if (whole >= 1) {
        if (rem > 1e-9 && baseUnit) return round4(whole) + ' ' + maxUnit + ' + ' + round4(rem) + ' ' + baseUnit;
        return round4(whole) + ' ' + maxUnit;
      }
      return round4(raw) + ' ' + (baseUnit || maxUnit);
    }
    return round4(raw) + (maxUnit || baseUnit ? ' ' + (maxUnit || baseUnit) : '');
  }
  function fmtQty(value, row) {
    const raw = num(value);
    const groups = (row && Array.isArray(row.qty_groups)) ? row.qty_groups.filter(function (g) { return Math.abs(num(g.base)) > 1e-9; }) : [];
    if (groups.length > 1) {
      const g = groups[0];
      // 历史单据规格变过时，主体按单据自己的最大包装折算，并注明还有其他规格
      return fmtQtyGroup(raw, num(g.factor) || 1, g.unit || '', g.base_unit || '') + '（另 ' + (groups.length - 1) + ' 种规格）';
    }
    const factor = num(row && row.max_factor) || 1;
    const maxUnit = (row && row.max_unit) || '';
    const baseUnit = (row && (row.base_unit || row.unit)) || '';
    return fmtQtyGroup(raw, factor, maxUnit, baseUnit) || round4(raw);
  }
  function statPeriodRange() {
    const todayText = today();
    if (M.statsPeriod === 'today') return { from: todayText, to: todayText };
    if (M.statsPeriod === '7') return { from: daysAgo(6), to: todayText };
    if (M.statsPeriod === '30') return { from: daysAgo(29), to: todayText };
    if (M.statsPeriod === 'custom') {
      const from = M.statsFrom || monthStart();
      const to = M.statsTo || todayText;
      return from <= to ? { from, to } : { from: to, to: from };
    }
    return { from: monthStart(), to: todayText };
  }
  function analyticsQuery(extra) {
    const range = statPeriodRange();
    const params = Object.assign({
      date_from: range.from,
      date_to: range.to,
      compare: (M.statsCompareMode || 'none') === 'none' ? 'false' : 'true',
      compare_mode: (M.statsCompareMode || 'none') === 'prev' ? 'prev' : 'yoy',
      segment: M.statsSegment,
      market: M.statsMarket || 'all',
      gran: M.statsGran || '',
      category: M.statsCategory,
      profit_filter: M.statsProfit,
      include_returns: M.statsIncludeReturns ? 'true' : 'false'
    }, extra || {});
    return Object.keys(params).map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&');
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function addDays(text, days) {
    if (!text) return '';
    const d = new Date(text + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + Number(days || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function normalizeBase(value) {
    let base = String(value || '').trim().replace(/\/+$/, '');
    if (!base) return '';
    if (!/^https?:\/\//i.test(base) && !base.startsWith('/')) {
      base = (location.protocol === 'https:' ? 'https://' : 'http://') + base;
    }
    try {
      const url = new URL(base);
      if (url.pathname.replace(/\/+$/, '') === '') base += '/api';
    } catch (e) { /* 相对路径 */ }
    return base;
  }
  function getBase() {
    // 服务器地址固定写在 config.js，不在手机端界面展示或修改。
    return normalizeBase((window.MOBILE_CONFIG && window.MOBILE_CONFIG.API_BASE) || '');
  }
  function setLoading(on) {
    M.loadingCount = Math.max(0, M.loadingCount + (on ? 1 : -1));
    $('loading').classList.toggle('hidden', M.loadingCount === 0);
  }
  let toastTimer = null;
  function toast(text, type) {
    const el = $('toast');
    el.textContent = text || '';
    el.className = 'toast show' + (type === 'err' ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast'; }, type === 'err' ? 3200 : 2200);
  }
  async function api(path, opts) {
    opts = opts || {};
    const base = getBase();
    if (!base) throw new Error('请先设置服务器 API 地址');
    const headers = {};
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (M.token) headers.Authorization = 'Bearer ' + M.token;
    let response;
    try {
      response = await fetch(base + path, {
        method: opts.method || 'GET',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        cache: 'no-store'
      });
    } catch (e) {
      throw new Error('无法连接服务器，请检查网络或 API 地址');
    }
    let json = null;
    try { json = await response.json(); } catch (e) { /* ignore */ }
    if (response.status === 401) {
      logout(true);
      throw new Error((json && json.error) || '登录已过期，请重新登录');
    }
    if (!response.ok || !json || json.ok !== true) {
      throw new Error((json && json.error) || ('请求失败（HTTP ' + response.status + '）'));
    }
    return json.data;
  }
  function parseHash() { return (location.hash || '').replace(/^#/, ''); }

  /* ---------------- 手机视口 / 键盘 ---------------- */
  function isEditable(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
  }
  function syncViewport() {
    const vv = window.visualViewport;
    const height = Math.round(vv ? vv.height : window.innerHeight);
    const offset = Math.round(vv ? (vv.offsetTop || 0) : 0);
    document.documentElement.style.setProperty('--app-height', height + 'px');
    document.documentElement.style.setProperty('--vv-offset', offset + 'px');
  }
  function bindViewport() {
    syncViewport();
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewport);
      window.visualViewport.addEventListener('scroll', syncViewport);
    }
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', () => setTimeout(syncViewport, 120));

    document.addEventListener('focusin', (event) => {
      if (!isEditable(event.target)) return;
      document.body.classList.add('keyboard-open');
      syncViewport();
      // 等键盘/视口动画完成后再把输入框拉到可视区域中上部，避免被底栏或键盘盖住。
      setTimeout(syncViewport, 80);
      setTimeout(() => {
        if (!isEditable(event.target) || document.activeElement !== event.target) return;
        try { event.target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); } catch (e) { event.target.scrollIntoView(); }
      }, 320);
    });
    document.addEventListener('focusout', () => {
      setTimeout(() => {
        if (isEditable(document.activeElement)) return;
        document.body.classList.remove('keyboard-open');
        syncViewport();
      }, 140);
    });
  }

  /* ---------------- 登录 ---------------- */
  function savedLoginAccounts() {
    try {
      const list = JSON.parse(localStorage.getItem(LOGIN_ACCOUNTS_KEY) || '[]');
      if (!Array.isArray(list)) return [];
      const seen = {};
      return list.filter((item) => {
        const name = String(item || '').trim();
        if (!name || seen[name.toLowerCase()]) return false;
        seen[name.toLowerCase()] = true;
        return true;
      }).slice(0, 20);
    } catch (e) {
      return [];
    }
  }
  function renderLoginAccounts() {
    const list = savedLoginAccounts();
    const input = $('loginUsername');
    const options = $('loginUsernameOptions');
    if (options) {
      options.innerHTML = list.map((name) => '<option value="' + esc(name) + '"></option>').join('');
    }
    if (!input || input.value.trim()) return;
    let last = localStorage.getItem(LOGIN_LAST_ACCOUNT_KEY) || '';
    if (!list.some((name) => name.toLowerCase() === last.toLowerCase())) last = list[0] || '';
    input.value = last;
  }
  function rememberLoginAccount(username) {
    const name = String(username || '').trim();
    if (!name) return;
    const list = savedLoginAccounts().filter((item) => item.toLowerCase() !== name.toLowerCase());
    list.unshift(name);
    try {
      localStorage.setItem(LOGIN_ACCOUNTS_KEY, JSON.stringify(list.slice(0, 20)));
      localStorage.setItem(LOGIN_LAST_ACCOUNT_KEY, name);
    } catch (e) { /* 本地存储不可用时不影响登录 */ }
    renderLoginAccounts();
  }
  function showLogin(message) {
    $('loginView').classList.remove('hidden');
    $('appView').classList.add('hidden');
    $('loginError').textContent = message || '';
  }
  async function doLogin(event) {
    if (event) event.preventDefault();
    const base = getBase();
    const username = $('loginUsername').value.trim();
    const password = $('loginPassword').value;
    const error = $('loginError');
    error.textContent = '';
    if (!base) { error.textContent = '程序未配置服务器地址，请联系管理员'; return; }
    if (!username || !password) { error.textContent = '请填写账号和密码'; return; }
    const btn = $('loginBtn');
    btn.disabled = true;
    btn.textContent = '登录中…';
    try {
      const response = await fetch(base + '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json || json.ok !== true) throw new Error((json && json.error) || '登录失败');
      M.base = base;
      M.token = json.data.token;
      M.user = json.data.staff;
      localStorage.setItem(TOKEN_KEY, M.token);
      rememberLoginAccount(username);
      $('loginPassword').value = '';
      await enterApp();
    } catch (e) {
      error.textContent = e.message || '登录失败';
    } finally {
      btn.disabled = false;
      btn.textContent = '登 录';
    }
  }
  async function enterApp() {
    $('loginView').classList.add('hidden');
    $('appView').classList.remove('hidden');
    setLoading(true);
    try {
      if (!M.user) M.user = await api('/auth/me');
      M.shop = await api('/shop');
      $('topShopName').textContent = (M.shop && M.shop.name) || '九源祥销售';
      $('topSub').textContent = (M.user.display_name || M.user.username || '') + ' · 手机开单';
      applyMobilePermissions();
      await loadCustomers();
      await refreshOrderNo();
      await loadStats();
      go(parseHash() && parseHash() !== '' ? parseHash() : 'home');
    } catch (e) {
      toast(e.message, 'err');
    } finally {
      setLoading(false);
    }
  }
  function logout(silent) {
    M.token = '';
    M.user = null;
    M.shop = null;
    M.customers = [];
    M.goods = [];
    M.priceMap = {};
    M.customer = null;
    M.cart = [];
    M.editingOrderId = null;
    M.editingOrder = null;
    localStorage.removeItem(TOKEN_KEY);
    if (silent) showLogin('登录已过期，请重新登录');
    else showLogin('');
  }

  /* ---------------- 通用数据 ---------------- */
  async function loadCustomers(force) {
    if (M.customers.length && !force) return M.customers;
    M.customers = await fetchAll('/customers');
    return M.customers;
  }
  async function fetchAll(path) {
    let page = 1, all = [];
    while (page <= 20) {
      const sep = path.indexOf('?') >= 0 ? '&' : '?';
      const data = await api(path + sep + 'page=' + page + '&page_size=500');
      const items = data.items || [];
      all = all.concat(items);
      if (all.length >= Number(data.total || 0) || !items.length) break;
      page += 1;
    }
    return all;
  }
  async function refreshOrderNo() {
    try {
      const data = await api('/orders/next-no');
      M.orderNo = data.order_no || '';
    } catch (e) {
      M.orderNo = localOrderNo();
    }
  }
  function localOrderNo() {
    const d = new Date();
    return String(d.getFullYear()) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') +
      String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + String(d.getSeconds()).padStart(2, '0');
  }
  function displaySpec(row) {
    const spec = String(row.spec || '').trim();
    if (!spec || spec === '无规格' || spec.indexOf('*') >= 0 || spec.indexOf('×') >= 0) return spec === '无规格' ? '' : spec;
    const unitName = String(row.unit || '').trim();
    const baseUnit = row.baseUnit || ((row.units || []).find((u) => u.is_base) || {}).unit || '';
    const slashIndex = spec.indexOf('/');
    if (slashIndex >= 0) {
      const specUnit = spec.slice(slashIndex + 1).trim();
      if (unitName && specUnit === unitName) return spec;
      if (unitName && baseUnit && unitName === baseUnit) return '';
      if (!baseUnit && Number(row.unit_factor) === 1) return '';
      return spec;
    }
    if (baseUnit && spec.toLowerCase().slice(-baseUnit.length) === baseUnit.toLowerCase()) return spec;
    const unit = (row.units || []).find((u) => u.unit === unitName);
    const factor = Number((unit && unit.factor) || 1);
    if (factor > 1 && baseUnit) return spec + '*' + String(factor) + baseUnit;
    return spec;
  }
  function findCustomer(id) {
    return M.customers.find((c) => String(c.id) === String(id));
  }
  function findGoods(id) {
    return M.allGoods.find((g) => Number(g.id) === Number(id)) || M.goods.find((g) => Number(g.id) === Number(id));
  }
  async function loadCustomerPrices() {
    if (!M.customer || !M.customer.id) { M.priceMap = {}; return; }
    try {
      const list = await api('/customers/' + encodeURIComponent(M.customer.id) + '/prices');
      M.priceMap = {};
      list.forEach((it) => { M.priceMap[Number(it.goods_id)] = it; });
    } catch (e) {
      M.priceMap = {};
    }
  }

  /* ---------------- 路由与页面 ---------------- */
  const MOBILE_PAGE_PERMISSIONS = {
    home: ['home'],
    sale: ['sale'],
    orders: ['orderList', 'detail'],
    salesDetail: ['orderList', 'detail'],
    customers: ['customerManage'],
    goods: ['stock'],
    purchases: ['purchase'],
    stats: ['stat'],
    more: []
  };
  function canUse(module) {
    if (!M.user) return true;
    if (M.user.role === 'admin') return true;
    return (M.user.permissions || []).indexOf(module) >= 0;
  }
  function canDo(key) {
    if (!M.user) return true;
    if (M.user.role === 'admin') return true;
    return (M.user.permissions || []).indexOf(key) >= 0;
  }
  function canDoAny(keys) {
    return (keys || []).some(canDo);
  }
  function canView(key) {
    if (!M.user) return false;
    if (M.user.role === 'admin') return true;
    return (M.user.permissions || []).indexOf(key + '.view') >= 0;
  }
  function canShow(key) {
    return canDo(key) || canView(key);
  }
  function canUsePage(page) {
    const required = MOBILE_PAGE_PERMISSIONS[page] || [];
    if (page === 'more') return true;
    if (!required.length) return false;
    return required.some(canUse);
  }
  function firstAllowedPage() {
    return ['home', 'sale', 'orders', 'customers', 'goods', 'purchases', 'stats'].find(canUsePage) || 'more';
  }
  function applyMobilePermissions() {
    document.querySelectorAll('.tab-item').forEach((el) => {
      const page = el.dataset.page;
      if (page === 'more') return;
      el.classList.toggle('hidden', !canUsePage(page));
    });
  }
  function go(page) {
    if (!canUsePage(page)) {
      const fallback = firstAllowedPage();
      if (page !== fallback) toast('当前账号没有该模块权限', 'err');
      page = fallback;
    }
    closeSheet();
    M.page = page;
    document.querySelectorAll('.tab-item').forEach((el) => el.classList.toggle('is-active', el.dataset.page === page));
    location.hash = page;
    const content = $('pageContent');
    content.innerHTML = '';
    document.body.classList.toggle('page-sale', page === 'sale');
    content.scrollTop = 0;
    if (isEditable(document.activeElement)) document.activeElement.blur();
    document.body.classList.remove('keyboard-open');
    if (page === 'home') renderHome(content);
    else if (page === 'sale') renderSale(content);
    else if (page === 'orders') renderOrders(content);
    else if (page === 'salesDetail') renderSalesDetail(content);
    else if (page === 'customers') renderCustomers(content);
    else if (page === 'goods') renderGoods(content);
    else if (page === 'purchases') renderPurchases(content);
    else if (page === 'stats') renderStats(content);
    else if (page === 'more') renderMore(content);
    else renderHome(content);
  }
  function pageHead(title, sub, extra) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1><p>' + esc(sub || '') + '</p></div>' +
      (extra || '') + '</div>';
  }

  /* ---------------- 首页 ---------------- */
  async function loadStats() {
    try { M.stats = await api('/stats/summary'); } catch (e) { M.stats = null; }
    return M.stats;
  }
  async function renderHome(content) {
    const s = (await loadStats()) || M.stats;
    const todayData = (s && s.today) || {};
    const monthData = (s && s.month) || {};
    const recent = (s && s.recent_orders) || [];
    const quick = (page, label, svg) => canUsePage(page)
      ? '<button class="quick-item" onclick="Mobile.go(\'' + page + '\')"><div class="quick-icon">' + svg + '</div><span>' + label + '</span></button>'
      : '';
    content.innerHTML =
      '<div class="hero">' +
        '<div class="hero-top"><div><div class="hero-label">今日销售额</div>' +
          '<div class="hero-amount"><small>￥</small>' + money(todayData.amount) + '</div></div>' +
          '<div class="hero-badge">' + (M.shop && M.shop.name ? esc(M.shop.name) : '九源祥销售') + '</div></div>' +
        '<div class="hero-meta">' +
          '<div class="hero-meta-item">今日单量<b>' + num(todayData.order_count) + '</b></div>' +
          '<div class="hero-meta-item">本月金额<b>￥' + money(monthData.amount) + '</b></div>' +
          '<div class="hero-meta-item">本月单量<b>' + num(monthData.order_count) + '</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="quick-grid">' +
        quick('sale', '开单', '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>') +
        quick('orders', '订单', '<svg viewBox="0 0 24 24"><path d="M6 3h12a1 1 0 0 1 1 1v17l-3-2-3 2-3-2-3 2V4a1 1 0 0 1 1-1Z"/><path d="M9 8h6M9 12h6"/></svg>') +
        quick('customers', '客户', '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg>') +
        quick('goods', '商品', '<svg viewBox="0 0 24 24"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M12 21v-9"/></svg>') +
      '</div>' +
      '<div class="section-title"><h2>经营概览</h2>' + (canUsePage('stats') ? '<span class="link" onclick="Mobile.go(\'stats\')">统计</span>' : '') + '</div>' +
      '<div class="stat-cards">' +
        '<div class="stat-card"><div class="stat-label">客户总数</div><div class="stat-value">' + num(s && s.customer_count) + ' <small>位</small></div></div>' +
        '<div class="stat-card"><div class="stat-label">在售商品</div><div class="stat-value">' + num(s && s.goods_count) + ' <small>种</small></div></div>' +
      '</div>' +
      '<div class="section-title"><h2>最近订单</h2>' + (canUsePage('orders') ? '<span class="link" onclick="Mobile.go(\'orders\')">全部</span>' : '') + '</div>' +
      '<div class="recent-list">' +
        (recent.length ? recent.map((o) => (
          '<button class="recent-row" onclick="Mobile.openOrderDetail(' + o.id + ')">' +
            '<div class="recent-main"><div class="recent-title">' + esc(o.customer_name || '散客') + '</div>' +
              '<div class="recent-sub">' + esc(o.order_no) + ' · ' + esc(o.bill_date) + '</div></div>' +
            '<div class="recent-amount">￥' + money(o.total_amount) + '</div>' +
          '</button>'
        )).join('') : '<div class="empty"><span class="empty-icon">🧾</span>还没有订单，去开第一单吧</div>') +
      '</div>';
  }

  /* ---------------- 销售开单 ---------------- */
  function newSaleDate() { return today(); }
  function renderSale(content) {
    if (M.editingOrderId) return renderSaleEdit(content);
    if (!M.saleDate) M.saleDate = newSaleDate();
    const customerName = M.customer ? M.customer.name : '散客';
    const customerMeta = M.customer
      ? (M.customer.customer_no ? '#' + M.customer.customer_no : (M.customer.tel || '已绑定客户'))
      : '点击选择客户，默认散客';
    content.innerHTML =
      '<div class="sale-head">' +
        '<div><div class="sale-kicker">SALE ORDER</div><h1>手机开单</h1></div>' +
        '<div class="sale-head-side"><span class="pill pill-blue">新增</span>' +
          '<div class="order-no">' + esc(M.orderNo || '') + '</div></div>' +
      '</div>' +
      '<div class="sale-meta-card">' +
        '<button class="customer-line" type="button" onclick="Mobile.openCustomerPicker()">' +
          '<span class="customer-avatar">' + esc(String(customerName || '散').slice(0, 1)) + '</span>' +
          '<span class="customer-copy"><b>' + esc(customerName) + '</b><i>' + esc(customerMeta) + '</i></span>' +
          '<span class="chev">›</span>' +
        '</button>' +
        '<div class="meta-divider"></div>' +
        '<div class="meta-row">' +
          '<div class="date-line"><span class="meta-label">销售日期</span>' +
            '<input class="inline-date" type="date" id="saleDate" value="' + esc(M.saleDate) + '"></div>' +
          '<label class="return-line"><span class="meta-label">退货</span>' +
            '<input type="checkbox" id="saleReturn"' + (M.saleReturn ? ' checked' : '') + '>' +
            '<span class="switch-track"><i></i></span></label>' +
        '</div>' +
      '</div>' +
      '<div class="search-box sale-search-box">' +
        '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input id="saleSearch" placeholder="品名 / 编码 / 规格，选中即添加" autocomplete="off" enterkeyhint="search">' +
        '<button class="search-mic" type="button" onclick="Mobile.openVoiceSheet()" aria-label="语音开单">' +
          '<svg viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>' +
        '</button>' +
        '<button class="search-add" type="button" onclick="Mobile.runSaleSearch()">搜索</button>' +
      '</div>' +
      '<div id="saleSearchResults"></div>' +
      (M.cart.length ? '<div class="cart-tip">点一行展开，改数量 / 单价 / 效期</div>' : '') +
      '<div id="cartWrap">' + renderCart() + '</div>' +
      '<div class="bill-note-card"><label class="meta-label">单据备注</label>' +
        '<textarea id="saleRemark" rows="2" placeholder="选填，例如：送货时间、赊账说明">' + esc(M.saleRemark) + '</textarea></div>' +
      '<div class="sale-dock">' +
        '<div class="dock-total"><span>合计 <em id="dockCount">' + M.cart.length + ' 项</em></span>' +
          '<b><small>￥</small><span id="dockTotal">' + money(cartTotal()) + '</span></b></div>' +
        '<div class="dock-actions">' +
          '<button class="btn btn-ghost" type="button" onclick="Mobile.clearSale()">清空</button>' +
          (canShow('sale.save') ? '<button class="btn btn-primary" id="saveSaleBtn" type="button" onclick="Mobile.saveSale()"' + (canDo('sale.save') ? '' : ' disabled') + '>保存单据</button>' : '') +
        '</div>' +
      '</div>';
    bindSaleSearch();
    $('saleDate').addEventListener('change', (e) => { M.saleDate = e.target.value || today(); });
    $('saleReturn').addEventListener('change', (e) => { M.saleReturn = e.target.checked; });
    $('saleRemark').addEventListener('input', (e) => { M.saleRemark = e.target.value; });
    updateDock();
  }
  function focusSaleSearch() {
    const input = $('saleSearch');
    if (!input) return;
    try { input.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
    input.focus();
  }
  function runSaleSearch() {
    const input = $('saleSearch');
    if (!input) return;
    const kw = input.value.trim();
    if (!kw) return focusSaleSearch();
    searchGoods(kw);
  }
  function bindSaleSearch() {
    const input = $('saleSearch');
    if (!input) return;
    input.addEventListener('input', () => {
      const kw = input.value.trim();
      clearTimeout(M.searchTimer);
      const box = $('saleSearchResults');
      if (!kw) { box.innerHTML = ''; return; }
      M.searchTimer = setTimeout(() => searchGoods(kw), 280);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const kw = input.value.trim(); if (kw) searchGoods(kw); }
    });
  }
  async function searchGoods(kw) {
    const box = $('saleSearchResults');
    if (!box) return;
    box.innerHTML = '<div class="search-results"><div class="loading-inline">搜索中…</div></div>';
    try {
      const data = await api('/goods/names?kw=' + encodeURIComponent(kw) + '&limit=20');
      const items = data.items || [];
      box.innerHTML = '<div class="search-results">' +
        (items.length ? items.map((g) => (
          '<button class="search-result-row" onclick="Mobile.pickGoodsName(\'' + escapeAttr(g.name) + '\')">' +
            '<div class="sr-main"><div class="sr-name">' + esc(g.name) + '</div>' +
              '<div class="sr-sub">' + num(g.spec_count) + ' 个规格 · ' + esc(g.sample_code || '') + '</div></div>' +
            '<span class="sr-add">＋</span>' +
          '</button>'
        )).join('') : '<div class="loading-inline">没有匹配的商品，换个关键词试试</div>') +
        '</div>';
    } catch (e) {
      box.innerHTML = '<div class="search-results"><div class="loading-inline">' + esc(e.message) + '</div></div>';
    }
  }
  async function pickGoodsName(name) {
    const box = $('saleSearchResults');
    if (box) box.innerHTML = '<div class="search-results"><div class="loading-inline">读取规格…</div></div>';
    try {
      const data = await api('/goods/specs?name=' + encodeURIComponent(name) + (M.customer ? '&customer_id=' + encodeURIComponent(M.customer.id) : ''));
      const items = data.items || [];
      if (!items.length) { toast('该商品没有可用规格', 'err'); return; }
      if (items.length === 1) { addGoodsToCart(items[0]); return; }
      openSheet('选择规格', '<div class="sheet-sub">' + esc(name) + ' 有 ' + items.length + ' 个规格</div><div class="sheet-list">' +
        items.map((it, i) => (
          '<button class="sheet-item" onclick="Mobile.chooseSpec(' + i + ')">' +
            '<div class="main"><div class="title">' + esc(it.spec || '无规格') + '</div>' +
              '<div class="sub">' + esc(it.code) + ' · 默认 ' + esc(it.default_sale_unit || it.base_unit || '') + '</div></div>' +
            '<div class="side"><b>￥' + money(priceForGoods(it, it.default_sale_unit || it.base_unit)) + '</b><span>/' + esc(it.default_sale_unit || it.base_unit || '') + '</span></div>' +
          '</button>'
        )).join('') + '</div>');
      window.__specChoices = items;
    } catch (e) { toast(e.message, 'err'); }
  }
  function chooseSpec(index) {
    const items = window.__specChoices || [];
    const item = items[index];
    if (!item) return;
    closeSheet();
    addGoodsToCart(item);
  }
  function priceForGoods(item, unitName) {
    const entry = M.priceMap[Number(item.goods_id || item.id)];
    if (entry) {
      const up = entry.unit_prices && entry.unit_prices[unitName];
      if (up && up.price !== null && up.price !== undefined && Number(up.price) > 0) return Number(up.price);
      if (unitName === (item.base_unit || '') && entry.price !== null && entry.price !== undefined && Number(entry.price) > 0) return Number(entry.price);
      if (entry.price !== null && entry.price !== undefined && Number(entry.price) > 0) {
        const u = (item.units || []).find((x) => x.unit === unitName);
        return round4(Number(entry.price) * Number((u && u.factor) || 1));
      }
    }
    const u = (item.units || []).find((x) => x.unit === unitName);
    if (u && u.price !== null && u.price !== undefined && Number(u.price) > 0) return Number(u.price);
    const base = (item.units || []).find((x) => x.is_base);
    const basePrice = base && base.price !== null && base.price !== undefined ? Number(base.price) : Number(item.default_price);
    if (!(basePrice > 0)) return '';
    return round4(basePrice * Number((u && u.factor) || 1));
  }
  function addGoodsToCart(item) {
    const units = item.units || [];
    const unit = item.default_sale_unit || item.base_unit || item.unit || (units[0] && units[0].unit) || '件';
    const factor = Number((units.find((u) => u.unit === unit) || {}).factor || 1);
    const existing = M.cart.find((r) => Number(r.goods_id) === Number(item.goods_id || item.id) && r.unit === unit);
    let row = existing;
    if (existing) {
      existing.qty = round4(Number(existing.qty) + 1);
      existing.amount = round4(existing.qty * Number(existing.price));
    } else {
      row = {
        goods_id: Number(item.goods_id || item.id),
        code: item.code || '',
        name: item.name || '',
        spec: item.spec || '',
        baseUnit: item.base_unit || item.unit || '',
        units: clone(units),
        unit,
        factor,
        qty: 1,
        price: priceForGoods(item, unit),
        amount: round4(priceForGoods(item, unit)),
        shelfLifeDays: Number(item.shelf_life_days || 0),
        makeDate: '',
        expDate: '',
        expireManual: false,
        open: true
      };
      M.cart.forEach((r) => { if (r !== row) r.open = false; });
      M.cart.push(row);
      loadDateMemoForRow(row);
    }
    if ($('saleSearch')) $('saleSearch').value = '';
    if ($('saleSearchResults')) $('saleSearchResults').innerHTML = '';
    updateCart();
    const idx = M.cart.indexOf(row);
    if (idx >= 0) scrollToCartRow(idx, isPriceBlank(row.price));
    toast('已添加 ' + (item.name || '') + ' · ' + unit, 'ok');
  }
  // 添加/新建商品后把对应卡片滚到可视区；单价为空时直接把焦点放到单价框，省掉手动下滑
  function scrollToCartRow(index, focusPrice) {
    const card = document.querySelector('.cart-card[data-index="' + index + '"]');
    if (!card) return;
    const run = () => {
      try { card.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); } catch (e) { card.scrollIntoView(); }
      if (focusPrice) {
        setTimeout(() => {
          const input = card.querySelector('.price-input');
          if (!input || document.activeElement === input) return;
          try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
        }, 300);
      }
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else run();
  }
  // 开单行内换规格：列出同品名的其它规格，选中即替换当前行（保留数量）
  async function openRowSpecPicker(index) {
    const row = M.cart[index];
    if (!row) return;
    openSheet('选择规格', '<div class="sheet-sub">' + esc(row.name) + ' · 读取规格…</div>');
    try {
      const data = await api('/goods/specs?name=' + encodeURIComponent(row.name) + (M.customer ? '&customer_id=' + encodeURIComponent(M.customer.id) : ''));
      const items = data.items || [];
      if (!items.length) { closeSheet(); return toast('该商品没有可用规格', 'err'); }
      window.__rowSpecs = { index: index, items: items };
      openSheet('选择规格', '<div class="sheet-sub">' + esc(row.name) + ' 共 ' + items.length + ' 个规格</div><div class="sheet-list">' +
        items.map((it, i) => (
          '<button class="sheet-item' + (Number(it.goods_id || it.id) === Number(row.goods_id) ? ' is-current' : '') + '" onclick="Mobile.changeRowSpec(' + index + ',' + i + ')">' +
            '<div class="main"><div class="title">' + esc(it.spec || '无规格') + '</div>' +
              '<div class="sub">' + esc(it.code) + ' · ' + esc(it.default_sale_unit || it.base_unit || '') + '</div></div>' +
            '<div class="side"><b>￥' + money(priceForGoods(it, it.default_sale_unit || it.base_unit || '件')) + '</b></div>' +
          '</button>'
        )).join('') + '</div>');
    } catch (e) { closeSheet(); toast(e.message, 'err'); }
  }
  function changeRowSpec(index, specIndex) {
    const pack = window.__rowSpecs || {};
    const item = (pack.items || [])[specIndex];
    const row = M.cart[index];
    closeSheet();
    if (!item || !row) return;
    const units = item.units || [];
    const unit = item.default_sale_unit || item.base_unit || row.unit || (units[0] && units[0].unit) || '件';
    row.goods_id = Number(item.goods_id || item.id);
    row.code = item.code || '';
    row.name = item.name || row.name;
    row.spec = item.spec || '';
    row.baseUnit = item.base_unit || '';
    row.units = clone(units);
    row.unit = unit;
    row.factor = Number((units.find((u) => u.unit === unit) || {}).factor || 1);
    row.shelfLifeDays = Number(item.shelf_life_days || 0);
    row.price = priceForGoods(item, unit);
    row.amount = round4(num(row.qty) * num(row.price));
    row.makeDate = '';
    row.expDate = '';
    row.expireManual = false;
    row.expOpen = false;
    row.open = true;
    updateCart();
    scrollToCartRow(index, isPriceBlank(row.price));
    loadDateMemoForRow(row);
    toast('已换成 ' + (item.spec || item.code || '新规格'), 'ok');
  }
  async function loadDateMemoForRow(row) {
    if (!row || !row.goods_id) return;
    try {
      const m = await api('/goods/' + row.goods_id + '/date-memo');
      if (!m) return;
      if (!row.makeDate && m.produce_date) row.makeDate = m.produce_date;
      if (!row.expDate) {
        row.expDate = m.expire_date || (row.makeDate && row.shelfLifeDays > 0 ? addDays(row.makeDate, row.shelfLifeDays) : '');
      }
      if (row.makeDate || row.expDate) updateCart();
    } catch (e) { /* 效期记忆失败不影响开单 */ }
  }
  function renderCart() {
    if (!M.cart.length) {
      return '<div class="cart-empty"><div class="cart-empty-icon"><svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.5L19 8H6"/><circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg></div>' +
        '<div class="txt">还没有添加商品<br><span>在上方搜索品名、编码或规格</span></div></div>';
    }
    return '<div class="cart-list cart-list--sale">' + M.cart.map((r, i) => {
      const hasExp = Number(r.shelfLifeDays) > 0 || r.makeDate || r.expDate;
      const expSummary = (r.makeDate ? '产 ' + r.makeDate : '') + (r.expDate ? (r.makeDate ? ' · ' : '') + '至 ' + r.expDate : '');
      const specText = [displaySpec(r), r.code].filter(Boolean).join(' · ');
      const blankPrice = isPriceBlank(r.price);
      const open = !!r.open;
      return '<div class="cart-card' + (open ? ' is-open' : '') + (r.expOpen ? ' is-exp-open' : '') + (blankPrice ? ' is-no-price' : '') + '" data-index="' + i + '">' +
        '<div class="cart-head">' +
          '<button class="cart-line" type="button" onclick="Mobile.toggleCartRow(' + i + ')">' +
            '<span class="cart-name">' + esc(r.name) + '</span>' +
            (hasExp ? '<i class="exp-dot" title="' + esc(expSummary) + '"></i>' : '') +
            '<span class="cart-qty-badge">' + esc(r.qty) + esc(r.unit) + '</span>' +
            '<span class="cart-price-badge' + (blankPrice ? ' is-empty' : '') + '">' + (blankPrice ? '未填单价' : '￥' + money(r.price)) + '</span>' +
            '<span class="cart-amount">￥' + money(r.amount) + '</span>' +
            '<span class="cart-caret">›</span>' +
          '</button>' +
          '<button class="cart-del" type="button" aria-label="删除" onclick="Mobile.removeCart(' + i + ')">×</button>' +
        '</div>' +
        (open ? '<button class="cart-sub" type="button" onclick="Mobile.openRowSpecPicker(' + i + ')">' +
          '<span class="sub-label">规格</span>' +
          '<b>' + esc(displaySpec(r) || '无规格') + '</b>' +
          '<span class="sub-code">' + esc(r.code) + '</span>' +
          '<i>更换</i></button>' : '') +
        (open ? '<div class="cart-exp-line' + (hasExp ? '' : ' is-empty') + '">' +
          '<span class="exp-k">效期</span>' +
          (r.makeDate ? '<span>生产 ' + esc(r.makeDate) + '</span>' : '') +
          (r.expDate ? '<span>到期 ' + esc(r.expDate) + '</span>' : '') +
          (!r.makeDate && !r.expDate ? '<span class="exp-none">未设置，点下方「效期」按钮填写</span>' : '') +
          (Number(r.shelfLifeDays) > 0 ? '<i>保质 ' + Number(r.shelfLifeDays) + ' 天</i>' : '') +
        '</div>' : '') +
        '<div class="cart-controls">' +
          unitSelect(r, i) +
          '<div class="qty-box">' +
            '<button class="qty-btn" type="button" onclick="Mobile.stepQty(' + i + ',-1)">−</button>' +
            '<input class="qty-input" type="number" inputmode="decimal" step="0.01" value="' + esc(r.qty) + '" oninput="Mobile.setQty(' + i + ',this.value,true)" onchange="Mobile.commitQty(' + i + ',this.value)">' +
            '<button class="qty-btn" type="button" onclick="Mobile.stepQty(' + i + ',1)">＋</button>' +
          '</div>' +
          '<label class="price-wrap' + (blankPrice ? ' is-empty' : '') + '"><i>￥</i>' +
            '<input class="price-input' + (blankPrice ? ' is-empty' : '') + '" type="number" inputmode="decimal" step="0.01" value="' + esc(r.price) + '" placeholder="必填" oninput="Mobile.setPrice(' + i + ',this.value,true)" onchange="Mobile.commitPrice(' + i + ',this.value)"></label>' +
          '<button class="cart-exp-chip' + (hasExp ? ' is-set' : '') + (r.expOpen ? ' is-open' : '') + '" type="button" onclick="Mobile.toggleCartExp(' + i + ')" title="' + esc(expSummary || '设置效期') + '">效期</button>' +
          '<span class="cart-calc" hidden>' + esc(r.qty) + ' ' + esc(r.unit) + ' × ' + (blankPrice ? '未填单价' : '￥' + money(r.price)) + '</span>' +
        '</div>' +
        (r.expOpen ? '<div class="cart-exp">' +
          '<label class="exp-field"><span>生产日期</span><input type="date" value="' + esc(r.makeDate || '') + '" onchange="Mobile.setMakeDate(' + i + ',this.value)"></label>' +
          '<label class="exp-field"><span>保质期至</span><input type="date" value="' + esc(r.expDate || '') + '" onchange="Mobile.setExpDate(' + i + ',this.value)"></label>' +
        '</div>' : '') +
      '</div>';
    }).join('') + '</div>';
  }
  // 折叠行点击：展开/收起该行编辑区
  function toggleCartRow(index) {
    const row = M.cart[index];
    if (!row) return;
    row.open = !row.open;
    updateCart();
    if (row.open) scrollToCartRow(index, false);
  }
  function unitSelect(row, index) {
    const units = row.units || [];
    if (!units.length) {
      return '<input class="unit-select" value="' + esc(row.unit || '未配置') + '" disabled title="该商品未配置单位，请先在商品资料中补充">';
    }
    return '<select class="unit-select" onchange="Mobile.setUnit(' + index + ',this.value)">' +
      units.map((u) => '<option value="' + esc(u.unit) + '"' + (u.unit === row.unit ? ' selected' : '') + '>' + esc(u.unit) + '</option>').join('') +
      '</select>';
  }
  function cartTotal() { return M.cart.reduce((sum, r) => sum + num(r.amount), 0); }
  function updateCart() {
    const wrap = $('cartWrap');
    if (wrap) wrap.innerHTML = renderCart();
    updateDock();
  }
  function updateDock() {
    const total = $('dockTotal');
    const count = $('dockCount');
    if (total) total.textContent = money(cartTotal());
    if (count) count.textContent = M.cart.length + ' 项';
    const btn = $('saveSaleBtn');
    if (btn && !btn.disabled) btn.textContent = M.editingOrderId ? '保存修改' : '保存单据';
  }
  function setQty(index, value, live) {
    const row = M.cart[index];
    if (!row) return;
    row.qty = Math.max(0, round4(value));
    row.amount = round4(row.qty * num(row.price));
    if (live) updateRowNumbers(index);
    else updateCart();
  }
  function commitQty(index, value) {
    const row = M.cart[index];
    if (!row) return;
    row.qty = Math.max(0, round4(value));
    row.amount = round4(row.qty * num(row.price));
    const card = document.querySelector('.cart-card[data-index="' + index + '"]');
    const input = card && card.querySelector('.qty-input');
    if (input) input.value = row.qty;
    updateRowNumbers(index);
  }
  function stepQty(index, delta) {
    const row = M.cart[index];
    if (!row) return;
    row.qty = Math.max(0, round4(num(row.qty) + delta));
    row.amount = round4(row.qty * num(row.price));
    updateRowNumbers(index);
  }
  function setPrice(index, value, live) {
    const row = M.cart[index];
    if (!row) return;
    row.price = isPriceBlank(value) ? '' : Math.max(0, round4(value));
    row.amount = round4(num(row.qty) * num(row.price));
    if (live) updateRowNumbers(index);
    else updateCart();
  }
  function commitPrice(index, value) {
    const row = M.cart[index];
    if (!row) return;
    row.price = isPriceBlank(value) ? '' : Math.max(0, round4(value));
    row.amount = round4(num(row.qty) * num(row.price));
    const card = document.querySelector('.cart-card[data-index="' + index + '"]');
    const input = card && card.querySelector('.price-input');
    if (input) input.value = row.price;
    updateRowNumbers(index);
  }
  function updateRowNumbers(index) {
    const row = M.cart[index];
    if (!row) return;
    const card = document.querySelector('.cart-card[data-index="' + index + '"]');
    if (card) {
      const calc = card.querySelector('.cart-calc');
      const amount = card.querySelector('.cart-amount');
      const qtyInput = card.querySelector('.qty-input');
      const priceInput = card.querySelector('.price-input');
      const qtyBadge = card.querySelector('.cart-qty-badge');
      const priceBadge = card.querySelector('.cart-price-badge');
      if (calc) calc.textContent = row.qty + ' ' + row.unit + ' × ' + (isPriceBlank(row.price) ? '未填单价' : '￥' + money(row.price));
      if (amount) amount.textContent = '￥' + money(row.amount);
      if (qtyBadge) qtyBadge.textContent = row.qty + row.unit;
      if (priceBadge) {
        priceBadge.textContent = isPriceBlank(row.price) ? '未填单价' : '￥' + money(row.price);
        priceBadge.classList.toggle('is-empty', isPriceBlank(row.price));
      }
      card.classList.toggle('is-no-price', isPriceBlank(row.price));
      if (qtyInput && document.activeElement !== qtyInput) qtyInput.value = row.qty;
      if (priceInput && document.activeElement !== priceInput) priceInput.value = row.price;
    }
    updateDock();
  }
  function toggleCartExp(index) {
    const row = M.cart[index];
    if (!row) return;
    row.expOpen = !row.expOpen;
    updateCart();
  }
  function setMakeDate(index, value) {
    const row = M.cart[index];
    if (!row) return;
    row.makeDate = value || '';
    if (!row.expireManual) row.expDate = value && Number(row.shelfLifeDays) > 0 ? addDays(value, Number(row.shelfLifeDays)) : '';
    updateCart();
  }
  function setExpDate(index, value) {
    const row = M.cart[index];
    if (!row) return;
    row.expDate = value || '';
    row.expireManual = !!value;
    updateCart();
  }
  function setUnit(index, unit) {
    const row = M.cart[index];
    if (!row) return;
    if (!String(unit || '').trim()) return;
    row.unit = unit;
    const u = (row.units || []).find((x) => x.unit === unit);
    row.factor = Number((u && u.factor) || 1);
    row.price = priceForGoods({
      goods_id: row.goods_id,
      code: row.code,
      name: row.name,
      spec: row.spec,
      base_unit: row.baseUnit,
      units: row.units,
      default_sale_unit: row.unit
    }, unit);
    row.amount = round4(num(row.qty) * num(row.price));
    updateCart();
  }
  function removeCart(index) {
    M.cart.splice(index, 1);
    updateCart();
  }

  /* ---------------- 语音开单 ----------------
     录音 → 服务器 sherpa-onnx 离线识别（失败退回浏览器 Web Speech）
     → 文本交后端 /voice/parse 解析 → 这里只做“确认卡”，绝不自动保存。 */
  const VOICE_STATUS_TEXT = {
    ok: '已匹配',
    spec: '规格待选',
    ambiguous: '品名待选',
    candidate: '候选',
    unit: '单位待确认',
    unmatched: '未识别'
  };
  function voiceState() {
    if (!M.voice) M.voice = { text: '', items: [], busy: false, picked: {} };
    return M.voice;
  }
  function openVoiceSheet() {
    const v = voiceState();
    v.items = [];
    v.picked = {};
    v.swap = {};
    v.custSwitch = null;
    // 打开面板先清掉上一次解析的客户，别把上一句的客户“残留”在界面上
    v.voiceCust = null;
    v.custSource = null;
    v.custUnmatched = '';
    openSheet('语音开单', voiceSheetHtml());
  }
  function voiceSheetHtml() {
    const v = voiceState();
    return '' +
      '<div class="voice-wrap">' +
        '<div class="voice-cust" id="voiceCustLine">' + voiceCustHtml() + '</div>' +
        '<textarea id="voiceText" class="voice-text" rows="3" ' +
          'placeholder="先说客户再说商品，例如：杜芳，小米一袋 黄豆50斤">' + esc(v.text) + '</textarea>' +
        '<div class="voice-actions">' +
          '<button class="btn btn-primary" type="button" onclick="Mobile.voiceParse()">识别并生成</button>' +
        '</div>' +
        '<div class="voice-hint" id="voiceHint">先说“客户 + 名字”，接着说商品；规格不确定会让你选</div>' +
        '<div class="voice-build">识别引擎 20261225h</div>' +
        '<div id="voiceResult">' + voiceResultHtml() + '</div>' +
      '</div>';
  }
  function voiceCustHtml() {
    const v = voiceState();
    const cust = M.customer
      ? esc(M.customer.name) + (M.customer.customer_no ? ' <i>#' + esc(M.customer.customer_no) + '</i>' : '')
      : '散客';
    let tail = '';
    if (v.custUnmatched) {
      tail = '<span class="voice-cust-tip is-warn">“' + esc(v.custUnmatched) + '”不在客户档案，按散客开</span>';
    } else if (v.voiceCust && (!M.customer || String(M.customer.id || '') !== String(v.voiceCust.id || ''))) {
      tail = '<button class="voice-cust-use" type="button" onclick="Mobile.voiceUseCust()">' +
        '用语音里的：' + esc(v.voiceCust.name) + '</button>';
    } else if (v.custSource === 'selected') {
      tail = '<span class="voice-cust-tip">（这句没说客户，沿用这张单的客户）</span>';
    } else if (v.custSource === 'text') {
      tail = '<span class="voice-cust-tip">（按你话里的客户名切换）</span>';
    } else if (M.customer) {
      tail = '<span class="voice-cust-tip">（说别的客户名会自动切换）</span>';
    } else {
      tail = '<span class="voice-cust-tip">（文字里点客户名也能认）</span>';
    }
    return '开单客户：<b>' + cust + '</b>' + tail;
  }
  function voiceUseCust() {
    const v = voiceState();
    if (!v.voiceCust) return;
    M.customer = { id: v.voiceCust.id, customer_no: v.voiceCust.customer_no, name: v.voiceCust.name,
                   addr: v.voiceCust.addr, tel: v.voiceCust.tel };
    refreshVoiceCust();
    refreshSaleCustomer();
  }
  function refreshVoiceCust() {
    const line = $('voiceCustLine');
    if (line) line.innerHTML = voiceCustHtml();
  }
  // 话里认到客户后，开单页顶部那块客户也要立刻跟着变，不能还写着“散客”
  function refreshSaleCustomer() {
    if (M.page !== 'sale' || M.editingOrderId) return;
    const content = $('pageContent');
    if (content) renderSale(content);
  }
  function voiceResultHtml() {
    const v = voiceState();
    if (!v.items.length) return '';
    const rows = v.items.map((it, i) => voiceItemHtml(it, i)).join('');
    const total = v.items.reduce((s, it) => {
      if (it.status === 'candidate' || it.status === 'unmatched') return s;
      return s + num(it.qty) * num(it.price);
    }, 0);
    return '<div class="voice-list">' + rows + '</div>' +      '<div class="voice-total">合计 <b>￥' + money(total) + '</b></div>' +
      '<button class="btn btn-primary voice-confirm" type="button" onclick="Mobile.voiceConfirm()">加入单据</button>' +
      '<button class="btn btn-ghost voice-cancel" type="button" onclick="Mobile.closeSheet()">取消</button>';
  }
  function voiceItemHtml(it, i) {
    const v = voiceState();
    if (it.status === 'unmatched') {
      return '<div class="voice-item is-bad">' +
        '<div class="voice-item-main"><div class="voice-item-name">“' + esc(it.raw || '') + '”没认出来</div>' +
        '<div class="voice-item-sub">换个说法，或先在商品资料里补这个名字</div></div></div>';
    }
    if (it.status === 'spec' || it.status === 'ambiguous' || it.status === 'candidate') {
      const picked = v.picked[i];
      if (picked) {
        return voiceItemHtml(Object.assign({}, picked, { status: 'ok', need_confirm: false }), i);
      }
      return '<div class="voice-item is-warn">' +
        '<div class="voice-item-main"><div class="voice-item-name">“' + esc(it.raw || '') + '”要选规格</div>' +
        '<div class="voice-item-sub">数量 ' + num(it.qty) + ' ' + esc(it.unit || '') + '</div></div>' +
        '<div class="voice-choice">' + v.items.filter((x, j) => {
          const group = ['spec', 'ambiguous', 'candidate'];
          return group.includes(x.status) && String(x.raw || '') === String(it.raw || '');
        }).map((x) => {
          const idx = v.items.indexOf(x);
          return '<button class="voice-choice-btn" type="button" onclick="Mobile.voicePick(' + idx + ')">' +
            '<span>' + esc(x.name) + (x.spec ? ' · ' + esc(x.spec) : '') + '</span>' +
            '<b>' + (isPriceBlank(x.price) ? '待填单价' : '￥' + money(x.price)) + '</b></button>';
        }).join('') + '</div></div>';
    }
    const unitOpts = (it.units || []).map((u) => (
      '<option value="' + escapeAttr(u.unit) + '"' + (u.unit === it.unit ? ' selected' : '') + '>' + esc(u.unit) + '</option>'
    )).join('');
    const qtyAttr = 'onchange="Mobile.voiceSet(' + i + ',\'qty\',this.value)"';
    const unitAttr = 'onchange="Mobile.voiceSet(' + i + ',\'unit\',this.value)"';
    const priceAttr = 'onchange="Mobile.voiceSet(' + i + ',\'price\',this.value)"';
    // 第 3 层：把我“理解成了什么”摆出来，点“换一个”可以重新挑
    const a = it.attrs || {};
    const chips = [a.brand, a.category, a.flavor]
      .filter(Boolean)
      .map((t) => '<span class="voice-attr">' + esc(t) + '</span>').join('');
    const swap = v.swap && v.swap[i];
    const swapHtml = swap && swap.length
      ? '<div class="voice-choice">' + swap.map((x, k) =>
          '<button class="voice-choice-btn" type="button" onclick="Mobile.voiceSwapPick(' + i + ',' + k + ')">' +
          '<span>' + esc(x.name) + (x.spec ? ' · ' + esc(x.spec) : '') + '</span>' +
          '<b>' + (isPriceBlank(x.price) ? '待填单价' : '￥' + money(x.price)) + '</b></button>').join('') +
          '<button class="voice-choice-btn" type="button" onclick="Mobile.voiceSwapClose(' + i + ')">' +
          '<span>都不是，收起</span></button></div>'
      : '';
    return '<div class="voice-item">' +
      '<div class="voice-item-main">' +
        '<div class="voice-item-name">' + esc(it.name) + (it.spec ? ' <i class="voice-spec">' + esc(it.spec) + '</i>' : '') +
          '<button class="voice-swap" type="button" onclick="Mobile.voiceSwap(' + i + ')">换一个</button></div>' +
        '<div class="voice-item-sub">' + esc(it.raw || '') + (it.note ? ' · ' + esc(it.note) : '') + '</div>' +
        (chips ? '<div class="voice-attrs">' + chips + '</div>' : '') +
        swapHtml +
      '</div>' +
      '<div class="voice-item-edit">' +
        '<input class="voice-qty" type="number" inputmode="decimal" step="0.0001" value="' + num(it.qty) + '" ' + qtyAttr + '>' +
        '<select class="voice-unit" ' + unitAttr + '>' + (unitOpts || '<option>' + esc(it.unit || '') + '</option>') + '</select>' +
        '<input class="voice-price" type="number" inputmode="decimal" step="0.01" value="' + (isPriceBlank(it.price) ? '' : it.price) + '" ' + priceAttr + '>' +
        '<span class="voice-amount">' + (isPriceBlank(it.price) ? '待填单价' : '￥' + money(num(it.qty) * num(it.price))) + '</span>' +
      '</div></div>';
  }
  async function voiceSwap(index) {
    const v = voiceState();
    const it = v.items[index];
    if (!it) return;
    const a = it.attrs || {};
    try {
      const rows = await api('/voice/candidates', {
        method: 'POST',
        body: {
          query: it.raw || '',
          goods_id: it.goods_id || 0,
          category: a.category || '',
          brand: a.brand || '',
          flavor: a.flavor || '',
          qty: num(it.qty),
          unit: it.unit || '',
          customer_no: M.customer ? Number(M.customer.customer_no || 0) : 0,
          customer_id: M.customer ? (M.customer.id || '') : ''
        }
      });
      v.swap = v.swap || {};
      v.swap[index] = rows || [];
    } catch (e) {
      toast(e.message, 'err');
      return;
    }
    const box = $('voiceResult');
    if (box) box.innerHTML = voiceResultHtml();
  }
  function voiceSwapPick(index, k) {
    const v = voiceState();
    const it = v.items[index];
    const pick = (v.swap && v.swap[index] && v.swap[index][k]);
    if (!it || !pick) return;
    v.items[index] = Object.assign({}, pick, {
      status: 'ok',
      need_confirm: false,
      raw: it.raw,
      qty: num(it.qty),
      amount: round4(num(it.qty) * num(pick.price))
    });
    if (v.swap) v.swap[index] = null;
    const key = String(it.raw || '');
    if (key && pick.goods_id) {
      api('/voice/alias', { method: 'POST', body: { goods_id: pick.goods_id, alias: key } }).catch(() => {});
    }
    const box = $('voiceResult');
    if (box) box.innerHTML = voiceResultHtml();
  }
  function voiceSwapClose(index) {
    const v = voiceState();
    if (v.swap) v.swap[index] = null;
    const box = $('voiceResult');
    if (box) box.innerHTML = voiceResultHtml();
  }
  function voicePick(index) {
    const v = voiceState();
    const it = v.items[index];
    if (!it) return;
    const key = String(it.raw || '');
    v.items = v.items.filter((x, j) => !(['spec', 'ambiguous', 'candidate'].includes(x.status) && String(x.raw || '') === key && j !== index));
    const kept = v.items.indexOf(it);
    v.items[kept] = Object.assign({}, it, { status: 'ok', need_confirm: false });
    // 记住这个说法，下次直接命中
    api('/voice/alias', { method: 'POST', body: { goods_id: it.goods_id, alias: key } }).catch(() => {});
    const box = $('voiceResult');
    if (box) box.innerHTML = voiceResultHtml();
  }
  function voiceSet(index, field, value) {
    const v = voiceState();
    const it = v.items[index];
    if (!it) return;
    if (field === 'qty') it.qty = Math.max(0, round4(value));
    if (field === 'price') it.price = isPriceBlank(value) ? '' : Math.max(0, round4(value));
    if (field === 'unit') {
      it.unit = value;
      const u = (it.units || []).find((x) => x.unit === value);
      it.factor = Number((u && u.factor) || 1);
      it.price = priceForGoods({
        goods_id: it.goods_id, code: it.code, name: it.name, spec: it.spec,
        base_unit: it.base_unit, units: it.units, default_sale_unit: value
      }, value);
      it.base_qty = round4(num(it.qty) * it.factor);
    }
    const box = $('voiceResult');
    if (box) box.innerHTML = voiceResultHtml();
  }
  async function voiceParse() {
    const v = voiceState();
    const input = $('voiceText');
    v.text = (input ? input.value : v.text || '').trim();
    if (!v.text) return toast('先说一句，或输入商品名', 'err');
    const hint = $('voiceHint');
    if (hint) hint.textContent = '解析中…';
    try {
      const data = await api('/voice/parse', {
        method: 'POST',
        body: {
          text: v.text,
          customer_no: M.customer ? Number(M.customer.customer_no || 0) : 0,
          customer_name: M.customer ? (M.customer.name || '') : '',
          customer_id: M.customer ? (M.customer.id || '') : ''
        }
      });
      v.items = (data.items || []).filter((it) => it.status !== 'unmatched' || it.suggest);
      v.picked = {};
      v.swap = {};
      v.voiceCust = data.customer || null;
      v.custSource = data.customer_source || (data.customer_from_text ? 'text'
        : (data.customer ? 'selected' : 'none'));
      v.custUnmatched = data.customer_unmatched || '';
      // 话里点了名就以话为准，直接切过去，不拿上一个客户兜底
      if (data.customer && (data.customer_from_text || !M.customer)) {
        const changed = !M.customer || String(M.customer.id || '') !== String(data.customer.id || '');
        M.customer = {
          id: data.customer.id, customer_no: data.customer.customer_no,
          name: data.customer.name, addr: data.customer.addr, tel: data.customer.tel
        };
        if (changed && data.customer_from_text) toast('客户：' + data.customer.name, 'ok');
      }
      if (v.custUnmatched) {
        toast('“' + v.custUnmatched + '”没在客户档案里，请先选客户', 'err');
      }
      if (data.customer_from_text) refreshSaleCustomer();
      refreshVoiceCust();
      if (!v.items.length) {
        if (data.customer_from_text && data.customer) {
          if (hint) hint.textContent = '客户已填入：' + data.customer.name + '，接着说商品，例如“小米一袋”';
          // 客户单独说完就清空输入框，下一句只说商品，避免两句粘成一句
          v.text = '';
          if (input) input.value = '';
          toast('客户已填入：' + data.customer.name, 'ok');
        } else if (hint) {
          hint.textContent = '没听出商品，换个说法再试';
          toast('没有识别到商品', 'err');
        } else {
          toast('没有识别到商品', 'err');
        }
        return;
      }
      if (hint) hint.textContent = '共 ' + v.items.length + ' 条，确认后点“加入单据”';
      const box = $('voiceResult');
      if (box) box.innerHTML = voiceResultHtml();
    } catch (e) {
      if (hint) hint.textContent = e.message;
      toast(e.message, 'err');
    }
  }
  function voiceConfirm() {
    const v = voiceState();
    const rows = v.items.filter((it) => ['ok', 'unit'].includes(it.status) && it.goods_id);
    if (!rows.length) return toast('没有可加入的条目', 'err');
    rows.forEach((it) => {
      const price = isPriceBlank(it.price) ? '' : num(it.price);
      const existing = M.cart.find((r) => Number(r.goods_id) === Number(it.goods_id) && r.unit === it.unit);
      if (existing) {
        existing.qty = round4(num(existing.qty) + num(it.qty));
        existing.amount = round4(num(existing.qty) * num(existing.price));
        return;
      }
      M.cart.push({
        goods_id: Number(it.goods_id),
        code: it.code || '',
        name: it.name || '',
        spec: it.spec || '',
        baseUnit: it.base_unit || it.unit || '',
        units: clone(it.units || []),
        unit: it.unit,
        factor: Number(it.factor || 1),
        qty: num(it.qty),
        price: price,
        amount: round4(num(it.qty) * price),
        shelfLifeDays: Number(it.shelf_life_days || 0),
        makeDate: '',
        expDate: '',
        expireManual: false,
        open: false
      });
    });
    // 加进单据后把这一句清干净，下次打开面板是新的一张白纸
    v.text = '';
    v.items = [];
    v.picked = {};
    v.swap = {};
    v.voiceCust = null;
    v.custSource = null;
    v.custUnmatched = '';
    const box = $('voiceText');
    if (box) box.value = '';
    closeSheet();
    if (M.page === 'sale') {
      updateCart();
    } else {
      go('sale');
    }
    toast('已加入 ' + rows.length + ' 条，核对数量单价后保存', 'ok');
  }
  function clearSale() {
    if (!confirm('清空当前单据？')) return;
    M.cart = [];
    M.customer = null;
    M.priceMap = {};
    M.editingOrderId = null;
    M.editingOrder = null;
    M.saleDate = today();
    M.saleRemark = '';
    M.saleReturn = false;
    refreshOrderNo().then(() => go('sale'));
  }
  async function saveSale() {
    if (!M.cart.length) return toast('请先添加商品', 'err');
    const invalid = M.cart.filter((r) => !r.code || !(num(r.qty) > 0) || !isValidPrice(r.price));
    if (invalid.length) {
      const blankPrice = invalid.filter((r) => isPriceBlank(r.price)).length;
      const noQty = invalid.filter((r) => !(num(r.qty) > 0)).length;
      const noGoods = invalid.filter((r) => !r.code).length;
      const parts = [];
      if (noGoods) parts.push(noGoods + ' 项未选定商品');
      if (noQty) parts.push(noQty + ' 项数量为空或为 0');
      if (blankPrice) parts.push(blankPrice + ' 项单价为空');
      return toast('无法保存：' + parts.join('，') + '。单价填 0 表示赠品/免单，可以正常开单；留空不行。', 'err');
    }
    const valid = M.cart.filter((r) => r.code && num(r.qty) > 0 && isValidPrice(r.price));
    if (!valid.length) return toast('至少需要一行有效商品', 'err');
    const btn = $('saveSaleBtn');
    if (btn) { btn.disabled = true; btn.textContent = '保存中…'; }
    try {
      const customer = M.customer || { name: '散客' };
      const payload = {
        order_no: M.editingOrderId ? (M.editingOrder && M.editingOrder.order_no) : M.orderNo,
        customer_id: customer.id || null,
        customer_no: customer.customer_no || null,
        customer_name: customer.name || '散客',
        customer_addr: customer.addr || '',
        customer_tel: customer.tel || '',
        bill_date: M.saleDate || today(),
        is_return: !!M.saleReturn,
        remark: M.saleRemark || '',
        items: valid.map((r) => ({
          goods_id: r.goods_id || null,
          goods_code: r.code,
          goods_name: r.name,
          spec: displaySpec(r),
          unit: r.unit,
          qty: Number(r.qty),
          price: Number(r.price),
          make_date: r.makeDate || null,
          exp_date: r.expDate || null,
          remark: ''
        }))
      };
      const saved = M.editingOrderId
        ? await api('/orders/' + M.editingOrderId, {
            method: 'PUT',
            body: {
              bill_date: payload.bill_date,
              is_return: payload.is_return,
              remark: payload.remark,
              items: payload.items
            }
          })
        : await api('/orders', { method: 'POST', body: payload });
      toast((M.editingOrderId ? '订单已更新' : '单据已保存') + ' ￥' + money(saved.total_amount), 'ok');
      M.cart = [];
      M.customer = null;
      M.priceMap = {};
      M.editingOrderId = null;
      M.editingOrder = null;
      M.saleDate = today();
      M.saleRemark = '';
      M.saleReturn = false;
      await loadCustomers();
      await loadStats();
      await refreshOrderNo();
      go('sale');
    } catch (e) {
      toast(e.message, 'err');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = M.editingOrderId ? '保存修改' : '保存单据'; }
    }
  }
  async function renderSaleEdit(content) {
    const o = M.editingOrder;
    content.innerHTML =
      '<div class="sale-head">' +
        '<div><div class="sale-kicker">EDIT ORDER</div><h1>修改订单</h1></div>' +
        '<div class="sale-head-side"><span class="pill pill-green">编辑中</span>' +
          '<div class="order-no">' + esc(o ? o.order_no : '') + '</div></div>' +
      '</div>' +
      '<div class="sale-meta-card">' +
        '<div class="customer-line is-readonly"><span class="customer-avatar">' + esc(String(o ? o.customer_name : '散').slice(0, 1)) + '</span>' +
          '<span class="customer-copy"><b>' + esc(o ? o.customer_name : '') + '</b><i>#' + esc(o ? o.customer_no : '') + '</i></span></div>' +
        '<div class="meta-divider"></div>' +
        '<div class="meta-row">' +
          '<div class="date-line"><span class="meta-label">销售日期</span><input class="inline-date" type="date" id="saleDate" value="' + esc(M.saleDate) + '"></div>' +
          '<label class="return-line"><span class="meta-label">退货</span><input type="checkbox" id="saleReturn"' + (M.saleReturn ? ' checked' : '') + '><span class="switch-track"><i></i></span></label>' +
        '</div>' +
      '</div>' +
      '<div class="search-box sale-search-box">' +
        '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input id="saleSearch" placeholder="搜索商品，继续添加明细" autocomplete="off" enterkeyhint="search">' +
        '<button class="search-add" type="button" onclick="Mobile.runSaleSearch()">搜索</button>' +
      '</div>' +
      '<div id="saleSearchResults"></div>' +
      (M.cart.length ? '<div class="cart-tip">点一行展开，改数量 / 单价 / 效期</div>' : '') +
      '<div id="cartWrap">' + renderCart() + '</div>' +
      '<div class="bill-note-card"><label class="meta-label">单据备注</label>' +
        '<textarea id="saleRemark" rows="2" placeholder="选填">' + esc(M.saleRemark) + '</textarea></div>' +
      '<div class="sale-dock">' +
        '<div class="dock-total"><span>合计 <em id="dockCount">' + M.cart.length + ' 项</em></span>' +
          '<b><small>￥</small><span id="dockTotal">' + money(cartTotal()) + '</span></b></div>' +
        '<div class="dock-actions"><button class="btn btn-ghost" type="button" onclick="Mobile.backToOrders()">返回</button>' +
          (canDoAny(['sale.save', 'orderList.edit']) ? '<button class="btn btn-primary" id="saveSaleBtn" type="button" onclick="Mobile.saveSale()">保存修改</button>' : '') + '</div>' +
      '</div>';
    bindSaleSearch();
    $('saleDate').addEventListener('change', (e) => { M.saleDate = e.target.value || today(); });
    $('saleReturn').addEventListener('change', (e) => { M.saleReturn = e.target.checked; });
    $('saleRemark').addEventListener('input', (e) => { M.saleRemark = e.target.value; });
    updateDock();
  }
  function backToOrders() {
    M.editingOrderId = null;
    M.editingOrder = null;
    M.cart = [];
    go('orders');
  }

  /* ---------------- 客户选择/管理 ---------------- */
  function openCustomerPicker() {
    loadCustomers(true).then(() => {
      if (!M.customers.length) {
        openSheet('选择客户', '<div class="empty">暂无客户，可直接按散客开单</div>');
        return;
      }
      openSheet('选择客户', '<div class="sheet-sub">可直接选散客，或搜索客户名称/编号/电话</div>' +
        '<div class="sheet-search"><span>🔍</span><input id="pickerCustomerSearch" placeholder="搜索客户" autocomplete="off"></div>' +
        '<div class="sheet-list" id="pickerCustomerList">' + pickerCustomers('') + '</div>');
      const input = $('pickerCustomerSearch');
      input.addEventListener('input', () => {
        $('pickerCustomerList').innerHTML = pickerCustomers(input.value);
      });
    }).catch((e) => toast(e.message, 'err'));
  }
  function pickerCustomers(kw) {
    const q = String(kw || '').trim().toLowerCase();
    const list = M.customers.filter((c) => !q ||
      String(c.name || '').toLowerCase().includes(q) ||
      String(c.customer_no || '').includes(q) ||
      String(c.tel || '').includes(q));
    return '<button class="sheet-item" onclick="Mobile.chooseCustomer(null)">' +
      '<div class="customer-ava">散</div><div class="main"><div class="title">散客</div><div class="sub">不绑定客户，直接开单</div></div>' +
      '<span class="sr-add">›</span></button>' +
      list.slice(0, 60).map((c) => (
        '<button class="sheet-item" onclick="Mobile.chooseCustomer(\'' + escapeAttr(c.id) + '\')">' +
          '<div class="customer-ava">' + esc(String(c.name || '客').slice(0, 1)) + '</div>' +
          '<div class="main"><div class="title">' + esc(c.name) + '</div>' +
            '<div class="sub">#' + esc(c.customer_no || '-') + ' · ' + esc(c.tel || '无电话') + '</div></div>' +
          '<div class="side"><b style="font-size:11px;color:var(--muted)">' + num(c.order_count) + ' 单</b><span>￥' + money(c.total_amount) + '</span></div>' +
        '</button>'
      )).join('') +
      ((!q && list.length > 60) ? '<div class="sheet-note">仅显示前 60 位，输入姓名/编号/电话查找更多</div>' : '');
  }
  async function chooseCustomer(id) {
    closeSheet();
    if (!id) {
      M.customer = null;
      M.priceMap = {};
      if (M.cart.length) { M.cart.forEach((r) => { r.price = priceForGoods(r, r.unit); r.amount = round4(num(r.qty) * num(r.price)); }); }
      go('sale');
      return;
    }
    const c = findCustomer(id);
    if (!c) return;
    M.customer = { id: c.id, customer_no: c.customer_no, name: c.name, addr: c.addr, tel: c.tel };
    await loadCustomerPrices();
    if (M.cart.length) {
      M.cart.forEach((r) => {
        r.price = priceForGoods({
          goods_id: r.goods_id, code: r.code, name: r.name, spec: r.spec,
          base_unit: r.baseUnit, units: r.units
        }, r.unit);
        r.amount = round4(num(r.qty) * num(r.price));
      });
    }
    go('sale');
    toast('已选择客户：' + c.name, 'ok');
  }

  /* ---------------- 订单列表与详情 ---------------- */
  async function renderOrders(content) {
    const ranges = [['today', '今天'], ['week', '近7天'], ['month', '本月'], ['all', '全部']];
    content.innerHTML =
      '<div class="page-head"><div><h1>销售订单</h1><p>查单、改单、作废与对账</p></div>' +
        '<div class="head-actions">' +
          '<button class="head-action head-action-ghost" type="button" onclick="Mobile.go(\'salesDetail\')">明细</button>' +
          '<button class="head-action" type="button" onclick="Mobile.go(\'sale\')">＋ 开单</button></div></div>' +
      '<div class="segmented order-seg" id="orderSeg">' +
        ranges.map((r) => '<button type="button" data-range="' + r[0] + '" class="' + (M.orderRange === r[0] ? 'is-active' : '') + '">' + r[1] + '</button>').join('') +
      '</div>' +
      '<div class="search-box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input id="orderKw" placeholder="搜索订单号 / 客户" autocomplete="off"></div>' +
      '<div class="list-caption" id="orderCaption"></div>' +
      '<div id="orderList"><div class="loading-inline">加载中…</div></div>';
    const seg = $('orderSeg');
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-range]');
      if (!btn) return;
      M.orderRange = btn.dataset.range;
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b === btn));
      loadOrderList(($('orderKw') || {}).value || '');
    });
    let timer = null;
    const input = $('orderKw');
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => loadOrderList(input.value.trim()), 300);
    });
    await loadOrderList('');
  }
  function orderRangeDates() {
    if (M.orderRange === 'today') return { from: today(), to: today() };
    if (M.orderRange === 'week') return { from: daysAgo(6), to: today() };
    if (M.orderRange === 'month') return { from: monthStart(), to: today() };
    return { from: '', to: '' };
  }
  async function loadOrderList(kw) {
    const box = $('orderList');
    if (!box) return;
    try {
      const d = orderRangeDates();
      let url = '/orders?kw=' + encodeURIComponent(kw || '') + '&page=1&page_size=80';
      if (d.from) url += '&date_from=' + d.from + '&date_to=' + d.to;
      const data = await api(url);
      const items = data.items || [];
      const caption = $('orderCaption');
      if (caption) {
        const total = items.reduce((s, o) => s + (Number(o.is_void) === 1 ? 0 : Number(o.total_amount || 0)), 0);
        caption.innerHTML = '<span>' + items.length + ' 张单据</span><b>有效金额 ￥' + money(total) + '</b>';
      }
      box.innerHTML = items.length ? '<div class="order-list">' + items.map((o) => {
        const voided = Number(o.is_void) === 1;
        return '<button class="order-card" type="button" onclick="Mobile.openOrderDetail(' + o.id + ')">' +
          '<div class="order-head"><span class="order-no">' + esc(o.order_no) + '</span>' +
            '<span class="pill ' + (voided ? 'pill-red' : 'pill-green') + '">' + (voided ? '已作废' : '正常') + '</span></div>' +
          '<div class="order-customer">' + esc(o.customer_name || '散客') + '</div>' +
          '<div class="order-meta"><div class="order-sub">' + esc(o.bill_date) + ' · ' + num(o.item_count) + ' 行 · 共 ' + num(o.total_qty) + '</div>' +
            '<div class="order-total">￥' + money(o.total_amount) + ' <span class="order-chev">›</span></div></div>' +
        '</button>';
      }).join('') + '</div>' : '<div class="empty"><span class="empty-icon">🧾</span>这个时间段暂无订单</div>';
    } catch (e) {
      box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }
  /* ---------------- 销售明细（客户 + 商品 → 每一笔销售记录） ---------------- */
  M.salesFilter = { customerNo: 0, customerName: '', goodsName: '', spec: '', timer: null, page: 1 };
  async function renderSalesDetail(content) {
    const f = M.salesFilter;
    content.innerHTML =
      pageHead('销售明细', '选客户 + 选商品，看这家买这个商品的每一笔', '') +
      '<div class="filter-card">' +
        '<div class="filter-row"><input id="sdCustomer" placeholder="客户（可空）" autocomplete="off" value="' + esc(f.customerName) + '">' +
          '<button type="button" class="filter-clear" id="sdCustomerClear">×</button></div>' +
        '<div class="suggest-list" id="sdCustomerSuggest"></div>' +
        '<div class="filter-row"><input id="sdGoods" placeholder="商品品名（可空）" autocomplete="off" value="' + esc(f.goodsName) + '">' +
          '<button type="button" class="filter-clear" id="sdGoodsClear">×</button></div>' +
        '<div class="suggest-list" id="sdGoodsSuggest"></div>' +
        '<div class="filter-row"><select id="sdSpec"><option value="">全部规格</option></select>' +
          '<button type="button" class="btn btn-primary btn-sm" id="sdQuery">查询</button></div>' +
      '</div>' +
      '<div class="list-caption" id="sdCaption"></div>' +
      '<div id="sdList"><div class="loading-inline">加载中…</div></div>';
    const custInput = $('sdCustomer');
    const goodsInput = $('sdGoods');
    custInput.addEventListener('input', () => {
      f.customerNo = 0; f.customerName = custInput.value.trim();
      clearTimeout(f.timer);
      f.timer = setTimeout(() => searchSalesCustomers(f.customerName), 250);
    });
    goodsInput.addEventListener('input', () => {
      f.goodsName = goodsInput.value.trim(); f.spec = '';
      clearTimeout(f.timer);
      f.timer = setTimeout(() => searchSalesGoods(f.goodsName), 250);
    });
    $('sdCustomerClear').addEventListener('click', () => {
      f.customerNo = 0; f.customerName = ''; custInput.value = ''; $('sdCustomerSuggest').innerHTML = '';
      loadSalesItems(1);
    });
    $('sdGoodsClear').addEventListener('click', () => {
      f.goodsName = ''; f.spec = ''; goodsInput.value = ''; $('sdGoodsSuggest').innerHTML = '';
      fillSalesSpecs([]); loadSalesItems(1);
    });
    $('sdSpec').addEventListener('change', () => { f.spec = $('sdSpec').value || ''; loadSalesItems(1); });
    $('sdQuery').addEventListener('click', () => loadSalesItems(1));
    if (f.goodsName) await loadSalesSpecOptions();
    await loadSalesItems(1);
  }
  async function searchSalesCustomers(kw) {
    const box = $('sdCustomerSuggest');
    if (!box) return;
    if (!kw) { box.innerHTML = ''; return; }
    try {
      const data = await api('/customers?kw=' + encodeURIComponent(kw) + '&page_size=8');
      const items = data.items || [];
      box.innerHTML = items.map((c, i) => (
        '<button type="button" class="suggest-item" data-ci="' + i + '">' +
          '<span class="suggest-main">' + esc(c.name) + '</span>' +
          '<span class="suggest-sub">' + esc(c.customer_no) + (c.tel ? ' · ' + esc(c.tel) : '') + '</span></button>'
      )).join('');
      box.querySelectorAll('[data-ci]').forEach((el) => {
        el.addEventListener('click', () => {
          const c = items[Number(el.dataset.ci)];
          M.salesFilter.customerNo = Number(c.customer_no);
          M.salesFilter.customerName = c.name;
          $('sdCustomer').value = c.name;
          box.innerHTML = '';
          loadSalesItems(1);
        });
      });
    } catch (e) { box.innerHTML = ''; }
  }
  async function searchSalesGoods(kw) {
    const box = $('sdGoodsSuggest');
    if (!box) return;
    if (!kw) { box.innerHTML = ''; return; }
    try {
      const data = await api('/goods/names?kw=' + encodeURIComponent(kw) + '&limit=8');
      const items = data.items || [];
      box.innerHTML = items.map((g, i) => (
        '<button type="button" class="suggest-item" data-gi="' + i + '">' +
          '<span class="suggest-main">' + esc(g.name) + '</span>' +
          '<span class="suggest-sub">' + (Number(g.spec_count) > 1 ? num(g.spec_count) + ' 个规格' : '单一规格') + '</span></button>'
      )).join('');
      box.querySelectorAll('[data-gi]').forEach((el) => {
        el.addEventListener('click', async () => {
          const g = items[Number(el.dataset.gi)];
          M.salesFilter.goodsName = g.name;
          M.salesFilter.spec = '';
          $('sdGoods').value = g.name;
          box.innerHTML = '';
          await loadSalesSpecOptions();
          loadSalesItems(1);
        });
      });
    } catch (e) { box.innerHTML = ''; }
  }
  async function loadSalesSpecOptions() {
    const f = M.salesFilter;
    const sel = $('sdSpec');
    if (sel) sel.innerHTML = '<option value="">全部规格</option>';
    if (!f.goodsName) return;
    try {
      const data = await api('/order-items/specs?goods_name=' + encodeURIComponent(f.goodsName) +
        (f.customerNo ? '&customer_no=' + f.customerNo : ''));
      fillSalesSpecs(data.items || []);
    } catch (e) { fillSalesSpecs([]); }
  }
  function fillSalesSpecs(specs) {
    const sel = $('sdSpec');
    if (!sel) return;
    sel.innerHTML = '<option value="">全部规格</option>' + (specs || []).map((s) => (
      '<option value="' + esc(s.spec) + '">' + esc(s.spec || '无规格') + (s.unit ? ' · ' + esc(s.unit) : '') + '</option>'
    )).join('');
  }
  async function loadSalesItems(page) {
    const box = $('sdList');
    if (!box) return;
    const f = M.salesFilter;
    f.page = Math.max(1, Number(page) || 1);
    box.innerHTML = '<div class="loading-inline">加载中…</div>';
    try {
      let url = '/order-items?page=' + f.page + '&page_size=30';
      if (f.customerNo) url += '&customer_no=' + f.customerNo;
      else if (f.customerName) url += '&kw=' + encodeURIComponent(f.customerName);
      if (f.goodsName) url += '&goods_name=' + encodeURIComponent(f.goodsName);
      if (f.spec) url += '&spec=' + encodeURIComponent(f.spec);
      const data = await api(url);
      const items = data.items || [];
      const cap = $('sdCaption');
      if (cap) {
        cap.innerHTML = '<span>' + num(data.order_count || 0) + ' 张单 · ' + num(data.total || 0) + ' 行</span>' +
          '<b>￥' + money(data.amount_total) + '</b>';
      }
      box.innerHTML = items.length ? '<div class="order-list">' + items.map((it) => {
        const voided = Number(it.is_void) === 1;
        return '<button class="order-card" type="button" onclick="Mobile.openOrderDetail(' + Number(it.order_id) + ')">' +
          '<div class="order-head"><span class="order-no">' + esc(it.order_no) + '</span>' +
            '<span class="pill ' + (voided ? 'pill-red' : 'pill-green') + '">' + esc(it.bill_date) + '</span></div>' +
          '<div class="order-customer">' + esc(it.goods_name) + (it.spec ? ' · ' + esc(it.spec) : '') + '</div>' +
          '<div class="order-meta"><span class="order-sub">' + num(it.qty) + ' ' + esc(it.unit || '') +
            ' × ￥' + money(it.price) + ' · ' + esc(it.customer_name) + '</span>' +
            '<span class="order-total">￥' + money(it.amount) + ' <span class="order-chev">›</span></span></div>' +
          ((it.make_date || it.exp_date) ? '<div class="order-sub" style="font-size:11px">生产 ' + esc(it.make_date || '-') +
            ' · 保质至 ' + esc(it.exp_date || '-') + '</div>' : '') +
        '</button>';
      }).join('') + '</div>' +
        (Number(data.total || 0) > items.length && f.page === 1
          ? '<button class="btn btn-ghost" type="button" style="margin-top:12px" onclick="Mobile.loadSalesMore()">加载更多（共 ' + num(data.total) + ' 行）</button>'
          : '') +
        (f.page > 1 ? '<div class="list-caption"><span>第 ' + f.page + ' 页</span></div>' : '')
        : '<div class="empty"><span class="empty-icon">🔎</span>没有符合条件的销售记录</div>';
    } catch (e) {
      box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }
  function loadSalesMore() { loadSalesItems((M.salesFilter.page || 1) + 1); }
  async function openOrderDetail(id) {
    openSheet('订单详情', '<div class="loading-inline">加载中…</div>');
    try {
      const o = await api('/orders/' + id);
      const voided = Number(o.is_void) === 1;
      $('sheetTitle').textContent = '订单详情';
      $('sheetBody').innerHTML =
        '<div class="detail-hero"><div style="display:flex;justify-content:space-between;align-items:flex-start">' +
          '<div><div style="font-size:16px;font-weight:800">' + esc(o.customer_name || '散客') + '</div>' +
            '<div style="font-size:11px;color:var(--muted);margin-top:4px">' + esc(o.order_no) + ' · ' + esc(o.bill_date) + '</div>' +
            (o.remark ? '<div class="detail-remark">' + esc(o.remark) + '</div>' : '') + '</div>' +
          '<div class="detail-badges"><span class="pill ' + (voided ? 'pill-red' : 'pill-green') + '">' + (voided ? '已作废' : '正常') + '</span>' +
            (Number(o.is_return) === 1 ? '<span class="pill pill-orange">退货</span>' : '') + '</div></div>' +
          '<div class="detail-total" style="margin-top:14px">￥' + money(o.total_amount) + '</div>' +
          '<div style="font-size:11px;color:var(--muted);margin-top:3px">' + num(o.item_count) + ' 行 · 共 ' + num(o.total_qty) + '</div></div>' +
        '<div class="detail-rows">' + (o.items || []).map((it) => (
          '<div class="detail-row"><div class="detail-row-top"><span class="detail-row-name">' + esc(it.goods_name) + '</span>' +
            '<span class="detail-row-amount">￥' + money(it.amount) + '</span></div>' +
            '<div class="detail-row-sub"><span>' + (displaySpec(it) ? esc(displaySpec(it)) + ' · ' : '') + esc(it.unit) + ' × ' + num(it.qty) + '</span>' +
            '<span>单价 ￥' + money(it.price) + '</span></div>' +
            ((it.make_date || it.exp_date) ? '<div class="detail-row-date">生产 ' + esc(it.make_date || '-') + ' · 保质至 ' + esc(it.exp_date || '-') + '</div>' : '') +
          '</div>'
        )).join('') + '</div>' +
        '<div class="sheet-actions">' +
          (voided ? '' : '<button class="btn btn-ghost" onclick="Mobile.editOrder(' + o.id + ')">修改</button>') +
          (voided || !canShow('orderList.void') ? '' : '<button class="btn btn-danger" onclick="Mobile.voidOrder(' + o.id + ')"' + (canDo('orderList.void') ? '' : ' disabled') + '>作废</button>') +
          '<button class="btn btn-primary" onclick="Mobile.closeSheet()">关闭</button>' +
        '</div>';
    } catch (e) {
      $('sheetBody').innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }
  async function editOrder(id) {
    closeSheet();
    try {
      setLoading(true);
      const o = await api('/orders/' + id);
      if (!M.allGoods.length) {
        const names = Array.from(new Set((o.items || []).map((it) => it.goods_name).filter(Boolean)));
        const sets = await Promise.all(names.map((name) => api('/goods/specs?name=' + encodeURIComponent(name)).catch(() => ({ items: [] }))));
        M.allGoods = sets.flatMap((s) => s.items || []);
      }
      M.editingOrderId = o.id;
      M.editingOrder = o;
      M.saleDate = o.bill_date || today();
      M.saleRemark = o.remark || '';
      M.saleReturn = Number(o.is_return) === 1;
      M.customer = o.user_id ? {
        id: o.user_id, customer_no: o.customer_no, name: o.customer_name, addr: o.customer_addr, tel: o.customer_tel
      } : null;
      await loadCustomerPrices();
      M.cart = (o.items || []).map((it) => {
        const goods = findGoods(it.goods_id) || {};
        return {
          goods_id: it.goods_id,
          code: it.goods_code,
          name: it.goods_name,
          spec: it.spec,
          baseUnit: goods.base_unit || it.unit,
          units: clone(goods.units || []),
          unit: it.unit,
          factor: Number(it.unit_factor || 1),
          qty: Number(it.qty),
          price: Number(it.price),
          amount: Number(it.amount),
          shelfLifeDays: Number(goods.shelf_life_days || 0),
          makeDate: it.make_date || '',
          expDate: it.exp_date || '',
          expireManual: !!(it.exp_date && it.make_date)
        };
      });
      go('sale');
    } catch (e) {
      toast(e.message, 'err');
    } finally {
      setLoading(false);
    }
  }
  async function voidOrder(id) {
    if (!confirm('确定作废这张订单？作废后保留单据，但不可再编辑。')) return;
    try {
      await api('/orders/' + id + '/void', { method: 'POST' });
      closeSheet();
      toast('订单已作废', 'ok');
      if (M.page === 'orders') loadOrderList($('orderKw') ? $('orderKw').value : '');
      await loadStats();
    } catch (e) { toast(e.message, 'err'); }
  }

  /* ---------------- 客户管理 ---------------- */
  async function renderCustomers(content) {
    await loadCustomers(true);
    content.innerHTML =
      '<div class="page-head"><div><h1>客户</h1><p>共 ' + M.customers.length + ' 位客户，价格与地址随单带出</p></div>' +
        '<button class="head-action" type="button" onclick="Mobile.openCustomerEdit(null)">＋ 新增</button></div>' +
      '<div class="search-box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input id="customerKw" placeholder="搜索客户名称 / 编号 / 电话" autocomplete="off"></div>' +
      '<div id="customerList" class="customer-list"></div>';
    const input = $('customerKw');
    const paint = () => {
      const q = input.value.trim().toLowerCase();
      const list = M.customers.filter((c) => !q || String(c.name || '').toLowerCase().includes(q) ||
        String(c.customer_no || '').includes(q) || String(c.tel || '').includes(q));
      $('customerList').innerHTML = list.length ? list.map((c) => (
        '<button class="customer-card" style="width:100%;text-align:left" onclick="Mobile.openCustomerEdit(\'' + escapeAttr(c.id) + '\')">' +
          '<div class="customer-ava">' + esc(String(c.name || '客').slice(0, 1)) + '</div>' +
          '<div class="customer-main"><div class="customer-name">' + esc(c.name) + '</div>' +
            '<div class="customer-sub">#' + esc(c.customer_no || '-') + ' · ' + esc(c.tel || c.addr || '暂无联系方式') + '</div></div>' +
          '<div class="customer-side"><div class="customer-total">￥' + money(c.total_amount) + '</div><div class="customer-orders">' + num(c.order_count) + ' 单</div></div>' +
        '</button>'
      )).join('') : '<div class="empty"><span class="empty-icon">👤</span>没有匹配的客户</div>';
    };
    input.addEventListener('input', paint);
    paint();
  }
  function openCustomerEdit(id) {
    const c = id ? findCustomer(id) : null;
    openSheet(c ? '编辑客户' : '新增客户',
      '<form class="sheet-form" id="customerForm">' +
        '<label class="field-label">客户名称 *</label><input class="input" id="cfName" value="' + esc(c && c.name) + '" placeholder="例如：小朱">' +
        '<label class="field-label">客户编号</label><input class="input" id="cfNo" value="' + esc(c && c.customer_no) + '" readonly placeholder="由系统自动生成">' +
        '<label class="field-label">联系电话</label><input class="input" id="cfTel" type="tel" value="' + esc(c && c.tel) + '" placeholder="手机号">' +
        '<label class="field-label">地址</label><input class="input" id="cfAddr" value="' + esc(c && c.addr) + '" placeholder="收货地址">' +
        '<label class="field-label">备注</label><input class="input" id="cfRemark" value="' + esc(c && c.remark) + '" placeholder="选填">' +
      '</form>' +
      '<div class="sheet-actions"><button class="btn btn-ghost" onclick="Mobile.closeSheet()">取消</button>' +
        (canDoAny([c ? 'customerManage.edit' : 'customerManage.create']) ? '<button class="btn btn-primary" onclick="Mobile.saveCustomer(\'' + (c ? escapeAttr(c.id) : '') + '\')">保存</button>' : '') + '</div>');
  }
  async function saveCustomer(id) {
    const name = $('cfName').value.trim();
    if (!name) return toast('客户名称不能为空', 'err');
    const body = {
      name,
      addr: $('cfAddr').value.trim(),
      tel: $('cfTel').value.trim(),
      remark: $('cfRemark').value.trim()
    };
    try {
      if (id) await api('/customers/' + encodeURIComponent(id), { method: 'PUT', body });
      else await api('/customers', { method: 'POST', body });
      closeSheet();
      M.customers = [];
      await loadCustomers();
      toast(id ? '客户已更新' : '客户已新增', 'ok');
      if (M.page === 'customers') go('customers');
    } catch (e) { toast(e.message, 'err'); }
  }

  /* ---------------- 商品 ---------------- */
  async function renderGoods(content) {
    content.innerHTML =
      '<div class="page-head"><div><h1>商品资料</h1><p>可新增、改价、改包装；点“开单”直接加入单据</p></div>' +
        '<button class="head-action" type="button" onclick="Mobile.openGoodsForm()">＋ 商品</button></div>' +
      '<div class="search-box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input id="goodsKw" placeholder="搜索商品名称 / 编码" autocomplete="off"></div>' +
      '<div id="goodsList" class="goods-list"><div class="loading-inline">加载中…</div></div>';
    let timer = null;
    const input = $('goodsKw');
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => loadGoodsList(input.value.trim()), 300); });
    await loadGoodsList('');
  }
  async function loadGoodsList(kw) {
    try {
      const data = await api('/goods?kw=' + encodeURIComponent(kw || '') + '&page=1&page_size=500');
      const items = data.items || [];
      if (!kw) { M.allGoods = items; }
      M.goods = items;
      const box = $('goodsList');
      box.innerHTML = items.length ? items.map((g, i) => {
        const price = referencePrice(g);
        const spec = String(g.spec || '').trim();
        const specText = spec && spec !== '无规格' ? spec : '无规格';
        const units = (g.units || []).map((u) => u.unit).filter(Boolean);
        const life = Number(g.shelf_life_days) > 0 ? num(g.shelf_life_days) + ' 天' : '';
        return '<div class="goods-card"><div class="goods-top"><span class="goods-code">' + esc(g.code) + '</span>' +
          '<div class="goods-name">' + esc(g.name) + '</div>' +
          '<div class="goods-actions">' + (canShow('stock.edit') ? '<button class="goods-edit" type="button" onclick="Mobile.openGoodsForm(' + i + ')"' + (canDo('stock.edit') ? '' : ' disabled') + '>编辑</button>' : '') +
          (canShow('stock.delete') ? '<button class="goods-del" type="button" onclick="Mobile.deleteGoods(' + i + ')"' + (canDo('stock.delete') ? '' : ' disabled') + '>删除</button>' : '') +
          '<button class="goods-add" type="button" onclick="Mobile.addFromGoods(' + i + ')">开单</button></div></div>' +
          '<div class="goods-spec">' + esc(specText) + (life ? ' · 保质 ' + life : '') + '</div>' +
          '<div class="goods-foot"><span class="unit-chips">' + (units.length ? units.map((u) => '<em>' + esc(u) + '</em>').join('') : '<em>' + esc(g.base_unit || g.unit || '件') + '</em>') + '</span>' +
            '<span class="goods-price">' + (price > 0 ? '￥' + money(price) + '<small>/' + esc(g.base_unit || g.unit || '件') + '</small>' : '<span class="goods-unpriced">未定价</span>') + '</span></div></div>';
      }).join('') : '<div class="empty"><span class="empty-icon">📦</span>没有匹配的商品</div>';
    } catch (e) {
      $('goodsList').innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }
  function addFromGoods(index) {
    const g = (M.goods || [])[index];
    if (!g) return;
    addGoodsToCart(g);
    go('sale');
  }
  async function deleteGoods(index) {
    const g = (M.goods || [])[index];
    if (!g) return;
    const tip = '确定删除商品“' + g.name + '”（' + g.code + '）？\n\n' +
      '没有历史单据的商品会彻底删除并释放编码；有历史单据的商品只停用，编码和单据保留。';
    if (!confirm(tip)) return;
    try {
      const result = await api('/goods/' + g.id, { method: 'DELETE' });
      toast(result.message || (result.deleted ? '商品已删除' : '商品已停用'), result.deleted ? 'ok' : 'warn');
      M.allGoods = [];
      const kw = $('goodsKw') ? $('goodsKw').value.trim() : '';
      await loadGoodsList(kw);
    } catch (e) {
      toast(e.message, 'err');
    }
  }
  function referencePrice(g) {
    if (g.default_price !== null && g.default_price !== undefined) return Number(g.default_price);
    const u = (g.units || []).find((x) => x.is_base);
    return Number((u && u.price) || 0);
  }
  function shelfPartsFromDays(days) {
    const value = Number(days || 0);
    if (!value || value <= 0) return { value: '', unit: 'day' };
    if (value % 365 === 0) return { value: value / 365, unit: 'year' };
    if (value % 30 === 0) return { value: value / 30, unit: 'month' };
    return { value: value, unit: 'day' };
  }
  function shelfDaysFromInput(value, unit) {
    const num = Number(value || 0);
    if (!num || num <= 0) return 0;
    if (unit === 'year') return Math.round(num * 365);
    if (unit === 'month') return Math.round(num * 30);
    return Math.round(num);
  }
  function goodsPackRowHtml(unit, factor) {
    return '<div class="pack-row">' +
      '<input class="input pack-unit" value="' + esc(unit || '') + '" placeholder="袋 / 箱 / 件" oninput="Mobile.markGoodsBaseChips();Mobile.syncGoodsPrice()">' +
      '<span class="pack-eq">=</span>' +
      '<input class="input pack-factor" type="number" inputmode="decimal" min="0" step="0.01" value="' + esc(factor || '') + '" placeholder="数量" oninput="Mobile.syncGoodsPrice()">' +
      '<span class="pack-base">' + esc($('goodsBaseUnit') ? $('goodsBaseUnit').value : '') + '</span>' +
      '<button class="pack-del" type="button" aria-label="删除包装" onclick="Mobile.removeGoodsPackRow(this)">×</button>' +
      '</div>';
  }
  function openGoodsForm(index) {
    const g = (typeof index === 'number' && M.goods) ? M.goods[index] : null;
    const baseUnit = g ? (g.base_unit || g.unit || '件') : '件';
    const allUnits = (g && g.units) || [];
    const packs = allUnits.filter((u) => u.unit !== baseUnit && Number(u.factor) > 1);
    const maxPack = packs.reduce((a, b) => (!a || Number(b.factor) > Number(a.factor)) ? b : a, null);
    const baseUnitRow = allUnits.find((u) => u.is_base || u.unit === baseUnit);
    const basePrice = g
      ? (g.default_price !== null && g.default_price !== undefined ? Number(g.default_price) : (baseUnitRow && baseUnitRow.price !== null && baseUnitRow.price !== undefined ? Number(baseUnitRow.price) : null))
      : null;
    const casePrice = g
      ? (maxPack
        ? (maxPack.price !== null && maxPack.price !== undefined ? Number(maxPack.price) : (basePrice !== null ? round4(basePrice * Number(maxPack.factor)) : null))
        : basePrice)
      : null;
    const shelf = shelfPartsFromDays(g ? g.shelf_life_days : 0);
    const code = g ? g.code : '';
    const commonUnits = ['kg', 'g', 'ml', 'l', '袋', '包', '瓶', '桶', '盒', '提', '个', '件', '箱'];
    openSheet(g ? '编辑商品' : '新增商品',
      '<div class="goods-form">' +
        '<div class="form-intro"><div class="form-intro-icon">' + (g ? '✎' : '＋') + '</div>' +
          '<div><b>' + (g ? '修改商品资料' : '建立新商品') + '</b><span>' + (g ? '保存后立即同步到开单页' : '编码由系统自动分配，不用手填') + '</span></div></div>' +
        '<div class="form-section">' +
          '<div class="form-section-head"><b>基础信息</b><span>品名必填</span></div>' +
          '<label class="field-label">商品编码</label>' +
          '<input class="input code-input" id="goodsCode" value="' + esc(code) + '" readonly placeholder="保存后自动分配">' +
          '<label class="field-label">品名 <i>*</i></label>' +
          '<input class="input" id="goodsName" value="' + esc(g ? g.name : '') + '" placeholder="例如 金苗K1小米" autocomplete="off">' +
          '<div class="form-row">' +
            '<div><label class="field-label">规格</label><input class="input" id="goodsSpec" value="' + esc(g ? (g.spec || '') : '') + '" placeholder="如 24kg/袋、50cm*12个"></div>' +
            '<div><label class="field-label">分类</label><input class="input" id="goodsCategory" value="' + esc(g ? (g.category || '') : '') + '" placeholder="选填"></div>' +
          '</div>' +
        '</div>' +
        '<div class="form-section">' +
          '<div class="form-section-head"><b>单位与包装</b><span>先定最小单位，再加包装</span></div>' +
          '<label class="field-label">最小单位 <i>*</i></label>' +
          '<input class="input" id="goodsBaseUnit" value="' + esc(baseUnit) + '" placeholder="kg / 袋 / 瓶 / 件" oninput="Mobile.markGoodsBaseChips();Mobile.syncGoodsPrice()">' +
          '<div class="unit-options" id="goodsBaseChips">' + commonUnits.map((u) => '<button class="unit-chip' + (u === baseUnit ? ' is-active' : '') + '" type="button" onclick="Mobile.setGoodsBaseUnit(\'' + escapeAttr(u) + '\')">' + esc(u) + '</button>').join('') + '</div>' +
          '<label class="field-label">包装换算</label>' +
          '<div class="form-tip">单包装商品不用添加。有袋/箱/件时，填“1 个包装 = 多少最小单位”，例如 袋 = 24 kg。</div>' +
          '<div id="goodsPackRows">' + (packs.length ? packs.map((p) => goodsPackRowHtml(p.unit, Number(p.factor))).join('') : '') + '</div>' +
          '<button class="add-pack-btn" type="button" onclick="Mobile.addGoodsPackRow()"><span>＋</span> 添加包装单位</button>' +
          '<div class="form-error" id="goodsPackError"></div>' +
        '</div>' +
        '<div class="price-card">' +
          '<div class="price-card-head"><span id="goodsPriceLabel">整件价</span><span class="price-card-badge">参考售价</span></div>' +
          '<div class="goods-price-row"><span>￥</span><input id="goodsCasePrice" type="number" inputmode="decimal" min="0" step="0.01" value="' + (casePrice === null ? '' : esc(Math.round(casePrice * 100) / 100)) + '" placeholder="0.00" oninput="Mobile.syncGoodsPrice()"><em id="goodsCaseSuffix">/' + esc(maxPack ? maxPack.unit : baseUnit) + '</em></div>' +
          '<div class="price-convert"><span id="goodsCaseFormula">' + (maxPack ? '1 ' + esc(maxPack.unit) + ' = ' + Number(maxPack.factor) + ' ' + esc(baseUnit) : '按最小单位录入') + '</span>' +
            '<b>最小单价 <i id="goodsMinPrice">￥—</i></b></div>' +
          '<div class="price-note">修改这里只影响商品建议价，客户历史价格记忆不会被改动。</div>' +
        '</div>' +
        '<div class="form-section">' +
          '<div class="form-section-head"><b>保质期</b><span>选填，用于自动推算保质期至</span></div>' +
          '<div class="form-row shelf-row">' +
            '<div><label class="field-label">保质时长</label><input class="input" id="goodsShelfLife" type="number" inputmode="numeric" min="0" step="1" value="' + esc(shelf.value) + '" placeholder="如 12"></div>' +
            '<div><label class="field-label">单位</label><select class="input" id="goodsShelfUnit"><option value="day"' + (shelf.unit === 'day' ? ' selected' : '') + '>天</option><option value="month"' + (shelf.unit === 'month' ? ' selected' : '') + '>个月</option><option value="year"' + (shelf.unit === 'year' ? ' selected' : '') + '>年</option></select></div>' +
          '</div>' +
        '</div>' +
        '<input type="hidden" id="goodsFormId" value="' + (g ? g.id : '') + '">' +
        '<input type="hidden" id="goodsDefaultSale" value="' + esc(g ? (g.default_sale_unit || baseUnit) : baseUnit) + '">' +
        '<input type="hidden" id="goodsDefaultPurchase" value="' + esc(g ? (g.default_purchase_unit || (maxPack ? maxPack.unit : baseUnit)) : (maxPack ? maxPack.unit : baseUnit)) + '">' +
        '<div class="sheet-actions goods-form-actions">' +
          '<button class="btn btn-ghost" type="button" onclick="Mobile.closeSheet()">取消</button>' +
          (canDoAny([g ? 'stock.edit' : 'stock.create']) ? '<button class="btn btn-primary" id="goodsSaveBtn" type="button" onclick="Mobile.saveGoodsForm()">' + (g ? '保存修改' : '保存商品') + '</button>' : '') +
        '</div>' +
      '</div>');
    syncGoodsPrice();
  }
  function setGoodsBaseUnit(unit) {
    const input = $('goodsBaseUnit');
    if (input) input.value = unit;
    markGoodsBaseChips();
    syncGoodsPrice();
  }
  function markGoodsBaseChips() {
    const base = String(($('goodsBaseUnit') && $('goodsBaseUnit').value) || '').trim();
    document.querySelectorAll('#goodsBaseChips .unit-chip').forEach((chip) => {
      chip.classList.toggle('is-active', chip.textContent.trim() === base);
    });
    document.querySelectorAll('#goodsPackRows .pack-base').forEach((el) => { el.textContent = base || '单位'; });
  }
  function addGoodsPackRow() {
    const rows = $('goodsPackRows');
    if (!rows) return;
    rows.insertAdjacentHTML('beforeend', goodsPackRowHtml('', ''));
    const inputs = rows.querySelectorAll('.pack-unit');
    if (inputs.length) inputs[inputs.length - 1].focus();
    syncGoodsPrice();
  }
  function removeGoodsPackRow(btn) {
    const row = btn && btn.closest ? btn.closest('.pack-row') : null;
    if (row) row.remove();
    syncGoodsPrice();
  }
  function readGoodsPackRows() {
    const rows = Array.from(document.querySelectorAll('#goodsPackRows .pack-row'));
    return rows.map((row) => ({
      unit: String((row.querySelector('.pack-unit') || {}).value || '').trim(),
      factor: Number((row.querySelector('.pack-factor') || {}).value || 0)
    })).filter((r) => r.unit || r.factor);
  }
  function syncGoodsPrice() {
    const base = String(($('goodsBaseUnit') && $('goodsBaseUnit').value) || '').trim();
    const rows = readGoodsPackRows();
    const errorBox = $('goodsPackError');
    const priceInput = $('goodsCasePrice');
    if (!priceInput) return;
    let err = '';
    const valid = [];
    rows.forEach((r) => {
      if (!r.unit) err = err || '包装单位不能为空';
      else if (r.unit === base) err = err || '包装单位不能和最小单位相同';
      else if (valid.some((v) => v.unit === r.unit)) err = err || '包装单位不能重复';
      else if (!(r.factor > 1)) err = err || '包装数量必须大于 1';
      else valid.push(r);
    });
    const maxPack = valid.reduce((a, b) => (!a || b.factor > a.factor) ? b : a, null);
    if (errorBox) { errorBox.textContent = err; errorBox.classList.toggle('show', !!err); }
    document.querySelectorAll('#goodsPackRows .pack-base').forEach((el) => { el.textContent = base || '单位'; });
    const factor = maxPack ? maxPack.factor : 1;
    const label = $('goodsPriceLabel');
    const suffix = $('goodsCaseSuffix');
    const formula = $('goodsCaseFormula');
    const mode = maxPack ? '整件价' : '参考价';
    if (label) label.textContent = mode;
    if (suffix) suffix.textContent = '/' + (maxPack ? maxPack.unit : (base || '件'));
    if (formula) formula.textContent = maxPack ? ('1 ' + maxPack.unit + ' = ' + round4(factor) + ' ' + (base || '单位')) : ('按最小单位 ' + (base || '件') + ' 录入');
    const raw = String(priceInput.value || '').trim();
    const casePrice = raw === '' ? null : Number(raw);
    const minPrice = casePrice !== null && Number.isFinite(casePrice) ? round4(casePrice / factor) : null;
    const minEl = $('goodsMinPrice');
    if (minEl) minEl.textContent = minPrice === null ? '￥—' : '￥' + minPrice + ' / ' + (base || '件');
    return { base, rows, valid, maxPack, factor, casePrice, minPrice, error: err };
  }
  async function saveGoodsForm() {
    const data = syncGoodsPrice();
    const name = String(($('goodsName') && $('goodsName').value) || '').trim();
    if (!name) { toast('品名必填', 'err'); $('goodsName').focus(); return; }
    if (!data.base) { toast('最小单位必填', 'err'); $('goodsBaseUnit').focus(); return; }
    if (data.error) { toast(data.error, 'err'); return; }
    if (data.casePrice !== null && (!Number.isFinite(data.casePrice) || data.casePrice < 0)) {
      toast('价格格式不正确', 'err'); return;
    }
    const id = String((($('goodsFormId') || {}).value) || '');
    const units = [{ unit: data.base, factor: 1, price: data.minPrice }];
    data.valid.forEach((r) => {
      units.push({ unit: r.unit, factor: r.factor, price: data.minPrice === null ? null : round4(data.minPrice * r.factor) });
    });
    const unitNames = units.map((u) => u.unit);
    const savedSaleUnit = String((($('goodsDefaultSale') || {}).value) || '');
    const savedPurchaseUnit = String((($('goodsDefaultPurchase') || {}).value) || '');
    const defaultSaleUnit = unitNames.includes(savedSaleUnit) ? savedSaleUnit : data.base;
    const defaultPurchaseUnit = unitNames.includes(savedPurchaseUnit) ? savedPurchaseUnit : (data.maxPack ? data.maxPack.unit : data.base);
    const body = {
      code: id ? String((($('goodsCode') || {}).value) || '') : '',
      name,
      spec: String((($('goodsSpec') || {}).value) || '').trim(),
      unit: data.base,
      base_unit: data.base,
      default_sale_unit: defaultSaleUnit,
      default_purchase_unit: defaultPurchaseUnit,
      units,
      category: String((($('goodsCategory') || {}).value) || '').trim(),
      shelf_life_days: shelfDaysFromInput(($('goodsShelfLife') || {}).value, ($('goodsShelfUnit') || {}).value),
      default_price: data.minPrice
    };
    const btn = $('goodsSaveBtn');
    if (btn) { btn.disabled = true; btn.textContent = '保存中…'; }
    try {
      const saved = await api(id ? ('/goods/' + id) : '/goods', { method: id ? 'PUT' : 'POST', body });
      closeSheet();
      go('goods');
      toast(id ? '商品已更新；客户价格记忆未改动' : '商品已新增，编码 ' + (saved.code || ''), 'ok');
    } catch (e) {
      toast(e.message, 'err');
      if (btn) { btn.disabled = false; btn.textContent = id ? '保存修改' : '保存商品'; }
    }
  }

  /* ---------------- 进货 ---------------- */
  async function renderPurchases(content) {
    content.innerHTML =
      '<div class="page-head"><div><h1>进货管理</h1><p>查看入库单、单价与批次效期</p></div>' +
        '<button class="head-action" type="button" onclick="Mobile.startPurchase()">＋ 进货</button></div>' +
      '<div id="purchaseList"><div class="loading-inline">加载中…</div></div>';
    await loadPurchaseList();
  }
  async function loadPurchaseList() {
    try {
      const data = await api('/purchases?page=1&page_size=50');
      const items = data.items || [];
      $('purchaseList').innerHTML = items.length ? '<div class="order-list">' + items.map((p) => (
        '<button class="order-card" type="button" onclick="Mobile.openPurchaseDetail(' + p.id + ')">' +
          '<div class="order-head"><span class="order-no">' + esc(p.purchase_no) + '</span>' +
          '<span class="pill ' + (Number(p.is_void) === 1 ? 'pill-red' : 'pill-blue') + '">' + (Number(p.is_void) === 1 ? '已作废' : '已入库') + '</span></div>' +
          '<div class="order-customer">' + esc(p.supplier || '未填供应商') + '</div>' +
          '<div class="order-meta"><span class="order-sub">' + esc(p.bill_date) + ' · ' + num(p.item_count) + ' 行</span>' +
            '<span class="order-total">￥' + money(p.total_amount) + ' <span class="order-chev">›</span></span></div></button>'
      )).join('') + '</div>' : '<div class="empty"><span class="empty-icon">📥</span>暂无进货单</div>';
    } catch (e) {
      $('purchaseList').innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }
  async function openPurchaseDetail(id) {
    openSheet('进货单详情', '<div class="loading-inline">加载中…</div>');
    try {
      const p = await api('/purchases/' + id);
      const voided = Number(p.is_void) === 1;
      $('sheetBody').innerHTML =
        '<div class="detail-hero"><div style="display:flex;justify-content:space-between;align-items:flex-start">' +
          '<div><div style="font-size:16px;font-weight:800">' + esc(p.supplier || '未填供应商') + '</div>' +
            '<div style="font-size:11px;color:var(--muted);margin-top:4px">' + esc(p.purchase_no) + ' · ' + esc(p.bill_date) + '</div></div>' +
          '<span class="pill ' + (voided ? 'pill-red' : 'pill-blue') + '">' + (voided ? '已作废' : '已入库') + '</span></div>' +
          '<div class="detail-total" style="margin-top:14px">￥' + money(p.total_amount) + '</div></div>' +
        '<div class="detail-rows">' + (p.items || []).map((it) => (
          '<div class="detail-row"><div class="detail-row-top"><span class="detail-row-name">' + esc(it.goods_name) + '</span>' +
            '<span class="detail-row-amount">￥' + money(it.amount) + '</span></div>' +
            '<div class="detail-row-sub"><span>' + esc(it.unit) + ' × ' + num(it.qty) + '</span><span>进价 ￥' + money(it.price) + '</span></div>' +
            ((it.make_date || it.exp_date) ? '<div class="detail-row-date">生产 ' + esc(it.make_date || '-') + ' · 保质至 ' + esc(it.exp_date || '-') + '</div>' : '') +
          '</div>'
        )).join('') + '</div>' +
        '<div class="sheet-actions">' +
          (voided || !canShow('purchase.void') ? '' : '<button class="btn btn-danger" onclick="Mobile.voidPurchase(' + p.id + ')"' + (canDo('purchase.void') ? '' : ' disabled') + '>作废</button>') +
          '<button class="btn btn-primary" onclick="Mobile.closeSheet()">关闭</button></div>';
    } catch (e) { $('sheetBody').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }
  async function voidPurchase(id) {
    if (!confirm('确定作废这张进货单？库存与效期将同步回退。')) return;
    try {
      await api('/purchases/' + id + '/void', { method: 'POST' });
      closeSheet();
      toast('进货单已作废', 'ok');
      await loadPurchaseList();
      await loadStats();
    } catch (e) { toast(e.message, 'err'); }
  }
  function newPurchaseItem(item, unit) {
    const units = item.units || [];
    const unitRow = units.find((u) => u.unit === unit) || {};
    return {
      goods_id: Number(item.goods_id || item.id), code: item.code, name: item.name, spec: item.spec,
      baseUnit: item.base_unit || '',
      units: clone(units), unit,
      qty: 1, price: Number(unitRow.purchase_price || 0),
      makeDate: '', expDate: '',
      shelfLifeDays: Number(item.shelf_life_days || 0)
    };
  }
  async function startPurchase() {
    try {
      const data = await api('/purchases/next-no');
      M.purchaseDraft = { no: data.purchase_no, supplier: '', date: today(), items: [] };
      M.purchaseNo = data.purchase_no;
      M.purchaseSupplier = '';
      M.purchaseDate = today();
      renderPurchaseDraft();
    } catch (e) { toast(e.message, 'err'); }
  }
  function renderPurchaseDraft() {
    const d = M.purchaseDraft;
    if (!d) return;
    document.body.classList.add('page-sale');
    $('pageContent').innerHTML =
      '<div class="sale-head"><div><div class="sale-kicker">PURCHASE</div><h1>新增进货</h1>' +
        '<p>选择商品，填写数量、整件进价与生产日期</p></div>' +
        '<div class="sale-head-side"><span class="pill pill-blue">入库</span><div class="order-no">' + esc(d.no) + '</div></div></div>' +
      '<div class="sale-meta-card">' +
        '<div class="date-line"><span class="meta-label">供应商</span>' +
          '<input class="inline-date" id="purchaseSupplier" value="' + esc(d.supplier) + '" placeholder="供应商名称" style="text-align:left"></div>' +
        '<div class="meta-divider"></div>' +
        '<div class="date-line"><span class="meta-label">进货日期</span>' +
          '<input class="inline-date" type="date" id="purchaseDate" value="' + esc(d.date) + '"></div>' +
      '</div>' +
      '<div class="search-box sale-search-box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input id="purchaseSearch" placeholder="搜索商品，添加进货明细" autocomplete="off">' +
        '<span class="search-add">添加</span></div>' +
      '<div id="purchaseSearchResults"></div>' +
      '<div id="purchaseCartWrap"></div>' +
      '<div class="sale-dock">' +
        '<div class="dock-total"><span>进货合计 <em id="purchaseDockCount">0 项</em></span>' +
          '<b><small>￥</small><span id="purchaseDockTotal">' + money(purchaseTotal()) + '</span></b></div>' +
        '<div class="dock-actions"><button class="btn btn-ghost" type="button" onclick="Mobile.backToPurchases()">返回</button>' +
          (canDoAny(['purchase.create', 'purchase.edit']) ? '<button class="btn btn-primary" type="button" onclick="Mobile.savePurchase()">保存进货</button>' : '') + '</div>' +
      '</div>';
    const input = $('purchaseSearch');
    input.addEventListener('input', () => {
      clearTimeout(M.searchTimer);
      const kw = input.value.trim();
      if (!kw) { $('purchaseSearchResults').innerHTML = ''; return; }
      M.searchTimer = setTimeout(() => searchPurchaseGoods(kw), 280);
    });
    $('purchaseSupplier').addEventListener('change', (e) => { d.supplier = e.target.value; });
    $('purchaseDate').addEventListener('change', (e) => { d.date = e.target.value; });
    updatePurchaseDraft();
  }
  async function searchPurchaseGoods(kw) {
    const box = $('purchaseSearchResults');
    box.innerHTML = '<div class="search-results"><div class="loading-inline">搜索中…</div></div>';
    try {
      const data = await api('/goods/names?kw=' + encodeURIComponent(kw) + '&limit=20');
      box.innerHTML = '<div class="search-results">' + ((data.items || []).length ? data.items.map((g) => (
        '<button class="search-result-row" onclick="Mobile.pickPurchaseName(\'' + escapeAttr(g.name) + '\')">' +
          '<div class="sr-main"><div class="sr-name">' + esc(g.name) + '</div><div class="sr-sub">' + num(g.spec_count) + ' 规格 · ' + esc(g.sample_code || '') + '</div></div>' +
          '<span class="sr-add">＋</span></button>'
      )).join('') : '<div class="loading-inline">没有匹配商品</div>') + '</div>';
    } catch (e) { box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }
  async function pickPurchaseName(name) {
    try {
      const data = await api('/goods/specs?name=' + encodeURIComponent(name));
      const items = data.items || [];
      if (items.length === 1) { addPurchaseItem(items[0]); return; }
      window.__purchaseSpecs = items;
      openSheet('选择进货规格', '<div class="sheet-list">' + items.map((it, i) => (
        '<button class="sheet-item" onclick="Mobile.choosePurchaseSpec(' + i + ')">' +
          '<div class="main"><div class="title">' + esc(it.spec || '无规格') + '</div><div class="sub">' + esc(it.code) + ' · 默认 ' + esc(it.default_purchase_unit || it.base_unit) + '</div></div>' +
          '<span class="sr-add">＋</span></button>'
      )).join('') + '</div>');
    } catch (e) { toast(e.message, 'err'); }
  }
  function choosePurchaseSpec(i) {
    const item = (window.__purchaseSpecs || [])[i];
    closeSheet();
    if (item) addPurchaseItem(item);
  }
  function addPurchaseItem(item) {
    const unit = item.default_purchase_unit || item.base_unit || item.unit;
    const row = newPurchaseItem(item, unit);
    row.open = true;
    M.purchaseDraft.items.forEach((r) => { r.open = false; });
    M.purchaseDraft.items.push(row);
    $('purchaseSearch').value = '';
    $('purchaseSearchResults').innerHTML = '';
    updatePurchaseDraft();
    const idx = M.purchaseDraft.items.indexOf(row);
    if (idx >= 0) scrollToCartRow(idx, !(num(row.price) > 0));
    toast('已添加 ' + item.name, 'ok');
  }
  function purchaseTotal() { return M.purchaseDraft ? M.purchaseDraft.items.reduce((s, r) => s + num(r.qty) * num(r.price), 0) : 0; }
  function updatePurchaseDraft() {
    const wrap = $('purchaseCartWrap');
    if (!wrap || !M.purchaseDraft) return;
    const items = M.purchaseDraft.items;
    wrap.innerHTML = items.length ? '<div class="cart-list cart-list--sale cart-list--purchase">' + items.map((r, i) => {
      const hasExp = !!r.makeDate || !!r.expDate;
      const open = !!r.open;
      const blankPrice = isPriceBlank(r.price);
      const amount = num(r.qty) * num(r.price);
      return '<div class="cart-card' + (open ? ' is-open' : '') + (blankPrice ? ' is-no-price' : '') + '" data-index="' + i + '">' +
        '<div class="cart-head">' +
          '<button class="cart-line" type="button" onclick="Mobile.togglePurchaseRow(' + i + ')">' +
            '<span class="cart-name">' + esc(r.name) + '</span>' +
            (hasExp ? '<i class="exp-dot"></i>' : '') +
            '<span class="cart-qty-badge">' + esc(r.qty) + esc(r.unit) + '</span>' +
            '<span class="cart-price-badge' + (blankPrice ? ' is-empty' : '') + '">' + (blankPrice ? '未填进价' : '￥' + money(r.price)) + '</span>' +
            '<span class="cart-amount">￥' + money(amount) + '</span>' +
            '<span class="cart-caret">›</span>' +
          '</button>' +
          '<button class="cart-del" type="button" aria-label="删除" onclick="Mobile.removePurchaseItem(' + i + ')">×</button>' +
        '</div>' +
        (open ? '<button class="cart-sub" type="button" onclick="Mobile.openPurchaseRowSpec(' + i + ')">' +
          '<span class="sub-label">规格</span><b>' + esc(displaySpec(r) || '无规格') + '</b>' +
          '<span class="sub-code">' + esc(r.code) + '</span><i>更换</i></button>' : '') +
        (open ? '<div class="cart-exp-line' + (hasExp ? '' : ' is-empty') + '">' +
          '<span class="exp-k">效期</span>' +
          (r.makeDate ? '<span>生产 ' + esc(r.makeDate) + '</span>' : '') +
          (r.expDate ? '<span>到期 ' + esc(r.expDate) + '</span>' : '') +
          (!hasExp ? '<span class="exp-none">未填写，下方选生产日期自动推算</span>' : '') +
          (Number(r.shelfLifeDays) > 0 ? '<i>保质 ' + Number(r.shelfLifeDays) + ' 天</i>' : '') +
        '</div>' : '') +
        '<div class="cart-controls">' +
          '<select class="unit-select" onchange="Mobile.setPurchaseUnit(' + i + ',this.value)">' +
            (r.units.length ? r.units.map((u) => '<option value="' + esc(u.unit) + '"' + (u.unit === r.unit ? ' selected' : '') + '>' + esc(u.unit) + '</option>').join('') : '<option>' + esc(r.unit) + '</option>') +
          '</select>' +
          '<div class="qty-box"><button class="qty-btn" type="button" onclick="Mobile.stepPurchaseQty(' + i + ',-1)">−</button>' +
            '<input class="qty-input" type="number" inputmode="decimal" step="0.01" value="' + esc(r.qty) + '" onchange="Mobile.setPurchaseQty(' + i + ',this.value)">' +
            '<button class="qty-btn" type="button" onclick="Mobile.stepPurchaseQty(' + i + ',1)">＋</button></div>' +
          '<label class="price-wrap' + (blankPrice ? ' is-empty' : '') + '"><i>￥</i>' +
            '<input class="price-input' + (blankPrice ? ' is-empty' : '') + '" type="number" inputmode="decimal" step="0.01" value="' + esc(r.price) + '" placeholder="进价" onchange="Mobile.setPurchasePrice(' + i + ',this.value)"></label>' +
        '</div>' +
        (open ? '<div class="cart-exp">' +
          '<label class="exp-field"><span>生产日期</span><input type="date" value="' + esc(r.makeDate || '') + '" onchange="Mobile.setPurchaseMakeDate(' + i + ',this.value)"></label>' +
          '<label class="exp-field"><span>保质期至（自动）</span><input type="date" value="' + esc(r.expDate || '') + '" readonly></label>' +
        '</div>' : '') +
      '</div>';
    }).join('') + '</div>' : '<div class="cart-empty"><div class="cart-empty-icon"><svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg></div><div class="txt">还没有进货商品<br><span>在上方搜索商品并选择规格</span></div></div>';
    const total = $('purchaseDockTotal');
    const count = $('purchaseDockCount');
    if (total) total.textContent = money(purchaseTotal());
    if (count) count.textContent = items.length + ' 项';
  }
  function togglePurchaseRow(i) {
    const r = M.purchaseDraft && M.purchaseDraft.items[i];
    if (!r) return;
    r.open = !r.open;
    updatePurchaseDraft();
    if (r.open) scrollToCartRow(i, false);
  }
  async function openPurchaseRowSpec(i) {
    const r = M.purchaseDraft && M.purchaseDraft.items[i];
    if (!r) return;
    openSheet('选择规格', '<div class="sheet-sub">' + esc(r.name) + ' · 读取规格…</div>');
    try {
      const data = await api('/goods/specs?name=' + encodeURIComponent(r.name));
      const items = data.items || [];
      if (!items.length) { closeSheet(); return toast('该商品没有可用规格', 'err'); }
      window.__purchaseRowSpecs = { index: i, items: items };
      openSheet('选择规格', '<div class="sheet-sub">' + esc(r.name) + ' 共 ' + items.length + ' 个规格</div><div class="sheet-list">' +
        items.map((it, k) => (
          '<button class="sheet-item' + (Number(it.goods_id || it.id) === Number(r.goods_id) ? ' is-current' : '') + '" onclick="Mobile.changePurchaseRowSpec(' + i + ',' + k + ')">' +
            '<div class="main"><div class="title">' + esc(it.spec || '无规格') + '</div>' +
              '<div class="sub">' + esc(it.code) + ' · ' + esc(it.default_purchase_unit || it.base_unit || '') + '</div></div>' +
            '<div class="side"><b>￥' + money(Number(((it.units || []).find((u) => u.unit === (it.default_purchase_unit || it.base_unit)) || {}).purchase_price || 0)) + '</b></div>' +
          '</button>'
        )).join('') + '</div>');
    } catch (e) { closeSheet(); toast(e.message, 'err'); }
  }
  function changePurchaseRowSpec(i, k) {
    const pack = window.__purchaseRowSpecs || {};
    const item = (pack.items || [])[k];
    const r = M.purchaseDraft && M.purchaseDraft.items[i];
    closeSheet();
    if (!item || !r) return;
    const unit = item.default_purchase_unit || item.base_unit || r.unit;
    const fresh = newPurchaseItem(item, unit);
    r.goods_id = fresh.goods_id;
    r.code = fresh.code;
    r.name = fresh.name;
    r.spec = fresh.spec;
    r.baseUnit = fresh.baseUnit;
    r.units = fresh.units;
    r.unit = fresh.unit;
    r.price = fresh.price;
    r.shelfLifeDays = fresh.shelfLifeDays;
    r.makeDate = '';
    r.expDate = '';
    r.open = true;
    updatePurchaseDraft();
    toast('已换成 ' + (item.spec || item.code || '新规格'), 'ok');
  }
  function removePurchaseItem(i) { M.purchaseDraft.items.splice(i, 1); updatePurchaseDraft(); }
  function setPurchaseQty(i, v) { M.purchaseDraft.items[i].qty = Math.max(0, round4(v)); updatePurchaseDraft(); }
  function stepPurchaseQty(i, d) { const r = M.purchaseDraft.items[i]; r.qty = Math.max(0, round4(num(r.qty) + d)); updatePurchaseDraft(); }
  function setPurchasePrice(i, v) { const r = M.purchaseDraft.items[i]; r.price = isPriceBlank(v) ? '' : Math.max(0, round4(v)); updatePurchaseDraft(); }
  function setPurchaseUnit(i, unit) {
    const r = M.purchaseDraft.items[i];
    const oldFactor = Number(((r.units || []).find((u) => u.unit === r.unit) || {}).factor || 1);
    const newFactor = Number(((r.units || []).find((u) => u.unit === unit) || {}).factor || 1);
    if (oldFactor > 0 && newFactor > 0 && num(r.price) > 0) r.price = round4(num(r.price) / oldFactor * newFactor);
    r.unit = unit;
    updatePurchaseDraft();
  }
  function setPurchaseMakeDate(i, v) {
    const r = M.purchaseDraft.items[i];
    r.makeDate = v;
    r.expDate = r.shelfLifeDays > 0 ? addDays(v, r.shelfLifeDays) : '';
    updatePurchaseDraft();
  }
  async function savePurchase() {
    const d = M.purchaseDraft;
    if (!d || !d.items.length) return toast('请先添加进货商品', 'err');
    const bad = d.items.filter((r) => !(num(r.qty) > 0) || !isValidPrice(r.price));
    if (bad.length) {
      const blank = bad.filter((r) => isPriceBlank(r.price)).length;
      return toast('无法保存：' + bad.length + ' 项数量或单价不完整' + (blank ? '（' + blank + ' 项单价为空）' : '') + '。单价填 0 可以保存，留空不行。', 'err');
    }
    try {
      setLoading(true);
      const result = await api('/purchases', {
        method: 'POST',
        body: {
          purchase_no: d.no,
          supplier: d.supplier || '',
          bill_date: d.date,
          remark: '',
          items: d.items.map((r) => ({
            goods_id: r.goods_id, goods_code: r.code, goods_name: r.name, spec: displaySpec(r),
            unit: r.unit, qty: Number(r.qty), price: Number(r.price),
            make_date: r.makeDate || null, exp_date: r.expDate || null, remark: ''
          }))
        }
      });
      toast('进货单已保存 ￥' + money(result.total_amount), 'ok');
      M.purchaseDraft = null;
      go('purchases');
    } catch (e) { toast(e.message, 'err'); } finally { setLoading(false); }
  }
  function backToPurchases() { M.purchaseDraft = null; go('purchases'); }

  /* ---------------- 统计 ---------------- */
  function statPeriodLabel(key) {
    return ({ today: '今日', '7': '近7天', '30': '近30天', month: '本月', custom: '自定义' })[key] || '本月';
  }
  function statRangeText() {
    const range = statPeriodRange();
    return range.from + ' ~ ' + range.to;
  }
  function statProfitText(current) {
    const profit = num(current.profit);
    return '<span class="' + (profit < 0 ? 'neg' : 'pos') + '">毛利 ￥' + money(profit) + ' · ' + pct(current.margin) + '</span>';
  }
  function statMetricValue(row, metric) {
    const cur = row.current || {};
    if (metric === 'profit') return num(cur.profit);
    if (metric === 'orders') return num(cur.orders);
    if (metric === 'qty') return num(cur.qty);
    if (metric === 'avg_order') return num(cur.avg_order);
    return num(cur.turnover);
  }
  function statMetricLabel(metric) {
    return ({ turnover: '营业额', profit: '毛利额', orders: '订单数', qty: '销量', avg_order: '客单价' })[metric] || '营业额';
  }
  function deltaText(totals, key) {
    if (!M.statsCompare) return '';
    const gap = totals[key] || {};
    const diff = num(gap.diff);
    const rate = Number(gap.rate);
    const cls = diff > 0 ? 'pos' : diff < 0 ? 'neg' : 'muted';
    const sign = diff > 0 ? '+' : '';
    const rateText = Number.isFinite(rate) ? ` · ${sign}${rate.toFixed(2)}%` : '';
    return '<div class="kpi-delta ' + cls + '">' + sign + money(diff) + rateText + '</div>';
  }
  function statMetricCards() {
    const overview = M.analytics || {};
    const totals = overview.totals || {};
    const cur = totals.current || {};
    const cards = [
      ['营业额', 'turnover', '￥' + money(cur.turnover), ''],
      ['毛利', 'profit', '￥' + money(cur.profit), cur.profit < 0 ? 'neg' : 'pos'],
      ['毛利率', 'margin', pct(cur.margin), ''],
      ['订单数', 'orders', num(cur.orders) + ' <small>单</small>', ''],
      ['成本', 'cost', '￥' + money(cur.cost), ''],
      ['客单价', 'avg_order', '￥' + money(cur.avg_order), '']
    ];
    return '<div class="stat-kpi-grid">' + cards.map(([label, key, value, cls]) =>
      '<div class="stat-kpi"><div class="stat-label">' + esc(label) + '</div>' +
      '<div class="stat-value ' + cls + '">' + value + '</div>' + deltaText(totals, key) + '</div>'
    ).join('') + '</div>';
  }
  const AN_COLORS = ['#2f6fed', '#0e9e9a', '#f08a24', '#dc3545', '#7c5cff', '#14a3c7', '#b9770e', '#5f8f2f', '#c2418e', '#52657f', '#0f766e', '#7f56d9'];
  function categoriesList() {
    return Array.from(new Set(M.allGoods.map((g) => g.category || '未分类').filter(Boolean))).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }
  function statFilterHtml(categories) {
    const periodOptions = [['today', '今日'], ['7', '近7天'], ['30', '近30天'], ['month', '本月'], ['custom', '自定义']];
    const segmentOptions = [['all', '全部客户'], ['filed', '已建档'], ['walkin', '散客']];
    const profitOptions = [['all', '全部毛利'], ['positive', '只看盈利'], ['negative', '只看亏损']];
    const metricOptions = M.statsTab === 'goods'
      ? [['turnover', '营业额'], ['profit', '毛利额'], ['qty', '销量'], ['orders', '订单数']]
      : [['turnover', '营业额'], ['profit', '毛利额'], ['orders', '订单数'], ['avg_order', '客单价']];
    const range = statPeriodRange();
    return '<div class="card stat-filter-card">' +
      '<div class="stat-filter-head"><div><h2>筛选条件</h2><span>周期、客户、商品、盈亏口径</span></div><button type="button" class="stat-reset" onclick="Mobile.resetStatsFilters()">重置</button></div>' +
      '<div class="segmented stat-periods">' + periodOptions.map(([key, label]) =>
        '<button type="button" class="' + (M.statsPeriod === key ? 'is-active' : '') + '" onclick="Mobile.setStatsPeriod(\'' + key + '\')">' + label + '</button>'
      ).join('') + '</div>' +
      '<div class="stat-custom-dates">' +
        '<label>开始日期<input type="date" id="statFrom" value="' + esc(range.from) + '" onchange="Mobile.setStatsCustomDate()"></label>' +
        '<label>结束日期<input type="date" id="statTo" value="' + esc(range.to) + '" onchange="Mobile.setStatsCustomDate()"></label>' +
      '</div>' +
      '<div class="stat-filter-row">' +
        '<label>对比<select id="statCompareMode" onchange="Mobile.setStatsCompare(this.value)">' +
          [['none', '不对比'], ['yoy', '同比'], ['prev', '环比']].map(([v, l]) =>
            '<option value="' + v + '"' + ((M.statsCompareMode || 'none') === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') +
        '</select></label>' +
        '<label>客户<select id="statSegment" onchange="Mobile.setStatsSegment(this.value)">' + segmentOptions.map(([v, l]) =>
          '<option value="' + v + '"' + (M.statsSegment === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>' +
      '</div>' +
      '<div class="stat-filter-row">' +
        '<label>市场<select id="statMarket" onchange="Mobile.setStatsMarket(this.value)">' +
          [['all', '全部市场'], ['in', '只看市场内'], ['out', '只看市场外'], ['none', '只看未标注']].map(([v, l]) =>
            '<option value="' + v + '"' + ((M.statsMarket || 'all') === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') +
        '</select></label>' +
        '<label>趋势粒度<select id="statGran" onchange="Mobile.setStatsGran(this.value)">' +
          [['', '自动'], ['day', '按日'], ['week', '按周'], ['month', '按月'], ['quarter', '按季度'], ['year', '按年']].map(([v, l]) =>
            '<option value="' + v + '"' + ((M.statsGran || '') === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') +
        '</select></label>' +
        '<label>毛利<select id="statProfit" onchange="Mobile.setStatsProfit(this.value)">' + profitOptions.map(([v, l]) =>
          '<option value="' + v + '"' + (M.statsProfit === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>' +
        '<label>分类<select id="statCategory" onchange="Mobile.setStatsCategory(this.value)">' +
          '<option value="">全部分类</option>' + categories.map((c) =>
            '<option value="' + esc(c) + '"' + (M.statsCategory === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('') +
        '</select></label>' +
      '</div>' +
      '<label class="stat-switch stat-include-returns"><input type="checkbox" id="statIncludeReturns" ' + (M.statsIncludeReturns ? 'checked' : '') + ' onchange="Mobile.setStatsIncludeReturns(this.checked)"> 包含退货</label>' +
      '<div class="stat-search"><input id="statSearch" placeholder="搜索客户 / 商品名称、编码" autocomplete="off" oninput="Mobile.setStatsSearch(this.value)"></div>' +
      '<div class="segmented stat-tabs">' +
        '<button type="button" class="' + (M.statsTab === 'customer' ? 'is-active' : '') + '" onclick="Mobile.setStatsTab(\'customer\')">客户排行</button>' +
        '<button type="button" class="' + (M.statsTab === 'goods' ? 'is-active' : '') + '" onclick="Mobile.setStatsTab(\'goods\')">商品排行</button>' +
      '</div>' +
      '<div class="segmented stat-metrics">' + metricOptions.map(([key, label]) =>
        '<button type="button" class="' + (M.statsMetric === key ? 'is-active' : '') + '" onclick="Mobile.setStatsMetric(\'' + key + '\')">' + label + '</button>'
      ).join('') + '</div>' +
    '</div>';
  }
  async function renderStats(content) {
    content.innerHTML = pageHead('经营统计', statRangeText()) +
      '<div id="statFilter"></div>' +
      '<div id="statKpis"><div class="loading-inline">正在读取经营数据…</div></div>' +
      '<div id="statZone"></div>' +
      '<div id="statTrend"></div>' +
      '<div id="statDonut"></div>' +
      '<div class="card" id="statRankList"><div class="loading-inline">加载中…</div></div>';
    if (!M.allGoods.length) {
      try { const data = await api('/goods?page=1&page_size=500'); M.allGoods = data.items || []; } catch (e) { M.allGoods = []; }
    }
    const categories = categoriesList();
    renderStatFilter(categories);
    await loadAnalytics();
  }
  function renderStatFilter(categories) {
    const box = $('statFilter');
    if (box) box.innerHTML = statFilterHtml(categories || []);
  }
  async function loadAnalytics() {
    try {
      M.analytics = await api('/analytics/overview?' + analyticsQuery());
      renderStatKpis();
      renderStatZone();
      renderStatTrend();
      renderStatDonut();
      renderStatRankList();
    } catch (e) {
      $('statKpis').innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
      $('statRankList').innerHTML = '<div class="empty">暂无统计数据</div>';
    }
  }
  function renderStatKpis() {
    const box = $('statKpis');
    if (box) box.innerHTML = statMetricCards();
  }
  // 市场内 / 市场外 / 未标注 三段营业额对比，点一下只看那一段
  function renderStatZone() {
    const box = $('statZone');
    if (!box) return;
    const zones = ((M.analytics || {}).zones) || [];
    if (!zones.length) { box.innerHTML = ''; return; }
    const active = M.statsMarket || 'all';
    const colors = { in: '#16a34a', out: '#f97316', none: '#94a3b8' };
    const max = Math.max.apply(null, zones.map((z) => Math.abs(num((z.current || {}).turnover))).concat([1]));
    box.innerHTML = '<div class="card stat-zone-card">' +
      '<div class="section-title"><h2>市场内外对比</h2>' +
        (active !== 'all' ? '<button type="button" class="stat-reset" onclick="Mobile.setStatsMarket(\'all\')">全部市场</button>' : '') +
      '</div>' +
      zones.map((z) => {
        const cur = z.current || {};
        const w = Math.max(2, Math.round(Math.abs(num(cur.turnover)) / max * 100));
        return '<button type="button" class="stat-zone-row' + (active === z.zone ? ' is-active' : '') +
          '" onclick="Mobile.setStatsMarket(\'' + z.zone + '\')">' +
          '<span class="stat-zone-name"><i style="background:' + (colors[z.zone] || '#94a3b8') + '"></i>' + esc(z.label) + '</span>' +
          '<span class="stat-zone-bar"><i style="width:' + w + '%;background:' + (colors[z.zone] || '#94a3b8') + '"></i></span>' +
          '<span class="stat-zone-val">￥' + money(cur.turnover) + '<em>' + Number(z.share || 0).toFixed(1) + '%</em></span>' +
          '</button>';
      }).join('') +
      '</div>';
  }
  function renderStatTrend() {
    const box = $('statTrend');
    if (!box) return;
    const trendData = (M.analytics || {}).trend || {};
    const trend = trendData.current || [];
    const trendCompare = trendData.compare || [];
    const metric = M.statsMetric === 'profit' ? 'profit' : M.statsMetric === 'orders' ? 'orders' : M.statsMetric === 'qty' ? 'qty' : M.statsMetric === 'avg_order' ? 'avg_order' : 'turnover';
    const max = Math.max.apply(null, trend.map((r) => Math.abs(num(r[metric]))).concat([1]));
    if (!trend.length) { box.innerHTML = ''; return; }
    const hasCompare = trendCompare.length > 0;
    const sumOf = (list) => list.reduce((sum, r) => sum + (num(r[metric]) || 0), 0);
    const curSum = sumOf(trend);
    const oldSum = hasCompare ? sumOf(trendCompare) : 0;
    const diff = curSum - oldSum;
    const moneyish = metric === 'turnover' || metric === 'profit' || metric === 'avg_order';
    const fmt = (v) => moneyish ? '￥' + money(v) : num(v);
    const rateText = !hasCompare ? '' : (!oldSum ? '新增' : (diff > 0 ? '+' : '') + (diff / Math.abs(oldSum) * 100).toFixed(1) + '%');
    const sumLine = '<div class="stat-trend-sum"><span>本期 <b>' + fmt(curSum) + '</b></span>' +
      (hasCompare ? '<span>对比 <b>' + fmt(oldSum) + '</b></span>' +
        '<span class="' + (diff > 0 ? 'up' : diff < 0 ? 'down' : '') + '">差额 <b>' +
        (diff > 0 ? '+' : diff < 0 ? '-' : '') + fmt(Math.abs(diff)) + (diff > 0 ? ' ↑' : diff < 0 ? ' ↓' : '') +
        '</b></span><span class="' + (diff > 0 ? 'up' : diff < 0 ? 'down' : '') + '">增速 <b>' + rateText + '</b></span>' : '') +
      '</div>';
    box.innerHTML = '<div class="card stat-trend-card"><div class="section-title"><h2>近期趋势</h2><span class="stat-trend-unit">' + esc(statMetricLabel(metric)) + '</span></div>' +
      sumLine +
      '<div class="stat-trend-bars">' + trend.map((r) => {
        const v = num(r[metric]);
        const height = Math.max(6, Math.round(Math.abs(v) / max * 100));
        const color = v < 0 ? 'neg' : '';
        return '<div class="trend-col"><div class="trend-bar ' + color + '" style="height:' + height + '%"><span>' + (metric === 'turnover' || metric === 'profit' || metric === 'avg_order' ? '￥' + money(v) : num(v)) + '</span></div><div class="trend-label">' + esc(r.label) + '</div></div>';
      }).join('') + '</div></div>';
  }
  function renderStatDonut() {
    const box = $('statDonut');
    if (!box) return;
    const rows = donutRows(M.statsDonutBy);
    const total = rows.reduce((s, r) => s + r.turnover, 0);
    const toggle = '<div class="segmented donut-toggle">' +
      '<button type="button" class="' + (M.statsDonutBy === 'category' ? 'is-active' : '') + '" onclick="Mobile.setDonutBy(\'category\')">分类</button>' +
      '<button type="button" class="' + (M.statsDonutBy === 'goods' ? 'is-active' : '') + '" onclick="Mobile.setDonutBy(\'goods\')">商品</button>' +
    '</div>';
    if (total <= 0) {
      box.innerHTML = '<div class="card donut-card"><div class="section-title"><h2>消费结构</h2></div>' + toggle + '<div class="empty">暂无销售金额</div></div>';
      return;
    }
    let angle = -Math.PI / 2;
    const slices = rows.map((row, i) => {
      const pct = row.turnover / total;
      const start = angle;
      const end = angle + pct * Math.PI * 2;
      angle = end;
      const mid = (start + end) / 2;
      const path = donutSlicePath(100, 100, 72, start + 0.012, end - 0.012);
      const pos = polarPoint(100, 100, 54, mid);
      const label = pct >= 0.08 ? '<text x="' + pos.x.toFixed(1) + '" y="' + pos.y.toFixed(1) + '" class="donut-slice-text">' + (pct * 100).toFixed(0) + '%</text>' : '';
      return '<path d="' + path + '" fill="' + AN_COLORS[i % AN_COLORS.length] + '" />' + label;
    }).join('');
    const legend = rows.map((row, i) => {
      const pct = total > 0 ? row.turnover / total * 100 : 0;
      const nameArg = escapeAttr(row.name);
      const action = M.statsDonutBy === 'category' && row.id != null
        ? 'Mobile.setDonutCategory(\'' + nameArg + '\')'
        : M.statsDonutBy === 'goods' && row.id != null
          ? 'Mobile.openGoodsAnalytics(' + num(row.id) + ',\'' + nameArg + '\')'
          : '';
      return '<button type="button" class="donut-legend' + (action ? '' : ' is-disabled') + '" ' + (action ? 'onclick="' + action + '"' : 'disabled') + '>' +
        '<span class="donut-dot" style="background:' + AN_COLORS[i % AN_COLORS.length] + '"></span>' +
        '<span class="donut-name">' + esc(row.name) + '</span>' +
        '<span class="donut-pct">' + pct.toFixed(1) + '%</span>' +
        '<span class="donut-amount">￥' + money(row.turnover) + '</span>' +
      '</button>';
    }).join('');
    box.innerHTML = '<div class="card donut-card"><div class="section-title"><h2>消费结构</h2><span>点击分类可筛选</span></div>' + toggle +
      '<div class="donut-wrap"><svg viewBox="0 0 200 200" role="img" aria-label="消费结构饼图">' +
        slices +
        '<circle cx="100" cy="100" r="44" fill="#fff" />' +
        '<text x="100" y="96" class="donut-center-value">￥' + money(total) + '</text>' +
        '<text x="100" y="114" class="donut-center-label">营业额</text>' +
      '</svg></div>' +
      '<div class="donut-legend-list">' + legend + '</div>' +
    '</div>';
  }
  function donutRows(mode) {
    const overview = M.analytics || {};
    const rows = mode === 'category' ? (overview.category_rank || []) : (overview.goods_rank || []);
    const sorted = rows.slice().sort((a, b) => num(b.current.turnover) - num(a.current.turnover));
    const top = sorted.slice(0, 10);
    const others = sorted.slice(10);
    const result = top.map((row) => ({ id: row.id, name: row.name || '未命名', turnover: num(row.current.turnover) }));
    if (others.length) {
      result.push({ id: null, name: '其他 ' + others.length + ' 项', turnover: others.reduce((s, r) => s + num(r.current.turnover), 0) });
    }
    return result.filter((r) => r.turnover > 0);
  }
  function polarPoint(cx, cy, r, angle) {
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  }
  function donutSlicePath(cx, cy, r, start, end) {
    const p1 = polarPoint(cx, cy, r, start);
    const p2 = polarPoint(cx, cy, r, end);
    const large = end - start > Math.PI ? 1 : 0;
    return 'M' + cx + ' ' + cy + ' L' + p1.x.toFixed(2) + ' ' + p1.y.toFixed(2) + ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + p2.x.toFixed(2) + ' ' + p2.y.toFixed(2) + ' Z';
  }
  function filteredRankRows() {
    const overview = M.analytics || {};
    const rows = M.statsTab === 'customer' ? (overview.customer_rank || []) : (overview.goods_rank || []);
    const q = String(M.statsSearch || '').trim().toLowerCase();
    return rows.filter((row) => {
      if (!q) return true;
      const hay = [row.name, row.code, row.spec, row.segment].map((x) => String(x || '').toLowerCase()).join(' ');
      return hay.indexOf(q) >= 0;
    }).sort((a, b) => statMetricValue(b, M.statsMetric) - statMetricValue(a, M.statsMetric));
  }
  function renderStatRankList() {
    const list = $('statRankList');
    if (!list) return;
    const rows = filteredRankRows();
    if (M.statsTab === 'customer') {
      list.innerHTML = rows.length ? rows.map((row, i) => {
        const cur = row.current || {};
        const profit = num(cur.profit);
        const max = Math.max.apply(null, rows.map((r) => Math.abs(statMetricValue(r, M.statsMetric))).concat([1]));
        const width = Math.max(8, Math.round(Math.abs(statMetricValue(row, M.statsMetric)) / max * 100));
        return '<button type="button" class="stat-rank-row' + (profit < 0 ? ' is-loss' : '') + '" onclick="Mobile.openCustomerAnalytics(' + num(row.id) + ',\'' + escapeAttr(row.name) + '\')">' +
          '<span class="rank-no">' + (i + 1) + '</span>' +
          '<span class="stat-rank-main"><span class="stat-rank-name">' + esc(row.name) + ' <em class="pill pill-gray">' + esc(row.segment || '客户') + '</em></span>' +
          '<span class="stat-rank-sub">' + num(cur.orders) + ' 单 · 客单价 ￥' + money(cur.avg_order) + '</span>' +
          '<span class="rank-bar"><i style="width:' + width + '%"></i></span></span>' +
          '<span class="stat-rank-side"><b>￥' + money(cur.turnover) + '</b>' + statProfitText(cur) + '</span>' +
        '</button>';
      }).join('') : '<div class="empty"><span class="empty-icon">👥</span>暂无客户排行</div>';
      return;
    }
    list.innerHTML = rows.length ? rows.map((row, i) => {
      const cur = row.current || {};
      const profit = num(cur.profit);
      const max = Math.max.apply(null, rows.map((r) => Math.abs(statMetricValue(r, M.statsMetric))).concat([1]));
      const width = Math.max(8, Math.round(Math.abs(statMetricValue(row, M.statsMetric)) / max * 100));
      return '<button type="button" class="stat-rank-row' + (profit < 0 ? ' is-loss' : '') + '" onclick="Mobile.openGoodsAnalytics(' + num(row.id) + ',\'' + escapeAttr(row.name) + '\')">' +
        '<span class="rank-no">' + (i + 1) + '</span>' +
        '<span class="stat-rank-main"><span class="stat-rank-name">' + esc(row.name) + '</span>' +
        '<span class="stat-rank-sub">' + esc(row.code || '') + ' · ' + fmtQty(cur.qty, row) + ' · ' + num(cur.orders) + ' 单</span>' +
        '<span class="rank-bar"><i style="width:' + width + '%"></i></span></span>' +
        '<span class="stat-rank-side"><b>￥' + money(cur.turnover) + '</b>' + statProfitText(cur) + '</span>' +
      '</button>';
    }).join('') : '<div class="empty"><span class="empty-icon">📦</span>暂无商品排行</div>';
  }
  function resetStatsFilters() {
    M.statsPeriod = 'month'; M.statsFrom = ''; M.statsTo = '';
    M.statsSegment = 'all'; M.statsMarket = 'all'; M.statsCategory = ''; M.statsProfit = 'all';
    M.statsIncludeReturns = true; M.statsCompare = false; M.statsSearch = '';
    M.statsTab = 'customer'; M.statsMetric = 'turnover'; M.statsDonutBy = 'category';
    renderStatFilter(categoriesList());
    loadAnalytics();
  }
  function setStatsPeriod(key) {
    M.statsPeriod = key || 'month';
    if (M.statsPeriod !== 'custom') { M.statsFrom = ''; M.statsTo = ''; }
    renderStatFilter(categoriesList());
    loadAnalytics();
  }
  function setStatsCustomDate() {
    const from = $('statFrom'); const to = $('statTo');
    M.statsFrom = from ? from.value : ''; M.statsTo = to ? to.value : '';
    M.statsPeriod = 'custom';
    loadAnalytics();
  }
  function setStatsCompare(v) {
    M.statsCompareMode = v || 'none';
    M.statsCompare = (M.statsCompareMode || 'none') !== 'none';
    loadAnalytics();
  }
  function setStatsSegment(v) { M.statsSegment = v || 'all'; loadAnalytics(); }
  function setStatsGran(v) {
    M.statsGran = v || '';
    loadAnalytics();
  }
  function setStatsMarket(v) {
    M.statsMarket = ['in', 'out', 'none'].indexOf(v) >= 0 ? v : 'all';
    renderStatFilter(categoriesList());
    loadAnalytics();
  }
  function setStatsProfit(v) { M.statsProfit = v || 'all'; loadAnalytics(); }
  function setStatsCategory(v) { M.statsCategory = v || ''; loadAnalytics(); }
  function setStatsIncludeReturns(v) { M.statsIncludeReturns = !!v; loadAnalytics(); }
  function setStatsSearch(v) { M.statsSearch = v || ''; renderStatRankList(); }
  function setStatsMetric(metric) { M.statsMetric = metric || 'turnover'; renderStatKpis(); renderStatTrend(); renderStatRankList(); }
  function setDonutBy(mode) { M.statsDonutBy = mode === 'goods' ? 'goods' : 'category'; renderStatDonut(); }
  function setDonutCategory(name) {
    M.statsCategory = name || '';
    renderStatFilter(categoriesList());
    loadAnalytics();
  }
  function setStatsTab(tab) {
    M.statsTab = tab === 'goods' ? 'goods' : 'customer';
    if (M.statsTab === 'goods' && M.statsMetric === 'avg_order') M.statsMetric = 'turnover';
    renderStatFilter(categoriesList());
    renderStatKpis(); renderStatTrend(); renderStatRankList();
  }
  function breakdownRows(rows, mode, focus) {
    focus = focus || {};
    return (rows || []).map((row) => {
      const cur = row.current || {};
      const label = row.name;
      const sub = mode === 'customer'
        ? num(cur.orders) + ' 单 · 客单价 ￥' + money(cur.avg_order)
        : esc(row.code || '') + ' · ' + fmtQty(cur.qty, row);
      const filter = mode === 'customer'
        ? { customerNo: num(row.id), goodsId: num(focus.goodsId || 0) }
        : { customerNo: num(focus.customerNo || 0), goodsId: num(row.id) };
      return '<button type="button" class="sheet-item" onclick="Mobile.openStatLines(' + JSON.stringify(filter).replace(/"/g, '&quot;') + ')">' +
        '<span class="main"><span class="title">' + esc(label) + '</span><span class="sub">' + sub + '</span></span>' +
        '<span class="side"><b>￥' + money(cur.turnover) + '</b><span class="' + (num(cur.profit) < 0 ? 'neg' : 'pos') + '">毛利 ￥' + money(cur.profit) + '</span></span>' +
      '</button>';
    }).join('');
  }
  async function openCustomerAnalytics(customerNo, name) {
    openSheet(name || '客户分析', '<div class="loading-inline">正在读取客户商品明细…</div>');
    try {
      const data = await api('/analytics/customer?' + analyticsQuery({ customer_no: customerNo === 0 ? -1 : num(customerNo) }));
      const goods = breakdownRows(data.goods_breakdown || [], 'goods', { customerNo: num(customerNo), goodsId: 0 });
      $('sheetBody').innerHTML =
        '<div class="sheet-sub">占本期营业额 ' + pct(data.share || 0) + '</div>' +
        statMetricCards((data.totals && data.totals.current) || {}) +
        '<div class="section-title"><h2>商品明细</h2></div>' +
        '<div class="sheet-list">' + (goods || '<div class="empty">暂无商品明细</div>') + '</div>' +
        '<div class="sheet-actions"><button type="button" class="btn btn-primary" onclick="Mobile.openStatLines({customerNo:' + num(customerNo) + ',goodsId:0})">查看客户流水</button></div>';
    } catch (e) {
      $('sheetBody').innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }
  async function openGoodsAnalytics(goodsId, name) {
    openSheet(name || '商品分析', '<div class="loading-inline">正在读取商品客户明细…</div>');
    try {
      const data = await api('/analytics/goods?' + analyticsQuery({ goods_id: num(goodsId) }));
      const customers = breakdownRows(data.customer_breakdown || [], 'customer', { customerNo: 0, goodsId: num(goodsId) });
      $('sheetBody').innerHTML =
        '<div class="sheet-sub">占本期营业额 ' + pct(data.share || 0) + '</div>' +
        statMetricCards((data.totals && data.totals.current) || {}) +
        '<div class="section-title"><h2>购买客户</h2></div>' +
        '<div class="sheet-list">' + (customers || '<div class="empty">暂无购买客户</div>') + '</div>' +
        '<div class="sheet-actions"><button type="button" class="btn btn-primary" onclick="Mobile.openStatLines({customerNo:0,goodsId:' + num(goodsId) + '})">查看商品流水</button></div>';
    } catch (e) {
      $('sheetBody').innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }
  async function openStatLines(filter) {
    filter = filter || {};
    openSheet('单据流水', '<div class="loading-inline">正在读取流水…</div>');
    try {
      const customerNo = filter.customerNo === 0 ? -1 : num(filter.customerNo || 0);
      const query = analyticsQuery({ customer_no: customerNo, goods_id: num(filter.goodsId || 0), limit: 100 });
      const data = await api('/analytics/lines?' + query);
      const rows = data.list || [];
      $('sheetBody').innerHTML =
        '<div class="sheet-sub">共 ' + num(data.total) + ' 行，最近 ' + rows.length + ' 行</div>' +
        '<div class="sheet-list">' + (rows.length ? rows.map((row) => {
          const profit = num(row.profit);
          const returnBadge = row.is_return ? '<em class="pill pill-red">退货</em>' : '';
          return '<div class="line-row">' +
            '<div class="line-top"><span>' + esc(row.date) + ' · ' + esc(row.order_no) + '</span>' + returnBadge + '</div>' +
            '<div class="line-main"><span class="line-name">' + esc(row.goods_name || '') + '</span><span class="line-sub">' + esc(row.customer_name || '散客') + ' · ' + fmtQty(row.qty_base, row) + ' × ￥' + money(row.price) + '</span></div>' +
            '<div class="line-side"><b>￥' + money(row.turnover) + '</b><span class="' + (profit < 0 ? 'neg' : 'pos') + '">毛利 ￥' + money(profit) + '</span></div>' +
          '</div>';
        }).join('') : '<div class="empty">暂无流水</div>') + '</div>';
    } catch (e) {
      $('sheetBody').innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }

  /* ---------------- 更多 ---------------- */
  function renderMore(content) {
    const name = (M.user && (M.user.display_name || M.user.username)) || '管理员';
    const shop = (M.shop && M.shop.name) || '九源祥销售';
    const moreItem = (page, icon, label, desc) => canUsePage(page)
      ? '<button class="more-item" onclick="Mobile.go(\'' + page + '\')"><div class="more-icon">' + icon + '</div><div><div class="more-label">' + label + '</div><div class="more-desc">' + desc + '</div></div></button>'
      : '';
    content.innerHTML =
      '<div class="page-head"><div><h1>更多</h1><p>业务入口与账号信息</p></div></div>' +
      '<div class="profile-card"><div class="profile-name">' + esc(name) + '</div>' +
      '<div class="profile-sub">' + esc(shop) + ' · 手机端</div>' +
      '<div class="profile-actions"><button class="btn btn-sm" onclick="Mobile.logout()">退出登录</button></div></div>' +
      '<div class="section-title"><h2>业务功能</h2></div>' +
      '<div class="more-grid">' +
        moreItem('goods', '📦', '商品资料', '规格 · 单位 · 价格') +
        moreItem('purchases', '📥', '进货管理', '进货单 · 入库') +
        moreItem('stats', '📊', '经营统计', '营业额 · 利润 · 客户商品') +
        moreItem('customers', '👤', '客户管理', '资料 · 历史金额') +
      '</div>' +
      '<div class="section-title"><h2>说明</h2></div>' +
      '<div class="card" style="font-size:12px;color:var(--muted);line-height:1.8">手机端与电脑端、EXE 共用同一个服务器和数据库。手机端保存的订单会立即出现在电脑端“销售订单”里；电脑端修改的商品价格、客户资料，手机端刷新后同步显示。</div>';
  }

  /* ---------------- 弹层 ---------------- */
  function openSheet(title, html) {
    $('sheetTitle').textContent = title || '';
    const body = $('sheetBody');
    body.innerHTML = html || '';
    body.scrollTop = 0;
    $('sheetMask').classList.remove('hidden');
    $('sheet').classList.remove('hidden');
    document.body.classList.add('sheet-open');
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    $('sheetMask').classList.add('hidden');
    $('sheet').classList.add('hidden');
    document.body.classList.remove('sheet-open');
    document.body.style.overflow = '';
  }

  function escapeAttr(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
  }

  /* ---------------- 启动 ---------------- */
  function bindShell() {
    $('loginForm').addEventListener('submit', doLogin);
    document.querySelectorAll('.tab-item').forEach((el) => {
      el.addEventListener('click', () => go(el.dataset.page));
    });
    $('sheetClose').addEventListener('click', closeSheet);
    $('sheetMask').addEventListener('click', closeSheet);
    $('avatarBtn').addEventListener('click', () => go('more'));
    window.addEventListener('hashchange', () => {
      const page = parseHash();
      if (page && page !== M.page) go(page);
    });
  }
  async function boot() {
    bindViewport();
    bindShell();
    renderLoginAccounts();
    if (!M.token) { showLogin(''); return; }
    setLoading(true);
    try {
      await enterApp();
    } catch (e) {
      showLogin(e.message || '登录已过期');
    } finally {
      setLoading(false);
    }
  }

  window.Mobile = {
    go, logout, doLogin, refreshOrderNo,
    openCustomerPicker, chooseCustomer, openCustomerEdit, saveCustomer,
    pickGoodsName, chooseSpec, addGoodsToCart, addFromGoods, deleteGoods, removeCart, setQty, stepQty, setPrice, setUnit,
    openGoodsForm, addGoodsPackRow, removeGoodsPackRow, setGoodsBaseUnit, markGoodsBaseChips, syncGoodsPrice, saveGoodsForm,
    setMakeDate, setExpDate, focusSaleSearch, runSaleSearch,
    openVoiceSheet, voiceParse, voiceSet, voicePick, voiceConfirm, closeSheet,
    voiceUseCust, voiceSwap, voiceSwapPick, voiceSwapClose,
    toggleCartExp, toggleCartRow, openRowSpecPicker, changeRowSpec, commitQty, commitPrice,
    clearSale, saveSale, backToOrders,
    openOrderDetail, editOrder, voidOrder,
    startPurchase, choosePurchaseSpec, pickPurchaseName, removePurchaseItem, setPurchaseQty,
    togglePurchaseRow, openPurchaseRowSpec, changePurchaseRowSpec,
    stepPurchaseQty, setPurchasePrice, setPurchaseUnit, setPurchaseMakeDate, savePurchase, backToPurchases,
    openPurchaseDetail, voidPurchase,
    setStatsPeriod, setStatsCustomDate, setStatsCompare, setStatsSegment, setStatsMarket, setStatsGran, setStatsProfit,
    setStatsCategory, setStatsIncludeReturns, setStatsSearch, setStatsMetric, setStatsTab, resetStatsFilters,
    setDonutBy, setDonutCategory,
    openCustomerAnalytics, openGoodsAnalytics, openStatLines,
    loadSalesMore,
    closeSheet
  };

  boot();
})();

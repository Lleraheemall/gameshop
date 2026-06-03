const API = '/api';
const AUTH_KEY = 'gameshop_user';

const state = {
  games: [],
  cart: [],
  currentUser: null,
  sortOrder: 'asc',
  activeTab: 'catalog',
  openReviews: new Set(),
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const ICON_EDIT = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M11.333 2A1.886 1.886 0 0 1 14 4.667l-7 7-3.667 1 1-3.667 7-7Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/></svg>`;
const ICON_DELETE = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 4h10M6 4V3h4v1M5 4v8h6V4" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_CHEVRON = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" class="chevron"><path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;

function formatPrice(n) {
  return `$${Number(n).toFixed(2)}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

function isAdmin() {
  return state.currentUser?.role === 'admin';
}

function getCurrentUser() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw);
    return user?._id ? user : null;
  } catch {
    return null;
  }
}

function saveSession(user) {
  localStorage.setItem(AUTH_KEY, JSON.stringify(user));
  state.currentUser = user;
  updateAuthUI();
}

function clearSession() {
  localStorage.removeItem(AUTH_KEY);
  state.currentUser = null;
  updateAuthUI();
}

function applyRoleUI() {
  const admin = isAdmin();

  $$('.admin-only').forEach((el) => {
    el.classList.toggle('hidden', !admin);
  });

  if (!admin && state.activeTab === 'analytics') {
    switchTab('catalog');
  }

  if (state.games.length > 0) {
    renderGames(state.games);
  }
}

function updateAuthUI() {
  const user = state.currentUser;
  const guest = $('#auth-guest');
  const userBlock = $('#auth-user');

  if (user) {
    guest.classList.add('hidden');
    userBlock.classList.remove('hidden');
    const label =
      user.role === 'admin' ? `${user.username} (адмін)` : user.username;
    $('#auth-username').textContent = label;
  } else {
    guest.classList.remove('hidden');
    userBlock.classList.add('hidden');
  }

  applyRoleUI();

  if (state.activeTab === 'cart') {
    renderCart();
  }
}

function openAuthModal(tab = 'login') {
  switchAuthTab(tab);
  $('#login-error').classList.add('hidden');
  $('#register-error').classList.add('hidden');
  $('#auth-modal').showModal();
}

function switchAuthTab(tab) {
  $$('.auth-tab').forEach((btn) => {
    const active = btn.dataset.authTab === tab;
    btn.classList.toggle('auth-tab--active', active);
    btn.setAttribute('aria-selected', active);
  });
  $$('.auth-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.authPanel !== tab);
  });
}

function showFormError(el, message) {
  el.textContent = message;
  el.classList.remove('hidden');
}

function hideFormErrors() {
  $('#login-error').classList.add('hidden');
  $('#register-error').classList.add('hidden');
}

function showToast(message, type = 'info') {
  const toast = $('#toast');
  toast.textContent = message;
  toast.className = `toast-${type}`;
  toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.add('hidden'), 4200);
}

async function api(path, options = {}) {
  const user = getCurrentUser();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (user?._id) {
    headers['X-User-Id'] = user._id;
  }

  const res = await fetch(`${API}${path}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data.errors?.join('; ') ||
      data.message ||
      `Помилка ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

function switchTab(tabId) {
  if (tabId === 'analytics' && !isAdmin()) {
    showToast('Аналітика доступна лише адміністратору', 'error');
    return;
  }

  state.activeTab = tabId;
  $$('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('tab-active', active);
    btn.setAttribute('aria-selected', active);
  });
  $$('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `panel-${tabId}`);
  });
  if (tabId === 'cart') renderCart();
}

function updateCartBadge() {
  const count = state.cart.reduce((s, i) => s + i.quantity, 0);
  const badge = $('#cart-badge');
  if (count > 0) {
    badge.textContent = count;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

function syncCartStock() {
  let changed = false;

  state.cart = state.cart.filter((item) => {
    const game = state.games.find((g) => g._id === item._id);
    if (!game || game.stock < 1) {
      changed = true;
      return false;
    }
    if (item.stock !== game.stock) {
      item.stock = game.stock;
      changed = true;
    }
    if (item.quantity > game.stock) {
      item.quantity = game.stock;
      changed = true;
    }
    return true;
  });

  if (changed) updateCartBadge();
}

function addToCart(game) {
  const existing = state.cart.find((i) => i._id === game._id);
  if (existing) {
    if (existing.quantity >= game.stock) {
      showToast(`Доступно лише ${game.stock} ключ(ів) для «${game.title}»`, 'error');
      return;
    }
    existing.quantity += 1;
    existing.stock = game.stock;
  } else {
    if (game.stock < 1) {
      showToast(`«${game.title}» відсутня на складі`, 'error');
      return;
    }
    state.cart.push({
      _id: game._id,
      title: game.title,
      price: game.price,
      stock: game.stock,
      quantity: 1,
    });
  }
  updateCartBadge();
  showToast(`«${game.title}» у кошику`, 'success');
}

function renderCart() {
  syncCartStock();

  const list = $('#cart-list');
  const empty = $('#cart-empty');
  const clearBtn = $('#btn-clear-cart');
  const checkoutBtn = $('#btn-checkout');

  const user = getCurrentUser();
  const authInfo = $('#cart-auth-info');
  const authWarning = $('#cart-auth-warning');

  if (state.cart.length === 0) {
    list.classList.add('hidden');
    list.innerHTML = '';
    empty.classList.remove('hidden');
    clearBtn.classList.add('hidden');
    checkoutBtn.disabled = true;
    authInfo.classList.add('hidden');
    authWarning.classList.add('hidden');
    $('#cart-count').textContent = '0';
    $('#cart-total').textContent = formatPrice(0);
    return;
  }

  empty.classList.add('hidden');
  list.classList.remove('hidden');
  clearBtn.classList.remove('hidden');

  if (user) {
    authInfo.classList.remove('hidden');
    authWarning.classList.add('hidden');
    $('#cart-username').textContent = user.username;
    checkoutBtn.disabled = false;
  } else {
    authInfo.classList.add('hidden');
    authWarning.classList.remove('hidden');
    checkoutBtn.disabled = true;
  }

  let total = 0;
  let count = 0;

  list.innerHTML = state.cart
    .map((item) => {
      const sub = item.price * item.quantity;
      total += sub;
      count += item.quantity;
      const atMax = item.quantity >= item.stock;
      return `
        <li class="cart-item">
          <div class="cart-item__info">
            <h3 class="cart-item__title">${escapeHtml(item.title)}</h3>
            <p class="cart-item__sub">${formatPrice(item.price)} × ${item.quantity} = ${formatPrice(sub)}</p>
            <p class="cart-item__stock">Доступно ключів: ${item.stock}</p>
          </div>
          <div style="display:flex;align-items:center;gap:0.5rem;">
            <button type="button" class="btn btn-ghost cart-qty" style="width:2rem;padding:0;" data-id="${item._id}" data-delta="-1" aria-label="Менше">−</button>
            <span style="min-width:1.5rem;text-align:center;font-weight:500;">${item.quantity}</span>
            <button type="button" class="btn btn-ghost cart-qty" style="width:2rem;padding:0;" data-id="${item._id}" data-delta="1" aria-label="Більше" ${atMax ? 'disabled' : ''}>+</button>
          </div>
          <button type="button" class="btn-text cart-remove" data-id="${item._id}">Прибрати</button>
        </li>`;
    })
    .join('');

  $('#cart-count').textContent = String(count);
  $('#cart-total').textContent = formatPrice(total);

  list.querySelectorAll('.cart-qty').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const delta = Number(btn.dataset.delta);
      const item = state.cart.find((i) => i._id === id);
      if (!item) return;
      const next = item.quantity + delta;
      if (next < 1) {
        state.cart = state.cart.filter((i) => i._id !== id);
      } else if (next > item.stock) {
        showToast(`Максимум ${item.stock} ключ(ів) на складі`, 'error');
        return;
      } else {
        item.quantity = next;
      }
      updateCartBadge();
      renderCart();
    });
  });

  list.querySelectorAll('.cart-remove').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.cart = state.cart.filter((i) => i._id !== btn.dataset.id);
      updateCartBadge();
      renderCart();
    });
  });
}

async function loadGames() {
  const loading = $('#games-loading');
  const grid = $('#games-grid');
  const empty = $('#games-empty');

  loading.classList.remove('hidden');
  grid.innerHTML = '';
  empty.classList.add('hidden');

  const genre = $('#filter-genre').value;
  const params = new URLSearchParams();
  if (genre) params.set('genre', genre);
  params.set('sort', 'price');
  params.set('order', state.sortOrder);

  try {
    const { data } = await api(`/games?${params}`);
    state.games = data;
    syncCartStock();
    renderGames(data);
    if (data.length === 0) empty.classList.remove('hidden');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    loading.classList.add('hidden');
  }
}

function updateGenreFilter(genres) {
  const select = $('#filter-genre');
  const current = select.value;
  select.innerHTML =
    '<option value="">Усі жанри</option>' +
    genres
      .filter(Boolean)
      .map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`)
      .join('');
  if (current && genres.includes(current)) select.value = current;
}

async function loadGenreOptions() {
  try {
    const { data } = await api('/games');
    const genres = [...new Set(data.map((g) => g.genre))].sort();
    updateGenreFilter(genres);
  } catch {
    /* ignore */
  }
}

function renderStars(rating) {
  return '★'.repeat(rating) + '☆'.repeat(5 - rating);
}

function toggleReviews(gameId) {
  if (state.openReviews.has(gameId)) {
    state.openReviews.delete(gameId);
  } else {
    state.openReviews.add(gameId);
  }
  const panel = document.querySelector(`.reviews-panel[data-game-id="${gameId}"]`);
  const btn = document.querySelector(`.reviews-toggle[data-game-id="${gameId}"]`);
  if (panel && btn) {
    const open = state.openReviews.has(gameId);
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', open);
    btn.querySelector('.chevron')?.classList.toggle('is-open', open);
  }
}

function renderGames(games) {
  const grid = $('#games-grid');
  grid.innerHTML = games
    .map((game) => {
      const reviewsOpen = state.openReviews.has(game._id);
      const reviewCount = (game.reviews || []).length;
      const loggedIn = getCurrentUser();
      const reviewNameField = loggedIn
        ? `<input type="text" name="username" value="${escapeHtml(loggedIn.username)}" readonly class="input-field" title="Від імені вашого акаунта" />`
        : `<input type="text" name="username" placeholder="Ваш нік" required class="input-field" />`;
      const adminActions = isAdmin()
        ? `<div class="game-card__secondary">
            <button type="button" class="btn-icon edit-btn" data-id="${game._id}" title="Редагувати" aria-label="Редагувати">${ICON_EDIT}</button>
            <button type="button" class="btn-icon btn-icon--danger delete-btn" data-id="${game._id}" title="Видалити" aria-label="Видалити">${ICON_DELETE}</button>
          </div>`
        : '';
      return `
    <article class="game-card" data-id="${game._id}">
      <div class="game-card__body">
        <div class="game-card__top">
          <h2 class="game-card__title">${escapeHtml(game.title)}</h2>
          <span class="genre-tag">${escapeHtml(game.genre)}</span>
        </div>
        <p class="game-card__dev">${escapeHtml(game.developer || '—')}</p>
        <div class="game-card__meta">
          <p class="game-card__price">${formatPrice(game.price)}</p>
          <p class="game-card__stock">${game.stock} ключ(ів) на складі</p>
        </div>
        <div class="game-card__actions">
          <button type="button" class="btn btn-accent buy-btn" data-id="${game._id}">Купити</button>
          ${adminActions}
        </div>
      </div>
      <div class="reviews-block">
        <button type="button" class="reviews-toggle" data-game-id="${game._id}" aria-expanded="${reviewsOpen}">
          <span>Відгуки (${reviewCount})</span>
          ${ICON_CHEVRON}
        </button>
        <div class="reviews-panel" data-game-id="${game._id}" ${reviewsOpen ? '' : 'hidden'}>
          <ul class="review-list">
            ${
              reviewCount
                ? (game.reviews || [])
                    .map(
                      (r) => `
              <li class="review-item">
                <div class="review-item__head">
                  <span class="review-item__user">${escapeHtml(r.username)}</span>
                  <span class="review-item__rating">${renderStars(r.rating)}</span>
                </div>
                <p class="review-item__text">${escapeHtml(r.comment || '')}</p>
              </li>`
                    )
                    .join('')
                : '<li class="review-empty">Ще немає відгуків</li>'
            }
          </ul>
          <form class="review-form" data-id="${game._id}">
            ${reviewNameField}
            <select name="rating" required class="control" style="width:100%;">
              ${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${n} зірок</option>`).join('')}
            </select>
            <textarea name="comment" rows="2" placeholder="Коментар (необовʼязково)" class="input-field resize-none"></textarea>
            <button type="submit" class="btn btn-ghost" style="width:100%;">Написати відгук</button>
          </form>
        </div>
      </div>
    </article>`;
    })
    .join('');

  grid.querySelectorAll('.reviews-toggle').forEach((btn) => {
    const id = btn.dataset.gameId;
    if (state.openReviews.has(id)) {
      btn.querySelector('.chevron')?.classList.add('is-open');
    }
    btn.addEventListener('click', () => toggleReviews(id));
  });

  grid.querySelectorAll('.buy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const game = state.games.find((g) => g._id === btn.dataset.id);
      if (game) addToCart(game);
    });
  });

  grid.querySelectorAll('.delete-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Видалити цю гру?')) return;
      try {
        await api(`/games/${btn.dataset.id}`, { method: 'DELETE' });
        showToast('Гру видалено', 'success');
        state.openReviews.delete(btn.dataset.id);
        state.cart = state.cart.filter((i) => i._id !== btn.dataset.id);
        updateCartBadge();
        loadGames();
        loadGenreOptions();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  grid.querySelectorAll('.edit-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const game = state.games.find((g) => g._id === btn.dataset.id);
      if (!game) return;
      $('#edit-game-id').value = game._id;
      $('#edit-title').value = game.title;
      $('#edit-genre').value = game.genre;
      $('#edit-price').value = game.price;
      $('#edit-stock').value = game.stock;
      $('#edit-developer').value = game.developer || '';
      $('#edit-modal').showModal();
    });
  });

  grid.querySelectorAll('.review-form').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = form.dataset.id;
      const fd = new FormData(form);
      try {
        await api(`/games/${id}/reviews`, {
          method: 'POST',
          body: JSON.stringify({
            username: fd.get('username'),
            rating: Number(fd.get('rating')),
            comment: fd.get('comment') || '',
          }),
        });
        showToast('Відгук додано', 'success');
        state.openReviews.add(id);
        form.reset();
        loadGames();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

async function checkout() {
  const user = getCurrentUser();
  if (!user) {
    showToast('Увійдіть або зареєструйтесь, щоб оформити замовлення', 'error');
    openAuthModal('login');
    return;
  }
  if (state.cart.length === 0) return;

  try {
    const body = {
      userId: user._id,
      games: state.cart.map((i) => ({
        gameId: i._id,
        quantity: i.quantity,
      })),
    };
    const { data } = await api('/orders', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    showToast(`Замовлення оформлено — ${formatPrice(data.totalAmount)}`, 'success');
    state.cart = [];
    updateCartBadge();
    renderCart();
    loadGames();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAnalytics() {
  if (!isAdmin()) {
    showToast('Аналітика доступна лише адміністратору', 'error');
    return;
  }

  const loading = $('#analytics-loading');
  const content = $('#analytics-content');
  const placeholder = $('#analytics-placeholder');

  loading.classList.remove('hidden');
  content.classList.add('hidden');
  placeholder.classList.add('hidden');

  try {
    const { data } = await api('/analytics/stats');
    $('#stat-revenue').textContent = formatPrice(data.totalRevenue);
    $('#stat-orders-count').textContent = String(data.completedOrdersCount ?? 0);
    $('#stat-total-users').textContent = String(data.totalUsers ?? 0);
    $('#stat-total-orders').textContent = String(data.totalOrders ?? 0);

    const lowStockEl = $('#low-stock-list');
    if (!data.lowStockGames?.length) {
      lowStockEl.innerHTML =
        '<p class="empty-state" style="padding:1rem;">Усі ігри мають достатній запас ключів</p>';
    } else {
      lowStockEl.innerHTML = data.lowStockGames
        .map(
          (g) => `
        <div class="low-stock-item">
          <div>
            <span class="low-stock-item__title">${escapeHtml(g.title)}</span>
            <span class="low-stock-item__meta"> · ${escapeHtml(g.genre)} · ${escapeHtml(g.developer || '—')}</span>
          </div>
          <span class="low-stock-item__stock">${g.stock} ключ(ів)</span>
        </div>`
        )
        .join('');
    }

    const topGrid = $('#top-games-grid');
    if (!data.topGames?.length) {
      topGrid.innerHTML =
        '<p class="empty-state" style="grid-column:1/-1;">Немає даних про продажі</p>';
    } else {
      topGrid.innerHTML = data.topGames
        .map(
          (g, i) => `
        <article class="top-game-card">
          <p class="top-game-card__rank">#${i + 1}</p>
          <h3 class="top-game-card__title">${escapeHtml(g.title)}</h3>
          <p class="top-game-card__genre">${escapeHtml(g.genre)}</p>
          <p class="top-game-card__sold">${g.totalSold} <span>продано</span></p>
        </article>`
        )
        .join('');
    }

    content.classList.remove('hidden');
  } catch (err) {
    showToast(err.message, 'error');
    placeholder.classList.remove('hidden');
  } finally {
    loading.classList.add('hidden');
  }
}

function updateSortLabel() {
  const btn = $('#btn-sort-price');
  btn.textContent =
    state.sortOrder === 'asc' ? 'Ціна: зростання' : 'Ціна: спадання';
}

function initTabs() {
  $$('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

function initCatalog() {
  $('#filter-genre').addEventListener('change', loadGames);

  $('#btn-sort-price').addEventListener('click', () => {
    state.sortOrder = state.sortOrder === 'asc' ? 'desc' : 'asc';
    updateSortLabel();
    loadGames();
  });

  $('#btn-open-add-game').addEventListener('click', () => {
    if (!isAdmin()) {
      showToast('Додавати ігри може лише адміністратор', 'error');
      return;
    }
    $('#add-game-modal').showModal();
  });

  $('#btn-cancel-add').addEventListener('click', () => {
    $('#add-game-modal').close();
  });

  $('#form-add-game').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!isAdmin()) {
      showToast('Додавати ігри може лише адміністратор', 'error');
      return;
    }
    const fd = new FormData(e.target);
    try {
      await api('/games', {
        method: 'POST',
        body: JSON.stringify({
          title: fd.get('title'),
          genre: fd.get('genre'),
          developer: fd.get('developer') || '',
          price: Number(fd.get('price')),
          stock: Number(fd.get('stock')),
        }),
      });
      showToast('Гру додано', 'success');
      e.target.reset();
      $('#add-game-modal').close();
      await loadGenreOptions();
      loadGames();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('#form-edit-game').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('#edit-game-id').value;
    try {
      await api(`/games/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: $('#edit-title').value,
          genre: $('#edit-genre').value,
          developer: $('#edit-developer').value,
          price: Number($('#edit-price').value),
          stock: Number($('#edit-stock').value),
        }),
      });
      showToast('Зміни збережено', 'success');
      $('#edit-modal').close();
      loadGenreOptions();
      loadGames();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('#btn-cancel-edit').addEventListener('click', () => {
    $('#edit-modal').close();
  });
}

function initAuth() {
  $('#btn-open-login').addEventListener('click', () => openAuthModal('login'));
  $('#btn-open-register').addEventListener('click', () => openAuthModal('register'));
  $('#btn-cart-login').addEventListener('click', () => openAuthModal('login'));

  $$('.auth-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
  });

  const closeAuth = () => {
    hideFormErrors();
    $('#auth-modal').close();
  };

  $('#btn-cancel-auth').addEventListener('click', closeAuth);
  $$('.btn-cancel-auth').forEach((btn) => btn.addEventListener('click', closeAuth));

  $('#btn-logout').addEventListener('click', () => {
    clearSession();
    showToast('Ви вийшли з акаунта', 'info');
  });

  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideFormErrors();
    const fd = new FormData(e.target);
    const email = (fd.get('email') || '').toString().trim();
    const password = (fd.get('password') || '').toString();

    if (!email || !password) {
      showFormError($('#login-error'), 'Введіть email (або імʼя) та пароль');
      return;
    }

    try {
      const { data } = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      saveSession(data);
      e.target.reset();
      closeAuth();
      showToast(`Вітаємо, ${data.username}!`, 'success');
    } catch (err) {
      showFormError($('#login-error'), err.message);
    }
  });

  $('#form-register').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideFormErrors();
    const fd = new FormData(e.target);
    try {
      const { data } = await api('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username: fd.get('username'),
          email: fd.get('email'),
          password: fd.get('password'),
        }),
      });
      saveSession(data);
      e.target.reset();
      closeAuth();
      showToast(`Акаунт створено. Вітаємо, ${data.username}!`, 'success');
    } catch (err) {
      showFormError($('#register-error'), err.message);
    }
  });
}

function initCart() {
  $('#btn-checkout').addEventListener('click', checkout);
  $('#btn-clear-cart').addEventListener('click', () => {
    state.cart = [];
    updateCartBadge();
    renderCart();
    showToast('Кошик очищено', 'info');
  });
}

function initAnalytics() {
  $('#btn-load-analytics').addEventListener('click', loadAnalytics);
}

async function init() {
  state.currentUser = getCurrentUser();
  initTabs();
  updateAuthUI();
  initAuth();
  initCatalog();
  initCart();
  initAnalytics();
  updateSortLabel();
  await loadGenreOptions();
  await loadGames();
}

init();

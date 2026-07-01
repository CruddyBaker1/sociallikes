(function () {
    'use strict';

    const STORAGE_KEY = 'sociallikes_data';
    const ORDER_EVENTS_KEY = 'sociallikes_order_events';
    const KING_COST = 35;
    const KING_BONUS = 15;
    const DICE_WIN_SUM = 8;
    const START_HEARTS = 5;
    const GUEST_WELCOME_KEY = 'sociallikes_guest_welcome_shown';
    const MAX_ACTIVE_TASKS = 3;
    const FINE_AMOUNT = 5;
    const PENALTY_TYPES = ['like', 'like_photo', 'like_video', 'sub'];

    const TASK_TYPES = {
        repost:  { label: 'Репост записи на стену', reward: 2.5, block: 'repost' },
        like:    { label: 'Лайк записи на стене', reward: 1, block: 'like' },
        like_photo: { label: 'Лайк фотографии', reward: 1, block: 'like' },
        like_video: { label: 'Лайк видеозаписи', reward: 1, block: 'like' },
        sub:     { label: 'Отправить заявку в друзья', reward: 3.5, block: 'sub' },
        group:   { label: 'Подписаться на группу', reward: 4.5, block: 'group' },
        comment: { label: 'Оставить комментарий под записью', reward: 2.5, block: 'comment' }
    };

    const TASK_KIND_BY_TYPE = {
        like: 'wall',
        comment: 'wall',
        repost: 'wall',
        like_photo: 'photo',
        like_video: 'video',
        group: 'group',
        sub: 'profile'
    };

    const TASK_URL_ERRORS = {
        like: 'Для лайка нужна ссылка на запись, например vk.com/wall-123_456',
        comment: 'Для комментария нужна ссылка на запись, например vk.com/wall-123_456',
        repost: 'Для репоста нужна ссылка на запись, например vk.com/wall-123_456',
        like_photo: 'Для лайка нужна ссылка на фото, например vk.com/photo-123_456',
        like_video: 'Для лайка нужна ссылка на видео, например vk.com/video-123_456',
        group: 'Для подписки нужна ссылка на группу, например vk.com/club123',
        sub: 'Для заявки в друзья нужна ссылка на страницу, например vk.com/username'
    };

    const BLOCKS = [
        { id: 'repost',  title: 'Обмен репостами',   btn: 'Получить репосты!' },
        { id: 'like',    title: 'Обмен лайками',     btn: 'Получить лайки!' },
        { id: 'sub',     title: 'Обмен подписчиками', btn: 'Получить подписчиков!' },
        { id: 'group',   title: 'Обмен участниками', btn: 'Получить участников!' },
        { id: 'comment', title: 'Обмен комментариями', btn: 'Получить комментарии!' }
    ];

    const DEMO_TASK_URLS = new Set([
        'vk.com/wall-123_456',
        'vk.com/wall-789_012',
        'vk.com/wall-111_222',
        'vk.com/photo-333_444',
        'vk.com/username',
        'vk.com/id100',
        'vk.com/club500',
        'vk.com/public777',
        'vk.com/wall-888_999',
        'vk.com/wall-777_888'
    ]);

    const BLOCK_PLACEHOLDER_LABELS = {
        repost: ['Репост записи на стену'],
        like: ['Лайк записи на стене', 'Лайк фотографии'],
        sub: ['Отправить заявку в друзья'],
        group: ['Подписаться на группу'],
        comment: ['Оставить комментарий под записью']
    };

    const COMMENT_TONES = {
        positive: { label: 'Положительные', badge: 'Позитив' },
        negative: { label: 'Негативные', badge: 'Негатив' }
    };

    let commentToneFilter = 'positive';

    const LIKE_ORDER_TABS = {
        photo: {
            label: 'Фотографии',
            type: 'like_photo',
            placeholder: 'vk.com/photo-123_456',
            example: 'vk.com/photo590485958_265',
            instructions: [
                'Откройте нужную фотографию ВКонтакте.',
                'Скопируйте адрес страницы из строки браузера.',
                'Вставьте ссылку в поле ниже — например, <code>vk.com/photo590485958_265</code>.'
            ]
        },
        wall: {
            label: 'Записи на стене',
            type: 'like',
            placeholder: 'vk.com/wall-123_456',
            example: 'vk.com/wall-123_456',
            instructions: [
                'Откройте запись на стене пользователя или группы.',
                'Скопируйте ссылку на запись из адресной строки.',
                'Вставьте ссылку ниже — например, <code>vk.com/wall-123_456</code>.'
            ]
        },
        video: {
            label: 'Видеозаписи',
            type: 'like_video',
            placeholder: 'vk.com/video-123_456',
            example: 'vk.com/video-123_456',
            instructions: [
                'Откройте видеозапись ВКонтакте.',
                'Скопируйте адрес страницы из строки браузера.',
                'Вставьте ссылку ниже — например, <code>vk.com/video-123_456</code>.'
            ]
        }
    };

    const ORDER_SPEED_OPTIONS = [
        { value: 'slow', label: 'Медленная' },
        { value: 'medium', label: 'Средняя' },
        { value: 'fast', label: 'Быстрая' }
    ];


    let state = loadState();
    let kingAttempt = null;

    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const data = JSON.parse(raw);
                normalizeTasks(data);
                return data;
            }
        } catch (_) { /* ignore */ }
        return null;
    }

    function getTaskTarget(task) {
        return task.target ?? 1;
    }

    function getTaskCompleted(task) {
        return task.completed ?? (task.taken ? 1 : 0);
    }

    function isTaskActive(task) {
        return getTaskCompleted(task) < getTaskTarget(task);
    }

    function normalizeTasks(data) {
        if (!data?.tasks) return;
        data.tasks = data.tasks.filter(t => !DEMO_TASK_URLS.has(t.url));
        data.tasks.forEach(t => {
            if (t.target == null) t.target = 1;
            if (t.completed == null) t.completed = t.taken ? 1 : 0;
            if (t.type === 'comment' && !t.commentTone) t.commentTone = 'positive';
        });
        consolidateDuplicateOrders(data);
        if (!Array.isArray(data.activeTaskIds)) {
            data.activeTaskIds = data.activeTaskId ? [data.activeTaskId] : [];
            delete data.activeTaskId;
        }
        syncKingFromUser(data);
        if (!Array.isArray(data.completedActions)) data.completedActions = [];
        if (data.subExchangeAgreed == null) data.subExchangeAgreed = false;
        if (data.user) {
            if (data.user.welcomeShown == null) {
                data.user.welcomeShown = Boolean(data.user.lastDailyBonusDate);
            }
            delete data.user.lastDailyBonusDate;
        }
    }

    function consolidateDuplicateOrders(data) {
        const groups = new Map();
        const toRemove = new Set();

        for (const task of data.tasks) {
            if (!isTaskActive(task)) continue;
            const key = `${task.author}|${task.type}|${task.url}|${task.extra || ''}|${task.commentTone || 'positive'}`;
            if (!groups.has(key)) {
                groups.set(key, task);
            } else {
                const lead = groups.get(key);
                lead.target = getTaskTarget(lead) + getTaskTarget(task);
                lead.completed = getTaskCompleted(lead) + getTaskCompleted(task);
                toRemove.add(task.id);
            }
        }

        if (toRemove.size) {
            data.tasks = data.tasks.filter(t => !toRemove.has(t.id));
        }

        data.tasks = data.tasks.filter(t => isTaskActive(t));
    }

    function saveState() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    function initState(vkUrl, login, extra = {}) {
        const name = login || vkUrl.replace(/^https?:\/\/(www\.)?(vk\.com|vk\.ru|m\.vk\.com|m\.vk\.ru)\//i, '').replace(/\/$/, '');
        const existing = state?.user?.login === name ? state : null;
        state = {
            user: {
                login: name,
                vkUrl,
                displayName: extra.displayName || name,
                userId: extra.userId || null,
                photoUrl: extra.photoUrl || existing?.user?.photoUrl || null,
                verified: true,
                hearts: existing?.user?.hearts ?? START_HEARTS,
                fines: existing?.user?.fines ?? 0,
                welcomeShown: existing?.user?.welcomeShown ?? false
            },
            tasks: existing?.tasks ?? seedTasks(),
            king: existing?.king ?? {
                login: 'Мария_ВК',
                displayName: 'Мария ВК',
                vkUrl: 'https://vk.com/id1',
                wins: 1,
                gender: 'f'
            },
            activeTaskIds: existing?.activeTaskIds ?? [],
            subExchangeAgreed: existing?.subExchangeAgreed ?? false,
            completedActions: existing?.completedActions ?? []
        };
        saveState();
    }

    function seedTasks() {
        return [];
    }

    function requireAuth() {
        if (!state?.user?.verified) {
            window.location.href = 'index.html';
            return false;
        }
        return true;
    }

    function heartIcon() {
        return '<span class="heart" aria-hidden="true">❤</span>';
    }

    function formatReward(n) {
        return n % 1 ? n.toFixed(1) : String(n);
    }

    function heartsWord(n) {
        const mod10 = n % 10;
        const mod100 = n % 100;
        if (mod100 >= 11 && mod100 <= 14) return 'сердечек';
        if (mod10 === 1) return 'сердечко';
        if (mod10 >= 2 && mod10 <= 4) return 'сердечка';
        return 'сердечек';
    }

    const MAX_TASK_QUANTITY = 10000;

    function parseQuantity(value) {
        const qty = parseInt(String(value).trim(), 10);
        if (!Number.isFinite(qty) || qty < 1) return null;
        if (qty > MAX_TASK_QUANTITY) return null;
        return qty;
    }

    function getTaskTotalCost(type, quantity) {
        return TASK_TYPES[type].reward * quantity;
    }

    function updateCreateFormCostHint() {
        const typeSelect = document.getElementById('taskType');
        const qtyInput = document.getElementById('taskQuantity');
        const hint = document.getElementById('taskCostHint');
        if (!typeSelect || !qtyInput || !hint) return;

        const quantity = parseQuantity(qtyInput.value) || 1;
        const unitReward = TASK_TYPES[typeSelect.value].reward;
        const total = getTaskTotalCost(typeSelect.value, quantity);

        hint.innerHTML = quantity > 1
            ? `Итого: ${formatReward(total)} ${heartIcon()} (${quantity} × ${formatReward(unitReward)} ${heartIcon()})`
            : `Стоимость: ${formatReward(total)} ${heartIcon()}`;
    }

    function getTasksForBlock(blockId, toneFilter) {
        return state.tasks.filter(t => {
            if (!isTaskActive(t) || TASK_TYPES[t.type]?.block !== blockId) return false;
            if (blockId === 'comment') {
                const tone = t.commentTone || 'positive';
                return tone === (toneFilter ?? commentToneFilter);
            }
            return true;
        });
    }

    async function copyToClipboard(text) {
        const value = String(text || '').trim();
        if (!value) {
            toast('Нет текста для копирования', 'error');
            return false;
        }
        try {
            await navigator.clipboard.writeText(value);
            toast('Текст скопирован', 'success');
            return true;
        } catch (_) {
            const ta = document.createElement('textarea');
            ta.value = value;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            if (ok) toast('Текст скопирован', 'success');
            else toast('Не удалось скопировать текст', 'error');
            return ok;
        }
    }

    function getSelectedCommentTone(root = document) {
        const checked = root.querySelector('input[name="comment_tone"]:checked');
        return checked?.value === 'negative' ? 'negative' : 'positive';
    }

    function renderCommentToneSelectorHtml(name = 'comment_tone', selected = 'positive') {
        return `
            <div class="comment-tone" role="radiogroup" aria-label="Тип комментария">
                <label class="comment-tone__option">
                    <input type="radio" name="${name}" value="positive"${selected === 'positive' ? ' checked' : ''}>
                    <span class="comment-tone__label">Положительные комментарии</span>
                </label>
                <label class="comment-tone__option">
                    <input type="radio" name="${name}" value="negative"${selected === 'negative' ? ' checked' : ''}>
                    <span class="comment-tone__label">Негативные комментарии</span>
                </label>
            </div>
        `;
    }

    function renderCommentCopyFieldHtml(task) {
        if (!task.extra) return '';
        const tone = task.commentTone || 'positive';
        const toneMeta = COMMENT_TONES[tone] || COMMENT_TONES.positive;
        return `
            <span class="exchange-block__tone-badge exchange-block__tone-badge--${tone}">${toneMeta.badge}</span>
            <div class="exchange-block__copy-field">
                <p class="exchange-block__copy-text">${escapeHtml(task.extra)}</p>
                <button type="button" class="exchange-block__copy-btn" data-copy-task="${task.id}" title="Скопировать текст комментария">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <rect x="9" y="9" width="13" height="13" rx="2" stroke="currentColor" stroke-width="2"/>
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="2"/>
                    </svg>
                    Копировать
                </button>
            </div>
        `;
    }

    function renderHeader() {
        const balanceEl = document.getElementById('balanceAmount');
        if (balanceEl) balanceEl.textContent = formatReward(state.user.hearts);
    }

    function getUserInitial(name) {
        return (name || '?').trim()[0].toUpperCase();
    }

    function profileUsersIcon() {
        return '<svg class="profile-card__icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="9" cy="7" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20C3 16.6863 5.68629 14 9 14C11.2 14 13.1 15.1 14.2 16.8"/><path d="M14 20C14 17.7909 15.7909 16 18 16C19.5 16 20.8 16.7 21.6 17.8"/></svg>';
    }

    function getActiveOrdersCount() {
        return state.tasks.filter(t => t.author === state.user.login && isTaskActive(t)).length;
    }

    const VK_NO_PHOTO = 'https://vk.com/images/camera_100.png';

    function renderProfileAvatar(user) {
        const src = user.photoUrl || VK_NO_PHOTO;
        return `<img class="profile-card__avatar-img" src="${escapeHtml(src)}" alt="" width="50" height="50" loading="lazy">`;
    }

    function kingDisplayName(king) {
        return king.displayName || king.login;
    }

    function renderKingAvatar(king, className = 'king-card__avatar') {
        if (king.photoUrl) {
            const src = escapeHtml(king.photoUrl);
            return `<div class="${className}"><img class="${className}-img" src="${src}" alt="" loading="lazy"></div>`;
        }
        const initial = getUserInitial(kingDisplayName(king));
        return `<div class="${className}" aria-hidden="true">${initial}</div>`;
    }

    function syncKingFromUser(data = state) {
        if (!data?.king || !data?.user || data.king.login !== data.user.login) return;
        if (data.user.displayName) data.king.displayName = data.user.displayName;
        if (data.user.photoUrl) data.king.photoUrl = data.user.photoUrl;
        if (data.user.userId) data.king.userId = data.user.userId;
    }

    async function refreshUserProfile() {
        const { userId, vkUrl, photoUrl } = state.user;
        if (photoUrl || (!userId && !vkUrl)) return;

        try {
            const params = userId
                ? `userId=${encodeURIComponent(userId)}`
                : `vkUrl=${encodeURIComponent(vkUrl)}`;
            const res = await fetch(`${API_BASE}/api/user/avatar?${params}`);
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.photoUrl) return;

            let changed = false;
            if (data.photoUrl !== photoUrl) {
                state.user.photoUrl = data.photoUrl;
                changed = true;
            }
            if (data.userId && !state.user.userId) {
                state.user.userId = data.userId;
                changed = true;
            }
            if (data.displayName && !state.user.displayName) {
                state.user.displayName = data.displayName;
                changed = true;
            }
            if (changed) {
                saveState();
                renderProfileCard();
                if (state.king.login === state.user.login) {
                    syncKingFromUser();
                    renderKing();
                }
            }
        } catch (_) { /* сервер недоступен — открывайте кабинет через npm start */ }
    }

    function renderProfileCard() {
        const el = document.getElementById('profileCard');
        if (!el) return;

        const u = state.user;
        const displayName = u.displayName || u.login;
        const fines = u.fines ?? 0;
        const finesText = fines > 0 ? `-${formatReward(fines)}` : formatReward(fines);
        const activeCount = getActiveOrdersCount();

        el.innerHTML = `
            <div class="profile-card__top">
                <div class="profile-card__avatar">${renderProfileAvatar(u)}</div>
                <div class="profile-card__info">
                    <h2 class="profile-card__name">${escapeHtml(displayName)}</h2>
                </div>
            </div>
            <p class="profile-card__fine">
                <span class="profile-card__fine-label">Штраф:</span>
                ${profileUsersIcon()}
                <span class="profile-card__fine-value">${finesText}</span>
            </p>
            <nav class="profile-card__links" aria-label="Действия профиля">
                <button type="button" class="profile-card__link" id="profileActiveOrders">
                    Активные заказы${activeCount > 0 ? ` <span class="profile-card__badge">${activeCount}</span>` : ''}
                </button>
                <a href="index.html" class="profile-card__link">Подключить приложение для проверки</a>
            </nav>
        `;

        document.getElementById('profileActiveOrders')?.addEventListener('click', openActiveOrdersModal);
    }

    function publishTask(type, url, extra, quantity = 1, commentTone = 'positive') {
        const qty = parseQuantity(quantity) ?? 1;
        const reward = TASK_TYPES[type].reward;
        const totalCost = getTaskTotalCost(type, qty);

        if (!url) return { success: false, msg: 'Введите ссылку' };

        let normalizedUrl;
        try {
            normalizedUrl = validateTaskUrl(type, url);
        } catch (err) {
            return { success: false, msg: err.message };
        }

        if (qty < 1) return { success: false, msg: 'Укажите количество от 1' };
        if (type === 'comment' && !String(extra || '').trim()) {
            return { success: false, msg: 'Введите текст комментария для копирования' };
        }
        if (state.user.hearts < totalCost) {
            return { success: false, msg: `Недостаточно сердечек! Нужно ${formatReward(totalCost)}` };
        }

        state.user.hearts -= totalCost;
        state.tasks.unshift({
            id: 't' + Date.now(),
            author: state.user.login,
            type,
            url: normalizedUrl,
            extra: extra || '',
            commentTone: type === 'comment' ? commentTone : undefined,
            reward,
            target: qty,
            completed: 0
        });
        saveState();

        const msg = qty > 1
            ? `Заказ на ${qty} шт. опубликован! Списано ${formatReward(totalCost)} ❤`
            : 'Задание опубликовано!';
        return { success: true, msg };
    }

    function normalizeProfilePath(url) {
        const normalized = normalizeVkUrl(url);
        if (!normalized) return null;
        try {
            return new URL(normalized).pathname.replace(/^\/+/, '').toLowerCase();
        } catch (_) {
            return null;
        }
    }

    function isOwnProfileUrl(url) {
        if (!state?.user) return false;
        const path = normalizeProfilePath(url);
        if (!path) return false;
        const login = String(state.user.login || '').toLowerCase();
        const vkPath = normalizeProfilePath(state.user.vkUrl);
        const userIdPath = state.user.userId ? `id${state.user.userId}` : null;
        return path === login || path === vkPath || path === userIdPath;
    }

    async function checkTaskTarget(type, url) {
        try {
            const data = await apiPost('/api/task/check', { type, url });
            return { ok: true, url: data.url || url };
        } catch (err) {
            if (err.closed) {
                const msg = isOwnProfileUrl(url)
                    ? 'Ваша страница закрыта. Откройте её в настройках приватности ВКонтакте — иначе другие не смогут отправить заявку в друзья.'
                    : (err.hint || err.message);
                return { ok: false, msg };
            }
            return {
                ok: false,
                msg: err.message || err.hint || 'Не удалось проверить ссылку'
            };
        }
    }

    async function submitPublishTask(type, url, extra, quantity, commentTone, onSuccess) {
        const check = await checkTaskTarget(type, url);
        if (!check.ok) {
            toast(check.msg, 'error');
            return false;
        }

        const res = publishTask(type, check.url || url, extra, quantity, commentTone);
        if (res.success) {
            onSuccess?.();
            renderAll();
            openPublishCongratsModal(type, quantity);
            return true;
        }

        toast(res.msg, 'error');
        return false;
    }

    function deleteMyTask(taskId) {
        const task = state.tasks.find(t => t.id === taskId);
        if (!task || task.author !== state.user.login || !isTaskActive(task)) return;

        const remaining = getTaskTarget(task) - getTaskCompleted(task);
        state.user.hearts += task.reward * remaining;
        state.tasks = state.tasks.filter(t => t.id !== taskId);
        saveState();
        toast('Заказ отменён, сердечки возвращены', 'success');
        renderAll();
    }

    function refillOrder(taskId, quantity) {
        const task = state.tasks.find(t => t.id === taskId);
        if (!task || task.author !== state.user.login || !isTaskActive(task)) {
            return { success: false, msg: 'Заказ не найден' };
        }

        const qty = parseQuantity(quantity);
        if (!qty) return { success: false, msg: 'Укажите количество от 1 до ' + MAX_TASK_QUANTITY };

        const totalCost = task.reward * qty;
        if (state.user.hearts < totalCost) {
            return { success: false, msg: `Недостаточно сердечек! Нужно ${formatReward(totalCost)}` };
        }

        state.user.hearts -= totalCost;
        task.target = getTaskTarget(task) + qty;
        saveState();
        return {
            success: true,
            msg: `Заказ пополнен на ${qty} шт. Списано ${formatReward(totalCost)} ${heartIcon()}`
        };
    }

    function pushOrderCompletedEvent(task) {
        try {
            const events = JSON.parse(localStorage.getItem(ORDER_EVENTS_KEY) || '[]');
            events.push({
                author: task.author,
                type: task.type,
                url: task.url,
                target: getTaskTarget(task),
                at: Date.now()
            });
            localStorage.setItem(ORDER_EVENTS_KEY, JSON.stringify(events));
        } catch (_) { /* ignore */ }
    }

    function getTaskTypeLabel(type) {
        const meta = TASK_TYPES[type];
        return meta ? meta.label.toLowerCase() : 'действий';
    }

    function getOrderProgressVerb(type) {
        const verbs = {
            like: 'Лайкнули',
            like_photo: 'Лайкнули',
            like_video: 'Лайкнули',
            repost: 'Репостнули',
            sub: 'Подписались',
            group: 'Вступили',
            comment: 'Прокомментировали'
        };
        return verbs[type] || 'Выполнено';
    }

    function orderTypeIcon(type) {
        const icons = {
            like: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/></svg>',
            like_photo: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
            like_video: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>',
            repost: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
            sub: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="9" cy="7" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20C3 16.6863 5.68629 14 9 14C11.2 14 13.1 15.1 14.2 16.8"/><path d="M14 20C14 17.7909 15.7909 16 18 16C19.5 16 20.8 16.7 21.6 17.8"/></svg>',
            group: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
            comment: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
        };
        return icons[type] || icons.like;
    }

    function getMyActiveOrders() {
        return state.tasks.filter(t => t.author === state.user.login && isTaskActive(t));
    }

    function isActiveOrdersModalOpen() {
        const overlay = document.getElementById('modalOverlay');
        return overlay?.classList.contains('modal-overlay--open')
            && overlay.querySelector('.modal--orders');
    }

    function shouldShowWelcomeModal() {
        return !state.user.welcomeShown;
    }

    function renderWelcomeModalHtml(hearts) {
        return `
            <div class="modal__header modal__header--welcome">
                <h3 class="modal__header-title">Добро пожаловать на SocialLikes!</h3>
                <button type="button" class="modal__close" data-close-modal aria-label="Закрыть">&times;</button>
            </div>
            <div class="modal__body modal__body--welcome">
                <div class="welcome-balance" aria-label="Баланс сердечек">
                    <span class="welcome-balance__icon" aria-hidden="true">❤</span>
                    <span class="welcome-balance__amount">${hearts}</span>
                    <span class="welcome-balance__label">сердечек на балансе</span>
                </div>
                <p>На вашем балансе сейчас <strong>${hearts} ${heartsWord(hearts)}</strong> — ими оплачиваются лайки, репосты, подписчики и другие задания.</p>
                <p class="welcome-bonus">
                    <span class="welcome-bonus__badge">Стартовый бонус</span>
                    При регистрации вы получаете <strong>${START_HEARTS} сердечек</strong> — используйте их для первых заказов.
                </p>
                <p>SocialLikes — бесплатный обмен активностью с реальными пользователями ВКонтакте. Выполняйте задания других — получайте лайки и подписчиков на свои посты.</p>
            </div>
            <div class="modal__footer">
                <button type="button" class="btn btn--primary" data-close-modal>Отлично, начнём!</button>
            </div>
        `;
    }

    function openSubExchangeConsentModal(onAgreed) {
        showModal('subConsentModal', `
            <div class="modal__header modal__header--welcome">
                <h3 class="modal__header-title">Прочтите, перед тем как начать пользоваться разделом</h3>
                <button type="button" class="modal__close" data-close-modal aria-label="Закрыть">&times;</button>
            </div>
            <div class="modal__body modal__body--rules">
                <p>В разделе «Обмен подписчиками» вы можете отправлять заявки в друзья другим пользователям и получать за это сердечки.</p>
                <p class="modal__rules-warning"><strong>Главное правило: нельзя отписываться от этого человека или удалять его из друзей, иначе вы будете оштрафованы на ${FINE_AMOUNT} ${heartIcon()}.</strong></p>
                <p>То же касается лайков в разделе «Обмен лайками» — если вы уберёте лайк после получения награды, с баланса спишется ${FINE_AMOUNT} ${heartIcon()}.</p>
                <p class="modal__rules-tip">Если вам не нравятся записи человека в ленте — скройте их кнопкой «Это не интересно» (крестик на записи), а не отписывайтесь от него.</p>
            </div>
            <div class="modal__footer modal__footer--rules">
                <button type="button" class="btn btn--primary btn--full" id="subConsentAgreeBtn">Согласен. Не буду ни от кого отписываться.</button>
            </div>
        `, { variant: 'alert' });

        document.getElementById('subConsentAgreeBtn')?.addEventListener('click', () => {
            state.subExchangeAgreed = true;
            saveState();
            closeModal();
            renderExchangeBlocks();
            onAgreed?.();
        });
    }

    function requireSubExchangeConsent(onAgreed) {
        if (state.subExchangeAgreed) {
            onAgreed?.();
            return true;
        }
        openSubExchangeConsentModal(onAgreed);
        return false;
    }

    function recordCompletedAction(task) {
        if (!PENALTY_TYPES.includes(task.type)) return;
        if (!state.completedActions) state.completedActions = [];
        state.completedActions.push({
            id: 'ca' + Date.now() + Math.random().toString(36).slice(2, 7),
            type: task.type,
            url: task.url,
            reward: task.reward,
            verifiedAt: Date.now()
        });
    }

    function applyPenalty(actionId) {
        const action = state.completedActions?.find(a => a.id === actionId);
        if (!action || action.penalized) return;

        action.penalized = true;
        state.user.hearts = Math.max(0, state.user.hearts - FINE_AMOUNT);
        state.user.fines = (state.user.fines || 0) + FINE_AMOUNT;
        saveState();

        const actionLabel = action.type === 'sub' ? 'отписку' : 'снятие лайка';
        toast(`Штраф −${FINE_AMOUNT} ${heartIcon()} за ${actionLabel}`, 'error');
        renderHeader();
        renderProfileCard();
    }

    async function checkPenalties() {
        if (!state.user.userId) return;

        const pending = (state.completedActions || []).filter(a => !a.penalized && PENALTY_TYPES.includes(a.type));
        if (!pending.length) return;

        try {
            const data = await apiPost('/api/task/check-penalties', {
                userId: state.user.userId,
                actions: pending.map(a => ({ id: a.id, type: a.type, url: a.url }))
            });
            for (const id of data.reverted || []) {
                applyPenalty(id);
            }
        } catch (_) { /* сервер недоступен */ }
    }

    function openWelcomeModal(onClose) {
        state.user.welcomeShown = true;
        saveState();

        showModal('welcomeModal', renderWelcomeModalHtml(state.user.hearts), {
            variant: 'alert',
            onClose
        });

        renderHeader();
    }

    function openGuestWelcomeModal() {
        if (state?.user?.verified) return;
        if (sessionStorage.getItem(GUEST_WELCOME_KEY)) return;
        sessionStorage.setItem(GUEST_WELCOME_KEY, '1');

        showModal('guestWelcomeModal', `
            <div class="modal__header modal__header--welcome">
                <h3 class="modal__header-title">Добро пожаловать на SocialLikes!</h3>
                <button type="button" class="modal__close" data-close-modal aria-label="Закрыть">&times;</button>
            </div>
            <div class="modal__body modal__body--welcome">
                <div class="welcome-balance" aria-label="Стартовый баланс">
                    <span class="welcome-balance__icon" aria-hidden="true">❤</span>
                    <span class="welcome-balance__amount">${START_HEARTS}</span>
                    <span class="welcome-balance__label">сердечек при регистрации</span>
                </div>
                <p>После входа на вашем балансе будет <strong>${START_HEARTS} сердечек</strong> — ими оплачиваются лайки, репосты и подписчики.</p>
                <p>Бесплатный обмен активностью с реальными пользователями ВКонтакте. Войдите через свою страницу ВК — и начните получать лайки уже сегодня.</p>
            </div>
            <div class="modal__footer">
                <button type="button" class="btn btn--primary" data-close-modal>Понятно</button>
            </div>
        `, { variant: 'alert' });
    }

    function openCongratsModal(bodyHtml) {
        showModal('congratsModal', `
            <div class="modal__header">
                <h3 class="modal__header-title">Поздравляем!</h3>
                <button type="button" class="modal__close" data-close-modal aria-label="Закрыть">&times;</button>
            </div>
            <div class="modal__body">${bodyHtml}</div>
            <div class="modal__footer">
                <button type="button" class="btn btn--primary" data-close-modal>Закрыть</button>
            </div>
        `, { variant: 'alert' });

        const link = document.getElementById('congratsGoToTasks');
        if (link) {
            link.addEventListener('click', e => {
                e.preventDefault();
                closeModal();
                openActiveOrdersModal();
            });
        }
    }

    function openPublishCongratsModal(type, quantity) {
        const label = getTaskTypeLabel(type);
        const qty = parseQuantity(quantity) ?? 1;
        const orderLine = qty > 1
            ? `Ваш заказ на <strong>${qty} шт.</strong> (${label}) принят в обработку.`
            : `Ваше задание «${escapeHtml(TASK_TYPES[type]?.label || 'обмен')}» принято в обработку.`;

        openCongratsModal(`
            <p>${orderLine} Задание появилось в ленте обмена — другие пользователи начнут его выполнять.</p>
            <p>Для безопасности аккаунта ВКонтакте действуют суточные лимиты: накрутка идёт постепенно, а не всё сразу.</p>
            <p><a href="#" class="modal__link" id="congratsGoToTasks">Активные заказы</a></p>
        `);
    }

    function openOrderCompletedCongratsModal(event) {
        const label = getTaskTypeLabel(event.type);
        const countLine = event.target > 1
            ? `Все <strong>${event.target}</strong> ${label} получены.`
            : `Задание «${escapeHtml(TASK_TYPES[event.type]?.label || 'обмен')}» выполнено.`;

        openCongratsModal(`
            <p>Ваш заказ выполнен! ${countLine}</p>
            <p>Спасибо, что пользуетесь SocialLikes — продолжайте обмениваться и зарабатывать сердечки ❤</p>
            <p><a href="#" class="modal__link" id="congratsGoToTasks">Активные заказы</a></p>
        `);
    }

    function checkOrderCompletedEvents() {
        try {
            const events = JSON.parse(localStorage.getItem(ORDER_EVENTS_KEY) || '[]');
            const mine = events.filter(e => e.author === state.user.login);
            if (!mine.length) return;

            if (mine.length === 1) {
                openOrderCompletedCongratsModal(mine[0]);
            } else {
                const list = mine.map(e => {
                    const label = getTaskTypeLabel(e.type);
                    return `<li>${e.target} ${escapeHtml(label)}</li>`;
                }).join('');
                openCongratsModal(`
                    <p>Выполнены ваши заказы:</p>
                    <ul style="margin:0 0 12px;padding-left:20px;line-height:1.7">${list}</ul>
                    <p><a href="#" class="modal__link" id="congratsGoToTasks">Активные заказы</a></p>
                `);
            }

            const rest = events.filter(e => e.author !== state.user.login);
            localStorage.setItem(ORDER_EVENTS_KEY, JSON.stringify(rest));
        } catch (_) { /* ignore */ }
    }

    function renderActiveOrderItemHtml(task, context = 'tab') {
        const meta = TASK_TYPES[task.type];
        const target = getTaskTarget(task);
        const completed = getTaskCompleted(task);
        const pct = Math.min(100, (completed / target) * 100);
        const href = taskVkUrl(task.url);
        const verb = getOrderProgressVerb(task.type);
        const progressLabel = `${verb} <strong>${completed}</strong> из ${target}`;

        if (context === 'modal') {
            return `
                <li class="active-order">
                    <div class="active-order__icon">${orderTypeIcon(task.type)}</div>
                    <div class="active-order__body">
                        <a class="active-order__url" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(task.url)}</a>
                        <p class="active-order__progress-text">${progressLabel}</p>
                        <div class="active-order__progress">
                            <div class="active-order__progress-bar" style="width:${pct}%"></div>
                        </div>
                        <div class="active-order__actions">
                            <button type="button" class="active-order__link" data-order-refill="${task.id}">Пополнить</button>
                            <span class="active-order__sep">·</span>
                            <button type="button" class="active-order__link active-order__link--cancel" data-order-cancel="${task.id}">Отменить</button>
                        </div>
                    </div>
                </li>
            `;
        }

        return `
            <div class="my-task-item">
                <div class="my-task-item__body">
                    <div class="my-task-item__meta">${escapeHtml(meta.label)} · ${heartIcon()} ${formatReward(task.reward)}</div>
                    <a class="my-task-item__url" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(task.url)}</a>
                    <div class="my-task-item__progress">
                        <div class="my-task-item__progress-bar" style="width:${pct}%"></div>
                    </div>
                    <p class="my-task-item__progress-text">${progressLabel}</p>
                </div>
                <button type="button" class="my-task-item__delete" data-delete="${task.id}">Удалить</button>
            </div>
        `;
    }

    function bindActiveOrdersModalEvents() {
        document.querySelectorAll('[data-order-refill]').forEach(btn => {
            btn.addEventListener('click', () => openRefillOrderModal(btn.dataset.orderRefill));
        });

        document.querySelectorAll('[data-order-cancel]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (confirm('Отменить заказ? Невыполненные сердечки вернутся на баланс')) {
                    deleteMyTask(btn.dataset.orderCancel);
                }
            });
        });

        document.querySelectorAll('[data-order-create]').forEach(btn => {
            btn.addEventListener('click', () => {
                closeModal();
                openCreateModal(btn.dataset.orderCreate);
            });
        });
    }

    function openRefillOrderModal(taskId) {
        const task = state.tasks.find(t => t.id === taskId);
        if (!task) return;

        const meta = TASK_TYPES[task.type];
        const remaining = getTaskTarget(task) - getTaskCompleted(task);

        showModal('refillOrderModal', `
            <div class="modal__header">
                <h3 class="modal__header-title">Пополнить заказ</h3>
                <button type="button" class="modal__close" data-close-modal aria-label="Закрыть">&times;</button>
            </div>
            <div class="modal__body">
                <p>${escapeHtml(meta.label)}</p>
                <p class="modal__desc" style="margin-bottom:12px">${escapeHtml(task.url)}</p>
                <p class="modal__desc">Осталось выполнить: <strong>${remaining}</strong> из ${getTaskTarget(task)}</p>
                <label class="modal__label" for="refillQty">Добавить количество</label>
                <input class="modal__input" id="refillQty" type="number" min="1" max="${MAX_TASK_QUANTITY}" value="10" inputmode="numeric">
                <p class="modal__desc" id="refillCostHint">Стоимость: ${formatReward(task.reward * 10)} ${heartIcon()}</p>
            </div>
            <div class="modal__footer modal__footer--split">
                <button type="button" class="btn btn--ghost" id="refillBackBtn">Назад</button>
                <button type="button" class="btn btn--primary" id="refillConfirmBtn">Пополнить</button>
            </div>
        `, { variant: 'alert' });

        const qtyInput = document.getElementById('refillQty');
        const costHint = document.getElementById('refillCostHint');
        qtyInput?.addEventListener('input', () => {
            const qty = parseQuantity(qtyInput.value) || 1;
            costHint.innerHTML = `Стоимость: ${formatReward(task.reward * qty)} ${heartIcon()}`;
        });

        document.getElementById('refillBackBtn')?.addEventListener('click', openActiveOrdersModal);

        document.getElementById('refillConfirmBtn')?.addEventListener('click', () => {
            const res = refillOrder(taskId, qtyInput?.value);
            if (res.success) {
                toast(res.msg, 'success');
                renderHeader();
                openActiveOrdersModal();
            } else {
                toast(res.msg, 'error');
            }
        });
    }

    function openActiveOrdersModal() {
        const orders = getMyActiveOrders();
        const ordersHtml = orders.length
            ? `<ul class="active-orders__list">${orders.map(t => renderActiveOrderItemHtml(t, 'modal')).join('')}</ul>`
            : '<p class="active-orders__empty">У вас пока нет активных заказов.<br>Закажите лайки, подписчиков или репосты ниже.</p>';

        showModal('activeOrdersModal', `
            <div class="modal__header">
                <h3 class="modal__header-title">Активные заказы${orders.length ? ` (${orders.length})` : ''}</h3>
                <button type="button" class="modal__close" data-close-modal aria-label="Закрыть">&times;</button>
            </div>
            <div class="modal__body modal__body--orders">
                ${ordersHtml}
                <div class="active-orders__create">
                    <button type="button" class="active-orders__create-btn" data-order-create="like">Заказать лайки</button>
                    <button type="button" class="active-orders__create-btn" data-order-create="sub">Заказать подписчиков</button>
                    <button type="button" class="active-orders__create-btn" data-order-create="repost">Заказать репосты</button>
                    <button type="button" class="active-orders__create-btn active-orders__create-btn--secondary" data-order-create="group">Заказать участников</button>
                    <button type="button" class="active-orders__create-btn active-orders__create-btn--secondary" data-order-create="comment">Заказать комментарии</button>
                </div>
            </div>
            <div class="modal__footer">
                <button type="button" class="btn btn--primary" data-close-modal>Закрыть</button>
            </div>
        `, { variant: 'orders' });

        bindActiveOrdersModalEvents();
    }

    function renderMyTasks() {
        const list = document.getElementById('myTasksList');
        if (!list) return;

        const myTasks = getMyActiveOrders();

        if (!myTasks.length) {
            list.innerHTML = '<p class="my-tasks__empty">У вас нет активных заданий</p>';
            return;
        }

        list.innerHTML = myTasks.map(t => renderActiveOrderItemHtml(t, 'tab')).join('');

        list.querySelectorAll('[data-delete]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (confirm('Удалить задание? Сердечки вернутся на баланс')) {
                    deleteMyTask(btn.dataset.delete);
                }
            });
        });
    }

    function switchTab(tabId) {
        const exchangeTab = document.getElementById('exchangeTab');
        const myTab = document.getElementById('myTab');
        if (exchangeTab) exchangeTab.classList.toggle('hidden', tabId !== 'exchange');
        if (myTab) myTab.classList.toggle('hidden', tabId !== 'my');

        document.querySelectorAll('.tab').forEach(tab => {
            const active = tab.dataset.tab === tabId;
            tab.classList.toggle('tab--active', active);
            tab.setAttribute('aria-current', active ? 'page' : null);
        });

        if (tabId === 'my') renderMyTasks();
    }

    function bindTabs() {
        document.querySelectorAll('.tab').forEach(tab => {
            tab.addEventListener('click', () => switchTab(tab.dataset.tab));
        });
    }

    function bindCreateForm() {
        const form = document.getElementById('createTaskForm');
        const typeSelect = document.getElementById('taskType');
        const qtyInput = document.getElementById('taskQuantity');
        const commentField = document.getElementById('commentField');
        if (!form) return;

        const onFormChange = () => {
            commentField?.classList.toggle('hidden', typeSelect.value !== 'comment');
            updateCreateFormCostHint();
        };

        typeSelect?.addEventListener('change', onFormChange);
        qtyInput?.addEventListener('input', updateCreateFormCostHint);
        onFormChange();

        document.getElementById('previewCopyBtn')?.addEventListener('click', () => {
            copyToClipboard(document.getElementById('taskComment')?.value || '');
        });

        form.addEventListener('submit', async e => {
            e.preventDefault();
            const type = typeSelect.value;
            const url = document.getElementById('taskUrl').value.trim();
            const quantity = parseQuantity(qtyInput?.value);
            const extra = type === 'comment'
                ? (document.getElementById('taskComment')?.value.trim() || '')
                : '';
            const commentTone = type === 'comment' ? getSelectedCommentTone(form) : 'positive';
            const submitBtn = form.querySelector('button[type="submit"]');

            if (!quantity) {
                toast('Укажите количество от 1 до ' + MAX_TASK_QUANTITY, 'error');
                return;
            }

            if (type === 'sub' && !state.subExchangeAgreed) {
                requireSubExchangeConsent(() => form.requestSubmit());
                return;
            }

            if (submitBtn) submitBtn.disabled = true;
            try {
                await submitPublishTask(type, url, extra, quantity, commentTone, () => {
                    form.reset();
                    if (qtyInput) qtyInput.value = '1';
                    commentField?.classList.add('hidden');
                    updateCreateFormCostHint();
                });
            } finally {
                if (submitBtn) submitBtn.disabled = false;
            }
        });
    }

    function renderKing() {
        const el = document.getElementById('kingBlock');
        if (!el) return;

        const k = state.king;
        syncKingFromUser();
        const isMe = k.login === state.user.login;
        const title = k.gender === 'f' ? 'Царица горы' : 'Царь горы';
        const winsWord = k.wins === 1 ? 'раз' : (k.wins < 5 ? 'раза' : 'раз');
        const name = kingDisplayName(k);

        el.innerHTML = `
            <button type="button" class="king-card" id="kingCardBtn" aria-label="Свергнуть ${k.gender === 'f' ? 'царицу' : 'царя'}">
                <div class="king-card__crown" aria-hidden="true">👑</div>
                <h2 class="king-card__title">${title}</h2>
                ${renderKingAvatar(k)}
                <p class="king-card__name">${escapeHtml(name)}</p>
                <p class="king-card__wins">Уже победил${k.gender === 'f' ? 'а' : ''} ${k.wins} ${winsWord}</p>
                <p class="king-card__cta">${isMe ? 'Вы на вершине — другие могут свергнуть' : `Свергнуть — ${KING_COST} ${heartIcon()}, бросьте кости (нужно > ${DICE_WIN_SUM})`}</p>
            </button>
        `;

        document.getElementById('kingCardBtn').addEventListener('click', openKingModal);
    }

    function renderExchangeBlocks() {
        const grid = document.getElementById('exchangeGrid');
        if (!grid) return;

        grid.innerHTML = BLOCKS.map(block => {
            const isCommentBlock = block.id === 'comment';
            const isSubBlock = block.id === 'sub';
            const subLocked = isSubBlock && !state.subExchangeAgreed;

            if (subLocked) {
                return `
                    <article class="exchange-block exchange-block--locked" data-block="${block.id}">
                        <h3 class="exchange-block__title exchange-block__title--locked">${block.title}</h3>
                        <div class="exchange-block__locked-body">
                            <button type="button" class="exchange-block__start" data-sub-start>
                                Начать пользоваться обменом подписчиками
                            </button>
                        </div>
                    </article>
                `;
            }

            const tasks = getTasksForBlock(block.id);
            const items = tasks.slice(0, 3).map(t => renderTaskItem(t)).join('');
            const empty = tasks.length === 0
                ? (BLOCK_PLACEHOLDER_LABELS[block.id] || []).map(l => renderPlaceholderItem(l, block.id)).join('')
                : items;

            const toneTabs = isCommentBlock ? `
                <div class="exchange-block__tone-tabs" role="tablist" aria-label="Тип комментариев">
                    <button type="button" class="exchange-block__tone-tab${commentToneFilter === 'positive' ? ' exchange-block__tone-tab--active' : ''}" data-comment-tone="positive" role="tab" aria-selected="${commentToneFilter === 'positive'}">Положительные</button>
                    <button type="button" class="exchange-block__tone-tab${commentToneFilter === 'negative' ? ' exchange-block__tone-tab--active' : ''}" data-comment-tone="negative" role="tab" aria-selected="${commentToneFilter === 'negative'}">Негативные</button>
                </div>
            ` : '';

            return `
                <article class="exchange-block" data-block="${block.id}">
                    <h3 class="exchange-block__title">${block.title}</h3>
                    ${toneTabs}
                    <ul class="exchange-block__list">${empty}</ul>
                    <button type="button" class="exchange-block__btn" data-create="${block.id}">
                        ${block.btn}
                    </button>
                </article>
            `;
        }).join('');

        grid.querySelectorAll('[data-sub-start]').forEach(btn => {
            btn.addEventListener('click', () => openSubExchangeConsentModal());
        });

        grid.querySelectorAll('[data-comment-tone]').forEach(btn => {
            btn.addEventListener('click', () => {
                commentToneFilter = btn.dataset.commentTone;
                renderExchangeBlocks();
            });
        });

        grid.querySelectorAll('[data-copy-task]').forEach(btn => {
            btn.addEventListener('click', () => {
                const task = state.tasks.find(t => t.id === btn.dataset.copyTask);
                if (task?.extra) copyToClipboard(task.extra);
            });
        });

        grid.querySelectorAll('[data-create]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.dataset.create === 'sub') {
                    requireSubExchangeConsent(() => openCreateModal('sub'));
                    return;
                }
                openCreateModal(btn.dataset.create);
            });
        });

        grid.querySelectorAll('[data-start]').forEach(btn => {
            btn.addEventListener('click', () => startTask(btn.dataset.start));
        });

        grid.querySelectorAll('[data-verify]').forEach(btn => {
            btn.addEventListener('click', () => verifyTask(btn.dataset.verify));
        });
    }

    function taskVkUrl(url) {
        const trimmed = String(url || '').trim();
        if (!trimmed) return '#';
        return trimmed.startsWith('http') ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
    }

    function renderPlaceholderItem(label, blockId) {
        return `
            <li class="exchange-block__item exchange-block__item--placeholder">
                <p class="exchange-block__task">${escapeHtml(label)}</p>
                <button type="button" class="exchange-block__link-hint" data-create="${blockId}">Разместить свою ссылку</button>
            </li>
        `;
    }

    function renderTaskItem(task) {
        const meta = TASK_TYPES[task.type];
        const extra = task.type === 'comment' ? renderCommentCopyFieldHtml(task) : (
            task.extra ? `<p class="exchange-block__extra">«${escapeHtml(task.extra)}»</p>` : ''
        );
        const isActive = state.activeTaskIds.includes(task.id);
        const href = taskVkUrl(task.url);
        const btnClass = isActive ? 'exchange-block__do exchange-block__do--verify' : 'exchange-block__do';
        const btnLabel = isActive ? 'Проверить' : 'Выполнить';
        const btnAction = isActive ? `data-verify="${task.id}"` : `data-start="${task.id}"`;
        const target = getTaskTarget(task);
        const remaining = target - getTaskCompleted(task);
        const qtyBadge = target > 1
            ? `<span class="exchange-block__qty">осталось ${remaining}</span>`
            : '';

        return `
            <li class="exchange-block__item${isActive ? ' exchange-block__item--active' : ''}">
                ${extra}
                <p class="exchange-block__task">${escapeHtml(meta.label)}</p>
                <a class="exchange-block__url" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(task.url)}</a>
                <div class="exchange-block__row">
                    <span class="exchange-block__reward">${heartIcon()} ${formatReward(task.reward)}${qtyBadge}</span>
                    <button type="button" class="${btnClass}" ${btnAction}>${btnLabel}</button>
                </div>
            </li>
        `;
    }

    function startTask(taskId) {
        const task = state.tasks.find(t => t.id === taskId);
        if (!task || !isTaskActive(task)) return;

        if (task.type === 'sub' && !state.subExchangeAgreed) {
            requireSubExchangeConsent(() => startTask(taskId));
            return;
        }

        if (task.author === state.user.login) {
            toast('Нельзя выполнять свои задания', 'error');
            return;
        }

        if (state.activeTaskIds.includes(taskId)) {
            const href = taskVkUrl(task.url);
            window.open(href, '_blank', 'noopener,noreferrer');
            toast('Выполните действие по ссылке, затем нажмите «Проверить»', 'info');
            return;
        }

        if (state.activeTaskIds.length >= MAX_ACTIVE_TASKS) {
            toast(`Можно выполнять не больше ${MAX_ACTIVE_TASKS} заданий одновременно — сначала нажмите «Проверить»`, 'error');
            return;
        }

        state.activeTaskIds.push(taskId);
        saveState();

        const href = taskVkUrl(task.url);
        window.open(href, '_blank', 'noopener,noreferrer');

        toast('Выполните действие по ссылке, затем нажмите «Проверить»', 'info');
        renderAll();
    }

    async function verifyTask(taskId) {
        const task = state.tasks.find(t => t.id === taskId);
        if (!task || !isTaskActive(task) || !state.activeTaskIds.includes(taskId)) return;

        if (!state.user.userId) {
            toast('Для проверки нужен аккаунт ВКонтакте. Выйдите и войдите через сайт с сервером.', 'error');
            return;
        }

        const btn = document.querySelector(`[data-verify="${taskId}"]`);
        if (btn) btn.disabled = true;

        try {
            await apiPost('/api/task/verify', {
                type: task.type,
                url: task.url,
                userId: state.user.userId
            });

            task.completed = getTaskCompleted(task) + 1;
            state.user.hearts += task.reward;
            recordCompletedAction(task);
            state.activeTaskIds = state.activeTaskIds.filter(id => id !== taskId);

            if (getTaskCompleted(task) >= getTaskTarget(task)) {
                pushOrderCompletedEvent(task);
                state.tasks = state.tasks.filter(t => t.id !== taskId);
            }

            saveState();
            toast(`+${formatReward(task.reward)} ${heartIcon()} за выполнение!`, 'success');
            renderAll();
            checkOrderCompletedEvents();
        } catch (err) {
            toast(err.hint || err.message || 'Действие не обнаружено', 'error');
            if (btn) btn.disabled = false;
        }
    }

    function renderLikeOrderInstructionsHtml(tabKey) {
        const tab = LIKE_ORDER_TABS[tabKey];
        const items = tab.instructions.map(line => `<li>${line}</li>`).join('');
        return `<ul class="order-instructions__list">${items}</ul>`;
    }

    function openLikeOrderModal(activeTab = 'photo') {
        const tabKeys = Object.keys(LIKE_ORDER_TABS);
        const tabsHtml = tabKeys.map(key => {
            const tab = LIKE_ORDER_TABS[key];
            const active = key === activeTab ? ' order-tab--active' : '';
            return `<button type="button" class="order-tab${active}" data-like-tab="${key}">${tab.label}</button>`;
        }).join('');

        const speedOptionsHtml = ORDER_SPEED_OPTIONS.map(opt => {
            const selected = opt.value === 'medium' ? ' selected' : '';
            return `<option value="${opt.value}"${selected}>${opt.label}</option>`;
        }).join('');

        const currentTab = LIKE_ORDER_TABS[activeTab];
        const defaultQty = Math.min(6, Math.max(1, Math.floor(state.user.hearts)));

        showModal('likeOrderModal', `
            <div class="modal__header modal__header--welcome">
                <h3 class="modal__header-title">Получить лайки для</h3>
                <button type="button" class="modal__close" data-close-modal aria-label="Закрыть">&times;</button>
            </div>
            <div class="order-tabs" role="tablist">${tabsHtml}</div>
            <div class="modal__body modal__body--order">
                <div class="order-instructions" id="likeOrderInstructions">${renderLikeOrderInstructionsHtml(activeTab)}</div>
                <input class="modal__input order-url-input" id="modalTaskUrl" type="text" placeholder="${escapeHtml(currentTab.placeholder)}" value="${escapeHtml(currentTab.example)}">
                <div class="order-field-row">
                    <label class="order-field-label" for="modalTaskSpeed">Скорость</label>
                    <select class="modal__input order-select" id="modalTaskSpeed">${speedOptionsHtml}</select>
                </div>
                <button type="button" class="order-targeting-toggle" id="likeTargetingToggle" aria-expanded="false">
                    <span class="order-targeting-toggle__arrow" aria-hidden="true">▸</span>
                    Таргетинг и настройки
                </button>
                <div class="order-targeting hidden" id="likeTargetingPanel">
                    <p class="order-targeting__hint">Укажите предпочтения по аудитории — пол, возраст, город. Исполнители увидят эти настройки при выполнении.</p>
                    <div class="order-field-row">
                        <label class="order-field-label" for="likeTargetGender">Пол</label>
                        <select class="modal__input order-select" id="likeTargetGender">
                            <option value="any">Любой</option>
                            <option value="f">Женский</option>
                            <option value="m">Мужской</option>
                        </select>
                    </div>
                    <div class="order-field-row order-field-row--age">
                        <label class="order-field-label" for="likeTargetAgeFrom">Возраст</label>
                        <div class="order-age-range">
                            <input class="modal__input order-age-input" id="likeTargetAgeFrom" type="number" min="14" max="80" placeholder="от">
                            <span class="order-age-sep">—</span>
                            <input class="modal__input order-age-input" id="likeTargetAgeTo" type="number" min="14" max="80" placeholder="до">
                        </div>
                    </div>
                    <div class="order-field-row">
                        <label class="order-field-label" for="likeTargetCity">Город</label>
                        <input class="modal__input" id="likeTargetCity" type="text" placeholder="Любой">
                    </div>
                </div>
                <div class="order-qty-row">
                    <label class="order-field-label" for="modalTaskQty">Получить</label>
                    <input class="modal__input order-qty-input" id="modalTaskQty" type="number" min="1" max="${MAX_TASK_QUANTITY}" value="${defaultQty}" inputmode="numeric">
                    <span class="order-qty-suffix">${heartIcon()} лайков</span>
                </div>
                <p class="order-price" id="modalTaskCost"></p>
            </div>
            <div class="modal__footer modal__footer--order">
                <p class="order-balance" id="modalOrderBalance">Сердечек на балансе: ${heartIcon()} <strong>${formatReward(state.user.hearts)}</strong></p>
                <div class="order-footer-actions">
                    <button type="button" class="btn btn--primary" id="publishTaskBtn">Купить</button>
                    <button type="button" class="btn btn--ghost" data-close-modal>Отмена</button>
                </div>
            </div>
        `, { variant: 'order' });

        let currentLikeTab = activeTab;

        const getCurrentType = () => LIKE_ORDER_TABS[currentLikeTab].type;

        const modalQty = document.getElementById('modalTaskQty');
        const modalCost = document.getElementById('modalTaskCost');
        const modalUrl = document.getElementById('modalTaskUrl');
        const instructionsEl = document.getElementById('likeOrderInstructions');

        const updateModalCost = () => {
            const quantity = parseQuantity(modalQty?.value) || 1;
            const type = getCurrentType();
            const reward = TASK_TYPES[type].reward;
            const total = getTaskTotalCost(type, quantity);
            modalCost.innerHTML = `за <strong>${formatReward(total)}</strong> ${heartIcon()}`;
        };
        updateModalCost();
        modalQty?.addEventListener('input', updateModalCost);

        const switchLikeTab = (tabKey) => {
            if (!LIKE_ORDER_TABS[tabKey]) return;
            currentLikeTab = tabKey;
            const tab = LIKE_ORDER_TABS[tabKey];

            document.querySelectorAll('.order-tab').forEach(btn => {
                btn.classList.toggle('order-tab--active', btn.dataset.likeTab === tabKey);
            });

            if (instructionsEl) instructionsEl.innerHTML = renderLikeOrderInstructionsHtml(tabKey);
            if (modalUrl) {
                modalUrl.placeholder = tab.placeholder;
                modalUrl.value = tab.example;
            }
            updateModalCost();
        };

        document.querySelectorAll('[data-like-tab]').forEach(btn => {
            btn.addEventListener('click', () => switchLikeTab(btn.dataset.likeTab));
        });

        const targetingToggle = document.getElementById('likeTargetingToggle');
        const targetingPanel = document.getElementById('likeTargetingPanel');
        targetingToggle?.addEventListener('click', () => {
            const open = targetingPanel?.classList.toggle('hidden') === false;
            targetingToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            const arrow = targetingToggle.querySelector('.order-targeting-toggle__arrow');
            if (arrow) arrow.textContent = open ? '▾' : '▸';
        });

        document.getElementById('publishTaskBtn').onclick = async () => {
            const url = modalUrl?.value.trim() || '';
            const quantity = parseQuantity(modalQty?.value);
            const type = getCurrentType();
            const publishBtn = document.getElementById('publishTaskBtn');

            if (!quantity) {
                toast('Укажите количество от 1 до ' + MAX_TASK_QUANTITY, 'error');
                return;
            }

            if (publishBtn) publishBtn.disabled = true;
            try {
                await submitPublishTask(type, url, '', quantity, 'positive');
            } finally {
                if (publishBtn) publishBtn.disabled = false;
            }
        };
    }

    function openCreateModal(blockId) {
        if (blockId === 'sub' && !state.subExchangeAgreed) {
            requireSubExchangeConsent(() => openCreateModal('sub'));
            return;
        }

        if (blockId === 'like') {
            openLikeOrderModal('photo');
            return;
        }

        const typeMap = {
            repost: 'repost',
            like: 'like',
            sub: 'sub',
            group: 'group',
            comment: 'comment'
        };
        const type = typeMap[blockId];
        const reward = TASK_TYPES[type].reward;

        showModal('createModal', `
            <h3 class="modal__title">Создать задание</h3>
            <p class="modal__desc" id="modalTaskCost">Стоимость: ${formatReward(reward)} ${heartIcon()}</p>
            <label class="modal__label" for="modalTaskQty">Количество</label>
            <input class="modal__input" id="modalTaskQty" type="number" min="1" max="${MAX_TASK_QUANTITY}" value="1" inputmode="numeric">
            <label class="modal__label" for="modalTaskUrl">Ссылка на пост / страницу</label>
            <input class="modal__input" id="modalTaskUrl" type="text" placeholder="vk.com/wall-123_456">
            ${blockId === 'comment' ? `
                ${renderCommentToneSelectorHtml('modal_comment_tone', commentToneFilter)}
                <label class="modal__label" for="modalTaskComment">Текст комментария</label>
                <textarea class="modal__input modal__textarea" id="modalTaskComment" rows="3" placeholder="Текст для копирования"></textarea>
            ` : ''}
            <div class="modal__actions">
                <button type="button" class="btn btn--ghost" data-close-modal>Отмена</button>
                <button type="button" class="btn btn--primary" id="publishTaskBtn">Опубликовать</button>
            </div>
        `);

        const modalQty = document.getElementById('modalTaskQty');
        const modalCost = document.getElementById('modalTaskCost');
        const updateModalCost = () => {
            const quantity = parseQuantity(modalQty?.value) || 1;
            const total = getTaskTotalCost(type, quantity);
            modalCost.innerHTML = quantity > 1
                ? `Итого: ${formatReward(total)} ${heartIcon()} (${quantity} × ${formatReward(reward)} ${heartIcon()})`
                : `Стоимость: ${formatReward(total)} ${heartIcon()}`;
        };
        modalQty?.addEventListener('input', updateModalCost);

        document.getElementById('publishTaskBtn').onclick = async () => {
            const url = document.getElementById('modalTaskUrl').value.trim();
            const quantity = parseQuantity(modalQty?.value);
            const extra = blockId === 'comment'
                ? (document.getElementById('modalTaskComment')?.value.trim() || '')
                : '';
            const commentTone = blockId === 'comment'
                ? getSelectedCommentTone(document.querySelector('#modalOverlay .modal'))
                : 'positive';
            const publishBtn = document.getElementById('publishTaskBtn');

            if (!quantity) {
                toast('Укажите количество от 1 до ' + MAX_TASK_QUANTITY, 'error');
                return;
            }

            if (publishBtn) publishBtn.disabled = true;
            try {
                await submitPublishTask(type, url, extra, quantity, commentTone);
            } finally {
                if (publishBtn) publishBtn.disabled = false;
            }
        };
    }

    function openKingModal() {
        const k = state.king;
        const isMe = k.login === state.user.login;

        if (isMe) {
            showModal('kingModal', `
                <h3 class="modal__title">👑 Вы ${k.gender === 'f' ? 'царица' : 'царь'} горы!</h3>
                <p class="modal__desc">Вы занимаете вершину. Любой пользователь может потратить <strong>${KING_COST} ${heartIcon()}</strong> и попытаться вас свергнуть — для этого нужно выбросить на двух кубиках сумму <strong>больше ${DICE_WIN_SUM}</strong>.</p>
                <ul class="king-rules">
                    <li>Чем дольше держитесь — тем больше славы и бонусов</li>
                    <li>Если свергнут — титул теряете, но можно атаковать снова</li>
                    <li>Сердечки зарабатываются в обмене заданиями</li>
                </ul>
                <p class="modal__stat">Побед: <strong>${k.wins}</strong></p>
                <div class="modal__actions">
                    <button type="button" class="btn btn--primary" data-close-modal>Держать оборону</button>
                </div>
            `);
            return;
        }

        kingAttempt = { paid: false, rolled: false, dice1: 0, dice2: 0, sum: 0 };
        renderKingModal(k);
    }

    function kingRulesHtml() {
        return `
            <ul class="king-rules">
                <li>Один аккаунт — на «вершине». Остальные могут его <strong>свергнуть</strong></li>
                <li>Попытка стоит <strong>${KING_COST} ${heartIcon()}</strong> — списываются сразу</li>
                <li>Бросьте два кубика — сумма должна быть <strong>больше ${DICE_WIN_SUM}</strong></li>
                <li>Успех — титул и <strong>+${KING_BONUS} ${heartIcon()}</strong> на баланс</li>
                <li>Не выбросили нужную сумму — сердечки не возвращаются, можно попробовать снова</li>
            </ul>
        `;
    }

    function kingDiceHtml(d1, d2, sum) {
        return `
            <div class="king-dice" aria-live="polite">
                <span class="king-dice__die">${d1}</span>
                <span class="king-dice__plus">+</span>
                <span class="king-dice__die">${d2}</span>
                <span class="king-dice__eq">= ${sum}</span>
            </div>
        `;
    }

    function renderKingModal(k) {
        const rulerAcc = k.gender === 'f' ? 'царицу' : 'царя';
        const name = kingDisplayName(k);
        const winsWord = k.wins === 1 ? 'раз' : (k.wins < 5 ? 'раза' : 'раз');

        if (!kingAttempt.paid) {
            const canPay = state.user.hearts >= KING_COST;
            showModal('kingModal', `
                <h3 class="modal__title">👑 Свергнуть ${rulerAcc}</h3>
                <p class="modal__desc">Мини-игра: платите сердечки, бросаете кости — забираете титул и бонус.</p>
                ${kingRulesHtml()}
                <div class="king-rival">
                    ${renderKingAvatar(k, 'king-rival__avatar')}
                    <div>
                        <p class="king-rival__name">${escapeHtml(name)}</p>
                        <p class="king-rival__wins">Уже победил${k.gender === 'f' ? 'а' : ''} ${k.wins} ${winsWord}</p>
                    </div>
                </div>
                <div class="modal__actions modal__actions--col">
                    <button type="button" class="btn btn--accent" id="kingPayBtn" ${canPay ? '' : 'disabled'}>
                        Свергнуть ${rulerAcc} — ${KING_COST} ${heartIcon()}
                    </button>
                    <button type="button" class="btn btn--ghost" data-close-modal>Не сейчас</button>
                </div>
            `);

            document.getElementById('kingPayBtn')?.addEventListener('click', () => {
                if (state.user.hearts < KING_COST) {
                    toast(`Нужно ${KING_COST} сердечек. Выполняйте задания в обмене`, 'error');
                    return;
                }
                state.user.hearts -= KING_COST;
                kingAttempt.paid = true;
                saveState();
                renderHeader();
                renderKingModal(k);
            });
            return;
        }

        if (kingAttempt.rolled) {
            const won = kingAttempt.sum > DICE_WIN_SUM;
            showModal('kingModal', `
                <h3 class="modal__title">${won ? '🎲 Удачный бросок!' : '🎲 Не повезло'}</h3>
                <p class="modal__desc">
                    ${won
                        ? `Сумма <strong>${kingAttempt.sum}</strong> — больше ${DICE_WIN_SUM}! ${escapeHtml(name)} теряет титул.`
                        : `Выпало <strong>${kingAttempt.sum}</strong> — нужно больше ${DICE_WIN_SUM}. ${escapeHtml(name)} удерживает титул.`}
                </p>
                ${kingDiceHtml(kingAttempt.dice1, kingAttempt.dice2, kingAttempt.sum)}
                <div class="modal__actions modal__actions--col">
                    ${won
                        ? `<button type="button" class="btn btn--accent" id="kingCrownBtn">Свергнуть ${rulerAcc}!</button>`
                        : `<button type="button" class="btn btn--primary" data-close-modal>Закрыть</button>`}
                </div>
            `);

            document.getElementById('kingCrownBtn')?.addEventListener('click', () => crownUser());
            return;
        }

        showModal('kingModal', `
            <h3 class="modal__title">⚔️ Атака на ${rulerAcc}</h3>
            <p class="modal__desc">
                ${KING_COST} ${heartIcon()} списаны. Бросьте два кубика — если сумма <strong>больше ${DICE_WIN_SUM}</strong>, ${escapeHtml(name)} потеряет титул.
            </p>
            <div class="modal__actions modal__actions--col">
                <button type="button" class="btn btn--primary" id="kingDiceBtn">Бросить кости</button>
                <button type="button" class="btn btn--ghost" data-close-modal>Отступить</button>
            </div>
        `);

        document.getElementById('kingDiceBtn')?.addEventListener('click', () => {
            kingAttempt.dice1 = 1 + Math.floor(Math.random() * 6);
            kingAttempt.dice2 = 1 + Math.floor(Math.random() * 6);
            kingAttempt.sum = kingAttempt.dice1 + kingAttempt.dice2;
            kingAttempt.rolled = true;
            renderKingModal(k);
            if (kingAttempt.sum > DICE_WIN_SUM) {
                toast('Удачный бросок! Свергайте царя', 'success');
            } else {
                toast(`Выпало ${kingAttempt.sum}. Нужно больше ${DICE_WIN_SUM}`, 'error');
            }
        });
    }

    function crownUser() {
        state.user.hearts += KING_BONUS;
        state.king = {
            login: state.user.login,
            displayName: state.user.displayName || state.user.login,
            photoUrl: state.user.photoUrl || null,
            userId: state.user.userId || null,
            vkUrl: state.user.vkUrl,
            wins: (state.king.login === state.user.login ? state.king.wins : 0) + 1,
            gender: 'm'
        };
        saveState();
        closeModal();
        kingAttempt = null;
        toast(`👑 Вы стали царём горы! +${KING_BONUS} ${heartIcon()}`, 'success');
        renderAll();
    }

    function showModal(id, html, options = {}) {
        let overlay = document.getElementById('modalOverlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'modalOverlay';
            overlay.className = 'modal-overlay';
            overlay.innerHTML = '<div class="modal" role="dialog" aria-modal="true"></div>';
            document.body.appendChild(overlay);
            overlay.addEventListener('click', e => {
                if (e.target === overlay || e.target.closest('[data-close-modal]')) closeModal();
            });
        }
        const modal = overlay.querySelector('.modal');
        modal.className = 'modal';
        if (options.variant === 'alert') modal.className += ' modal--alert';
        if (options.variant === 'order') modal.className += ' modal--alert modal--order';
        if (options.variant === 'orders') modal.className += ' modal--orders';
        modal.innerHTML = html;
        overlay._onClose = options.onClose || null;
        overlay.classList.add('modal-overlay--open');
    }

    function closeModal() {
        const overlay = document.getElementById('modalOverlay');
        const onClose = overlay?._onClose;
        if (overlay) {
            overlay.classList.remove('modal-overlay--open');
            overlay._onClose = null;
        }
        kingAttempt = null;
        onClose?.();
    }

    function toast(msg, type) {
        let el = document.getElementById('toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'toast';
            el.className = 'toast';
            document.body.appendChild(el);
        }
        el.innerHTML = msg;
        el.className = 'toast toast--' + (type || 'info') + ' toast--show';
        clearTimeout(el._timer);
        el._timer = setTimeout(() => el.classList.remove('toast--show'), 3000);
    }

    function escapeHtml(str) {
        const d = document.createElement('div');
        d.textContent = str;
        return d.innerHTML;
    }

    function renderAll() {
        renderHeader();
        renderProfileCard();
        renderKing();
        renderExchangeBlocks();
        if (!document.getElementById('myTab')?.classList.contains('hidden')) {
            renderMyTasks();
        }
        if (isActiveOrdersModalOpen()) {
            openActiveOrdersModal();
        }
    }

    function logout() {
        localStorage.removeItem(STORAGE_KEY);
        window.location.href = 'index.html';
    }

    const API_BASE = '';

    let authSession = null;

    function isVkHostname(hostname) {
        const host = String(hostname || '').replace(/^www\./i, '').toLowerCase();
        return host === 'vk.com' || host === 'm.vk.com' || host === 'vk.ru' || host === 'm.vk.ru';
    }

    function canonicalVkHostname(hostname) {
        const host = String(hostname || '').replace(/^www\./i, '').toLowerCase();
        if (host === 'm.vk.ru' || host === 'm.vk.com') return 'm.vk.com';
        return 'vk.com';
    }

    function stripVkDomainPrefix(value) {
        const path = String(value).replace(/^\/+/, '');
        const match = path.match(/^(?:www\.)?(?:vk\.com|m\.vk\.com|vk\.ru|m\.vk\.ru)\/(.+)$/i);
        return match ? match[1] : path;
    }

    function normalizeVkUrl(value) {
        const trimmed = value.trim();
        if (!trimmed) return null;

        let candidate = trimmed;
        if (!/^https?:\/\//i.test(trimmed)) {
            const barePath = stripVkDomainPrefix(trimmed);
            if (/^id\d+$/i.test(barePath) || (/^[\w.\-]+$/.test(barePath) && !/^(wall|photo|video|club|public)/i.test(barePath))) {
                candidate = `https://vk.com/${barePath}`;
            } else if (!/^(vk\.com|m\.vk\.com|vk\.ru|m\.vk\.ru)\//i.test(trimmed) && !/^[\w.\-]+\/(wall|photo|video|club|public|id)/i.test(trimmed)) {
                if (!/^[\w.\-]+$/.test(trimmed)) return null;
                candidate = `https://vk.com/${trimmed.replace(/^\/+/, '')}`;
            } else {
                candidate = `https://${trimmed.replace(/^\/+/, '')}`;
            }
        }

        try {
            const u = new URL(candidate);
            if (!isVkHostname(u.hostname)) return null;
            u.hostname = canonicalVkHostname(u.hostname);
            return u.href.replace(/\/$/, '');
        } catch (_) {
            return null;
        }
    }

    function parseVkTaskTarget(raw) {
        const normalized = normalizeVkUrl(raw);
        if (!normalized) return null;

        let path;
        try {
            path = new URL(normalized).pathname.replace(/^\/+/, '');
        } catch (_) {
            return null;
        }

        const wall = path.match(/^wall(-?\d+)_(\d+)$/i);
        if (wall) return { kind: 'wall', url: normalized };

        const photo = path.match(/^photo(-?\d+)_(\d+)$/i);
        if (photo) return { kind: 'photo', url: normalized };

        const video = path.match(/^video(-?\d+)_(\d+)$/i);
        if (video) return { kind: 'video', url: normalized };

        const club = path.match(/^(club|public)(\d+)$/i);
        if (club) return { kind: 'group', url: normalized };

        const idMatch = path.match(/^id(\d+)$/i);
        if (idMatch) return { kind: 'profile', url: normalized };

        if (/^[\w.\-]+$/.test(path)) return { kind: 'profile', url: normalized };

        return null;
    }

    function validateTaskUrl(type, raw) {
        const expectedKind = TASK_KIND_BY_TYPE[type];
        if (!expectedKind) throw new Error('Неизвестный тип задания');

        const target = parseVkTaskTarget(raw);
        if (!target) {
            throw new Error('Укажите ссылку на контент ВКонтакте (vk.com)');
        }
        if (target.kind !== expectedKind) {
            throw new Error(TASK_URL_ERRORS[type] || 'Некорректная ссылка для этого типа задания');
        }
        return target.url;
    }

    async function apiPost(path, body) {
        const res = await fetch(API_BASE + path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const err = new Error(data.error || 'Ошибка сервера');
            err.hint = data.hint;
            err.closed = data.closed;
            throw err;
        }
        return data;
    }

    function initLogin() {
        const form = document.getElementById('loginForm');
        const input = document.getElementById('vkUrl');
        const errorEl = document.getElementById('formError');
        const stepUrl = document.getElementById('loginStepUrl');
        const stepVerify = document.getElementById('loginStepVerify');
        const verifyInstruction = document.getElementById('verifyInstruction');
        const verifyPostLink = document.getElementById('verifyPostLink');
        const verifyHint = document.getElementById('verifyHint');
        const verifyMockNote = document.getElementById('verifyMockNote');
        const verifyBtn = document.getElementById('verifyBtn');
        const verifyBackBtn = document.getElementById('verifyBackBtn');
        const submitBtn = document.getElementById('loginSubmitBtn');

        if (!form || !input) return;

        function showError(msg) {
            errorEl.textContent = msg;
            errorEl.hidden = false;
            input.classList.add('login-form__input--error');
        }

        function hideError() {
            errorEl.hidden = true;
            input.classList.remove('login-form__input--error');
        }

        function showVerifyStep(data) {
            authSession = data.sessionId;
            verifyInstruction.textContent =
                `Лайкните запись по ссылке ниже, чтобы мы убедились, что вы действительно ${data.displayName}`;
            verifyPostLink.href = data.postUrl;
            verifyPostLink.textContent = data.postUrl;
            verifyHint.hidden = true;
            verifyMockNote.hidden = !data.mock;
            stepUrl.hidden = true;
            stepVerify.hidden = false;
        }

        function showUrlStep() {
            authSession = null;
            verifyHint.hidden = true;
            stepVerify.hidden = true;
            stepUrl.hidden = false;
        }

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const value = input.value.trim();

            if (!value) {
                showError('Введите адрес страницы ВКонтакте');
                input.focus();
                return;
            }

            const normalized = normalizeVkUrl(value);
            if (!normalized) {
                showError('Укажите корректную ссылку, например vk.com/username или vk.ru/id123456');
                input.focus();
                return;
            }

            hideError();
            submitBtn.disabled = true;

            try {
                const data = await apiPost('/api/auth/start', { vkUrl: normalized });
                showVerifyStep(data);
            } catch (err) {
                showError(err.message || 'Не удалось начать вход');
            } finally {
                submitBtn.disabled = false;
            }
        });

        input.addEventListener('input', hideError);

        verifyBackBtn?.addEventListener('click', showUrlStep);

        verifyBtn?.addEventListener('click', async () => {
            if (!authSession) {
                showUrlStep();
                return;
            }

            verifyHint.hidden = true;
            verifyBtn.disabled = true;

            try {
                const data = await apiPost('/api/auth/verify', { sessionId: authSession });
                initState(data.user.vkUrl, data.user.login, {
                    displayName: data.user.displayName,
                    userId: data.user.userId,
                    photoUrl: data.user.photoUrl
                });
                window.location.href = 'dashboard.html';
            } catch (err) {
                verifyHint.hidden = false;
                if (err.hint && verifyHint.querySelector('p')) {
                    verifyHint.querySelector('p').textContent = err.hint;
                }
            } finally {
                verifyBtn.disabled = false;
            }
        });
    }

    window.SocialLikes = {
        initLogin,
        initLanding() {
            openGuestWelcomeModal();
        },
        initDashboard() {
            if (!requireAuth()) return;
            normalizeTasks(state);
            saveState();
            renderAll();
            if (shouldShowWelcomeModal()) {
                openWelcomeModal(() => checkOrderCompletedEvents());
            } else {
                checkOrderCompletedEvents();
            }
            refreshUserProfile();
            checkPenalties();
            setInterval(checkPenalties, 5 * 60 * 1000);
            bindTabs();
            bindCreateForm();
            document.getElementById('logoutBtn')?.addEventListener('click', logout);
            document.getElementById('buyHeartsBtn')?.addEventListener('click', () => {
                toast('Покупка сердечек скоро будет доступна', 'info');
            });
        }
    };
})();

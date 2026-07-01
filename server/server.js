'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const crypto = require('crypto');
const express = require('express');
const {
    parseWallPost,
    resolveUser,
    getUserPhoto,
    checkPostLiked,
    buildPostUrl,
    normalizeVkLink,
    validateTaskUrl,
    verifyTaskAction,
    isProfileClosed
} = require('./vk');

const PORT = process.env.PORT || 3000;
const VK_TOKEN = process.env.VK_ACCESS_TOKEN || '';
const MOCK_AUTH = process.env.MOCK_AUTH === 'true';
const SESSION_TTL_MS = 15 * 60 * 1000;

let verifyPost;
try {
    verifyPost = parseWallPost(process.env.VK_VERIFY_POST || 'wall1_1');
} catch (err) {
    console.error('Ошибка VK_VERIFY_POST:', err.message);
    verifyPost = { ownerId: 1, postId: 1 };
}

const sessions = new Map();

const app = express();
app.use(express.json());

function cleanupSessions() {
    const now = Date.now();
    for (const [id, session] of sessions) {
        if (now - session.createdAt > SESSION_TTL_MS) sessions.delete(id);
    }
}

setInterval(cleanupSessions, 60_000);

function createSession(user) {
    const sessionId = crypto.randomBytes(24).toString('hex');
    sessions.set(sessionId, {
        ...user,
        createdAt: Date.now()
    });
    return sessionId;
}

app.post('/api/auth/start', async (req, res) => {
    try {
        const { vkUrl } = req.body || {};
        if (!vkUrl) {
            return res.status(400).json({ error: 'Укажите ссылку на страницу ВКонтакте' });
        }

        let user;
        if (MOCK_AUTH || !VK_TOKEN) {
            const login = vkUrl.replace(/^https?:\/\/(www\.)?(vk\.com|vk\.ru|m\.vk\.com|m\.vk\.ru)\//i, '').replace(/\/$/, '') || 'demo';
            user = {
                userId: 1,
                displayName: 'Демо-пользователь',
                login,
                vkUrl: vkUrl.startsWith('http') ? vkUrl : `https://vk.com/${login}`
            };
        } else {
            user = await resolveUser(vkUrl, VK_TOKEN);
        }

        const sessionId = createSession(user);
        const postUrl = buildPostUrl(verifyPost.ownerId, verifyPost.postId);

        res.json({
            sessionId,
            postUrl,
            displayName: user.displayName,
            login: user.login,
            vkUrl: user.vkUrl,
            mock: MOCK_AUTH || !VK_TOKEN
        });
    } catch (err) {
        res.status(400).json({ error: err.message || 'Не удалось найти пользователя' });
    }
});

app.post('/api/auth/verify', async (req, res) => {
    try {
        const { sessionId } = req.body || {};
        if (!sessionId) {
            return res.status(400).json({ error: 'Сессия не найдена. Начните вход заново.' });
        }

        const session = sessions.get(sessionId);
        if (!session) {
            return res.status(400).json({ error: 'Сессия истекла. Введите ссылку на страницу снова.' });
        }

        if (Date.now() - session.createdAt > SESSION_TTL_MS) {
            sessions.delete(sessionId);
            return res.status(400).json({ error: 'Сессия истекла. Введите ссылку на страницу снова.' });
        }

        let liked = false;
        if (MOCK_AUTH || !VK_TOKEN) {
            liked = true;
        } else {
            liked = await checkPostLiked(
                session.userId,
                verifyPost.ownerId,
                verifyPost.postId,
                VK_TOKEN
            );
        }

        if (!liked) {
            return res.status(400).json({
                error: 'Лайк не обнаружен',
                hint: 'Убедитесь, что вы вошли в нужный аккаунт ВКонтакте и поставили лайк по ссылке. Если вы уже лайкали этот пост ранее — снимите лайк и поставьте снова. ВКонтакте может временно блокировать действия при большой активности — попробуйте через несколько часов.'
            });
        }

        sessions.delete(sessionId);

        res.json({
            verified: true,
            user: {
                login: session.login,
                vkUrl: session.vkUrl,
                displayName: session.displayName,
                userId: session.userId,
                photoUrl: session.photoUrl || null
            }
        });
    } catch (err) {
        console.error('Ошибка проверки лайка:', err.message);
        const hint = err.code === 28
            ? 'Сервисный токен не может проверить лайк этим методом. Обратитесь к администратору сайта.'
            : 'Убедитесь, что вы вошли в нужный аккаунт ВКонтакте и поставили лайк по ссылке. Если вы уже лайкали этот пост ранее — снимите лайк и поставьте снова.';
        res.status(500).json({ error: err.message || 'Ошибка проверки лайка', hint });
    }
});

const TASK_VERIFY_HINTS = {
    like: 'Поставьте лайк по ссылке в том же аккаунте ВКонтакте, с которым вы вошли на сайт.',
    like_photo: 'Поставьте лайк на фото по ссылке в том же аккаунте ВКонтакте.',
    like_video: 'Поставьте лайк на видео по ссылке в том же аккаунте ВКонтакте.',
    repost: 'Сделайте репост записи на свою стену в том же аккаунте ВКонтакте.',
    sub: 'Отправьте заявку в друзья по ссылке в том же аккаунте ВКонтакте.',
    group: 'Подпишитесь на группу по ссылке в том же аккаунте ВКонтакте.',
    comment: 'Оставьте комментарий под записью в том же аккаунте ВКонтакте.'
};

app.post('/api/task/check', async (req, res) => {
    try {
        const { type, url } = req.body || {};
        if (!type || !url) {
            return res.status(400).json({ error: 'Некорректные данные задания' });
        }

        const normalizedUrl = validateTaskUrl(type, url);

        if (type === 'sub' && !MOCK_AUTH && VK_TOKEN) {
            const closed = await isProfileClosed(normalizedUrl, VK_TOKEN);
            if (closed) {
                return res.status(400).json({
                    error: 'Страница закрыта',
                    hint: 'Другие пользователи не смогут отправить заявку в друзья. Откройте страницу в настройках приватности ВКонтакте и попробуйте снова.',
                    closed: true
                });
            }
        }

        res.json({ ok: true, url: normalizedUrl, mock: MOCK_AUTH || !VK_TOKEN });
    } catch (err) {
        console.error('Ошибка проверки задания:', err.message);
        res.status(400).json({
            error: err.message || 'Не удалось проверить ссылку',
            hint: 'Укажите ссылку на контент ВКонтакте (vk.com) подходящего типа.'
        });
    }
});

app.post('/api/task/verify', async (req, res) => {
    try {
        const { type, url, userId } = req.body || {};
        if (!type || !url) {
            return res.status(400).json({ error: 'Некорректные данные задания' });
        }
        if (!userId) {
            return res.status(400).json({ error: 'Не указан аккаунт ВКонтакте для проверки' });
        }

        let verified = false;
        if (MOCK_AUTH || !VK_TOKEN) {
            verified = true;
        } else {
            verified = await verifyTaskAction(type, url, userId, VK_TOKEN);
        }

        if (!verified) {
            return res.status(400).json({
                error: 'Действие не обнаружено',
                hint: TASK_VERIFY_HINTS[type] || 'Выполните задание по ссылке и нажмите «Проверить» снова.'
            });
        }

        res.json({ verified: true, mock: MOCK_AUTH || !VK_TOKEN });
    } catch (err) {
        console.error('Ошибка проверки задания:', err.message);
        res.status(400).json({
            error: err.message || 'Не удалось проверить задание',
            hint: TASK_VERIFY_HINTS[req.body?.type] || 'Проверьте ссылку и повторите попытку.'
        });
    }
});

const PENALTY_TYPES = new Set(['like', 'like_photo', 'like_video', 'sub']);

app.post('/api/task/check-penalties', async (req, res) => {
    try {
        const { userId, actions } = req.body || {};
        if (!userId || !Array.isArray(actions)) {
            return res.status(400).json({ error: 'Некорректные данные' });
        }

        if (MOCK_AUTH || !VK_TOKEN) {
            return res.json({ reverted: [], mock: true });
        }

        const reverted = [];
        for (const action of actions) {
            if (!action?.id || !action?.type || !action?.url) continue;
            if (!PENALTY_TYPES.has(action.type)) continue;

            const stillValid = await verifyTaskAction(action.type, action.url, userId, VK_TOKEN);
            if (!stillValid) {
                reverted.push(action.id);
            }
        }

        res.json({ reverted });
    } catch (err) {
        console.error('Ошибка проверки штрафов:', err.message);
        res.status(500).json({ error: err.message || 'Не удалось проверить действия' });
    }
});

app.get('/api/user/avatar', async (req, res) => {
    try {
        const userId = parseInt(req.query.userId, 10);
        const vkUrl = typeof req.query.vkUrl === 'string' ? req.query.vkUrl.trim() : '';

        if (MOCK_AUTH || !VK_TOKEN) {
            return res.json({ photoUrl: null });
        }

        if (userId) {
            const photoUrl = await getUserPhoto(userId, VK_TOKEN);
            return res.json({ photoUrl, userId });
        }

        if (vkUrl) {
            const user = await resolveUser(vkUrl, VK_TOKEN);
            return res.json({
                photoUrl: user.photoUrl,
                userId: user.userId,
                displayName: user.displayName
            });
        }

        return res.status(400).json({ error: 'Укажите userId или vkUrl' });
    } catch (err) {
        res.status(500).json({ error: err.message || 'Не удалось загрузить аватар' });
    }
});

app.get('/api/health', (_req, res) => {
    res.json({
        ok: true,
        mock: MOCK_AUTH || !VK_TOKEN,
        verifyPost: `wall${verifyPost.ownerId}_${verifyPost.postId}`
    });
});

const staticRoot = path.join(__dirname, '..');
app.use(express.static(staticRoot));

app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    const file = path.join(staticRoot, req.path === '/' ? 'index.html' : req.path);
    res.sendFile(file, err => {
        if (err) res.status(404).send('Not found');
    });
});

app.listen(PORT, () => {
    console.log(`SocialLikes: http://localhost:${PORT}`);
    if (!VK_TOKEN) {
        console.log('VK_ACCESS_TOKEN не задан — включён демо-режим (лайк не проверяется).');
        console.log('Скопируйте .env.example в .env и укажите токен для реальной проверки.');
    } else if (MOCK_AUTH) {
        console.log('MOCK_AUTH=true — лайк не проверяется.');
    } else {
        console.log(`Пост для верификации: wall${verifyPost.ownerId}_${verifyPost.postId}`);
    }
});

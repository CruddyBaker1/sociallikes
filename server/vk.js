'use strict';

const VK_API = 'https://api.vk.com/method';
const VK_VERSION = '5.199';

const VK_HOSTS = new Set(['vk.com', 'm.vk.com', 'vk.ru', 'm.vk.ru']);

function isVkHostname(hostname) {
    const host = String(hostname || '').replace(/^www\./i, '').toLowerCase();
    return VK_HOSTS.has(host);
}

function canonicalVkHostname(hostname) {
    const host = String(hostname || '').replace(/^www\./i, '').toLowerCase();
    if (host === 'm.vk.ru' || host === 'm.vk.com') return 'm.vk.com';
    return 'vk.com';
}

function canonicalVkUrl(urlString) {
    const u = new URL(urlString);
    u.hostname = canonicalVkHostname(u.hostname);
    return u.href.replace(/\/$/, '');
}

function stripVkDomainPrefix(path) {
    const match = String(path).replace(/^\/+/, '').match(/^(?:www\.)?(?:vk\.com|m\.vk\.com|vk\.ru|m\.vk\.ru)\/(.+)$/i);
    return match ? match[1] : path;
}

async function vkCall(method, params, token) {
    const url = new URL(`${VK_API}/${method}`);
    url.searchParams.set('access_token', token);
    url.searchParams.set('v', VK_VERSION);
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null) {
            url.searchParams.set(key, String(value));
        }
    }

    const res = await fetch(url);
    const data = await res.json();

    if (data.error) {
        const err = new Error(data.error.error_msg || 'VK API error');
        err.code = data.error.error_code;
        throw err;
    }

    return data.response;
}

function parseProfileInput(raw) {
    const value = raw.trim();
    if (!value) throw new Error('Введите адрес страницы ВКонтакте');

    let path = value;
    if (/^https?:\/\//i.test(value)) {
        const u = new URL(value);
        if (!isVkHostname(u.hostname)) {
            throw new Error('Ссылка должна вести на vk.com или vk.ru');
        }
        path = u.pathname.replace(/^\/+/, '');
    } else {
        path = stripVkDomainPrefix(value.replace(/^\/+/, ''));
    }

    const idMatch = path.match(/^id(\d+)$/i);
    if (idMatch) {
        return { userId: parseInt(idMatch[1], 10), screenName: null, vkUrl: `https://vk.com/id${idMatch[1]}` };
    }

    const screenMatch = path.match(/^[\w.\-]+$/);
    if (!screenMatch) {
        throw new Error('Укажите корректную ссылку, например vk.com/username или vk.ru/id123456');
    }

    return { userId: null, screenName: path, vkUrl: `https://vk.com/${path}` };
}

function parseWallPost(postRef) {
    const match = String(postRef).trim().match(/^wall(-?\d+)_(\d+)$/i);
    if (!match) {
        throw new Error('Некорректный формат поста. Используйте wall123_456');
    }
    return { ownerId: parseInt(match[1], 10), postId: parseInt(match[2], 10) };
}

async function resolveUser(profile, token) {
    const parsed = parseProfileInput(profile);

    if (parsed.userId) {
        const users = await vkCall('users.get', {
            user_ids: parsed.userId,
            fields: 'screen_name,photo_100'
        }, token);

        if (!users?.length) throw new Error('Пользователь ВКонтакте не найден');

        const user = users[0];
        return {
            userId: user.id,
            displayName: `${user.first_name} ${user.last_name}`.trim(),
            login: user.screen_name || `id${user.id}`,
            vkUrl: parsed.vkUrl,
            photoUrl: user.photo_100 || null
        };
    }

    const users = await vkCall('users.get', {
        user_ids: parsed.screenName,
        fields: 'screen_name,photo_100'
    }, token);

    if (!users?.length) throw new Error('Пользователь ВКонтакте не найден');

    const user = users[0];
    return {
        userId: user.id,
        displayName: `${user.first_name} ${user.last_name}`.trim(),
        login: user.screen_name || `id${user.id}`,
        vkUrl: `https://vk.com/${user.screen_name || 'id' + user.id}`,
        photoUrl: user.photo_100 || null
    };
}

async function getUserPhoto(userId, token) {
    const users = await vkCall('users.get', {
        user_ids: userId,
        fields: 'photo_100'
    }, token);

    if (!users?.length) return null;
    return users[0].photo_100 || null;
}

async function checkPostLiked(userId, ownerId, postId, token) {
    const uid = Number(userId);
    let offset = 0;
    const pageSize = 1000;

    while (true) {
        const data = await vkCall('likes.getList', {
            type: 'post',
            owner_id: ownerId,
            item_id: postId,
            filter: 'likes',
            count: pageSize,
            offset
        }, token);

        const items = data?.items || [];
        if (items.some(id => Number(id) === uid)) {
            return true;
        }

        const total = data?.count ?? items.length;
        offset += items.length;
        if (offset >= total || items.length === 0) {
            return false;
        }
    }
}

function buildPostUrl(ownerId, postId) {
    return `https://m.vk.com/wall${ownerId}_${postId}`;
}

function normalizeVkLink(raw) {
    const value = String(raw || '').trim();
    if (!value) throw new Error('Ссылка не указана');
    if (/^https?:\/\//i.test(value)) return canonicalVkUrl(value);

    const path = stripVkDomainPrefix(value.replace(/^\/+/, ''));
    if (/^id\d+$/i.test(path) || (/^[\w.\-]+$/.test(path) && !/^(wall|photo|video|club|public)/i.test(path))) {
        return `https://vk.com/${path}`;
    }
    return canonicalVkUrl(`https://${value.replace(/^\/+/, '')}`);
}

function assertVkHost(urlString) {
    const host = new URL(urlString).hostname.replace(/^www\./i, '').toLowerCase();
    if (!isVkHostname(host)) {
        throw new Error('Допускаются только ссылки на контент ВКонтакте (vk.com или vk.ru)');
    }
}

const TASK_KIND_BY_TYPE = {
    like: 'wall',
    comment: 'wall',
    repost: 'wall',
    like_photo: 'photo',
    like_video: 'video',
    group: 'group',
    sub: 'profile'
};

const TASK_KIND_ERRORS = {
    like: 'Для лайка нужна ссылка на запись, например vk.com/wall-123_456',
    comment: 'Для комментария нужна ссылка на запись, например vk.com/wall-123_456',
    repost: 'Для репоста нужна ссылка на запись, например vk.com/wall-123_456',
    like_photo: 'Для лайка нужна ссылка на фото, например vk.com/photo-123_456',
    like_video: 'Для лайка нужна ссылка на видео, например vk.com/video-123_456',
    group: 'Для подписки нужна ссылка на группу, например vk.com/club123',
    sub: 'Для заявки в друзья нужна ссылка на страницу, например vk.com/username'
};

function parseTaskUrl(raw) {
    const url = normalizeVkLink(raw);
    assertVkHost(url);
    const u = new URL(url);
    const path = u.pathname.replace(/^\/+/, '');

    const wall = path.match(/^wall(-?\d+)_(\d+)$/i);
    if (wall) return { kind: 'wall', ownerId: parseInt(wall[1], 10), itemId: parseInt(wall[2], 10), url };

    const photo = path.match(/^photo(-?\d+)_(\d+)$/i);
    if (photo) return { kind: 'photo', ownerId: parseInt(photo[1], 10), itemId: parseInt(photo[2], 10), url };

    const video = path.match(/^video(-?\d+)_(\d+)$/i);
    if (video) return { kind: 'video', ownerId: parseInt(video[1], 10), itemId: parseInt(video[2], 10), url };

    const club = path.match(/^(club|public)(\d+)$/i);
    if (club) return { kind: 'group', groupId: parseInt(club[2], 10), url };

    const idMatch = path.match(/^id(\d+)$/i);
    if (idMatch) return { kind: 'profile', userId: parseInt(idMatch[1], 10), url };

    if (/^[\w.\-]+$/.test(path)) return { kind: 'profile', screenName: path, url };

    throw new Error('Некорректная ссылка задания');
}

function validateTaskUrl(type, raw) {
    const expectedKind = TASK_KIND_BY_TYPE[type];
    if (!expectedKind) throw new Error('Неизвестный тип задания');

    const target = parseTaskUrl(raw);
    if (target.kind !== expectedKind) {
        throw new Error(TASK_KIND_ERRORS[type] || 'Некорректная ссылка для этого типа задания');
    }
    return target.url;
}

async function resolveProfileTarget(target, token) {
    if (target.userId) return target.userId;
    const user = await resolveUser(target.screenName, token);
    return user.userId;
}

async function isProfileClosed(url, token) {
    const target = parseTaskUrl(url);
    if (target.kind !== 'profile') {
        throw new Error('Для этого задания нужна ссылка на страницу пользователя');
    }

    const userId = await resolveProfileTarget(target, token);
    const users = await vkCall('users.get', {
        user_ids: userId,
        fields: 'is_closed'
    }, token);

    if (!users?.length) throw new Error('Пользователь ВКонтакте не найден');
    return users[0].is_closed === 1;
}

async function resolveGroupId(target, token) {
    if (target.groupId) return target.groupId;
    const groups = await vkCall('groups.getById', { group_id: target.screenName }, token);
    if (!groups?.length) throw new Error('Группа не найдена');
    return groups[0].id;
}

async function checkPhotoLiked(userId, ownerId, photoId, token) {
    const uid = Number(userId);
    let offset = 0;
    const pageSize = 1000;

    while (true) {
        const data = await vkCall('likes.getList', {
            type: 'photo',
            owner_id: ownerId,
            item_id: photoId,
            filter: 'likes',
            count: pageSize,
            offset
        }, token);

        const items = data?.items || [];
        if (items.some(id => Number(id) === uid)) return true;

        const total = data?.count ?? items.length;
        offset += items.length;
        if (offset >= total || items.length === 0) return false;
    }
}

async function checkVideoLiked(userId, ownerId, videoId, token) {
    const uid = Number(userId);
    let offset = 0;
    const pageSize = 1000;

    while (true) {
        const data = await vkCall('likes.getList', {
            type: 'video',
            owner_id: ownerId,
            item_id: videoId,
            filter: 'likes',
            count: pageSize,
            offset
        }, token);

        const items = data?.items || [];
        if (items.some(id => Number(id) === uid)) return true;

        const total = data?.count ?? items.length;
        offset += items.length;
        if (offset >= total || items.length === 0) return false;
    }
}

async function checkReposted(userId, ownerId, postId, token) {
    const uid = Number(userId);
    let offset = 0;
    const pageSize = 1000;

    while (true) {
        const data = await vkCall('likes.getList', {
            type: 'post',
            owner_id: ownerId,
            item_id: postId,
            filter: 'copies',
            count: pageSize,
            offset
        }, token);

        const items = data?.items || [];
        if (items.some(id => Number(id) === uid)) return true;

        const total = data?.count ?? items.length;
        offset += items.length;
        if (offset >= total || items.length === 0) return false;
    }
}

async function checkGroupMember(userId, groupId, token) {
    const data = await vkCall('groups.isMember', {
        group_id: groupId,
        user_id: userId
    }, token);
    return data === 1;
}

async function checkFriendRequest(userId, targetUserId, token) {
    const data = await vkCall('friends.areFriends', {
        user_id: userId,
        user_ids: targetUserId
    }, token);
    const status = data?.[0]?.friend_status;
    return status === 1 || status === 2;
}

async function checkCommented(userId, ownerId, postId, token) {
    const uid = Number(userId);
    let offset = 0;
    const pageSize = 100;

    while (true) {
        const data = await vkCall('wall.getComments', {
            owner_id: ownerId,
            post_id: postId,
            count: pageSize,
            offset,
            need_likes: 0
        }, token);

        const items = data?.items || [];
        if (items.some(c => Number(c.from_id) === uid)) return true;

        const total = data?.count ?? items.length;
        offset += items.length;
        if (offset >= total || items.length === 0) return false;
    }
}

async function verifyTaskAction(type, url, userId, token) {
    const target = parseTaskUrl(url);

    switch (type) {
        case 'like':
        case 'comment':
            if (target.kind !== 'wall') throw new Error('Для этого задания нужна ссылка на запись wall');
            if (type === 'like') {
                return checkPostLiked(userId, target.ownerId, target.itemId, token);
            }
            return checkCommented(userId, target.ownerId, target.itemId, token);
        case 'like_photo':
            if (target.kind !== 'photo') throw new Error('Для этого задания нужна ссылка на фото');
            return checkPhotoLiked(userId, target.ownerId, target.itemId, token);
        case 'like_video':
            if (target.kind !== 'video') throw new Error('Для этого задания нужна ссылка на видео');
            return checkVideoLiked(userId, target.ownerId, target.itemId, token);
        case 'repost':
            if (target.kind !== 'wall') throw new Error('Для этого задания нужна ссылка на запись wall');
            return checkReposted(userId, target.ownerId, target.itemId, token);
        case 'group': {
            if (target.kind !== 'group') throw new Error('Для этого задания нужна ссылка на группу');
            return checkGroupMember(userId, target.groupId, token);
        }
        case 'sub': {
            if (target.kind !== 'profile') throw new Error('Для этого задания нужна ссылка на страницу пользователя');
            const targetUserId = await resolveProfileTarget(target, token);
            return checkFriendRequest(userId, targetUserId, token);
        }
        default:
            throw new Error('Неизвестный тип задания');
    }
}

module.exports = {
    parseProfileInput,
    parseWallPost,
    resolveUser,
    getUserPhoto,
    checkPostLiked,
    buildPostUrl,
    normalizeVkLink,
    parseTaskUrl,
    validateTaskUrl,
    verifyTaskAction,
    isProfileClosed
};

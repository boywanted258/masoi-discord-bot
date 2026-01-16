const stringSimilarity = require('string-similarity');

async function getOrFetchMember(guild, userId) {
    if (!guild || !userId) return null;
    try {
        return guild.members.cache.get(userId) || await guild.members.fetch(userId);
    } catch (error) {
        if (['10007', '10013', '50035'].includes(String(error.code))) {
            console.warn(`Không thể fetch member ${userId}: ${error.message}`);
            return null;
        }
        console.error(`Lỗi không xác định khi fetch member ${userId}:`, error);
        return null;
    }
}

async function dmUser(client, userId, content, embed = null, components = null) {
    try {
        const user = await client.users.fetch(userId);
        if (!user || user.bot) return false;

        const payload = {};
        if (content) payload.content = content;
        if (embed) payload.embeds = [embed];
        if (components) payload.components = Array.isArray(components) ? components : [components];

        await user.send(payload);
        return true;
    } catch (error) {
        if (error.code === 50007) {
            console.warn(`Không thể gửi DM cho ${userId}: User chặn DM hoặc không chung server.`);
        } else {
            console.error(`Lỗi DM không xác định cho ${userId}:`, error);
        }
        return false;
    }
}

async function broadcast(channel, content, embed = null, components = null) {
    if (!channel?.send) return;
    try {
        const payload = {};
        if (content) payload.content = content;
        if (embed) payload.embeds = [embed];
        if (components) payload.components = Array.isArray(components) ? components : [components];

        if (Object.keys(payload).length > 0) {
            await channel.send(payload);
        }
    } catch (error) {
        console.error(`Lỗi khi gửi tin nhắn đến kênh ${channel.id}:`, error);
    }
}

function findTarget(game, query, aliveOnly = true) {
    const candidates = aliveOnly ? game.getAlivePlayers() : Array.from(game.players.values());
    const matches = [];
    const q = query?.trim().toLowerCase();
    if (!q) return [];

    // Mention dạng <@id>
    const mentionMatch = q.match(/^<@!?(\d+)>$/);
    if (mentionMatch) {
        const userId = mentionMatch[1];
        const player = game.players.get(userId);
        return player && (player.alive || !aliveOnly) ? [player] : [];
    }

    // ID dạng số
    if (/^\d{17,19}$/.test(q)) {
        const player = game.players.get(q);
        if (player && (player.alive || !aliveOnly)) return [player];
    }

    // Tên khớp chính xác
    for (const p of candidates) {
        if (p.name.toLowerCase() === q) return [p];
    }

    // Tên bắt đầu bằng...
    for (const p of candidates) {
        if (p.name.toLowerCase().startsWith(q)) matches.push(p);
    }
    if (matches.length > 0) return matches;

    // Tên chứa...
    for (const p of candidates) {
        if (p.name.toLowerCase().includes(q)) matches.push(p);
    }
    if (matches.length > 0) return matches;

    // Fuzzy match
    const allNames = candidates.map(p => p.name.toLowerCase());
    if (allNames.length === 0) return [];
    const ratings = stringSimilarity.findBestMatch(q, allNames);
    const closeMatches = ratings.ratings
        .filter(r => r.rating >= 0.5)
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 5)
        .map(rating => rating.target);

    return candidates.filter(p => closeMatches.includes(p.name.toLowerCase()));
}

module.exports = {
    getOrFetchMember,
    dmUser,
    broadcast,
    findTarget,
};

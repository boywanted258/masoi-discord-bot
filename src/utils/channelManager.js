const { ChannelType, PermissionFlagsBits } = require('discord.js');

const DEAD_ROLE_BASE_NAME = process.env.DEAD_ROLE_BASE_NAME || 'Werewolf_Dead';

/**
 * Tạo kênh riêng tư cho người chơi hoặc vai trò trong game.
 */
async function createPrivateChannel(guild, channelName, members, reason = 'Kênh riêng tư cho game') {
    if (!guild) return null;

    try {
        const overwrites = [
            {
                id: guild.roles.everyone,
                deny: [PermissionFlagsBits.ViewChannel],
            },
            {
                id: guild.client.user.id,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.ManageChannels,
                ],
            },
        ];

        // Cho phép từng thành viên truy cập
        for (const member of members) {
            if (member) {
                overwrites.push({
                    id: member.id,
                    allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
                });
            }
        }

        // Ẩn kênh khỏi role người chết
        const deadRole = guild.roles.cache.find(r => r.name === DEAD_ROLE_BASE_NAME);
        if (deadRole) {
            overwrites.push({
                id: deadRole.id,
                deny: [PermissionFlagsBits.ViewChannel],
            });
        }

        const channel = await guild.channels.create({
            name: channelName,
            type: ChannelType.GuildText,
            permissionOverwrites: overwrites,
            reason,
        });

        console.log(`[ChannelManager] Đã tạo kênh riêng tư: ${channelName}`);
        return channel;
    } catch (error) {
        console.error(`Lỗi khi tạo kênh ${channelName}:`, error);
        return null;
    }
}

/**
 * Xóa kênh khi game kết thúc.
 */
async function deleteChannel(guild, channelId) {
    if (!guild || !channelId) return;
    try {
        const channel = await guild.channels.fetch(channelId);
        if (channel) {
            if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageChannels)) {
                console.warn(`[WARN] Bot không có quyền ManageChannels để xóa ${channel.name}`);
                return;
            }
            await channel.delete('Kết thúc ván game.');
            console.log(`[ChannelManager] Đã xóa kênh: ${channel.name}`);
        }
    } catch (error) {
        if (error.code !== 10003) {
            console.error(`Lỗi khi xóa kênh ${channelId}:`, error);
        }
    }
}

/**
 * Thêm người chơi vào quyền truy cập của kênh.
 */
async function addPlayerToChannel(guild, channelId, userId) {
    if (!guild || !channelId || !userId) return;
    try {
        const channel = await guild.channels.fetch(channelId);
        const member = await guild.members.fetch(userId);
        if (channel && member) {
            await channel.permissionOverwrites.edit(member.id, {
                ViewChannel: true,
                SendMessages: true,
            }, { reason: 'Thêm vào kênh game' });
            console.log(`[ChannelManager] + ${member.user.username} vào ${channel.name}`);
        }
    } catch (error) {
        console.error(`Lỗi khi thêm ${userId} vào kênh ${channelId}:`, error);
    }
}

/**
 * Xóa quyền truy cập của người chơi khỏi kênh.
 */
async function removePlayerFromChannel(guild, channelId, userId) {
    if (!guild || !channelId || !userId) return;
    try {
        const channel = await guild.channels.fetch(channelId);
        const member = await guild.members.fetch(userId);
        if (channel && member) {
            await channel.permissionOverwrites.delete(member.id, 'Rời khỏi kênh game');
            console.log(`[ChannelManager] - ${member.user.username} khỏi ${channel.name}`);
        }
    } catch (error) {
        if (error.code !== 10003) {
            console.error(`Lỗi khi xóa ${userId} khỏi kênh ${channelId}:`, error);
        }
    }
}

module.exports = {
    createPrivateChannel,
    deleteChannel,
    addPlayerToChannel,
    removePlayerFromChannel,
};

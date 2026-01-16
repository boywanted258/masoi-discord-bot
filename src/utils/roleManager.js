const { PermissionFlagsBits } = require('discord.js');

const DEAD_ROLE_BASE_NAME = process.env.DEAD_ROLE_BASE_NAME || 'Werewolf_Dead';

async function ensureDeadRole(guild, gameChannel) {
    if (!guild) return null;

    try {
        let role = guild.roles.cache.find(r => r.name === DEAD_ROLE_BASE_NAME);

        if (!role) {
            if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
                console.warn('Bot không có quyền ManageRoles để tạo Dead Role.');
                return null;
            }
            role = await guild.roles.create({
                name: DEAD_ROLE_BASE_NAME,
                reason: 'Tạo role cho người chết trong game Ma Sói',
            });
            console.log(`✅ Đã tạo role người chết: ${role.name} (${role.id})`);
        }

        if (gameChannel && guild.members.me.permissions.has(PermissionFlagsBits.ManageChannels)) {
            const current = gameChannel.permissionOverwrites.cache.get(role.id);
            if (!current || current.allow.has(PermissionFlagsBits.SendMessages)) {
                await gameChannel.permissionOverwrites.edit(role.id, {
                    SendMessages: false,
                    AddReactions: false,
                }, { reason: 'Cấm người chết chat' });
            }
        }

        return role.id;
    } catch (error) {
        console.error('❌ Lỗi khi đảm bảo Dead Role:', error);
        return null;
    }
}

async function applyDeadRole(guild, deadRoleId, userId) {
    if (!guild || !deadRoleId || !userId) return;

    try {
        const role = await guild.roles.fetch(deadRoleId);
        const member = await guild.members.fetch(userId);

        if (role && member && guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
            await member.roles.add(role, 'Người chơi đã chết');
        }
    } catch (error) {
        console.error(`Lỗi khi gán Dead Role cho ${userId}:`, error);
    }
}

async function removeDeadRole(guild, deadRoleId, userId) {
    if (!guild || !deadRoleId || !userId) return;

    try {
        const role = await guild.roles.fetch(deadRoleId);
        const member = await guild.members.fetch(userId);

        if (role && member && guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
            if (member.roles.cache.has(role.id)) {
                await member.roles.remove(role, 'Kết thúc ván game');
            }
        }
    } catch (error) {
        if (error.code !== 10003 && error.code !== 10011) {
            console.error(`Lỗi khi xóa Dead Role cho ${userId}:`, error);
        }
    }
}

module.exports = {
    ensureDeadRole,
    applyDeadRole,
    removeDeadRole,
};

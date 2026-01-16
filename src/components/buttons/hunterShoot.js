const { MessageFlags } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
const { Role } = require('../../game/Role');
const { saveGame } = require('../../utils/persistence');

const ephemeralReply = { flags: [MessageFlags.Ephemeral] };

/**
 * Xử lý hành động bắn của Thợ Săn khi chết.
 */
async function handleHunterShoot(interaction, game, hunterId, targetId) {
    // Xác nhận người bắn chính là thợ săn
    if (interaction.user.id !== hunterId) {
        return interaction.reply({
            content: '🚫 Bạn không phải là **Thợ săn** được chỉ định để bắn.',
            ...ephemeralReply
        });
    }

    const hunter = game.players.get(hunterId);
    const target = game.players.get(targetId);

    // Kiểm tra dữ liệu hợp lệ
    if (!hunter || !hunter.role || hunter.role.name !== Role.HUNTER) {
        return interaction.reply({
            content: '⚠️ Dữ liệu **Thợ săn** không hợp lệ hoặc đã bị lỗi.',
            ...ephemeralReply
        });
    }

    if (!target || !target.alive) {
        return interaction.reply({
            content: '⚠️ Mục tiêu không hợp lệ hoặc đã chết.',
            ...ephemeralReply
        });
    }

    // Kiểm tra thời gian bắn
    if (
        !game.pendingNightActions.hunterShotWindow ||
        !game.pendingNightActions.hunterShotWindow.includes(hunterId)
    ) {
        return interaction.reply({
            content: '⏰ Đã hết thời gian hoặc bạn đã bắn rồi.',
            ...ephemeralReply
        });
    }

    // Ghi nhận hành động bắn
    game.pendingNightActions.hunterShot = { by: hunterId, target: targetId };
    game.pendingNightActions.hunterShotWindow =
        game.pendingNightActions.hunterShotWindow.filter(id => id !== hunterId);

    await saveGame(game);

    // Cập nhật giao diện
    await interaction.update({
        content: `🎯 **${hunter.name}** đã chọn bắn **${target.name}**.`,
        components: []
    });

    console.log(`[Hunter] ${hunter.name} → ${target.name} trong kênh ${game.channelId}`);

    // Gửi sự kiện đến GameManager để xử lý tiếp (ví dụ: giết mục tiêu, cập nhật game)
    GameManager.emitEvent('hunterShotFired', game, hunter, target);
}

module.exports = {
    handleHunterShoot,
};

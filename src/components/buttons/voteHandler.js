const { GameManager } = require('../../game/GameManager');
const { MessageFlags } = require('discord.js');
const { saveGame } = require('../../utils/persistence');

const ephemeralReply = { flags: [MessageFlags.Ephemeral] };

/**
 * Xử lý hành động bỏ phiếu treo cổ một người chơi
 */
async function handleVote(interaction, game, targetId) {
    const voter = game.players.get(interaction.user.id);

    // Kiểm tra hợp lệ người bỏ phiếu
    if (!voter || !voter.alive) {
        return interaction.reply({ content: '❌ Bạn không thể bỏ phiếu (đã chết hoặc không trong game).', ...ephemeralReply });
    }

    // Kiểm tra hợp lệ mục tiêu
    const target = game.players.get(targetId);
    if (!target || !target.alive) {
        return interaction.reply({ content: '⚠️ Mục tiêu không hợp lệ hoặc đã chết.', ...ephemeralReply });
    }

    // Không thể tự bỏ phiếu cho chính mình
    if (target.userId === voter.userId) {
        return interaction.reply({ content: '🚫 Bạn không thể bỏ phiếu cho chính mình.', ...ephemeralReply });
    }

    // Lưu phiếu
    game.pendingVotes.set(voter.userId, targetId);
    await saveGame(game);

    // Phản hồi cho người chơi
    await interaction.reply({
        content: `✅ Bạn đã bỏ phiếu treo cổ **${target.name}**.`,
        ...ephemeralReply,
    });

    console.log(`[Vote] ${voter.name} → ${target.name} trong ${game.channelId}`);

    // Gửi sự kiện đến GameManager
    GameManager.emitEvent('voteCast', game);
}

/**
 * Xử lý hành động bỏ qua (skip vote)
 */
async function handleVoteSkip(interaction, game) {
    const voter = game.players.get(interaction.user.id);

    if (!voter || !voter.alive) {
        return interaction.reply({ content: '❌ Bạn không thể bỏ phiếu (đã chết hoặc không trong game).', ...ephemeralReply });
    }

    // Ghi nhận bỏ qua
    game.pendingVotes.set(voter.userId, 'skip');
    await saveGame(game);

    await interaction.reply({
        content: '🕊️ Bạn đã chọn **Bỏ qua (không bỏ phiếu)**.',
        ...ephemeralReply,
    });

    console.log(`[Vote] ${voter.name} → Bỏ qua trong ${game.channelId}`);

    // Gửi sự kiện đến GameManager
    GameManager.emitEvent('voteCast', game);
}

module.exports = {
    handleVote,
    handleVoteSkip,
};

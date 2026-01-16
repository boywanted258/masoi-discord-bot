const { Interaction, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
const { Player } = require('../../game/Player');
const { saveGame, deleteGame } = require('../../utils/persistence');

const ephemeralReply = { flags: [MessageFlags.Ephemeral] };

async function handleLobbyJoin(interaction, game) {
    if (game.players.has(interaction.user.id)) {
        return interaction.reply({ content: 'Bạn đã ở trong sảnh chờ.', ...ephemeralReply });
    }

    if (game.phase !== 'lobby') {
        return interaction.reply({ content: 'Trò chơi đã bắt đầu, không thể tham gia.', ...ephemeralReply });
    }

    if (game.players.size >= game.maxPlayers) {
        return interaction.reply({ content: `Sảnh chờ đã đầy (Tối đa ${game.maxPlayers} người).`, ...ephemeralReply });
    }

    const player = new Player(interaction.user.id, interaction.user.displayName || interaction.user.username);
    game.addPlayer(player);
    await saveGame(game);

    const embed = game.getLobbyEmbed();
    await interaction.update({ embeds: [embed] });
}

async function handleLobbyLeave(interaction, game) {
    if (!game.players.has(interaction.user.id)) {
        return interaction.reply({ content: 'Bạn không có trong sảnh chờ.', ...ephemeralReply });
    }

    if (game.phase !== 'lobby') {
        return interaction.reply({ content: 'Trò chơi đã bắt đầu, không thể rời.', ...ephemeralReply });
    }

    if (game.hostId === interaction.user.id && game.players.size > 1) {
        return interaction.reply({ content: 'Host không thể rời khi sảnh chờ còn người. Hãy dùng /huy_game.', ...ephemeralReply });
    }

    game.removePlayer(interaction.user.id);

    if (game.players.size === 0) {
        if (game.lobbyTimeout) clearTimeout(game.lobbyTimeout);
        GameManager.deleteGame(game.channelId);
        await deleteGame(game.channelId);
        await interaction.update({ content: 'Sảnh chờ đã được giải tán vì không còn ai.', embeds: [], components: [] });
    } else {
        await saveGame(game);
        const embed = game.getLobbyEmbed();
        await interaction.update({ embeds: [embed] });
    }
}

async function handleLobbyStart(interaction, game) {
    const member = interaction.member;
    const hasAdminPerms = member.permissions.has(PermissionFlagsBits.ManageGuild);

    if (game.hostId !== interaction.user.id && !hasAdminPerms) {
        return interaction.reply({ content: 'Chỉ có Host hoặc Admin mới có thể bắt đầu trò chơi.', ...ephemeralReply });
    }

    if (game.phase !== 'lobby') {
        return interaction.reply({ content: 'Trò chơi đã bắt đầu rồi.', ...ephemeralReply });
    }

    if (game.players.size < game.minPlayers) {
        return interaction.reply({ content: `Không đủ người chơi. Cần ít nhất ${game.minPlayers} người (hiện có ${game.players.size}).`, ...ephemeralReply });
    }

    if (game.lobbyTimeout) {
        clearTimeout(game.lobbyTimeout);
        game.lobbyTimeout = null;
    }

    await interaction.update({ content: 'Trò chơi đang bắt đầu...', embeds: [], components: [] });

    // 🔹 Gửi sự kiện bắt đầu game
    GameManager.emitEvent('gameStart', interaction.client, game);

    // 🔹 Đặt pha game sang ban đêm đầu tiên và kích hoạt mute
    game.phase = 'night';
    await saveGame(game);
    GameManager.emitEvent('phaseChange', game, game.phase); // Gọi để khóa mic đêm đầu

    console.log(`[${game.channelId}] Game bắt đầu, chuyển sang pha ĐÊM và khóa mic.`);
}

module.exports = {
    handleLobbyJoin,
    handleLobbyLeave,
    handleLobbyStart,
};

const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
function createLobbyView(gameId) {
    const row = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId(`lobby_join:${gameId}`)
                .setLabel('Tham gia')
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`lobby_leave:${gameId}`)
                .setLabel('Rời')
                .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId(`lobby_start:${gameId}`)
                .setLabel('Bắt đầu (Host)')
                .setStyle(ButtonStyle.Primary)
        );

    return row;
}

module.exports = { createLobbyView };
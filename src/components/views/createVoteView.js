const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { Role } = require('../../game/Role');
const { GameManager } = require('../../game/GameManager');
function createVoteView(game) {
    const alivePlayers = game.getAlivePlayers();
    const rows = [];
    let currentRow = new ActionRowBuilder();
    const itemsPerRow = 5;

    alivePlayers.forEach((player) => {
        if (currentRow.components.length === itemsPerRow) {
            rows.push(currentRow);
            currentRow = new ActionRowBuilder();
        }

        let label = player.name.substring(0, 75);
        let style = ButtonStyle.Secondary;
        let emoji = null;

        if (player.role === Role.MAYOR) {
            emoji = '👑';
            style = ButtonStyle.Primary;
            label = player.name.substring(0, 70);
            if (player.mayorRevealed) {
                label += ' (x2)'; // Thêm (x2) nếu Thị trưởng đã lộ diện
            }
        }

        const button = new ButtonBuilder()
            .setCustomId(`vote:${game.channelId}:${player.userId}`)
            .setLabel(label)
            .setStyle(style);

        if (emoji) {
            button.setEmoji(emoji);
        }

        currentRow.addComponents(button);
    });

    const skipButton = new ButtonBuilder()
        .setCustomId(`vote_skip:${game.channelId}`)
        .setLabel('Bỏ qua')
        .setStyle(ButtonStyle.Danger);

    if (currentRow.components.length < itemsPerRow) {
        currentRow.addComponents(skipButton);
    } else {
        rows.push(currentRow);
        currentRow = new ActionRowBuilder().addComponents(skipButton);
    }

    rows.push(currentRow);

    return rows.slice(0, 5);
}

module.exports = { createVoteView };
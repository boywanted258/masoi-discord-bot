const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { GameManager } = require('../../game/GameManager');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('huy_game')
        .setDescription('Huỷ sảnh chờ (chỉ Host hoặc Admin).')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

    async execute(interaction) {
        if (!interaction.inGuild()) {
            return interaction.reply({ content: 'Lệnh này chỉ dùng trong server.', ephemeral: true });
        }

        const game = GameManager.findGameByChannel(interaction.channelId);
        if (!game) {
            return interaction.reply({ content: 'Không có sảnh chờ nào ở đây.', ephemeral: true });
        }

        const member = interaction.member;
        const hasAdminPerms = member.permissions.has(PermissionFlagsBits.ManageGuild);

        if (game.hostId !== interaction.user.id && !hasAdminPerms) {
            return interaction.reply({ content: 'Chỉ có Host hoặc Admin mới có thể huỷ sảnh.', ephemeral: true });
        }
        
        if (game.phase !== 'lobby') {
            return interaction.reply({ content: 'Trò chơi đã bắt đầu, không thể huỷ.', ephemeral: true });
        }

        if (game.lobbyTimeout) {
            clearTimeout(game.lobbyTimeout);
        }

        try {
            const lobbyMessage = await game.getChannel().messages.fetch(game.messageId);
            if (lobbyMessage) {
                await lobbyMessage.edit({ content: 'Sảnh chờ đã bị huỷ bởi Host.', embeds: [], components: [] });
            }
        } catch (error) {
            console.error('Không thể edit tin nhắn lobby khi huỷ:', error);
        }

        GameManager.deleteGame(game.channelId);
        await game.delete();
        
        return interaction.reply({ content: 'Đã huỷ sảnh chờ.', ephemeral: true });
    },
};
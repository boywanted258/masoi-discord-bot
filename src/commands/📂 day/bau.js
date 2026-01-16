// src/commands/day/bau.js
const { SlashCommandBuilder } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
const { findTarget } = require('../../utils/discordUtils');
const { saveGame } = require('../../utils/persistence'); // <-- gọi persistence ở đây

module.exports = {
    data: new SlashCommandBuilder()
        .setName('bau')
        .setDescription('Bầu chọn Thị trưởng (Chỉ dùng vào Ngày 1).')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn muốn bầu làm Thị trưởng.')
                .setRequired(true)),
    
    async execute(interaction) {
        if (!interaction.inGuild()) {
            return interaction.reply({ content: 'Lệnh này chỉ dùng trong server.', flags: 64 });
        }
        
        const game = GameManager.findGameByChannel(interaction.channelId);
        if (!game || game.phase !== 'mayor_election') {
            return interaction.reply({ content: 'Hiện không phải thời gian bầu cử Thị trưởng.', flags: 64 });
        }

        const player = game.players.get(interaction.user.id);
        if (!player || !player.alive) {
            return interaction.reply({ content: 'Bạn không thể tham gia bầu cử.', flags: 64 });
        }

        const targetName = interaction.options.getString('tên');
        const targets = findTarget(game, targetName, true); 

        if (targets.length === 0) {
            return interaction.reply({ content: `Không tìm thấy người chơi sống nào tên là "${targetName}".`, flags: 64 });
        }
        if (targets.length > 1) {
            return interaction.reply({ content: `Tìm thấy nhiều người chơi: ${targets.map(p => p.name).join(', ')}.`, flags: 64 });
        }
        
        const targetPlayer = targets[0];

        // Lưu phiếu bầu vào pendingVotes (Map)
        game.pendingVotes.set(player.userId, targetPlayer.userId);

        // Gọi hàm lưu chung trong persistence
        try {
            await saveGame(game);
        } catch (err) {
            console.error(`[${game.channelId}] Lỗi khi lưu vote bầu thị trưởng:`, err);
            // trả lời người dùng 1 cách lịch sự
            return interaction.reply({ content: 'Có lỗi xảy ra khi lưu phiếu bầu. Vui lòng thử lại sau.', flags: 64 });
        }

        await interaction.reply({ content: `Bạn đã bỏ phiếu bầu Thị trưởng cho **${targetPlayer.name}**.`, flags: 64 });

        GameManager.emitEvent('mayorVoteCast', game);
    },
};

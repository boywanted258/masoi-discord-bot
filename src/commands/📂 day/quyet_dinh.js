const { SlashCommandBuilder } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('quyet_dinh')
        .setDescription('(Thị trưởng) Chọn người bị treo cổ khi phiếu bầu hòa.')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn quyết định treo cổ.')
                .setRequired(true)),
    
    async execute(interaction) {
        if (!interaction.inGuild()) {
            return interaction.reply({ content: 'Lệnh này chỉ dùng trong server.', ephemeral: true });
        }
        
        const game = GameManager.findGameByChannel(interaction.channelId);
        if (!game || game.phase !== 'tie_break') { 
            return interaction.reply({ content: 'Hiện không phải lúc để bạn quyết định.', ephemeral: true });
        }

        const player = game.players.get(interaction.user.id);
        if (!player || !player.alive || player.role.name !== Role.MAYOR) {
            return interaction.reply({ content: 'Bạn không phải Thị trưởng (hoặc đã chết).', ephemeral: true });
        }

        const targetName = interaction.options.getString('tên');
        
        const tieCandidates = game.pendingNightActions.tieBreakCandidates || [];
        const target = tieCandidates.find(p => p.name.toLowerCase() === targetName.toLowerCase());

        if (!target) {
            return interaction.reply({ content: `Bạn phải chọn 1 trong số những người bị hòa phiếu: ${tieCandidates.map(p => p.name).join(', ')}.`, ephemeral: true });
        }

        game.pendingNightActions.mayorDecision = target.userId;
        await game.save();

        await interaction.reply({ content: 'Đã ghi nhận quyết định.', ephemeral: true });
        
        GameManager.emitEvent('mayorDecisionMade', game, player, target);
    },
};
const { SlashCommandBuilder } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('cong_khai')
        .setDescription('(Thị trưởng) Công khai vai trò để phiếu vote của bạn được x2.'),
    
    async execute(interaction) {
        if (!interaction.inGuild()) {
            return interaction.reply({ content: 'Lệnh này chỉ dùng trong server.', ephemeral: true });
        }
        
        const game = GameManager.findGameByChannel(interaction.channelId);
        if (!game || game.phase !== 'day') {
            return interaction.reply({ content: 'Chỉ có thể công khai vai trò vào ban ngày.', ephemeral: true });
        }

        const player = game.players.get(interaction.user.id);
        if (!player || !player.alive || player.role.name !== Role.MAYOR) {
            return interaction.reply({ content: 'Bạn không phải Thị trưởng (hoặc đã chết).', ephemeral: true });
        }

        if (player.mayorRevealed) {
            return interaction.reply({ content: 'Bạn đã công khai vai trò rồi.', ephemeral: true });
        }

        player.mayorRevealed = true;
        await game.save();
        
        await game.getChannel().send(`👑 **${player.name}** đã công khai vai trò **Thị trưởng**! Phiếu bầu của họ từ giờ sẽ được tính gấp đôi.`);
        
        await interaction.reply({ content: 'Bạn đã công khai vai trò.', ephemeral: true });
    },
};
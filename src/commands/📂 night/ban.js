const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
const { findTarget } = require('../../utils/discordUtils');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ban')
        .setDescription('(Thợ săn) Bắn một người (dùng khi bạn vừa chết).')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn muốn bắn.')
                .setRequired(true)),
    
    async execute(interaction) {
        const ephemeralReply = { flags: [MessageFlags.Ephemeral] };

        if (interaction.guild) {
            return interaction.reply({ content: 'Lệnh này chỉ có thể dùng trong DM.', ...ephemeralReply });
        }

        const game = GameManager.findGameByPlayer(interaction.user.id);
        if (!game) {
            return interaction.reply({ content: 'Bạn không ở trong ván game nào.', ...ephemeralReply });
        }

        const player = game.players.get(interaction.user.id);
        
        // SỬA LỖI Ở ĐÂY:
        // Code cũ (Lỗi): player.role.name !== Role.HUNTER
        // Code mới (Đúng): player.role.name !== Role.HUNTER.name
        if (!player || player.role.name !== Role.HUNTER.name) {
            return interaction.reply({ content: 'Bạn không phải là Thợ săn.', ...ephemeralReply });
        }

        if (player.alive || !game.pendingNightActions.hunterShotWindow.includes(player.userId)) {
             return interaction.reply({ content: 'Bây giờ không phải lúc để bạn bắn.', ...ephemeralReply });
        }

        const targetName = interaction.options.getString('tên');
        const targets = findTarget(game, targetName, true); 

        if (targets.length === 0) {
            return interaction.reply({ content: `Không tìm thấy người chơi sống nào tên là "${targetName}".`, ...ephemeralReply });
        }
        if (targets.length > 1) {
            return interaction.reply({ content: `Tìm thấy nhiều người chơi: ${targets.map(p => p.name).join(', ')}.`, ...ephemeralReply });
        }
        
        const targetPlayer = targets[0];
        if (targetPlayer.userId === player.userId) {
            return interaction.reply({ content: 'Bạn không thể tự bắn mình.', ...ephemeralReply });
        }

        game.pendingNightActions.hunterShot = { by: player.userId, target: targetPlayer.userId };
        
        game.pendingNightActions.hunterShotWindow = game.pendingNightActions.hunterShotWindow.filter(id => id !== player.userId);

        await game.save();
        
        await interaction.reply({ content: `Bạn đã chọn bắn **${targetPlayer.name}**. Kết quả sẽ được thông báo ở kênh chat chính.`, ...ephemeralReply });
        
        GameManager.emitEvent('hunterShotFired', game, player, targetPlayer);
    },
};
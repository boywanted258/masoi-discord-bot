const { SlashCommandBuilder } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
const { findTarget } = require('../../utils/discordUtils');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('cuu')
        .setDescription('(Phù thủy) Dùng bình cứu (ban đêm hoặc ngay sau khi đêm kết thúc).')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn muốn cứu.')
                .setRequired(true)),
    
    async execute(interaction) {
        if (interaction.guild) {
            return interaction.reply({ content: 'Lệnh này chỉ có thể dùng trong DM.', ephemeral: true });
        }

        const game = GameManager.findGameByPlayer(interaction.user.id);
        if (!game) {
            return interaction.reply({ content: 'Bạn không ở trong ván game nào.', ephemeral: true });
        }

        const player = game.players.get(interaction.user.id);
        if (!player || player.role.name !== Role.WITCH || !player.alive) {
            return interaction.reply({ content: 'Bạn không phải Phù thủy (hoặc đã chết).', ephemeral: true });
        }

        if (!game.witchHasSave) {
            return interaction.reply({ content: 'Bạn đã hết bình cứu.', ephemeral: true });
        }

        const isNight = game.phase === 'night';
        const isPostNightWindow = game.pendingNightActions.witchSaveWindow === true;

        if (!isNight && !isPostNightWindow) {
            return interaction.reply({ content: 'Không phải lúc để dùng bình cứu.', ephemeral: true });
        }

        const targetName = interaction.options.getString('tên');
        const targets = findTarget(game, targetName, false); 

        if (targets.length === 0) {
            return interaction.reply({ content: `Không tìm thấy người chơi nào tên là "${targetName}".`, ephemeral: true });
        }
        if (targets.length > 1) {
            return interaction.reply({ content: `Tìm thấy nhiều người chơi: ${targets.map(p => p.name).join(', ')}.`, ephemeral: true });
        }
        
        const targetPlayer = targets[0];
        if (targetPlayer.userId === player.userId) {
            return interaction.reply({ content: 'Bạn không thể tự cứu mình.', ephemeral: true });
        }

        game.pendingNightActions.witchSave = { by: player.userId, target: targetPlayer.userId };

        if (isPostNightWindow) {
            game.witchHasSave = false;
            game.pendingNightActions.witchSaveWindow = false;
            await game.save();
            await interaction.reply({ content: `Bạn đã cứu **${targetPlayer.name}**.`, ephemeral: true });
            
            GameManager.emitEvent('witchSaved', game, player, targetPlayer);
        } else {
            await game.save();
            await interaction.reply({ content: `Bạn đã chọn cứu **${targetPlayer.name}**. Hành động sẽ được xử lý cuối đêm.`, ephemeral: true });
        }
    },
};
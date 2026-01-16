const { SlashCommandBuilder } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
const { findTarget } = require('../../utils/discordUtils');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ghep_doi')
        .setDescription('(Cupid) Chọn 2 người để ghép đôi (Chỉ Đêm 1).')
        .addStringOption(option =>
            option.setName('ten1')
                .setDescription('Tên người thứ nhất.')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('ten2')
                .setDescription('Tên người thứ hai.')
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
        if (!player || !player.alive || player.role !== Role.CUPID) {
            return interaction.reply({ content: 'Bạn không phải Cupid.', ephemeral: true });
        }

        if (game.phase !== 'night' || game.nightCount !== 1) {
            return interaction.reply({ content: 'Chỉ có thể dùng lệnh này vào Đêm 1.', ephemeral: true });
        }
        
        if (game.pendingNightActions.cupidPair) {
             return interaction.reply({ content: 'Bạn đã ghép đôi trong đêm nay rồi.', ephemeral: true });
        }

        const targetName1 = interaction.options.getString('ten1');
        const targetName2 = interaction.options.getString('ten2');

        const targets1 = findTarget(game, targetName1, true);
        const targets2 = findTarget(game, targetName2, true);

        if (targets1.length === 0 || targets2.length === 0) {
            return interaction.reply({ content: `Không tìm thấy 1 trong 2 người chơi.`, ephemeral: true });
        }
        if (targets1.length > 1 || targets2.length > 1) {
            return interaction.reply({ content: `Tìm thấy nhiều kết quả, vui lòng ghi rõ hơn.`, ephemeral: true });
        }
        
        const p1 = targets1[0];
        const p2 = targets2[0];

        if (p1.userId === p2.userId) {
            return interaction.reply({ content: 'Bạn phải chọn 2 người khác nhau.', ephemeral: true });
        }
        
        game.pendingNightActions.cupidPair = { by: player.userId, p1: p1.userId, p2: p2.userId };
        await game.save();

        return interaction.reply({ content: `Bạn đã chọn ghép đôi **${p1.name}** và **${p2.name}**.`, ephemeral: true });
    },
};
const { SlashCommandBuilder } = require('discord.js');
const { handleNightAction } = require('../../utils/commandHelpers');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('dot')
        .setDescription('(Kẻ phóng hỏa) Đốt tất cả những người đã bị tẩm xăng.'),
    
    async execute(interaction) {
        await handleNightAction(interaction, 'pyro_ignite', [Role.PYROMANIAC.name], { targetRequired: false });
    },
};
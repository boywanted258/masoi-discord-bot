const { SlashCommandBuilder } = require('discord.js');
const { handleNightAction } = require('../../utils/commandHelpers');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ngam_xang')
        .setDescription('(Kẻ phóng hỏa) Tẩm xăng một người.')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn muốn tẩm xăng.')
                .setRequired(true)),
    
    async execute(interaction) {
        await handleNightAction(interaction, 'pyro_douse', [Role.PYROMANIAC.name]);
    },
};
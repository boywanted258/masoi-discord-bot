const { SlashCommandBuilder } = require('discord.js');
const { handleNightAction } = require('../../utils/commandHelpers');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('soi')
        .setDescription('(Tiên tri) Soi vai trò của một người.')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn muốn soi.')
                .setRequired(true)),
    
    async execute(interaction) {
        await handleNightAction(interaction, 'seer_check', [Role.SEER.name]);
    },
};
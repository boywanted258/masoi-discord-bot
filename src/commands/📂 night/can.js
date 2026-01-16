const { SlashCommandBuilder } = require('discord.js');
const { handleNightAction } = require('../../utils/commandHelpers');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('can')
        .setDescription('(Sói Alpha) Cắn một người để biến họ thành Sói (1 lần/game).')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn muốn cắn.')
                .setRequired(true)),
    
    async execute(interaction) {
        await handleNightAction(interaction, 'alpha_bite', [Role.ALPHA.name]);
    },
};
const { SlashCommandBuilder } = require('discord.js');
const { handleNightAction } = require('../../utils/commandHelpers');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('giet')
        .setDescription('(Sói/Alpha) Bỏ phiếu giết một người ban đêm.')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn muốn giết.')
                .setRequired(true)),
    
    async execute(interaction) {
        await handleNightAction(interaction, 'werewolf_kill', [Role.WEREWOLF.name, Role.ALPHA.name]);
    },
};
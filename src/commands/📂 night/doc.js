const { SlashCommandBuilder } = require('discord.js');
const { handleNightAction } = require('../../utils/commandHelpers');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('doc')
        .setDescription('(Phù thủy) Dùng bình độc giết một người.')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn muốn dùng độc.')
                .setRequired(true)),
    
    async execute(interaction) {
        await handleNightAction(interaction, 'witch_kill', [Role.WITCH.name], {
            extraCheck: (game, player) => {
                if (!game.witchHasKill) {
                    return { valid: false, message: 'Bạn đã hết bình độc.' };
                }
                return { valid: true };
            }
        });
    },
};
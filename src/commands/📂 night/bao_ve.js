const { SlashCommandBuilder } = require('discord.js');
const { handleNightAction } = require('../../utils/commandHelpers');
const { Role } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('bao_ve')
        .setDescription('(Bảo vệ) Chọn một người để bảo vệ đêm nay.')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn muốn bảo vệ.')
                .setRequired(true)),
    
    async execute(interaction) {
        await handleNightAction(interaction, 'doctor_protect', [Role.DOCTOR.name], { allowSelf: true });
    },
};
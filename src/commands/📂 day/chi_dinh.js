const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
const { findTarget } = require('../../utils/discordUtils');
const { Role, Teams } = require('../../game/Role');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('chi_dinh')
        .setDescription('(Thị trưởng) Chỉ định người kế nhiệm (dùng khi bạn vừa chết).')
        .addStringOption(option =>
            option.setName('tên')
                .setDescription('Tên của người bạn muốn kế nhiệm.')
                .setRequired(true)),

    async execute(interaction) {
        const ephemeralReply = { flags: [MessageFlags.Ephemeral] };

        if (!interaction.inGuild()) {
            return interaction.reply({ content: 'Lệnh này chỉ dùng trong server.', ...ephemeralReply });
        }

        const game = GameManager.findGameByChannel(interaction.channelId);
        if (!game || game.phase !== 'mayor_succession') {
            return interaction.reply({ content: 'Hiện không phải lúc để chỉ định.', ...ephemeralReply });
        }

        const originalMayor = Array.from(game.players.values()).find(p => p.originalRole === Role.MAYOR); // Tìm Thị trưởng gốc
        const currentPlayer = game.players.get(interaction.user.id);

        // Kiểm tra xem người dùng có phải là Thị trưởng gốc HOẶC là Thị trưởng kế nhiệm hiện tại không
        if (!currentPlayer || 
            (currentPlayer.role !== Role.MAYOR && (!originalMayor || interaction.user.id !== originalMayor.userId))) 
        {
            return interaction.reply({ content: 'Bạn không phải là Thị trưởng để chỉ định.', ...ephemeralReply });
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
        if (targetPlayer.userId === interaction.user.id) {
            return interaction.reply({ content: 'Bạn không thể tự chỉ định mình.', ...ephemeralReply });
        }

        if (targetPlayer.role.team !== Teams.VILLAGER) {
            return interaction.reply({ content: 'Bạn chỉ có thể chỉ định người thuộc phe Dân làng làm kế nhiệm.', ...ephemeralReply });
        }

        game.pendingNightActions.mayorSuccessor = targetPlayer.userId;
        await saveGame(game);

        await interaction.reply({ content: 'Đã ghi nhận người kế nhiệm.', ...ephemeralReply });

        GameManager.emitEvent('mayorSuccessorChosen', game, currentPlayer, targetPlayer);
    },
};
const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { GameManager } = require('../../game/GameManager');
const { createLobbyView } = require('../../components/views/createLobbyView');
const { Player } = require('../../game/Player');
const { saveGame, deleteGame } = require('../../utils/persistence');

const MIN_PLAYERS = 5;
const MAX_PLAYERS = 12;
const LOBBY_TIMEOUT = 5 * 60 * 1000;

module.exports = {
    data: new SlashCommandBuilder()
        .setName('tao_game')
        .setDescription('Tạo một lobby Ma Sói (VN) mới.')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

    async execute(interaction) {
        const ephemeralReply = { flags: [MessageFlags.Ephemeral] };

        if (!interaction.inGuild()) {
            return interaction.reply({ content: 'Lệnh này chỉ dùng trong server.', ...ephemeralReply });
        }

        const existingGame = GameManager.findGameByChannel(interaction.channelId);
        if (existingGame) {
            return interaction.reply({ content: 'Đã có một ván game đang chạy hoặc đang ở sảnh chờ tại kênh này.', ...ephemeralReply });
        }

        const game = GameManager.createGame(interaction.guild.id, interaction.channel.id, interaction.user.id);
        
        game.minPlayers = MIN_PLAYERS;
        game.maxPlayers = MAX_PLAYERS;

        const hostPlayer = new Player(interaction.user.id, interaction.user.displayName || interaction.user.username);
        game.addPlayer(hostPlayer);

        const embed = game.getLobbyEmbed();
        const view = createLobbyView(game.channelId);

        await interaction.reply({
            embeds: [embed],
            components: [view],
        });
        const message = await interaction.fetchReply();

        game.messageId = message.id;
        
        game.lobbyTimeout = setTimeout(async () => {
            const currentGame = GameManager.findGameByChannel(game.channelId);
            if (currentGame && currentGame.phase === 'lobby') {
                try {
                    await message.edit({ content: 'Sảnh chờ đã hết hạn (5 phút) và bị tự động huỷ.', embeds: [], components: [] });
                } catch (e) {
                    console.error("Không thể edit tin nhắn lobby timeout:", e);
                }
                GameManager.deleteGame(game.channelId);
                await deleteGame(game.channelId);
            }
        }, LOBBY_TIMEOUT);

        await saveGame(game);
    },

    MIN_PLAYERS: MIN_PLAYERS,
    MAX_PLAYERS: MAX_PLAYERS,
};
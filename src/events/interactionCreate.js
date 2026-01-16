const { Events, Interaction, MessageFlags } = require('discord.js');
const { GameManager } = require('../game/GameManager');
const { handleLobbyJoin, handleLobbyLeave, handleLobbyStart } = require('../components/buttons/lobbyHandler');
const { handleVote, handleVoteSkip } = require('../components/buttons/voteHandler');
const { handleHunterShoot } = require('../components/buttons/hunterShoot');

module.exports = {
    name: Events.InteractionCreate,
    
    async execute(interaction) {
        
        const ephemeralReply = { flags: [MessageFlags.Ephemeral] };

        if (interaction.isAutocomplete()) {
            const command = interaction.client.commands.get(interaction.commandName);
            if (!command) {
                console.error(`Không tìm thấy lệnh ${interaction.commandName} cho autocomplete.`);
                return;
            }
            try {
                if(command.autocomplete) {
                    await command.autocomplete(interaction);
                }
            } catch (error) {
                console.error(`Lỗi autocomplete cho lệnh ${interaction.commandName}:`, error);
            }
            return;
        }

        if (interaction.isChatInputCommand()) {
            const command = interaction.client.commands.get(interaction.commandName);

            if (!command) {
                console.error(`Không tìm thấy lệnh ${interaction.commandName}.`);
                return;
            }

            try {
                await command.execute(interaction);
            } catch (error) {
                console.error(error);
                if (interaction.replied || interaction.deferred) {
                    await interaction.followUp({ content: 'Đã xảy ra lỗi khi thực thi lệnh này!', ...ephemeralReply });
                } else {
                    await interaction.reply({ content: 'Đã xảy ra lỗi khi thực thi lệnh này!', ...ephemeralReply });
                }
            }
            return;
        }

        if (interaction.isButton()) {
            const [action, gameId, ...params] = interaction.customId.split(':');
            
            const game = GameManager.findGameByChannel(gameId);
            if (!game && action.startsWith('lobby_')) {
                return interaction.reply({ content: 'Sảnh chờ này không còn tồn tại hoặc đã bị lỗi.', ...ephemeralReply });
            }
            if (!game && !action.startsWith('lobby_')) {
                 return interaction.reply({ content: 'Ván game này không còn tồn tại.', ...ephemeralReply });
            }
            
            if (!game) return;

            try {
                switch (action) {
                    case 'lobby_join':
                        await handleLobbyJoin(interaction, game);
                        break;
                    case 'lobby_leave':
                        await handleLobbyLeave(interaction, game);
                        break;
                    case 'lobby_start':
                        await handleLobbyStart(interaction, game);
                        break;
                    case 'vote':
                        const voteTargetId = params[0];
                        await handleVote(interaction, game, voteTargetId);
                        break;
                    case 'vote_skip':
                        await handleVoteSkip(interaction, game);
                        break;
                    case 'hunter_shoot':
                        const [hunterId, shootTargetId] = params;
                        await handleHunterShoot(interaction, game, hunterId, shootTargetId);
                        break;
                    default:
                        await interaction.reply({ content: 'Nút này không xác định.', ...ephemeralReply });
                }
            } catch (error) {
                console.error(`Lỗi khi xử lý nút ${action}:`, error);
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: 'Đã xảy ra lỗi khi nhấn nút.', ...ephemeralReply });
                }
            }
            return;
        }
    },
};
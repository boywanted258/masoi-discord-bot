const { Interaction, MessageFlags } = require('discord.js');
const { GameManager } = require('../game/GameManager');
const { findTarget } = require('./discordUtils');
const { Role } = require('../game/Role');
const { saveGame } = require('./persistence');

function hasActedThisNight(game, userId, actionName) {
    const actions = game.pendingNightActions || {};
    switch (actionName) {
        case 'seer_check': return actions.seerCheck?.by === userId;
        case 'doctor_protect': return actions.doctorProtect?.by === userId;
        case 'pyro_douse': return actions.pyroDouse?.some(a => a.by === userId);
        case 'pyro_ignite': return actions.pyroIgnite?.by === userId;
        default: return false;
    }
}

async function handleNightAction(interaction, actionName, validRoles, options = {}) {
    const { targetRequired = true, allowSelf = false, aliveOnly = true, extraCheck } = options;
    const ephemeralReply = { flags: [MessageFlags.Ephemeral] };

    // Chỉ DM
    if (interaction.inGuild()) {
        return interaction.reply({ content: 'Lệnh này chỉ có thể dùng trong DM (tin nhắn riêng) với Bot.', ...ephemeralReply });
    }

    const game = GameManager.findGameByPlayer(interaction.user.id);
    if (!game) return interaction.reply({ content: 'Bạn không ở trong ván game nào.', ...ephemeralReply });

    const player = game.players.get(interaction.user.id);
    if (!player) return interaction.reply({ content: 'Không tìm thấy dữ liệu người chơi.', ...ephemeralReply });

    const isWitchSave = actionName === 'witch_save';
    const isHunterShot = actionName === 'hunter_shot';

    // Kiểm tra trạng thái sống/chết hợp lệ
    if (!player.alive && !isWitchSave && !isHunterShot) {
        return interaction.reply({ content: 'Bạn đã chết, không thể thực hiện hành động.', ...ephemeralReply });
    }

    if (isHunterShot && player.alive) {
        return interaction.reply({ content: 'Chỉ được bắn khi bạn đã chết.', ...ephemeralReply });
    }

    // Kiểm tra phase
    if (game.phase !== 'night' && !isWitchSave) {
        return interaction.reply({ content: 'Không phải ban đêm, không thể thực hiện hành động này.', ...ephemeralReply });
    }

    // Kiểm tra vai trò
    const hasRole = validRoles.includes(player.role.name) ||
                    player.extraRoles.some(r => validRoles.includes(r.name));
    if (!hasRole) {
        return interaction.reply({ content: 'Bạn không có vai trò phù hợp để dùng lệnh này.', ...ephemeralReply });
    }

    // Chống spam hành động
    const singleActionRoles = ['seer_check', 'doctor_protect', 'pyro_douse', 'pyro_ignite'];
    if (singleActionRoles.includes(actionName) && hasActedThisNight(game, player.userId, actionName)) {
        return interaction.reply({ content: 'Bạn đã hành động trong đêm nay rồi.', ...ephemeralReply });
    }

    // Extra check tuỳ biến
    if (extraCheck) {
        const check = extraCheck(game, player);
        if (!check.valid) return interaction.reply({ content: check.message, ...ephemeralReply });
    }

    // Xử lý target
    let targetPlayer = null;
    const targetName = interaction.options.getString('tên');
    if (targetRequired) {
        if (!targetName) return interaction.reply({ content: 'Bạn phải chỉ định một mục tiêu (tên).', ...ephemeralReply });
        const targets = findTarget(game, targetName, aliveOnly);
        if (targets.length === 0)
            return interaction.reply({ content: `Không tìm thấy người chơi "${targetName}".`, ...ephemeralReply });
        if (targets.length > 1)
            return interaction.reply({ content: `Nhiều người trùng tên: ${targets.map(p => p.name).join(', ')}.`, ...ephemeralReply });

        targetPlayer = targets[0];
        if (targetPlayer.userId === player.userId && !allowSelf)
            return interaction.reply({ content: 'Bạn không thể chọn chính mình.', ...ephemeralReply });
    }

    try {
        let replyMessage = '';

        switch (actionName) {
            case 'werewolf_kill':
                game.pendingNightActions.werewolfVotes.set(player.userId, targetPlayer.userId);
                replyMessage = `Bạn đã bỏ phiếu giết **${targetPlayer.name}**.`;
                break;

            case 'doctor_protect':
                if (player.lastProtectedTarget === targetPlayer.userId && player.lastProtectedNight === game.nightCount - 1) {
                    return interaction.reply({ content: 'Không thể bảo vệ cùng người 2 đêm liên tiếp.', ...ephemeralReply });
                }
                game.pendingNightActions.doctorProtect = { by: player.userId, target: targetPlayer.userId };
                replyMessage = `Bạn đã chọn bảo vệ **${targetPlayer.name}**.`;
                break;

            case 'seer_check':
                game.pendingNightActions.seerCheck = { by: player.userId, target: targetPlayer.userId };
                const isWolf = [Role.WEREWOLF.name, Role.ALPHA.name].includes(targetPlayer.role.name);
                replyMessage = `Kết quả soi: **${targetPlayer.name}** ${isWolf ? 'LÀ Sói 🐺' : 'KHÔNG phải Sói ✅'}.`;
                break;

            case 'witch_kill':
                game.pendingNightActions.witchKill = { by: player.userId, target: targetPlayer.userId };
                replyMessage = `Bạn đã chọn dùng độc giết **${targetPlayer.name}**.`;
                break;

            case 'alpha_bite':
                if (game.alphaBiteUsed.includes(player.userId))
                    return interaction.reply({ content: 'Bạn đã dùng khả năng cắn rồi.', ...ephemeralReply });
                if ([Role.WEREWOLF.name, Role.ALPHA.name].includes(targetPlayer.role.name))
                    return interaction.reply({ content: 'Không thể cắn người thuộc phe Sói.', ...ephemeralReply });

                game.pendingNightActions.alphaBite = { by: player.userId, target: targetPlayer.userId };
                game.alphaBiteUsed.push(player.userId);
                replyMessage = `Bạn đã chọn **CẮN ${targetPlayer.name}**.`;
                break;

            case 'pyro_douse':
                if (!Array.isArray(game.pendingNightActions.pyroDouse))
                    game.pendingNightActions.pyroDouse = [];
                if (player.dousedTargets.has(targetPlayer.userId))
                    return interaction.reply({ content: `Bạn đã tẩm xăng **${targetPlayer.name}** trước đó rồi.`, ...ephemeralReply });

                game.pendingNightActions.pyroDouse.push({ by: player.userId, target: targetPlayer.userId });
                player.dousedTargets.add(targetPlayer.userId);
                replyMessage = `Bạn đã tẩm xăng **${targetPlayer.name}**.`;
                break;

            case 'pyro_ignite':
                game.pendingNightActions.pyroIgnite = { by: player.userId };
                replyMessage = `Bạn đã chọn ĐỐT 🔥 toàn bộ mục tiêu đã tẩm xăng.`;
                break;

            default:
                return interaction.reply({ content: 'Hành động không xác định hoặc xử lý riêng.', ...ephemeralReply });
        }

        await saveGame(game);
        return interaction.reply({ content: replyMessage, ...ephemeralReply });
    } catch (error) {
        console.error(`[${game.channelId}] Lỗi khi xử lý ${actionName}:`, error);
        return interaction.reply({ content: 'Đã xảy ra lỗi khi thực hiện hành động của bạn.', ...ephemeralReply });
    }
}

module.exports = { handleNightAction };

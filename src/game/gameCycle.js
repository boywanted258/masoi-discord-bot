const { EmbedBuilder } = require('discord.js');
const { GameManager } = require('./GameManager');
const { Role, Teams } = require('./Role');
const { createVoteView } = require('../components/views/createVoteView');
const { createHunterView } = require('../components/views/createHunterView');
const { createPrivateChannel, deleteChannel, addPlayerToChannel, removePlayerFromChannel } = require('../utils/channelManager');
const { ensureDeadRole, applyDeadRole, removeDeadRole } = require('../utils/roleManager');
const { manageVoiceMute, unmuteAllInGame } = require('../utils/voiceManager');
const { assignRoles, resolveMayorElection, processNightActions, resolveVotes, checkWinCondition, cupidFallback } = require('./gameLogic');
const { setTimeout: sleep } = require('timers/promises');
const { saveGame, deleteGame } = require('../utils/persistence');

const DAY_DURATION = (process.env.DAY_DURATION ? parseInt(process.env.DAY_DURATION, 10) : 120) * 1000;
const NIGHT_DURATION = (process.env.NIGHT_DURATION ? parseInt(process.env.NIGHT_DURATION, 10) : 60) * 1000;
const WITCH_WINDOW = 15 * 1000;
const HUNTER_WINDOW = 15 * 1000;
const MAYOR_WINDOW = 30 * 1000;

function setPhaseTimer(game, duration, callbackName) {
    GameManager.clearTimer(game.channelId);
    game.phaseEndTime = Date.now() + duration;
    const timer = setTimeout(() => {
        GameManager.emit(`timerEnd:${game.channelId}`, callbackName);
    }, duration);
    GameManager.timers.set(game.channelId, timer);
    return new Promise(resolve => {
        GameManager.once(`timerEnd:${game.channelId}`, resolve);
    });
}

async function startGame(client, game) {
    try {
        game.setClient(client);
        game.phase = 'starting';

        assignRoles(game);

        const guild = game.getGuild();
        if (!guild) {
            console.error(`[${game.channelId}] Không tìm thấy Guild khi bắt đầu game.`);
            return finishGame(client, game, 'Lỗi', 'Không tìm thấy Server.');
        }

        try {
            game.deadRoleId = await ensureDeadRole(guild, game.getChannel());
        } catch (e) { console.error(`[${game.channelId}] Không thể tạo Dead Role:`, e); }

        try {
            const grave = await createPrivateChannel(guild, `nghia-trang-${game.channelId.slice(-4)}`, [], 'Kênh người chết');
            if (grave) game.channelIds.graveyard = grave.id;
        } catch (e) { console.error(`[${game.channelId}] Không thể tạo kênh nghĩa trang:`, e); }

        try {
            const wolves = Array.from(game.players.values()).filter(p => p.role.team === Teams.WEREWOLF);
            const wolfMembers = (await Promise.all(wolves.map(p => game.getMember(p.userId)))).filter(Boolean);
            const wolfChan = await createPrivateChannel(guild, `nha-soi-${game.channelId.slice(-4)}`, wolfMembers, 'Kênh phe Sói');
            if (wolfChan) {
                game.channelIds.wolf = wolfChan.id;
                const wolfPings = wolfMembers.map(m => `<@${m.id}>`).join(' ');
                await wolfChan.send(`Chào mừng những chú sói khát máu đến với Nhà Sói! 🐺\nHãy thảo luận và thống nhất mục tiêu ở đây nhé.\n${wolfPings}`);
            }
        } catch (e) { console.error(`[${game.channelId}] Không thể tạo kênh Sói:`, e); }

        const roleEmbed = new EmbedBuilder()
            .setTitle('🎲 Trò chơi bắt đầu!')
            .setDescription(`**Các vai trò trong game:**\n${Array.from(game.players.values()).map(p => `• ${p.role.name}`).sort().join('\n')}`)
            .setColor(0x00FF00)
            .setTimestamp();
        await game.broadcast(null, roleEmbed);

        for (const player of game.players.values()) {
            let roleInfo = player.role.description;
            if (player.role.team === Teams.WEREWOLF && game.channelIds.wolf) {
                roleInfo += `\nKênh Sói: <#${game.channelIds.wolf}>`;
            }
            if (player.role === Role.CUPID) {
                roleInfo += `\nDùng \`/ghep_doi [ten1] [ten2]\` trong Đêm 1.`;
            }
            const embed = new EmbedBuilder()
                .setTitle(`Vai trò của bạn: ${player.role.name}`)
                .setDescription(roleInfo)
                .setColor(0x5865F2);
            await game.dmPlayer(player.userId, null, embed);
        }

        await saveGame(game);
        await runMayorElection(client, game);

    } catch (error) {
        console.error(`[${game.channelId}] Lỗi nghiêm trọng khi bắt đầu game:`, error);
        await finishGame(client, game, 'Lỗi', `Bot gặp lỗi nghiêm trọng khi bắt đầu: ${error.message}`);
    }
}

async function runMayorElection(client, game, remainingTime = DAY_DURATION) {
    try {
        game.setClient(client);
        game.phase = 'mayor_election';
        game.dayCount = 1;
        game.resetPendingActions();

        await game.broadcast(`☀️ **Ngày 1: Bầu cử Thị trưởng**\nĐây là lúc chọn ra người lãnh đạo. Dùng lệnh \`/bau [tên]\` ở kênh này để bỏ phiếu.\nBạn có ${Math.round(remainingTime / 1000)} giây.`);

        const timerEnd = setPhaseTimer(game, remainingTime, 'mayorElectionEnd');

        const voteChecker = new Promise(resolve => {
            GameManager.on('mayorVoteCast', (votedGame) => {
                if (votedGame?.channelId !== game.channelId) return;
                if (votedGame.pendingVotes.size === votedGame.getAlivePlayers().length) {
                    GameManager.clearTimer(game.channelId);
                    resolve('all_voted');
                }
            });
        });

        await saveGame(game);

        await Promise.race([voteChecker, timerEnd]);
        GameManager.removeAllListeners('mayorVoteCast');
        GameManager.clearTimer(game.channelId);

        if (game.phase !== 'mayor_election') return;

        const winner = resolveMayorElection(game);
        if (winner) {
            winner.role = Role.MAYOR;
            winner.originalRole = winner.role;
            await game.broadcast(`👑 **${winner.name}** đã được bầu làm Thị trưởng!`);
            await game.dmPlayer(winner.userId, null, new EmbedBuilder()
                .setTitle('Bạn đã được bầu làm Thị trưởng!')
                .setDescription(Role.MAYOR.description)
                .setColor(0xFFD700)
            );
        } else {
            await game.broadcast('Bầu cử thất bại, không ai được chọn làm Thị trưởng.');
        }

        await saveGame(game);
        await runNightCycle(client, game);

    } catch (error) {
        console.error(`[${game.channelId}] Lỗi trong Bầu cử Thị trưởng:`, error);
        await finishGame(client, game, 'Lỗi', `Bot gặp lỗi nghiêm trọng: ${error.message}`);
    }
}

function needsNightAction(game) {
    const alive = game.getAlivePlayers();
    const alphaAlive = alive.some(p => p.role === Role.ALPHA);
    return alive.some(p =>
        p.role.team === Teams.WEREWOLF ||
        p.role === Role.SEER ||
        p.role === Role.DOCTOR ||
        (p.role === Role.WITCH && (game.witchHasKill || game.witchHasSave)) ||
        p.role === Role.PYROMANIAC ||
        (p.role === Role.CUPID && game.nightCount === 1 && !game.pendingNightActions.cupidPair) ||
        (p.role === Role.ALPHA && alphaAlive && !game.alphaBiteUsed.includes(p.userId))
    );
}


async function runNightCycle(client, game, remainingTime = NIGHT_DURATION) {
    try {
        game.setClient(client);
        game.phase = 'night';
        game.nightCount++;
        game.resetPendingActions();

        for (const p of game.players.values()) {
            p.protected = false;
            p.savedByWitch = false;
        }

        await manageVoiceMute(game, true);

        if (!needsNightAction(game)) {
            await game.broadcast(`🌙 **Đêm ${game.nightCount} bắt đầu.**\n...Nhưng dường như không còn ai cần hành động. Trời sáng ngay!`);
            game.phaseEndTime = Date.now() + 5000;
            await saveGame(game);
            await sleep(5000);
            return await onNightEnd(client, game);
        }

        await game.broadcast(`🌙 **Đêm ${game.nightCount} bắt đầu.**\nMọi người đi ngủ. Các vai trò đặc biệt hãy dùng lệnh trong DM.\nBạn có ${Math.round(remainingTime / 1000)} giây.`);

        if (game.nightCount === 1) {
            const cupid = game.getAlivePlayers().find(p => p.role === Role.CUPID);
            if (cupid && !game.pendingNightActions.cupidPair) {
                await game.dmPlayer(cupid.userId, `Đây là Đêm 1. Hãy dùng \`/ghep_doi [ten1] [ten2]\` để chọn 2 người.`);
            }
        }

        const timerEnd = setPhaseTimer(game, remainingTime, 'nightEnd');
        await saveGame(game);

        await timerEnd;
        GameManager.clearTimer(game.channelId);

        if (game.phase !== 'night') return;

        await onNightEnd(client, game);

    } catch (error) {
        console.error(`[${game.channelId}] Lỗi trong Chu kỳ Đêm:`, error);
        await finishGame(client, game, 'Lỗi', `Bot gặp lỗi nghiêm trọng: ${error.message}`);
    }
}

async function onNightEnd(client, game) {
    try {
        game.setClient(client);
        game.phase = 'processing_night';
        game.phaseEndTime = null;

        if (game.nightCount === 1 && !game.pendingNightActions.cupidPair) {
            const cupid = game.getAlivePlayers().find(p => p.role === Role.CUPID);
            if (cupid) {
                await game.broadcast(`💘 Cupid đãng trí không chọn ai, bot sẽ ghép đôi ngẫu nhiên!`);
                game.pendingNightActions.cupidPair = cupidFallback(game);
                if (!game.pendingNightActions.cupidPair) {
                    await game.broadcast('Không đủ người để ghép đôi ngẫu nhiên.');
                }
                await saveGame(game);
            }
        }

        const { deaths, converts } = await processNightActions(game);

        for (const convert of converts) {
            const player = game.players.get(convert.userId);
            if (player) {
                player.role = Role.WEREWOLF;
                await game.dmPlayer(player.userId, null, new EmbedBuilder().setTitle('Bạn đã bị hóa Sói!').setDescription('Bạn bị cắn và đã gia nhập phe Sói.').setColor(0xFF0000));
                if (game.channelIds.wolf) {
                    await addPlayerToChannel(game.getGuild(), game.channelIds.wolf, player.userId);
                }
            }
        }

        let finalDeaths = new Set(deaths.map(d => d.player));
        for (const deadPlayer of deaths.map(d => d.player)) {
            if (deadPlayer?.loverId) {
                const lover = game.players.get(deadPlayer.loverId);
                if (lover?.alive) {
                    finalDeaths.add(lover);
                }
            }
        }

        if (finalDeaths.size > 0 && game.witchHasSave) {
            const witch = game.getAlivePlayers().find(p => p.role === Role.WITCH);
            if (witch) {
                game.phase = 'witch_save';
                game.phaseEndTime = Date.now() + WITCH_WINDOW; // Đặt timer cho khôi phục
                await saveGame(game);
                game.pendingNightActions.witchSaveWindow = true;
                const deadNames = Array.from(finalDeaths).map(p => p.name).join(', ');
                await game.dmPlayer(witch.userId, `Có người chết: ${deadNames}. Bạn có ${Math.round(WITCH_WINDOW / 1000)} giây để dùng \`/cuu [tên]\`.`);

                await sleep(WITCH_WINDOW);

                if (game.phase !== 'witch_save') return;

                game.phase = 'processing_night';
                game.pendingNightActions.witchSaveWindow = false;

                const saveAction = game.pendingNightActions.witchSave;
                if (saveAction) {
                    const target = game.players.get(saveAction.target);
                    if (target && finalDeaths.has(target)) {
                        finalDeaths.delete(target);
                        target.savedByWitch = true;
                        game.witchHasSave = false;
                        await game.broadcast(`🩺 Phù thủy đã dùng bình cứu cho **${target.name}**.`);
                    }
                }
                game.pendingNightActions.witchSave = null;
            }
        }

        const deadPlayers = Array.from(finalDeaths);
        const deadHunters = [];
        const deadMayors = [];

        if (deadPlayers.length > 0) {
            const deadNames = deadPlayers.map(p => p.name).join(', ');
            await game.broadcast(`🌅 **Trời sáng!**\nĐêm qua, **${deadNames}** đã chết.`);

            for (const player of deadPlayers) {
                await processDeath(game, player, 'chết đêm qua', {
                    trackHunter: deadHunters,
                    trackMayor: deadMayors
                });
            }
        } else {
            await game.broadcast('🌅 **Trời sáng!**\nMột đêm yên bình, không ai chết cả.');
        }

        await saveGame(game);

        for (const hunter of deadHunters) {
            await processHunterShot(game, hunter);
             const winnerAfterHunter = checkWinCondition(game);
             if (winnerAfterHunter) return finishGame(client, game, winnerAfterHunter.team, winnerAfterHunter.reason);
        }

        for (const mayor of deadMayors) {
            await processMayorSuccession(game, mayor);
             const winnerAfterMayor = checkWinCondition(game);
             if (winnerAfterMayor) return finishGame(client, game, winnerAfterMayor.team, winnerAfterMayor.reason);
        }

        const winner = checkWinCondition(game);
        if (winner) {
            return finishGame(client, game, winner.team, winner.reason);
        }

        await runDayCycle(client, game);

    } catch (error) {
        console.error(`[${game.channelId}] Lỗi khi Kết thúc Đêm:`, error);
        await finishGame(client, game, 'Lỗi', `Bot gặp lỗi nghiêm trọng: ${error.message}`);
    }
}


async function runDayCycle(client, game, remainingTime = DAY_DURATION) {
    try {
        game.setClient(client);
        game.phase = 'day';
        game.dayCount++;
        game.resetPendingActions();

        await manageVoiceMute(game, false);

        const aliveList = game.getAlivePlayers().map(p => `• ${p.name}`).join('\n');
        await game.broadcast(`☀️ **Ngày ${game.dayCount}**\nNhững người còn sống:\n${aliveList}\nBắt đầu thảo luận và bỏ phiếu. Dùng các nút bên dưới.\nBạn có ${Math.round(remainingTime / 1000)} giây.`);

        const view = createVoteView(game);
        await game.broadcast('Bảng bỏ phiếu:', null, view);

        const timerEnd = setPhaseTimer(game, remainingTime, 'dayEnd');

        const voteChecker = new Promise(resolve => {
            GameManager.on('voteCast', (votedGame) => {
                if (votedGame?.channelId !== game.channelId) return;
                if (votedGame.pendingVotes.size === votedGame.getAlivePlayers().length) {
                    GameManager.clearTimer(game.channelId);
                    resolve('all_voted');
                }
            });
        });

        await saveGame(game);

        await Promise.race([voteChecker, timerEnd]);
        GameManager.removeAllListeners('voteCast');
        GameManager.clearTimer(game.channelId);

        if (game.phase !== 'day') return;

        await onDayEnd(client, game);

    } catch (error) {
        console.error(`[${game.channelId}] Lỗi trong Chu kỳ Ngày:`, error);
        await finishGame(client, game, 'Lỗi', `Bot gặp lỗi nghiêm trọng: ${error.message}`);
    }
}

async function onDayEnd(client, game) {
    try {
        game.setClient(client);
        game.phase = 'processing_day';
        game.phaseEndTime = null;

        const result = resolveVotes(game);

        if (result.status === 'no_lynch') {
            await game.broadcast(`⚖️ Không ai bị treo cổ hôm nay. (${result.reason})`);
        }
        else if (result.status === 'tie_break') {
            game.phase = 'tie_break';
            game.pendingNightActions.tieBreakCandidates = result.targets;
            const targetNames = result.targets.map(p => p.name).join(' và ');
            await game.broadcast(`⚖️ Phiếu bầu hòa giữa **${targetNames}**!\nThị trưởng <@${result.mayor.userId}> có ${Math.round(MAYOR_WINDOW / 1000)} giây để dùng \`/quyet_dinh [tên]\` chọn 1 người.`);
            
            game.phaseEndTime = Date.now() + MAYOR_WINDOW;
            await saveGame(game);

            await sleep(MAYOR_WINDOW);

            if (game.phase !== 'tie_break') return;

            game.phase = 'processing_day';

            const decision = game.pendingNightActions.mayorDecision;
            let lynchTarget = null;
            if (decision) {
                lynchTarget = game.players.get(decision);
                if (lynchTarget && result.targets.some(t => t.userId === lynchTarget.userId)) {
                    await game.broadcast(`👑 Thị trưởng đã quyết định! **${lynchTarget.name}** bị treo cổ!`);
                } else {
                     lynchTarget = result.targets[Math.floor(Math.random() * result.targets.length)];
                     await game.broadcast(`👑 Thị trưởng quyết định sai người! **${lynchTarget.name}** bị treo cổ ngẫu nhiên!`);
                }

            } else {
                lynchTarget = result.targets[Math.floor(Math.random() * result.targets.length)];
                await game.broadcast(`👑 Thị trưởng không quyết định! **${lynchTarget.name}** bị treo cổ ngẫu nhiên!`);
            }
            game.pendingNightActions.mayorDecision = null;

            if (lynchTarget.role === Role.JOKER) {
                return finishGame(client, game, Teams.NEUTRAL, `🤡 **${lynchTarget.name}** là Joker và đã bị treo cổ!`);
            }
            await processLynch(game, lynchTarget);

        }
        else if (result.status === 'lynch') {
            if (result.target.role === Role.JOKER) {
                return finishGame(client, game, Teams.NEUTRAL, `🤡 **${result.target.name}** là Joker và đã bị treo cổ!`);
            }
            await game.broadcast(`⚖️ **${result.target.name}** đã bị treo cổ!`);
            await processLynch(game, result.target);
        }

        const winner = checkWinCondition(game);
        if (winner) {
            return finishGame(client, game, winner.team, winner.reason);
        }

        await runNightCycle(client, game);

    } catch (error) {
        console.error(`[${game.channelId}] Lỗi khi Kết thúc Ngày:`, error);
        await finishGame(client, game, 'Lỗi', `Bot gặp lỗi nghiêm trọng: ${error.message}`);
    }
}

async function processDeath(game, player, reason, trackers = {}) {
    if (!player || !player.alive) return;

    player.alive = false;
    let deathMessage = `💀 **${player.name}** đã chết (do ${reason}).`;
    if (game.channelIds.graveyard) {
        deathMessage += `\n👻 Có thể theo dõi tiếp tại <#${game.channelIds.graveyard}>`;
    }
    await game.broadcast(deathMessage);

    game.mutedPlayers.add(player.userId);
    await manageVoiceMute(game, game.phase === 'night' || game.phase === 'processing_night' || game.phase === 'witch_save');

    await applyDeadRole(game.getGuild(), game.deadRoleId, player.userId);
    if (game.channelIds.graveyard) {
        const graveChannel = game.getGuild()?.channels.cache.get(game.channelIds.graveyard);
        if (graveChannel) {
            await addPlayerToChannel(game.getGuild(), game.channelIds.graveyard, player.userId);
            await graveChannel.send(`👻 Chào mừng <@${player.userId}> đã đến với nghĩa trang. Hãy quan sát và thảo luận cùng những người không may khác ở đây nhé.`).catch(e => console.error(e));
        }
    }
    if (game.channelIds.wolf && (player.role.team === Teams.WEREWOLF || player.role === Role.TRAITOR)) {
        await removePlayerFromChannel(game.getGuild(), game.channelIds.wolf, player.userId);
    }
     if (player.loverId) {
        const lover = game.players.get(player.loverId);
        const channelKey = `${Math.min(player.userId, player.loverId)}-${Math.max(player.userId, player.loverId)}`;
        const loverChannelId = game.channelIds.lovers.get(channelKey);
        if (loverChannelId) {
             await removePlayerFromChannel(game.getGuild(), loverChannelId, player.userId);
             if (lover && !lover.alive) {
                 await removePlayerFromChannel(game.getGuild(), loverChannelId, lover.userId);
             }
        }
     }

    if (trackers.trackHunter && player.role === Role.HUNTER) trackers.trackHunter.push(player);
    if (trackers.trackMayor && player.role === Role.MAYOR) trackers.trackMayor.push(player);

    if (player.loverId) {
        const lover = game.players.get(player.loverId);
        if (lover?.alive) {
            await processDeath(game, lover, 'chết vì tình yêu 💔', trackers);
        }
    }
     await saveGame(game);
}

async function processLynch(game, player) {
    const trackers = { trackHunter: [], trackMayor: [] };
    await processDeath(game, player, 'bị treo cổ ⚖️', trackers);

    for (const hunter of trackers.trackHunter) {
        await processHunterShot(game, hunter);
         const winnerAfterHunter = checkWinCondition(game);
         if (winnerAfterHunter) return finishGame(game.client, game, winnerAfterHunter.team, winnerAfterHunter.reason);
    }

    for (const mayor of trackers.trackMayor) {
        await processMayorSuccession(game, mayor);
         const winnerAfterMayor = checkWinCondition(game);
         if (winnerAfterMayor) return finishGame(game.client, game, winnerAfterMayor.team, winnerAfterMayor.reason);
    }
}

async function processHunterShot(game, hunter, remainingTime = HUNTER_WINDOW) {
    if (!game.pendingNightActions.hunterShotWindow.includes(hunter.userId) && remainingTime === HUNTER_WINDOW) {
         game.pendingNightActions.hunterShotWindow.push(hunter.userId);
    } else if (!game.pendingNightActions.hunterShotWindow.includes(hunter.userId)) {
         return;
    }

    try {
        game.phase = 'hunter_shot';
        const view = createHunterView(game, hunter.userId);
        await game.dmPlayer(hunter.userId, `Bạn đã chết! Bạn có ${Math.round(remainingTime / 1000)} giây để chọn 1 người bắn chết theo.`, null, view);

        const timerEnd = setPhaseTimer(game, remainingTime, 'hunterShotEnd');

        const hunterShotCheck = new Promise(resolve => {
            GameManager.once('hunterShotFired', (shotGame, shotHunter) => {
                if (shotGame?.channelId === game.channelId && shotHunter?.userId === hunter.userId) {
                    GameManager.clearTimer(game.channelId);
                    resolve('shot');
                }
            });
        });

        await saveGame(game);

        await Promise.race([hunterShotCheck, timerEnd]);
        GameManager.removeAllListeners('hunterShotFired');
        GameManager.clearTimer(game.channelId);

        if (game.phase !== 'hunter_shot') return;

        const nextPhase = game.nightCount > game.dayCount ? 'night' : 'day';
        game.phase = nextPhase;

        game.pendingNightActions.hunterShotWindow = game.pendingNightActions.hunterShotWindow.filter(id => id !== hunter.userId);
        const shotAction = game.pendingNightActions.hunterShot;

        if (shotAction && shotAction.by === hunter.userId) {
            const target = game.players.get(shotAction.target);
            if (target?.alive) {
                await processDeath(game, target, 'bị Thợ săn bắn chết 💥');
            }
        }
        game.pendingNightActions.hunterShot = null;
        await saveGame(game);

    } catch (error) {
        console.error(`[${game.channelId}] Lỗi khi xử lý Thợ săn:`, error);
        game.phase = 'day';
    }
}

async function processMayorSuccession(game, deadMayor, remainingTime = MAYOR_WINDOW) {
     if (!deadMayor || (deadMayor.role !== Role.MAYOR && deadMayor.originalRole !== Role.MAYOR)) {
        console.warn(`[${game.channelId}] processMayorSuccession được gọi nhưng người chết không phải Mayor.`);
        return;
     }

    try {
        game.phase = 'mayor_succession';
        await game.dmPlayer(deadMayor.userId, `Bạn đã chết! Bạn có ${Math.round(remainingTime / 1000)} giây để dùng \`/chi_dinh [tên]\` chọn người kế nhiệm (phải là Dân làng).`);

        const timerEnd = setPhaseTimer(game, remainingTime, 'mayorSuccessionEnd');

        const successionCheck = new Promise(resolve => {
            GameManager.once('mayorSuccessorChosen', (chosenGame) => {
                if (chosenGame?.channelId === game.channelId) {
                    GameManager.clearTimer(game.channelId);
                    resolve('chosen');
                }
            });
        });

        await saveGame(game);

        await Promise.race([successionCheck, timerEnd]);
        GameManager.removeAllListeners('mayorSuccessorChosen');
        GameManager.clearTimer(game.channelId);

        if (game.phase !== 'mayor_succession') return;

        const nextPhase = game.nightCount > game.dayCount ? 'night' : 'day';
        game.phase = nextPhase;

        const successorId = game.pendingNightActions.mayorSuccessor;
        let successor = null;
        if (successorId) {
            successor = game.players.get(successorId);
            if (!successor || !successor.alive || successor.role.team !== Teams.VILLAGER) {
                 successor = null;
            }
        }

        if (!successor) {
            const aliveVillagers = game.getAlivePlayers().filter(p => p.role.team === Teams.VILLAGER && p.userId !== deadMayor.userId);
            if (aliveVillagers.length > 0) {
                successor = aliveVillagers[Math.floor(Math.random() * aliveVillagers.length)];
                 await game.broadcast(`👑 Thị trưởng không chỉ định (hoặc chỉ định sai)! **${successor.name}** được chọn ngẫu nhiên làm Thị trưởng kế nhiệm!`);
            } else {
                 await game.broadcast(`👑 Không còn Dân làng nào để kế nhiệm Thị trưởng.`);
                 successor = null;
            }
        } else {
             await game.broadcast(`👑 **${deadMayor.name}** đã chỉ định **${successor.name}** làm Thị trưởng kế nhiệm!`);
        }


        if (successor) {
            const currentMayor = game.getAlivePlayers().find(p => p.role === Role.MAYOR && p.userId !== successor.userId);
            if(currentMayor) {
                currentMayor.role = currentMayor.originalRole || Role.VILLAGER;
            }

            successor.role = Role.MAYOR;
            await game.dmPlayer(successor.userId, null, new EmbedBuilder()
                .setTitle('Bạn đã được chỉ định làm Thị trưởng!')
                .setDescription(Role.MAYOR.description)
                .setColor(0xFFD700)
            );
        }
        game.pendingNightActions.mayorSuccessor = null;
        await saveGame(game);

    } catch (error) {
        console.error(`[${game.channelId}] Lỗi khi xử lý Kế nhiệm:`, error);
        game.phase = 'day';
    }
}

async function finishGame(client, game, winner, reason) {
    if (!game || game.phase === 'finished') return;

    try {
        game.setClient(client);
        const gameId = game.channelId;
        game.phase = 'finished';
        GameManager.clearTimer(gameId);

        const embed = new EmbedBuilder()
            .setTitle('🎉 TRÒ CHƠI KẾT THÚC 🎉')
            .setDescription(`**Phe thắng:** ${winner}\n**Lý do:** ${reason}`)
            .setColor(0xFFD700)
            .setTimestamp();

        const roleList = Array.from(game.players.values())
            .map(p => {
                const status = p.alive ? '❤️' : '💀';
                const originalRoleName = p.originalRole ? p.originalRole.name : p.role.name;
                const currentRoleName = p.role.name;
                const roleDisplay = (originalRoleName !== currentRoleName && p.originalRole)
                                    ? `**${originalRoleName}** (-> ${currentRoleName})`
                                    : `**${originalRoleName}**`;
                return `${status} ${p.name}: ${roleDisplay}`;
            })
            .join('\n');

        embed.addFields({ name: 'Phân vai cuối cùng', value: roleList || 'Không có người chơi nào.' });

        await game.broadcast(null, embed);

        await unmuteAllInGame(game);

        const guild = game.getGuild();
        if (guild) {
            await deleteChannel(guild, game.channelIds.graveyard).catch(()=>{});
            await deleteChannel(guild, game.channelIds.wolf).catch(()=>{});
            for (const channelId of game.channelIds.lovers.values()) {
                await deleteChannel(guild, channelId).catch(()=>{});
            }
            for (const player of game.players.values()) {
                await removeDeadRole(guild, game.deadRoleId, player.userId);
            }
        }
         
         await saveGame(game);

    } catch (error) {
         console.error(`[${game.channelId}] Lỗi khi kết thúc game:`, error);
    } finally {
        GameManager.deleteGame(game?.channelId);
    }
}

module.exports = {
    startGame,
    runMayorElection,
    runNightCycle,
    onNightEnd,
    runDayCycle,
    onDayEnd,
    processHunterShot,
    processMayorSuccession,
    finishGame,
};
const { Role, Teams } = require('./Role');
const { recommendRoles } = require('./roleDistribution');

function assignRoles(game) {
    const players = game.getAlivePlayers();
    const roles = recommendRoles(players.length);

    players.forEach((player, index) => {
        player.role = roles[index];
        player.originalRole = roles[index];
        if (player.role === Role.ELDER) {
            player.elderHasExtraLife = true;
        }
    });
}

function resolveMayorElection(game) {
    const votes = new Map();
    for (const targetId of game.pendingVotes.values()) {
        votes.set(targetId, (votes.get(targetId) || 0) + 1);
    }

    if (votes.size === 0) return null;

    const sortedVotes = Array.from(votes.entries()).sort((a, b) => b[1] - a[1]);

    if (sortedVotes.length === 0 || (sortedVotes.length > 1 && sortedVotes[0][1] === sortedVotes[1][1])) {
        return null;
    }

    const winnerId = sortedVotes[0][0];
    return game.players.get(winnerId);
}

async function processNightActions(game) {
    const actions = game.pendingNightActions;
    const deaths = [];
    const converts = [];

    const cupidAction = actions.cupidPair;
    if (cupidAction) {
        try {
            const p1 = game.players.get(cupidAction.p1);
            const p2 = game.players.get(cupidAction.p2);
            if (p1 && p2 && p1.alive && p2.alive) {
                p1.loverId = p2.userId;
                p2.loverId = p1.userId;
                if (!p1.extraRoles.includes(Role.CUPID)) p1.extraRoles.push(Role.CUPID);
                if (!p2.extraRoles.includes(Role.CUPID)) p2.extraRoles.push(Role.CUPID);

                const { createPrivateChannel } = require('../utils/channelManager');
                const loversMembers = (await Promise.all([game.getMember(p1.userId), game.getMember(p2.userId)])).filter(Boolean);
                const loverChan = await createPrivateChannel(game.getGuild(), `cap-doi-${p1.name}-${p2.name}`, loversMembers, 'Kênh cặp đôi');
                if (loverChan) {
                    const channelKey = `${Math.min(p1.userId, p2.userId)}-${Math.max(p1.userId, p2.userId)}`;
                    game.channelIds.lovers.set(channelKey, loverChan.id);
                    await loverChan.send(`❤️ **${p1.name}** (<@${p1.userId}>) và **${p2.name}** (<@${p2.userId}>) đã bị trúng tiếng sét ái tình!`);

                    await game.dmPlayer(p1.userId, `Bạn đã được Cupid ghép đôi với **${p2.name}**.\nKênh riêng: <#${loverChan.id}>`);
                    await game.dmPlayer(p2.userId, `Bạn đã được Cupid ghép đôi với **${p1.name}**.\nKênh riêng: <#${loverChan.id}>`);
                }
            }
        } catch (e) { console.error(`[${game.channelId}] Lỗi khi xử lý Cupid:`, e); }
    }

    const wolfTargetId = getMostVoted(actions.werewolfVotes);
    const doctorTarget = actions.doctorProtect ? game.players.get(actions.doctorProtect.target) : null;
    const witchKillTarget = actions.witchKill ? game.players.get(actions.witchKill.target) : null;
    // witchSaveTarget chỉ được xử lý trong witch window (onNightEnd)
    const alphaBiteTarget = actions.alphaBite ? game.players.get(actions.alphaBite.target) : null;
    const pyroIgnite = actions.pyroIgnite;

    if (doctorTarget && doctorTarget.alive) {
        doctorTarget.protected = true;
        const doctor = game.players.get(actions.doctorProtect.by);
        if (doctor) {
            doctor.lastProtectedNight = game.nightCount;
            doctor.lastProtectedTarget = doctorTarget.userId;
        }
    }

    if (alphaBiteTarget && alphaBiteTarget.alive) {
        if (alphaBiteTarget.role === Role.CURSED || alphaBiteTarget.role === Role.TRAITOR) {
            converts.push(alphaBiteTarget);
        }
    }

    if (wolfTargetId) {
        const victim = game.players.get(wolfTargetId);
        if (victim && victim.alive && victim !== alphaBiteTarget) {
            // Phù thủy cứu ban đêm (trước cửa sổ)
            const savedByWitchNight = game.pendingNightActions.witchSave?.target === victim.userId && game.witchHasSave;
            if (savedByWitchNight) {
                game.witchHasSave = false; // Dùng bình cứu
                victim.savedByWitch = true;
            }
            
            if (!victim.protected && !victim.savedByWitch) {
                if (victim.role === Role.ELDER && victim.elderHasExtraLife) {
                    victim.elderHasExtraLife = false;
                    await game.dmPlayer(victim.userId, 'Bạn bị Sói cắn nhưng đã sống sót nhờ 1 mạng của Già Làng!');
                } else if (victim.role === Role.CURSED || victim.role === Role.TRAITOR) {
                    converts.push(victim);
                } else {
                    deaths.push({ player: victim, reason: 'bị Sói cắn 🐺' });
                }
            }
        }
    }

    if (witchKillTarget && witchKillTarget.alive && !witchKillTarget.protected) {
        deaths.push({ player: witchKillTarget, reason: 'bị Phù thủy độc 🧪' });
        game.witchHasKill = false;
    }

    if (pyroIgnite) {
        const pyro = game.players.get(pyroIgnite.by);
        if (pyro && pyro.alive) {
            for (const targetId of pyro.dousedTargets) {
                const target = game.players.get(targetId);
                if (target && target.alive && !target.protected) {
                    if (!deaths.some(d => d.player.userId === target.userId) && target !== witchKillTarget) {
                        deaths.push({ player: target, reason: 'bị thiêu chết 🔥' });
                    }
                }
            }
            pyro.dousedTargets.clear();
        }
    }

    return { deaths, converts };
}

function resolveVotes(game) {
    const tally = new Map();
    const alivePlayers = game.getAlivePlayers();

    for (const [voterId, targetId] of game.pendingVotes.entries()) {
        if (targetId === 'skip') continue;

        const voter = game.players.get(voterId);
        if (!voter || !voter.alive) continue;

        let weight = 1;
        if (voter.role === Role.MAYOR && voter.mayorRevealed) {
            weight = 2;
        }

        tally.set(targetId, (tally.get(targetId) || 0) + weight);
    }

    if (tally.size === 0) {
        return { status: 'no_lynch', reason: 'Không có phiếu bầu nào.' };
    }

    const sortedTally = Array.from(tally.entries()).sort((a, b) => b[1] - a[1]);
    const maxVotes = sortedTally[0][1];

    const requiredVotes = Math.floor(alivePlayers.length / 2) + 1;
    if (maxVotes < requiredVotes) {
        return { status: 'no_lynch', reason: `Không đủ đa số (>50%). Cần ${requiredVotes} phiếu.` };
    }

    const candidates = sortedTally.filter(([id, count]) => count === maxVotes);

    if (candidates.length > 1) {
        const mayor = alivePlayers.find(p => p.role === Role.MAYOR);
        if (mayor) {
            return {
                status: 'tie_break',
                mayor: mayor,
                targets: candidates.map(([id, count]) => game.players.get(id)),
            };
        } else {
            return { status: 'no_lynch', reason: 'Hòa phiếu và không có Thị trưởng.' };
        }
    }

    const lynchTargetId = candidates[0][0];
    const lynchTarget = game.players.get(lynchTargetId);
     if (!lynchTarget || !lynchTarget.alive) {
         console.error(`[${game.channelId}] Lynch target ${lynchTargetId} not found or dead.`);
         return { status: 'no_lynch', reason: 'Mục tiêu không hợp lệ.' };
    }
    return { status: 'lynch', target: lynchTarget };
}

function checkWinCondition(game) {
    const alivePlayers = game.getAlivePlayers();
    if (alivePlayers.length === 0) {
        return { team: 'Không ai', reason: 'Tất cả mọi người đều đã chết. 🏳️' };
    }

    const lovers = alivePlayers.filter(p => p.loverId);
    if (lovers.length === 2 && alivePlayers.length === 2) {
        const lover1 = lovers[0];
        const lover2 = game.players.get(lover1.loverId);
        if (lover2 && lovers.includes(lover2)) {
             return { team: 'Cặp đôi ❤️', reason: `**${lover1.name}** và **${lover2.name}** là 2 người cuối cùng.` };
        }
    }

    const pyro = alivePlayers.find(p => p.role === Role.PYROMANIAC);
    if (pyro && alivePlayers.length === 1) {
        return { team: Teams.NEUTRAL, reason: '🔥 Kẻ phóng hỏa là người sống sót cuối cùng.' };
    }

    const aliveWolves = alivePlayers.filter(p => p.role.team === Teams.WEREWOLF);
    const aliveTraitors = alivePlayers.filter(p => p.role === Role.TRAITOR);
    const aliveVillagers = alivePlayers.filter(p => p.role.team === Teams.VILLAGER);
    const aliveOtherNeutrals = alivePlayers.filter(p => p.role.team === Teams.NEUTRAL && p.role !== Role.PYROMANIAC && p.role !== Role.JOKER);

    const wolfFactionCount = aliveWolves.length + aliveTraitors.length;
    const nonWolfFactionCount = aliveVillagers.length + aliveOtherNeutrals.length;

    const thirdFactionExists = lovers.length > 0 || pyro != null;

    if (wolfFactionCount === 0) {
        if (thirdFactionExists) return null;
        return { team: Teams.VILLAGER, reason: '✅ Tất cả phe Sói và phe Trung Lập đã bị tiêu diệt.' };
    }

    if (wolfFactionCount >= nonWolfFactionCount) {
         if (thirdFactionExists) return null;
        return { team: Teams.WEREWOLF, reason: '🐺 Số Sói (và Kẻ phản bội) bằng hoặc nhiều hơn số người còn lại.' };
    }

    return null;
}


function getMostVoted(votesMap) {
    if (!votesMap || votesMap.size === 0) return null;
    const tally = new Map();
    for (const targetId of votesMap.values()) {
        tally.set(targetId, (tally.get(targetId) || 0) + 1);
    }
    const sortedTally = Array.from(tally.entries()).sort((a, b) => b[1] - a[1]);

    if (sortedTally.length === 0) return null;

    if (sortedTally.length > 1 && sortedTally[0][1] === sortedTally[1][1]) {
        const maxVotes = sortedTally[0][1];
        const tiedIds = sortedTally.filter(entry => entry[1] === maxVotes).map(entry => entry[0]);
        return tiedIds[Math.floor(Math.random() * tiedIds.length)];
    }

    return sortedTally[0][0];
}

function cupidFallback(game) {
     const cupid = game.getAlivePlayers().find(p => p.role === Role.CUPID);
     if (!cupid) return null;

     const candidates = game.getAlivePlayers().filter(p => p.userId !== cupid.userId);
     if (candidates.length < 2) return null;

     const shuffled = candidates.sort(() => 0.5 - Math.random());
     const p1 = shuffled[0];
     const p2 = shuffled[1];
     console.log(`[${game.channelId}] Cupid fallback: ${p1.name} and ${p2.name}`);
     return { by: 'fallback', p1: p1.userId, p2: p2.userId };
}


module.exports = {
    assignRoles,
    resolveMayorElection,
    processNightActions,
    resolveVotes,
    checkWinCondition,
    getMostVoted,
    cupidFallback,
};
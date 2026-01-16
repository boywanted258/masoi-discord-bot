const { Events } = require('discord.js');
const { GameManager } = require('../game/GameManager');
const { loadGames } = require('../utils/persistence');
const { restoreMuteState } = require('../utils/voiceManager');
const {
    runMayorElection,
    onNightEnd,
    runNightCycle,
    onDayEnd,
    runDayCycle,
    processHunterShot,
    processMayorSuccession,
    finishGame
} = require('../game/gameCycle');

async function resumeTimersAndState(client) {
    const games = GameManager.getAllGames();
    if (games.length === 0) return;

    console.log(`Kiểm tra ${games.length} ván game để khôi phục timers và trạng thái...`);

    for (const game of games) {
        game.setClient(client);
        await restoreMuteState(game);

        if (!game.phaseEndTime || game.phase === 'lobby' || game.phase === 'finished') {
            continue;
        }

        const timeRemaining = game.phaseEndTime - Date.now();

        try {
            if (timeRemaining <= 0) {
                console.log(`[${game.channelId}] Timer (pha ${game.phase}) đã kết thúc. Xử lý ngay...`);
                switch (game.phase) {
                    case 'mayor_election':
                        await runNightCycle(client, game);
                        break;
                    case 'night':
                    case 'witch_save':
                        await onNightEnd(client, game);
                        break;
                    case 'day':
                    case 'tie_break':
                        await onDayEnd(client, game);
                        break;
                    case 'hunter_shot':
                        const hunter = game.players.get(game.pendingNightActions.hunterShotWindow?.[0]);
                        if(hunter) await processHunterShot(game, hunter, 0);
                        else await onDayEnd(client, game);
                        break;
                    case 'mayor_succession':
                         const deadMayor = Array.from(game.players.values()).find(p => !p.alive && p.role === require('../game/Role').Role.MAYOR);
                         if (deadMayor) await processMayorSuccession(game, deadMayor, 0);
                         else await runNightCycle(client, game);
                        break;
                    default:
                         console.warn(`[${game.channelId}] Pha không xác định khi khôi phục timer: ${game.phase}`);
                         await finishGame(client, game, 'Lỗi', 'Pha không xác định khi khôi phục timer.');
                }
            } else {
                console.log(`[${game.channelId}] Khôi phục timer (pha ${game.phase}), còn ${Math.round(timeRemaining / 1000)}s`);
                switch (game.phase) {
                    case 'mayor_election':
                        await runMayorElection(client, game, timeRemaining);
                        break;
                    case 'night':
                        await runNightCycle(client, game, timeRemaining);
                        break;
                    case 'day':
                        await runDayCycle(client, game, timeRemaining);
                        break;
                    case 'witch_save':
                        await onNightEnd(client, game);
                        break;
                    case 'tie_break':
                         await onDayEnd(client, game);
                        break;
                    case 'hunter_shot':
                         const hunter = game.players.get(game.pendingNightActions.hunterShotWindow?.[0]);
                         if (hunter) await processHunterShot(game, hunter, timeRemaining);
                         else await onDayEnd(client, game);
                        break;
                    case 'mayor_succession':
                        const deadMayor = Array.from(game.players.values()).find(p => !p.alive && p.role === require('../game/Role').Role.MAYOR);
                        if (deadMayor) await processMayorSuccession(game, deadMayor, timeRemaining);
                        else await runNightCycle(client, game);
                        break;
                }
            }
        } catch (error) {
            console.error(`[${game.channelId}] Lỗi khi khôi phục game:`, error);
             await finishGame(client, game, 'Lỗi', 'Gặp lỗi nghiêm trọng khi khôi phục trạng thái game.');
        }
    }
}

module.exports = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        console.log(`Đã đăng nhập thành công với tư cách ${client.user.tag}`);

        try {
            const loadedGames = await loadGames(client);
            console.log(`Đã tải ${loadedGames.length} ván game từ DB.`);

            for (const game of loadedGames) {
                GameManager.games.set(game.channelId, game);
            }
            
            await resumeTimersAndState(client);
        } catch (error) {
            console.error('Không thể tải hoặc khôi phục game từ file:', error);
        }

        try {
            const commands = await client.application?.commands.fetch();
            if (!commands || commands.size === 0) {
                 console.warn('Bot không có slash command nào được đăng ký. Hãy chạy `node deploy-commands.js`');
            } else {
                console.log(`Đã tải ${commands.size} slash commands.`);
            }
        } catch (error) {
             console.error('Không thể fetch slash commands:', error);
        }
    },
};
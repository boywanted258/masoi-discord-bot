// 📁 GameManager.js
const EventEmitter = require('events');
const { Game } = require('./Game');
const { manageVoiceMute } = require('../utils/voiceManager'); // 🔹 Đảm bảo đường dẫn đúng

class GameManager extends EventEmitter {
    constructor() {
        super();
        this.games = new Map();
        this.timers = new Map();

        // 🔸 Lắng nghe sự kiện đổi pha để tự động quản lý voice
        this.on('phaseChange', async (game, newPhase) => {
            try {
                const isNight = ['night', 'witch_save', 'processing_night'].includes(newPhase);
                await manageVoiceMute(game, isNight);

                console.log(
                    `[${game.channelId}] Cập nhật trạng thái voice: ${isNight ? '🌙 Đêm (mute)' : '☀️ Ngày (unmute)'}`
                );
            } catch (err) {
                console.error(`[${game.channelId}] Lỗi khi cập nhật trạng thái mute/unmute:`, err);
            }
        });

        // 🔸 Khi game kết thúc => tự unmute tất cả
        this.on('gameEnded', async (game) => {
            try {
                const { unmuteAllInGame } = require('../utils/voiceManager');
                await unmuteAllInGame(game);
                console.log(`[${game.channelId}] Đã unmute toàn bộ sau khi game kết thúc.`);
            } catch (err) {
                console.error(`[${game.channelId}] Lỗi unmute sau khi kết thúc game:`, err);
            }
        });
    }

    createGame(guildId, channelId, hostId) {
        const gameId = channelId;
        if (this.games.has(gameId)) {
            console.warn(`[${channelId}] ⚠️ Cố gắng tạo game đã tồn tại.`);
            return this.games.get(gameId);
        }

        const newGame = new Game(guildId, channelId, hostId);
        this.games.set(gameId, newGame);
        console.log(`[${channelId}] ✅ Đã tạo game mới.`);
        return newGame;
    }

    deleteGame(channelId) {
        const existed = this.games.delete(channelId);
        this.clearTimer(channelId);
        if (existed) {
            console.log(`[${channelId}] 🧹 Đã xóa game khỏi bộ nhớ.`);
        }
    }

    clearTimer(channelId) {
        const timer = this.timers.get(channelId);
        if (timer) {
            clearTimeout(timer);
            this.timers.delete(channelId);
            console.log(`[${channelId}] ⏰ Đã xóa timer.`);
        }
    }

    findGameByChannel(channelId) {
        return this.games.get(channelId);
    }

    findGameByPlayer(userId) {
        for (const game of this.games.values()) {
            if (game.players.has(userId)) {
                return game;
            }
        }
        return null;
    }

    getAllGames() {
        return Array.from(this.games.values());
    }

    emitEvent(eventName, ...args) {
        this.emit(eventName, ...args);
    }
}

// 🔹 Xuất instance duy nhất
const instance = new GameManager();
module.exports = { GameManager: instance };

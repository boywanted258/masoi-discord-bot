const mongoose = require('mongoose');
const { Game } = require('../game/Game');
const { Player } = require('../game/Player');
const GameModel = require('../models/GameModel');
const { Role } = require('../game/Role');

let isConnected = false;

async function connectDB() {
    if (isConnected) return;
    if (!process.env.MONGODB_URI) {
        throw new Error('Thiếu MONGODB_URI trong file .env');
    }
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        isConnected = true;
        console.log('✅ Đã kết nối thành công tới MongoDB.');

        mongoose.connection.on('error', (err) => {
            console.error('Lỗi kết nối MongoDB:', err);
            isConnected = false;
        });
        mongoose.connection.on('disconnected', () => {
            console.warn('Đã mất kết nối MongoDB.');
            isConnected = false;
        });

    } catch (error) {
        console.error('Không thể kết nối tới MongoDB:', error);
        throw error;
    }
}

function playerToDbObject(player) {
    return {
        userId: player.userId,
        name: player.name,
        role: player.role?.name || null,
        originalRole: player.originalRole?.name || null,
        alive: !!player.alive,
        loverId: player.loverId || null,
        mayorRevealed: !!player.mayorRevealed,
        elderHasExtraLife: player.elderHasExtraLife ?? true,
        lastProtectedTarget: player.lastProtectedTarget || null,
        lastProtectedNight: player.lastProtectedNight || null,
        extraRoles: (player.extraRoles || []).map(r => r?.name).filter(Boolean),
        dousedTargets: Array.from(player.dousedTargets || []),
    };
}

function dbObjectToPlayer(dbPlayer) {
    const player = new Player(dbPlayer.userId, dbPlayer.name);
    player.role = Object.values(Role).find(r => r.name === dbPlayer.role) || Role.VILLAGER;
    player.originalRole = Object.values(Role).find(r => r.name === dbPlayer.originalRole) || player.role;
    player.alive = dbPlayer.alive;
    player.loverId = dbPlayer.loverId;
    player.mayorRevealed = dbPlayer.mayorRevealed;
    player.elderHasExtraLife = dbPlayer.elderHasExtraLife ?? true;
    player.lastProtectedTarget = dbPlayer.lastProtectedTarget;
    player.lastProtectedNight = dbPlayer.lastProtectedNight;
    player.extraRoles = (dbPlayer.extraRoles || []).map(name => Object.values(Role).find(r => r.name === name)).filter(Boolean);
    player.dousedTargets = new Set(dbPlayer.dousedTargets || []);
    return player;
}

async function saveGame(game) {
    if (!isConnected) {
        console.error(`[${game?.channelId || 'unknown'}] Mất kết nối DB, không thể lưu game.`);
        return;
    }
    if (!game || !game.channelId) {
        console.error('saveGame: game hoặc channelId không hợp lệ.');
        return;
    }

    try {
        const gameData = {
            guildId: game.guildId,
            hostId: game.hostId,
            messageId: game.messageId,
            players: Object.fromEntries(
                Array.from((game.players || new Map()).entries()).map(([id, p]) => [id, playerToDbObject(p)])
            ),
            phase: game.phase,
            dayCount: game.dayCount,
            nightCount: game.nightCount,
            witchHasSave: game.witchHasSave,
            witchHasKill: game.witchHasKill,
            channelIds: {
                graveyard: game.channelIds?.graveyard || null,
                wolf: game.channelIds?.wolf || null,
                lovers: Object.fromEntries(game.channelIds?.lovers || []),
            },
            alphaBiteUsed: game.alphaBiteUsed || [],
            deadRoleId: game.deadRoleId || null,
            minPlayers: game.minPlayers,
            maxPlayers: game.maxPlayers,
            phaseEndTime: game.phaseEndTime ? new Date(game.phaseEndTime) : null,
            mutedPlayers: Array.from(game.mutedPlayers || []),
        };

        const docToSave = { _id: game.channelId, ...gameData };

        await GameModel.findByIdAndUpdate(game.channelId, docToSave, { upsert: true, new: false, setDefaultsOnInsert: true });

    } catch (error) {
        console.error(`[${game.channelId}] Lỗi khi lưu game vào MongoDB:`, error);
        if (typeof game.rollback === 'function') {
            try { game.rollback(); } catch (e) { console.error(`[${game.channelId}] Rollback failed after save error:`, e); }
        }
    }
}

async function deleteGame(channelId) {
    if (!isConnected) {
        console.error(`[${channelId}] Mất kết nối DB, không thể xóa game.`);
        return;
    }
    try {
        await GameModel.findByIdAndDelete(channelId);
        console.log(`[${channelId}] Đã xóa game khỏi MongoDB.`);
    } catch (error) {
        console.error(`[${channelId}] Lỗi khi xóa game khỏi MongoDB:`, error);
    }
}

async function loadGames(client) {
    await connectDB();
    if (!isConnected) return [];

    try {
        const activeGamesData = await GameModel.find({ phase: { $ne: 'finished' } }).lean();

        if (!activeGamesData || activeGamesData.length === 0) {
            console.log('Không có game nào đang hoạt động để tải từ MongoDB.');
            return [];
        }
        
        const loadedGames = [];

        for (const dbGame of activeGamesData) {
            try {
                const game = new Game(dbGame.guildId, dbGame._id, dbGame.hostId);
                game.client = client;
                game.messageId = dbGame.messageId;
                game.players = new Map(
                    Object.entries(dbGame.players || {}).map(([id, pData]) => [id, dbObjectToPlayer(pData)])
                );
                game.phase = dbGame.phase;
                game.dayCount = dbGame.dayCount;
                game.nightCount = dbGame.nightCount;
                game.witchHasSave = dbGame.witchHasSave ?? true;
                game.witchHasKill = dbGame.witchHasKill ?? true;
                game.channelIds = {
                    graveyard: dbGame.channelIds?.graveyard,
                    wolf: dbGame.channelIds?.wolf,
                    lovers: new Map(Object.entries(dbGame.channelIds?.lovers || {})),
                };
                game.alphaBiteUsed = dbGame.alphaBiteUsed || [];
                game.deadRoleId = dbGame.deadRoleId;
                game.minPlayers = dbGame.minPlayers;
                game.maxPlayers = dbGame.maxPlayers;
                game.phaseEndTime = dbGame.phaseEndTime ? (dbGame.phaseEndTime instanceof Date ? dbGame.phaseEndTime : new Date(dbGame.phaseEndTime)) : null;
                game.mutedPlayers = new Set(dbGame.mutedPlayers || []);
                game.players.forEach(p => {
                    if (!p.originalRole) p.originalRole = p.role;
                });

                loadedGames.push(game);
            } catch (loadError) {
                console.error(`[${dbGame._id}] Lỗi khi chuyển đổi dữ liệu game từ DB:`, loadError);
            }
        }
        console.log(`Đã tải ${loadedGames.length} ván game từ MongoDB.`);
        return loadedGames;

    } catch (error) {
        console.error('Không thể tải game từ MongoDB:', error);
        return [];
    }
}

module.exports = {
    connectDB,
    saveGame,
    deleteGame,
    loadGames,
};

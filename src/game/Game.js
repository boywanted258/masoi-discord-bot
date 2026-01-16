const { EmbedBuilder } = require('discord.js');
const { Player } = require('./Player');
const { saveGame } = require('../utils/persistence');

class Game {
    constructor(guildId, channelId, hostId) {
        this.guildId = guildId;
        this.channelId = channelId;
        this.hostId = hostId;
        this.messageId = null;
        this.client = null;

        this.players = new Map();
        this.phase = 'lobby';
        this.dayCount = 0;
        this.nightCount = 0;

        this.pendingVotes = new Map();
        this.pendingNightActions = this.resetPendingActions();

        this.witchHasSave = true;
        this.witchHasKill = true;

        this.channelIds = {
            graveyard: null,
            wolf: null,
            lovers: new Map(),
        };

        this.alphaBiteUsed = [];
        this.deadRoleId = null;

        this.minPlayers = 5;
        this.maxPlayers = 12;

        this.lobbyTimeout = null;
        this.phaseEndTime = null;
        this.mutedPlayers = new Set();
        this._lastValidState = null;
    }

    setClient(client) {
        this.client = client;
    }

    resetPendingActions() {
        this.pendingVotes.clear();
        this.pendingNightActions = {
            werewolfVotes: new Map(),
            seerCheck: null,
            doctorProtect: null,
            witchSave: null,
            witchKill: null,
            alphaBite: null,
            pyroDouse: [],
            pyroIgnite: null,
            hunterShot: null,
            cupidPair: null,
            hunterShotWindow: [],
            witchSaveWindow: false,
            tieBreakCandidates: [],
            mayorDecision: null,
            mayorSuccession: null,
        };
        return this.pendingNightActions;
    }

    addPlayer(player) {
        this.players.set(player.userId, player);
    }

    removePlayer(userId) {
        this.players.delete(userId);
        this.mutedPlayers.delete(userId);
    }

    getGuild() {
        return this.client?.guilds.cache.get(this.guildId);
    }

    getChannel() {
        const guild = this.getGuild();
        return guild?.channels.cache.get(this.channelId);
    }

    getAlivePlayers() {
        return Array.from(this.players.values()).filter(p => p.alive);
    }

    getWolves() {
        return this.getAlivePlayers().filter(p => p.role.team === 'Sói');
    }

    async getMember(userId) {
        const guild = this.getGuild();
        if (!guild) return null;
        try {
            return guild.members.cache.get(userId) || await guild.members.fetch(userId);
        } catch (error) {
             if (error.code !== 10007 && error.code !== 10013) {
                console.error(`[${this.channelId}] Lỗi khi fetch member ${userId}:`, error.message);
             }
            return null;
        }
    }

    async broadcast(content, embed = null, components = null) {
        const channel = this.getChannel();
        if (!channel) {
            console.error(`[${this.channelId}] Không tìm thấy kênh để broadcast.`);
            return;
        }

        const payload = {};
        if (content) payload.content = content;
        if (embed) payload.embeds = [embed];
        if (components) payload.components = Array.isArray(components) ? components : [components];

        if (Object.keys(payload).length > 0) {
             try {
                await channel.send(payload);
            } catch (error) {
                 console.error(`[${this.channelId}] Lỗi broadcast:`, error.message);
            }
        }
    }

    async dmPlayer(userId, content, embed = null, components = null) {
        const { dmUser } = require('../utils/discordUtils');
        if (!this.client) {
            console.error(`[${this.channelId}] Client chưa được set, không thể DM ${userId}`);
            return false;
        }
        const success = await dmUser(this.client, userId, content, embed, components);
        if (!success) {
            const player = this.players.get(userId);
            if (player) {
                this.broadcast(`⚠️ Không thể gửi DM cho **${player.name}** (<@${userId}>). Vui lòng kiểm tra cài đặt riêng tư của bạn!`);
            }
        }
        return success;
    }

    getLobbyEmbed() {
        const playerList = Array.from(this.players.values())
            .map(p => `• ${p.name}`)
            .join('\n') || 'Chưa có ai tham gia.';

        return new EmbedBuilder()
            .setTitle('Sảnh chờ Ma Sói (VN)')
            .setColor(0x5865F2)
            .setDescription(`**Host:** <@${this.hostId}>\n**Số người chơi:** ${this.players.size} / ${this.maxPlayers}`)
            .addFields({ name: 'Đã tham gia:', value: playerList })
            .setFooter({ text: `Cần ${this.minPlayers} - ${this.maxPlayers} người để bắt đầu.` });
    }
    
    setSnapshot() {
        this._lastValidState = this.toDict();
    }

    rollback() {
        if (this._lastValidState) {
            try {
                const currentClient = this.client;
                const restoredGame = Game.fromDict(this._lastValidState, currentClient);
                Object.assign(this, restoredGame);
                this.client = currentClient;
                console.warn(`[${this.channelId}] Đã rollback về trạng thái hợp lệ cuối cùng.`);
            } catch (e) {
                console.error(`[${this.channelId}] Rollback thất bại:`, e);
            }
        } else {
             console.warn(`[${this.channelId}] Không có trạng thái hợp lệ để rollback.`);
        }
    }

    toDict() {
        return {
            guildId: this.guildId,
            channelId: this.channelId,
            hostId: this.hostId,
            messageId: this.messageId,
            players: Object.fromEntries(Array.from(this.players.entries()).map(([id, p]) => [id, p.toDict()])),
            phase: this.phase,
            dayCount: this.dayCount,
            nightCount: this.nightCount,
            witchHasSave: this.witchHasSave,
            witchHasKill: this.witchHasKill,
            channelIds: {
                graveyard: this.channelIds.graveyard,
                wolf: this.channelIds.wolf,
                lovers: Object.fromEntries(this.channelIds.lovers),
            },
            alphaBiteUsed: this.alphaBiteUsed,
            deadRoleId: this.deadRoleId,
            minPlayers: this.minPlayers,
            maxPlayers: this.maxPlayers,
            phaseEndTime: this.phaseEndTime,
            mutedPlayers: Array.from(this.mutedPlayers),
        };
    }

    static fromDict(data, client) {
        const game = new Game(data.guildId, data.channelId, data.hostId);
        game.client = client;
        game.messageId = data.messageId;
        game.players = new Map(Object.entries(data.players || {}).map(([id, pData]) => [id, Player.fromDict(pData)]));
        game.phase = data.phase;
        game.dayCount = data.dayCount;
        game.nightCount = data.nightCount;
        game.witchHasSave = data.witchHasSave ?? true;
        game.witchHasKill = data.witchHasKill ?? true;
        game.channelIds = {
            graveyard: data.channelIds?.graveyard,
            wolf: data.channelIds?.wolf,
            lovers: new Map(Object.entries(data.channelIds?.lovers || {})),
        };
        game.alphaBiteUsed = data.alphaBiteUsed || [];
        game.deadRoleId = data.deadRoleId;
        game.minPlayers = data.minPlayers || 5;
        game.maxPlayers = data.maxPlayers || 12;
        game.phaseEndTime = data.phaseEndTime;
        game.mutedPlayers = new Set(data.mutedPlayers || []);
         game.players.forEach(p => {
             if (!p.originalRole) p.originalRole = p.role;
         });
         game.setSnapshot();
        return game;
    }

    async save() {
        try {
            await saveGame(this);
        } catch (err) {
            console.error(`[${this.channelId}] Lỗi khi gọi game.save():`, err);
        }
    }
}

module.exports = { Game };

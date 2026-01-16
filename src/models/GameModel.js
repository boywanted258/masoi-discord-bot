const mongoose = require('mongoose');

// =======================
// PLAYER SCHEMA
// =======================
const playerSchema = new mongoose.Schema({
    _id: false,
    userId: { type: String, required: true },
    name: { type: String, required: true },
    role: { type: String, required: true },
    originalRole: { type: String },
    alive: { type: Boolean, default: true },

    loverId: { type: String, default: null },
    mayorRevealed: { type: Boolean, default: false },
    elderHasExtraLife: { type: Boolean, default: true },
    lastProtectedTarget: { type: String, default: null },
    lastProtectedNight: { type: Number, default: -1 },

    extraRoles: [{ type: String, default: [] }],
    dousedTargets: [{ type: String, default: [] }],
});

// =======================
// GAME SCHEMA
// =======================
const gameSchema = new mongoose.Schema({
    _id: { type: String, required: true }, // Dùng channelId làm _id
    guildId: { type: String, required: true },
    hostId: { type: String, required: true },
    messageId: { type: String, default: null },

    players: {
        type: Map,
        of: playerSchema,
        default: {},
    },

    phase: { type: String, default: 'lobby' },
    dayCount: { type: Number, default: 0 },
    nightCount: { type: Number, default: 0 },

    witchHasSave: { type: Boolean, default: true },
    witchHasKill: { type: Boolean, default: true },

    channelIds: {
        graveyard: { type: String, default: null },
        wolf: { type: String, default: null },
        lovers: { type: Map, of: String, default: {} },
    },

    alphaBiteUsed: [{ type: String, default: [] }],
    deadRoleId: { type: String, default: null },
    minPlayers: { type: Number, default: 5 },
    maxPlayers: { type: Number, default: 12 },

    phaseEndTime: { type: Date, default: null },
    mutedPlayers: [{ type: String, default: [] }],
}, {
    timestamps: true, // Thêm createdAt, updatedAt
});

// Index để tối ưu tìm kiếm game theo guild
gameSchema.index({ guildId: 1 });

// =======================
// EXPORT MODEL
// =======================
module.exports = mongoose.model('Game', gameSchema);

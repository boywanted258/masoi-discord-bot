const { Role } = require('./Role');

class Player {
    constructor(userId, name) {
        this.userId = userId;
        this.name = name;
        this.role = Role.VILLAGER;
        this.originalRole = Role.VILLAGER;
        this.alive = true;

        this.votedFor = null;
        this.protected = false;
        this.savedByWitch = false;
        this.poisonedByWitch = false;

        this.loverId = null;
        this.mayorRevealed = false;
        this.elderHasExtraLife = true;
        this.lastProtectedTarget = null;
        this.lastProtectedNight = -1;
        this.extraRoles = [];
        
        this.dousedTargets = new Set();
    }

    toDict() {
        return {
            userId: this.userId,
            name: this.name,
            role: this.role.name,
            originalRole: this.originalRole?.name,
            alive: this.alive,
            votedFor: this.votedFor,
            protected: this.protected,
            savedByWitch: this.savedByWitch,
            poisonedByWitch: this.poisonedByWitch,
            loverId: this.loverId,
            mayorRevealed: this.mayorRevealed,
            elderHasExtraLife: this.elderHasExtraLife,
            lastProtectedTarget: this.lastProtectedTarget,
            lastProtectedNight: this.lastProtectedNight,
            extraRoles: this.extraRoles.map(r => r.name),
            dousedTargets: Array.from(this.dousedTargets),
        };
    }

    static fromDict(data) {
        const player = new Player(data.userId, data.name);
        player.role = Object.values(Role).find(r => r.name === data.role) || Role.VILLAGER;
        player.originalRole = Object.values(Role).find(r => r.name === data.originalRole) || player.role;
        player.alive = data.alive;
        player.votedFor = data.votedFor;
        player.protected = data.protected;
        player.savedByWitch = data.savedByWitch;
        player.poisonedByWitch = data.poisonedByWitch;
        player.loverId = data.loverId;
        player.mayorRevealed = data.mayorRevealed;
        player.elderHasExtraLife = data.elderHasExtraLife ?? true;
        player.lastProtectedTarget = data.lastProtectedTarget;
        player.lastProtectedNight = data.lastProtectedNight;
        player.extraRoles = (data.extraRoles || []).map(name => Object.values(Role).find(r => r.name === name)).filter(Boolean);
        player.dousedTargets = new Set(data.dousedTargets || []);
        return player;
    }
}

module.exports = { Player };
const { Role } = require('./Role');

const DISTRIBUTIONS = {
    5: [Role.WEREWOLF, Role.SEER, Role.DOCTOR, Role.PYROMANIAC, Role.VILLAGER],
    6: [Role.WEREWOLF, Role.SEER, Role.DOCTOR, Role.PYROMANIAC, Role.VILLAGER, Role.VILLAGER],
    7: [Role.WEREWOLF, Role.ALPHA, Role.SEER, Role.DOCTOR, Role.WITCH, Role.PYROMANIAC, Role.VILLAGER],
    8: [Role.WEREWOLF, Role.ALPHA, Role.SEER, Role.DOCTOR, Role.WITCH, Role.PYROMANIAC, Role.JOKER, Role.VILLAGER],
    9: [Role.WEREWOLF, Role.ALPHA, Role.SEER, Role.DOCTOR, Role.WITCH, Role.PYROMANIAC, Role.HUNTER, Role.CUPID, Role.VILLAGER],
    10: [Role.WEREWOLF, Role.ALPHA, Role.SEER, Role.DOCTOR, Role.WITCH, Role.PYROMANIAC, Role.HUNTER, Role.CUPID, Role.CURSED, Role.VILLAGER],
    11: [Role.WEREWOLF, Role.ALPHA, Role.SEER, Role.DOCTOR, Role.WITCH, Role.PYROMANIAC, Role.HUNTER, Role.CUPID, Role.CURSED, Role.ELDER, Role.VILLAGER],
    12: [Role.WEREWOLF, Role.ALPHA, Role.TRAITOR, Role.SEER, Role.DOCTOR, Role.WITCH, Role.PYROMANIAC, Role.HUNTER, Role.CUPID, Role.CURSED, Role.ELDER, Role.VILLAGER],
};

function recommendRoles(playerCount) {
    if (playerCount < 5 || playerCount > 12) {
        return [];
    }
    
    const roles = DISTRIBUTIONS[playerCount] || DISTRIBUTIONS[12];
    
    return shuffleArray(roles.slice(0, playerCount));
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

module.exports = { recommendRoles };
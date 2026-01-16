const { getOrFetchMember } = require('./discordUtils');
const { PermissionFlagsBits } = require('discord.js');

const VOICE_ROOM_ID = process.env.VOICE_ROOM_ID;

async function setMuteState(game, userId, shouldMute, reason) {
    if (!VOICE_ROOM_ID) return false;
    const guild = game.getGuild();
    if (!guild) return false;

    try {
        const member = await getOrFetchMember(guild, userId);
        if (!member?.voice?.channelId || member.voice.channelId !== VOICE_ROOM_ID) {
            return false;
        }
        if (!guild.members.me?.permissions.has(PermissionFlagsBits.MuteMembers)) {
            return false;
        }

        if (member.voice.serverMute !== shouldMute) {
            await member.voice.setMute(shouldMute, reason);
        }
        return true;
    } catch (error) {
        console.error(`[${game.channelId}] Lỗi khi ${shouldMute ? 'mute' : 'unmute'} ${userId}:`, error.message);
        return false;
    }
}

async function manageVoiceMute(game, mutePhase) {
    if (!VOICE_ROOM_ID) return;
    const guild = game.getGuild();
    if (!guild) return;

    try {
        const channel = await guild.channels.fetch(VOICE_ROOM_ID).catch(() => null);
        if (!channel || !channel.isVoiceBased()) {
            return;
        }

        if (!guild.members.me?.permissions.has(PermissionFlagsBits.MuteMembers)) {
            console.warn(`[${game.channelId}] Bot thiếu quyền MuteMembers.`);
            return;
        }

        const currentMuted = new Set(game.mutedPlayers);

        for (const [memberId, member] of channel.members) {
            if (game.players.has(memberId)) {
                const player = game.players.get(memberId);
                const shouldBeMuted = mutePhase || !player.alive;
                const reason = `Game Ma Sói: ${mutePhase ? 'Đêm' : 'Ngày'} / ${!player.alive ? 'Đã chết' : 'Còn sống'}`;

                const success = await setMuteState(game, memberId, shouldBeMuted, reason);

                if (success) {
                    if (shouldBeMuted) {
                        currentMuted.add(memberId);
                    } else {
                        currentMuted.delete(memberId);
                    }
                }
            } else {
                 if (member.voice.serverMute) {
                    await member.voice.setMute(false, 'Không tham gia game Ma Sói').catch(e => console.error(`[${game.channelId}] Lỗi unmute người ngoài game ${memberId}:`, e.message));
                 }
                 currentMuted.delete(memberId);
            }
        }
        game.mutedPlayers = currentMuted;
        await game.save();
    } catch (error) {
        console.error(`[${game.channelId}] Lỗi quản lý voice mute:`, error);
    }
}

async function restoreMuteState(game) {
    if (!VOICE_ROOM_ID || game.mutedPlayers.size === 0) return;
    const guild = game.getGuild();
    if (!guild) return;

    console.log(`[${game.channelId}] Khôi phục trạng thái mute cho ${game.mutedPlayers.size} người...`);
    for (const userId of game.mutedPlayers) {
        await setMuteState(game, userId, true, 'Khôi phục trạng thái mute sau khi bot khởi động lại');
    }
     const currentPhaseIsNight = game.phase === 'night' || game.phase === 'witch_save' || game.phase === 'processing_night';
     await manageVoiceMute(game, currentPhaseIsNight);
}

async function unmuteAllInGame(game) {
    if (!VOICE_ROOM_ID) return;
    const guild = game.getGuild();
    if (!guild) return;

    try {
        const channel = await guild.channels.fetch(VOICE_ROOM_ID).catch(() => null);
        if (!channel || !channel.isVoiceBased()) return;

        if (!guild.members.me?.permissions.has(PermissionFlagsBits.MuteMembers)) return;

        for (const playerId of game.players.keys()) {
             await setMuteState(game, playerId, false, 'Kết thúc game Ma Sói');
        }

        for (const [memberId, member] of channel.members) {
            if (!game.players.has(memberId) && member.voice.serverMute) {
                await member.voice.setMute(false, 'Kết thúc game Ma Sói (người ngoài game)').catch(()=>{});
            }
       }

        game.mutedPlayers.clear();
        await game.save();
    } catch (error) {
        console.error(`[${game.channelId}] Lỗi unmute all:`, error);
    }
}

module.exports = {
    manageVoiceMute,
    unmuteAllInGame,
    restoreMuteState,
};
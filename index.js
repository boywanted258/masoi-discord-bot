const fs = require('fs');
const path = require('path');
const { Client, Collection, GatewayIntentBits, Partials } = require('discord.js');
const { GameManager } = require('./src/game/GameManager'); // Sửa ở đây
const { startGame, runNightCycle, runDayCycle, finishGame } = require('./src/game/gameCycle'); // Sửa ở đây
const { connectDB } = require('./src/utils/persistence'); // Sửa ở đây
require('dotenv').config();

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.DirectMessages,
    ],
    partials: [Partials.Channel],
});

client.commands = new Collection();

const loadCommands = (dir) => {
    const commandFolders = fs.readdirSync(dir, { withFileTypes: true });
    for (const folder of commandFolders) {
        const folderPath = path.join(dir, folder.name);
        if (folder.isDirectory()) {
            loadCommands(folderPath);
        } else if (folder.name.endsWith('.js')) {
            const command = require(folderPath);
            if ('data' in command && 'execute' in command) {
                client.commands.set(command.data.name, command);
            } else {
                console.warn(`[WARNING] Lệnh tại ${folderPath} thiếu "data" hoặc "execute".`);
            }
        }
    }
};

// Sửa ở đây: Thêm 'src' vào đường dẫn
const commandsPath = path.join(__dirname, 'src', 'commands');
loadCommands(commandsPath);

// Sửa ở đây: Thêm 'src' vào đường dẫn
const eventsPath = path.join(__dirname, 'src', 'events');
const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('.js'));

for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file);
    const event = require(filePath);
    if (event.once) {
        client.once(event.name, (...args) => event.execute(...args));
    } else {
        client.on(event.name, (...args) => event.execute(...args));
    }
}

GameManager.on('gameStart', (client, game) => {
    startGame(client, game).catch(err => {
        console.error(`Lỗi nghiêm trọng khi bắt đầu game ${game.channelId}:`, err);
        finishGame(client, game, 'Lỗi', `Bot gặp lỗi nghiêm trọng: ${err.message}`);
    });
});

(async () => {
    try {
        await connectDB();
        await client.login(process.env.DISCORD_TOKEN);
    } catch (error) {
        console.error("Không thể khởi động bot:", error);
        process.exit(1);
    }
})();
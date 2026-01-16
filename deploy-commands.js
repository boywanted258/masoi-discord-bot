const { REST } = require('@discordjs/rest');
const { Routes } = require('discord-api-types/v10');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const commands = [];
const commandsPath = path.join(__dirname, 'src', 'commands');

const loadCommands = (dir) => {
    const commandFolders = fs.readdirSync(dir, { withFileTypes: true });
    for (const folder of commandFolders) {
        const folderPath = path.join(dir, folder.name);
        if (folder.isDirectory()) {
            loadCommands(folderPath);
        } else if (folder.name.endsWith('.js')) {
            const command = require(folderPath);
            if ('data' in command && 'execute' in command) {
                commands.push(command.data.toJSON());
            }
        }
    }
};

loadCommands(commandsPath);

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
    try {
        console.log(`Bắt đầu đăng ký ${commands.length} lệnh (/)`);

        const data = await rest.put(
            Routes.applicationCommands(process.env.CLIENT_ID),
            { body: commands },
        );

        console.log(`Đã đăng ký thành công ${data.length} lệnh (/)`);
    } catch (error) {
        console.error(error);
    }
})();
const { SlashCommandBuilder, EmbedBuilder, codeBlock } = require('discord.js');
const { Role, Teams } = require('../../game/Role'); // Import Role và Teams

// Lấy danh sách tên vai trò để dùng cho autocomplete
const roleChoices = Object.values(Role).map(r => ({ name: r.name, value: r.name }));

module.exports = {
    data: new SlashCommandBuilder()
        .setName('tro_giup')
        .setDescription('Xem hướng dẫn chơi Ma Sói.')
        .addSubcommand(subcommand =>
            subcommand
                .setName('tong_quan')
                .setDescription('Xem hướng dẫn tổng quan về cách chơi.')
        )
        .addSubcommand(subcommand =>
            subcommand
                .setName('vai_tro')
                .setDescription('Xem thông tin về các vai trò.')
                .addStringOption(option =>
                    option.setName('ten_vai_tro')
                        .setDescription('Xem chi tiết về một vai trò cụ thể.')
                        .setRequired(false)
                        .setAutocomplete(true) // Bật autocomplete
                )
        )
        .addSubcommand(subcommand =>
            subcommand
                .setName('cach_thang')
                .setDescription('Xem điều kiện thắng của các phe.')
        ),

    // Hàm xử lý autocomplete cho tùy chọn 'ten_vai_tro'
    async autocomplete(interaction) {
		const focusedValue = interaction.options.getFocused();
		const filtered = roleChoices.filter(choice => choice.name.toLowerCase().startsWith(focusedValue.toLowerCase()));
        // Giới hạn số lượng gợi ý để tránh lỗi Discord API
		await interaction.respond(
			filtered.slice(0, 25).map(choice => ({ name: choice.name, value: choice.value })),
		);
	},

    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();

        if (subcommand === 'tong_quan') {
            const embed = new EmbedBuilder()
                .setTitle('📜 Hướng dẫn Tổng quan Ma Sói (VN)')
                .setColor(0x0099FF)
                .addFields(
                    { name: '🔄 Luồng Chơi Cơ Bản', value: 'Trò chơi diễn ra theo chu kỳ Ngày và Đêm.' },
                    { name: '☀️ Ban Ngày', value: '- Dân làng thảo luận để tìm ra Sói.\n- Cuối ngày, mọi người bỏ phiếu treo cổ một người bằng cách nhấn nút dưới bảng vote.\n- Người có nhiều phiếu nhất (>50% số người sống) sẽ bị treo cổ.' },
                    { name: '👑 Thị Trưởng', value: '- Được bầu vào Ngày 1.\n- Phiếu bầu x2.\n- Có quyền quyết định nếu phiếu hòa.\n- Nếu chết, được chỉ định người kế nhiệm (phải là Dân làng).' },
                    { name: '🌙 Ban Đêm', value: '- Mọi người "ngủ" (bị Mute nếu ở kênh voice).\n- Các vai trò đặc biệt (Sói, Tiên tri, Bảo vệ, Phù thủy,...) sẽ thức dậy và thực hiện hành động bằng cách **gửi lệnh DM (tin nhắn riêng)** cho Bot (ví dụ: `/giet`, `/soi`, `/bao_ve`).' },
                    { name: '🎯 Mục Tiêu', value: 'Tìm và loại bỏ phe đối địch để giành chiến thắng.' }
                )
                .setFooter({ text: 'Dùng /tro_giup vai_tro hoặc /tro_giup cach_thang để xem thêm.'});
            await interaction.reply({ embeds: [embed], ephemeral: true });

        } else if (subcommand === 'vai_tro') {
            const roleName = interaction.options.getString('ten_vai_tro');
            const embed = new EmbedBuilder().setColor(0x0099FF);

            if (roleName) {
                const role = Object.values(Role).find(r => r.name.toLowerCase() === roleName.toLowerCase());
                if (role) {
                    embed.setTitle(`🎭 Vai trò: ${role.name}`)
                         .setDescription(role.description)
                         .addFields({ name: 'Thuộc Phe', value: role.team });
                } else {
                    embed.setTitle('Lỗi')
                         .setDescription(`Không tìm thấy vai trò "${roleName}".`)
                         .setColor(0xFF0000);
                }
            } else {
                embed.setTitle('🎭 Danh sách Vai Trò')
                     .setDescription('Dùng `/tro_giup vai_tro [tên vai trò]` để xem chi tiết.');

                const teams = {
                    [Teams.VILLAGER]: [],
                    [Teams.WEREWOLF]: [],
                    [Teams.NEUTRAL]: [],
                    'Cặp đôi': [] // Tạm thời để trống, vì không phải vai trò gốc
                };

                Object.values(Role).forEach(role => {
                    if (teams[role.team]) {
                        teams[role.team].push(role.name);
                    }
                });

                if(teams[Teams.VILLAGER].length > 0) embed.addFields({ name: `🧑‍🌾 Phe Dân Làng (${Teams.VILLAGER})`, value: codeBlock(teams[Teams.VILLAGER].join(', ')) });
                if(teams[Teams.WEREWOLF].length > 0) embed.addFields({ name: `🐺 Phe Sói (${Teams.WEREWOLF})`, value: codeBlock(teams[Teams.WEREWOLF].join(', ')) });
                if(teams[Teams.NEUTRAL].length > 0) embed.addFields({ name: `❓ Phe Trung Lập (${Teams.NEUTRAL})`, value: codeBlock(teams[Teams.NEUTRAL].join(', ')) });
                 embed.addFields({ name: `❤️ Phe Cặp Đôi`, value: 'Thắng nếu là 2 người sống sót cuối cùng.' });

            }
            await interaction.reply({ embeds: [embed], ephemeral: true });

        } else if (subcommand === 'cach_thang') {
            const embed = new EmbedBuilder()
                .setTitle('🏆 Điều Kiện Thắng')
                .setColor(0x0099FF)
                .addFields(
                    { name: `🧑‍🌾 Phe Dân Làng (${Teams.VILLAGER})`, value: 'Loại bỏ tất cả Sói, Kẻ phản bội và các phe Trung Lập (trừ Joker). Phe thứ 3 (Cặp đôi, Phóng hỏa) còn thì game tiếp tục.' },
                    { name: `🐺 Phe Sói (${Teams.WEREWOLF})`, value: 'Số lượng Sói + Kẻ phản bội bằng hoặc lớn hơn số lượng người chơi còn lại (không tính phe thứ 3). Phe thứ 3 còn thì game tiếp tục.' },
                    { name: `🤡 Joker (${Teams.NEUTRAL})`, value: 'Bị **treo cổ** vào ban ngày. Thắng một mình.' },
                    { name: `🔥 Kẻ phóng hỏa (${Teams.NEUTRAL})`, value: 'Là người **sống sót cuối cùng** trong ván đấu. Thắng một mình.' },
                    { name: '❤️ Phe Cặp Đôi', value: 'Là **hai người cuối cùng** còn sống sót trong ván đấu. Thắng cùng nhau.' }
                )
                .setFooter({ text: 'Ưu tiên thắng: Cặp đôi > Phóng hỏa > Joker > Dân làng / Sói.' });
            await interaction.reply({ embeds: [embed], ephemeral: true });
        }
    },
};
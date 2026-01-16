class Role {
    constructor(name, description, team) {
        this.name = name;
        this.description = description;
        this.team = team;
    }
}

const Teams = {
    VILLAGER: 'Dân làng',
    WEREWOLF: 'Sói',
    NEUTRAL: 'Trung lập'
};

const ROLES = {
    VILLAGER: new Role('Dân', 'Bạn là Dân làng. Tìm và treo cổ Sói để thắng.', Teams.VILLAGER),
    WEREWOLF: new Role('Sói', 'Bạn là Sói. Giết hết Dân làng và phe thứ 3 để thắng. Dùng /giet [tên].', Teams.WEREWOLF),
    SEER: new Role('Tiên tri', 'Bạn là Tiên tri. Mỗi đêm, dùng /soi [tên] để biết một người có phải Sói hay không.', Teams.VILLAGER),
    DOCTOR: new Role('Bảo vệ', 'Bạn là Bảo vệ. Mỗi đêm, dùng /bao_ve [tên] để bảo vệ một người khỏi bị giết. Không thể bảo vệ 1 người 2 đêm liên tiếp.', Teams.VILLAGER),
    WITCH: new Role('Phù thủy', 'Bạn là Phù thủy. Bạn có 1 bình CỨU và 1 bình ĐỘC. Dùng /cuu [tên] hoặc /doc [tên].', Teams.VILLAGER),
    HUNTER: new Role('Thợ săn', 'Bạn là Thợ săn. Nếu bạn chết (bị giết hoặc treo cổ), bạn được chọn 1 người để bắn chết theo.', Teams.VILLAGER),
    CUPID: new Role('Cupid', 'Bạn là Cupid. Khi game bắt đầu, bot sẽ tự động ghép đôi 2 người. Nếu 1 trong 2 chết, người kia cũng chết theo.', Teams.VILLAGER),
    ALPHA: new Role('Sói đầu đàn', 'Bạn là Sói đầu đàn. Bạn là Sói. Bạn có 1 lần dùng /can [tên] để biến 1 người thành Sói.', Teams.WEREWOLF),
    ELDER: new Role('Già Làng', 'Bạn là Già Làng. Bạn có 1 mạng dự phòng nếu bị Sói cắn. Nếu bị treo cổ hoặc bị Phù thủy độc, bạn vẫn chết.', Teams.VILLAGER),
    CURSED: new Role('Kẻ bị nguyền', 'Bạn là Dân làng. Nếu bị Sói cắn (bởi Sói thường hoặc Alpha), bạn sẽ hóa Sói thay vì chết.', Teams.VILLAGER),
    TRAITOR: new Role('Kẻ phản bội', 'Bạn là Dân làng, nhưng bạn thắng cùng phe Sói. Nếu bị Sói cắn, bạn sẽ hóa Sói.', Teams.WEREWOLF),
    JOKER: new Role('Joker', 'Bạn là Joker. Mục tiêu của bạn là bị TREO CỔ. Nếu thành công, bạn thắng một mình.', Teams.NEUTRAL),
    
    // Vai trò mới
    PYROMANIAC: new Role('Kẻ phóng hỏa', 'Bạn là Kẻ phóng hỏa. Mỗi đêm, dùng /ngam_xang [tên] để tẩm xăng. Dùng /dot để đốt tất cả. Bạn thắng nếu là người cuối cùng còn sống.', Teams.NEUTRAL),
    
    // Vai trò đặc biệt
    MAYOR: new Role('Thị trưởng', 'Bạn được bầu làm Thị trưởng. Phiếu bầu treo cổ của bạn x2. Nếu hòa phiếu, bạn quyết định. Nếu chết, bạn chỉ định người kế nhiệm.', Teams.VILLAGER)
};

module.exports = { Role: ROLES, Teams };
// pt: điểm cân bằng (dương = lợi cho Dân). est: ước lượng, không thuộc bộ Deluxe gốc
export const WOLVES=['soi','soi_trum','soi_con','soi_don'];
// max:0 = vai cũ đã bỏ khỏi bộ bài
export const ROLES = {
  dan_lang:{name:'Dân Làng',team:'dan',pt:1,max:15},
  tien_tri:{name:'Tiên Tri',team:'dan',pt:7,max:1},
  tien_tri_tap_su:{name:'Tiên Tri Tập Sự',team:'dan',pt:4,max:1},
  hao_quang:{name:'Tiên Tri Chức Năng',team:'dan',pt:3,max:1},
  bao_ve:{name:'Bảo Vệ',team:'dan',pt:3,max:1},
  cupid:{name:'Thần Tình Yêu',team:'dan',pt:-3,max:1},
  con_benh:{name:'Con Bệnh',team:'dan',pt:3,max:1},
  say_ruou:{name:'Kẻ Say Rượu',team:'dan',pt:-3,max:1},
  hon_ma:{name:'Hồn Ma',team:'dan',pt:2,max:1},
  tho_san:{name:'Thợ Săn',team:'dan',pt:3,max:1},
  tam_diem:{name:'Hội Tam Điểm',team:'dan',pt:2,max:2},
  thi_truong:{name:'Thị Trưởng',team:'dan',pt:2,max:1},
  ba_gia:{name:'Bà Già',team:'dan',pt:1,max:1},
  hoa_binh:{name:'Người Yêu Hòa Bình',team:'dan',pt:-2,max:1},
  tham_tu:{name:'Thám Tử',team:'dan',pt:3,max:1},
  hoang_tu:{name:'Hoàng Tử',team:'dan',pt:3,max:1},
  luc_si:{name:'Lực Sĩ',team:'dan',pt:3,max:1},
  ngo:{name:'Dân Ngốc',team:'dan',pt:2,max:1},
  phu_thuy:{name:'Phù Thủy',team:'dan',pt:4,max:1},
  muc_su:{name:'Tu Sĩ',team:'dan',pt:3,max:1},
  gay_roi:{name:'Người Rung Chuông',team:'dan',pt:2,max:3},
  phap_su_cam:{name:'Pháp Sư Câm',team:'dan',pt:1,max:1},
  con_do:{name:'Du Côn',team:'dan',pt:0,max:1},
  xui_giuc:{name:'Kẻ Phá Rối',team:'dan',pt:-2,max:1},
  soi:{name:'Ma Sói',team:'soi',pt:-6,max:15},
  soi_con:{name:'Sói Con',team:'soi',pt:-8,max:1},
  soi_don:{name:'Sói Đơn Độc',team:'soi',pt:-5,max:1},
  lai_soi:{name:'Người Lai Sói',team:'dan',pt:-1,max:1},
  soi_nguyen:{name:'Kẻ Bị Nguyền Rủa',team:'dan',pt:-3,max:1},
  phan_boi:{name:'Kẻ Phản Bội',team:'soi',pt:-6,max:1},
  phap_su_soi:{name:'Tiên Tri Sói',team:'soi',pt:-3,max:1},
  ma_ca_rong:{name:'Ma Cà Rồng',team:'rieng',pt:-7,max:4},
  giao_chu:{name:'Giáo Chủ',team:'rieng',pt:1,max:1},
  nhan_ban:{name:'Nhân Bản',team:'rieng',pt:-2,max:1},
  chan_doi:{name:'Chán Đời',team:'rieng',pt:1,max:1},
  quan_tro:{name:'Quản Trò',team:'rieng',pt:0,max:1},
  soi_trum:{name:'Sói Trùm',team:'soi',pt:-9,max:0},
  thoi_sao:{name:'Kẻ Thổi Sáo',team:'rieng',pt:-4,max:0},
  gia_lang:{name:'Già Làng',team:'dan',pt:0,max:0},
  ba_dong:{name:'Bà Đồng',team:'dan',pt:2,max:0}
};
export const fillVillagers=(cfg,n)=>{
  const special=Object.entries(cfg).reduce((s,[k,v])=>s+(k==='dan_lang'?0:v),0);
  // Chưa cấu hình Dân Làng: tự lấp đủ số người. Khi host đặt số lượng, tôn trọng lựa chọn (tối đa 15).
  const villagers = cfg.dan_lang === undefined ? Math.max(0,n-special) : Math.min(15,Math.max(0,Number(cfg.dan_lang)||0));
  return {...cfg,dan_lang:villagers};
};
export const balance=cfg=>Object.entries(cfg).reduce((s,[k,v])=>s+ROLES[k].pt*v,0);

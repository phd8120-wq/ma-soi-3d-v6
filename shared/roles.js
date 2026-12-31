// pt: điểm cân bằng (dương = lợi cho Dân). est: ước lượng, không thuộc bộ Deluxe gốc
export const WOLVES=['soi','soi_trum','soi_con','soi_don'];
export const ROLES = {
  dan_lang:{name:'Dân Làng',team:'dan',pt:1,max:30},
  tien_tri:{name:'Tiên Tri',team:'dan',pt:7,max:1},
  tien_tri_tap_su:{name:'Tiên Tri Tập Sự',team:'dan',pt:4,max:1},
  bao_ve:{name:'Bảo Vệ',team:'dan',pt:3,max:1},
  phu_thuy:{name:'Phù Thủy',team:'dan',pt:4,max:1},
  tho_san:{name:'Thợ Săn',team:'dan',pt:3,max:1},
  cupid:{name:'Cupid',team:'dan',pt:-3,max:1},
  gia_lang:{name:'Già Làng',team:'dan',pt:0,max:1},
  phap_su_cam:{name:'Pháp Sư Câm',team:'dan',pt:1,max:1},
  tham_tu:{name:'Thám Tử',team:'dan',pt:3,max:1},
  gay_roi:{name:'Kẻ Gây Rối',team:'dan',pt:-3,max:1},
  ba_dong:{name:'Bà Đồng',team:'dan',pt:2,max:1},
  hoang_tu:{name:'Hoàng Tử',team:'dan',pt:3,max:1},
  ngo:{name:'Kẻ Ngố',team:'dan',pt:2,max:1},
  thi_truong:{name:'Thị Trưởng',team:'dan',pt:2,max:1},
  soi_nguyen:{name:'Sói Nguyền',team:'dan',pt:-3,max:1},
  soi:{name:'Ma Sói',team:'soi',pt:-6,max:10},
  soi_trum:{name:'Sói Trùm',team:'soi',pt:-9,max:1},
  soi_con:{name:'Sói Con',team:'soi',pt:-8,max:1},
  soi_don:{name:'Sói Đơn Độc',team:'soi',pt:-5,max:1},
  phan_boi:{name:'Kẻ Phản Bội',team:'soi',pt:-6,max:1},
  phap_su_soi:{name:'Pháp Sư Sói',team:'soi',pt:-3,max:1},
  chan_doi:{name:'Kẻ Chán Đời',team:'rieng',pt:-2,max:1},
  thoi_sao:{name:'Kẻ Thổi Sáo',team:'rieng',pt:-4,max:1},
  nhan_ban:{name:'Nhân Bản',team:'rieng',pt:-2,max:1},
  giao_chu:{name:'Giáo Chủ',team:'rieng',pt:1,max:1}
};
export const fillVillagers=(cfg,n)=>{
  const special=Object.entries(cfg).reduce((s,[k,v])=>s+(k==='dan_lang'?0:v),0);
  return {...cfg,dan_lang:Math.max(0,n-special)};
};
export const balance=cfg=>Object.entries(cfg).reduce((s,[k,v])=>s+ROLES[k].pt*v,0);
